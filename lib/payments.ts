import { and, eq, inArray, isNull, lt, or, sql, type SQL } from 'drizzle-orm'
import { getDb } from './db'
import { appSettings, bookings, payments, posadas, users } from './db/schema'
import { emailGuestBookingCancelled, emailPaymentExpired } from './email'
import { cancellationPolicy, refundPctAt } from './cancellation'

// ─── Cobro centralizado ───────────────────────────────────────────────────────
// La posada acepta primero y el huésped paga después (nuestros métodos no permiten retener sin cobrar):
//  1. El huésped solicita sin pagar; las fechas quedan apartadas.
//  2. El posadero tiene HOST_WINDOW_HOURS para aceptar. Si no, se cancela (no hay nada que devolver).
//  3. Al aceptar, el huésped tiene PAY_WINDOW_HOURS para pagarle a RESER-VE. Si no, se liberan las fechas.
//  4. RESER-VE verifica el pago: la reserva queda asegurada y el huésped recibe la dirección.
//  5. Se le paga a la posada, menos la comisión, 24 h después de la llegada (lib/payout).

import { METHODS, method, type Account, type MethodKey } from './payments-client'
export { METHODS, method, type Account, type MethodKey }

// Métodos con los que el huésped puede pagarle a RESER-VE.
export const GUEST_METHODS: MethodKey[] = ['zelle', 'pago_movil', 'binance', 'sepa', 'tarjeta']

export const HOST_WINDOW_HOURS = 24 // para que el posadero acepte desde la solicitud
export const PAY_WINDOW_HOURS = 12  // para pagar desde que el posadero acepta (puede aceptar de noche)
export const RETRY_PAY_HOURS = 6    // para volver a reportar un pago que no pudimos verificar
export const MAX_UNPAID = 5         // solicitudes sin pagar a la vez por viajero (apartan fechas)

// Límite para pagar al aceptar: 12 h, o hasta el día de llegada si está más cerca (mínimo 3 h).
export const payDueFrom = (checkIn: string, now = Date.now()) =>
  new Date(Math.max(now + 3 * 3600_000, Math.min(now + PAY_WINDOW_HOURS * 3600_000, Date.parse(checkIn + 'T04:00:00Z'))))

// ¿El huésped ya envió dinero (verificado o no)?
export const hasPaid = (paymentStatus: string) => ['reportado', 'parcial', 'pagado'].includes(paymentStatus)

// % que se le devuelve de una reserva. Solo si cancela el huésped se aplica la política de la posada
// (la que había al reservar); si la posada, el sistema o el equipo la cancelan, el 100%.
export function refundPct(b: { checkIn: string; cancelledBy: string | null; cancelPolicy: string | null }, politicas: string[] | null | undefined, at: Date): { pct: number; policy: string | null } {
  const policy = b.cancelPolicy ?? cancellationPolicy(politicas)
  if (b.cancelledBy !== 'guest') return { pct: 100, policy }
  return { pct: refundPctAt(policy, (Date.parse(b.checkIn + 'T04:00:00Z') - +at) / 3600_000), policy }
}
export const COMMISSION_RATE = 0.12

export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  const [row] = await getDb().select().from(appSettings).where(eq(appSettings.key, key))
  return (row?.value as T) ?? fallback
}
export async function setSetting(key: string, value: unknown) {
  await getDb().insert(appSettings).values({ key, value, updatedAt: new Date() })
    .onConflictDoUpdate({ target: appSettings.key, set: { value, updatedAt: new Date() } })
}

// Cuentas activas de RESER-VE para recibir pagos de huéspedes.
export async function reserveAccounts(): Promise<Account[]> {
  const all = await getSetting<Account[]>('cuentas_cobro', [])
  return all.filter(a => a.activo && GUEST_METHODS.includes(a.metodo) && Object.values(a.datos ?? {}).some(v => String(v).trim()))
}

// Referencias comparables: «004-512 a» = «004512A».
export const refKey = (r: string | null | undefined) => (r ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '')
export const refSql = (col: SQL) => sql`regexp_replace(upper(coalesce(${col}, '')), '[^A-Z0-9]', '', 'g')`

export const round2 = (n: number) => Math.round(n * 100) / 100
export const payoutFor = (total: number, rate = COMMISSION_RATE) => round2(total * (1 - rate))

// Modalidades de pago (como Estei): todo a RESER-VE, o un anticipo a RESER-VE y el resto en la posada.
export const ANTICIPO_PCTS = [30, 50]
// Por ahora el huésped siempre paga el 100% a RESER-VE (el anticipo está desactivado para simplificar).
// Las reservas antiguas que ya tienen anticipo se siguen gestionando igual.
export const depositFor = (_total: number, _modalidad: string, _pct: number): number | null => null
// Lo que el huésped le paga a RESER-VE (el anticipo, o el total).
export const dueOnline = (b: { totalPrice: number; depositUsd: number | null; discountUsd?: number | null }) => round2((b.depositUsd ?? b.totalPrice) - (b.discountUsd ?? 0))
// Lo que RESER-VE le transfiere a la posada: lo cobrado online menos la comisión sobre el total.
// El descuento de bienvenida lo asume RESER-VE, así que se le suma de vuelta a la posada.
export const payoutOnline = (b: { totalPrice: number; depositUsd: number | null; discountUsd?: number | null; commissionRate: number }) =>
  round2(dueOnline(b) + (b.discountUsd ?? 0) - b.totalPrice * b.commissionRate)

// ¿Le toca el 5% de bienvenida? Se registró durante la promoción y es su primera reserva
// (no cuentan las solicitudes que se cancelaron sin pagar).
export async function welcomeEligible(userId: number): Promise<boolean> {
  const { promoActive, registeredInPromo } = await import('./promo')
  if (!promoActive()) return false
  const db = getDb()
  const [u] = await db.select({ createdAt: users.createdAt, role: users.role }).from(users).where(eq(users.id, userId))
  if (!u || u.role === 'admin' || !registeredInPromo(u.createdAt)) return false
  const prev = await db.select({ status: bookings.status, paymentStatus: bookings.paymentStatus }).from(bookings).where(eq(bookings.guestId, userId))
  return !prev.some(b => !(b.status === 'cancelled' && b.paymentStatus === 'no_aplica'))
}

// Suma de cobros confirmados de una reserva y estado derivado.
export async function recalcBooking(bookingId: number) {
  const db = getDb()
  const [b] = await db.select().from(bookings).where(eq(bookings.id, bookingId))
  if (!b) return null
  const rows = await db.select().from(payments).where(and(eq(payments.bookingId, bookingId), eq(payments.kind, 'cobro')))
  const paid = round2(rows.filter(r => r.status === 'confirmado').reduce((s, r) => s + r.amountUsd, 0))
  const reported = rows.some(r => r.status === 'reportado')
  let paymentStatus = b.paymentStatus
  if (!['reembolsado', 'sin_reembolso'].includes(paymentStatus) && (paymentStatus !== 'no_aplica' || rows.some(r => r.status !== 'rechazado'))) {
    paymentStatus = paid >= dueOnline(b) - 0.5 ? 'pagado' : reported ? 'reportado' : paid > 0 ? 'parcial' : 'pendiente'
  }
  const set: Partial<typeof bookings.$inferInsert> = { paymentStatus, updatedAt: new Date() }
  if (paymentStatus === 'pagado' && b.payoutStatus === 'no_aplica') {
    set.payoutStatus = 'pendiente'
    set.payoutUsd = payoutOnline(b)
    if (b.depositUsd != null && b.balanceStatus === 'no_aplica') set.balanceStatus = 'pendiente'
  }
  const [updated] = await db.update(bookings).set(set).where(eq(bookings.id, bookingId)).returning()
  return { booking: updated, paid }
}

export const PAYMENT_STATUS_LABEL: Record<string, string> = {
  no_aplica: '—', pendiente: 'Pendiente de pago', reportado: 'Pago en verificación', parcial: 'Pago parcial',
  pagado: 'Pagada', reembolsado: 'Reembolsada', sin_reembolso: 'Cancelada sin devolución',
}
export const BALANCE_STATUS_LABEL: Record<string, string> = {
  no_aplica: '—', pendiente: 'Resto por cobrar en la posada', pagado: 'Resto cobrado', no_pagado: 'No pagó el resto', no_show: 'No se presentó',
}

// Vencimientos (se llama desde el cron y al consultar disponibilidad):
//  1) Aceptadas sin pago reportado a tiempo → se cancelan y liberan las fechas.
//  2) Solicitudes que el posadero no respondió en 24 h → se cancelan (si ya había dinero, se devuelve).
export async function expireUnpaid(posadaId?: number) {
  const db = getDb()
  const now = new Date()
  const conds = [inArray(bookings.status, ['pending', 'confirmed']), eq(bookings.paymentStatus, 'pendiente'), lt(bookings.payDueAt, now)]
  if (posadaId) conds.push(eq(bookings.posadaId, posadaId))
  const gone = { status: 'cancelled' as const, cancelledBy: 'sistema', cancelledAt: now, updatedAt: now }
  const expired = await db.update(bookings)
    .set({ ...gone, paymentStatus: 'no_aplica', hostNotes: 'Cancelada automáticamente: no se recibió el pago a tiempo.' })
    .where(and(...conds)).returning()
  // Las solicitudes antiguas no tienen hostDueAt: cuentan 24 h desde que se crearon.
  const hc = [eq(bookings.status, 'pending'), or(
    lt(bookings.hostDueAt, now),
    and(isNull(bookings.hostDueAt), eq(bookings.paymentStatus, 'no_aplica'), lt(bookings.createdAt, new Date(+now - HOST_WINDOW_HOURS * 3600_000))),
  )]
  if (posadaId) hc.push(eq(bookings.posadaId, posadaId))
  const unanswered = await db.update(bookings)
    .set({ ...gone, hostNotes: 'La posada no respondió a tiempo.' })
    .where(and(...hc)).returning()

  const person = async (id: number) => (await db.select({ email: users.email, name: users.name }).from(users).where(eq(users.id, id)))[0]
  for (const b of [...expired, ...unanswered]) {
    const [p] = await db.select({ nombre: posadas.nombre, hostId: posadas.hostId }).from(posadas).where(eq(posadas.id, b.posadaId))
    const g = await person(b.guestId)
    const posadaNombre = p?.nombre ?? ''
    if (expired.includes(b)) {
      const h = p?.hostId ? await person(p.hostId) : null
      if (g) await emailPaymentExpired({ to: g.email, name: g.name, bookingCode: b.bookingCode, posadaNombre, forHost: false }).catch(() => {})
      if (h) await emailPaymentExpired({ to: h.email, name: h.name, bookingCode: b.bookingCode, posadaNombre, forHost: true }).catch(() => {})
    } else if (g) {
      await emailGuestBookingCancelled({ guestEmail: g.email, guestName: g.name, posadaNombre, bookingCode: b.bookingCode, reason: b.hostNotes, wasConfirmed: false, refund: hasPaid(b.paymentStatus) }).catch(() => {})
    }
  }
  return expired.length + unanswered.length
}
