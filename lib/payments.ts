import { and, eq, inArray, lt } from 'drizzle-orm'
import { getDb } from './db'
import { appSettings, bookings, payments, posadas, users } from './db/schema'
import { emailGuestBookingCancelled, emailPaymentExpired } from './email'

// ─── Cobro centralizado ───────────────────────────────────────────────────────
// El huésped paga a RESER-VE al enviar la solicitud (como en Airbnb). RESER-VE retiene el dinero:
//  · el posadero tiene HOST_WINDOW_HOURS desde el pago para aceptar;
//  · si la rechaza o no responde, se le devuelve el 100% al huésped;
//  · si la acepta, se le paga a la posada (menos la comisión) al recibir el dinero o al vencer
//    el plazo de cancelación de su política (lib/payout).

import { METHODS, method, type Account, type MethodKey } from './payments-client'
export { METHODS, method, type Account, type MethodKey }

// Métodos con los que el huésped puede pagarle a RESER-VE.
export const GUEST_METHODS: MethodKey[] = ['zelle', 'pago_movil', 'binance', 'sepa', 'tarjeta']

export const PAY_WINDOW_HOURS = 3   // para pagar tras enviar la solicitud
export const HOST_WINDOW_HOURS = 24 // para que el posadero acepte desde que el huésped paga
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
  if (paymentStatus !== 'reembolsado' && paymentStatus !== 'no_aplica') {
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
  pagado: 'Pagada', reembolsado: 'Reembolsada',
}
export const BALANCE_STATUS_LABEL: Record<string, string> = {
  no_aplica: '—', pendiente: 'Resto por cobrar en la posada', pagado: 'Resto cobrado', no_pagado: 'No pagó el resto', no_show: 'No se presentó',
}

// Vencimientos (se llama desde el cron y al consultar disponibilidad):
//  1) Solicitudes sin pago reportado a tiempo → se cancelan y liberan las fechas.
//  2) Solicitudes pagadas que el posadero no respondió en 24 h → se cancelan y quedan para devolución.
export async function expireUnpaid(posadaId?: number) {
  const db = getDb()
  const now = new Date()
  const conds = [inArray(bookings.status, ['pending', 'confirmed']), eq(bookings.paymentStatus, 'pendiente'), lt(bookings.payDueAt, now)]
  if (posadaId) conds.push(eq(bookings.posadaId, posadaId))
  const expired = await db.update(bookings)
    .set({ status: 'cancelled', paymentStatus: 'no_aplica', hostNotes: 'Cancelada automáticamente: no se recibió el pago a tiempo.', updatedAt: now })
    .where(and(...conds)).returning()
  for (const b of expired) {
    const [p] = await db.select({ nombre: posadas.nombre }).from(posadas).where(eq(posadas.id, b.posadaId))
    const [g] = await db.select({ email: users.email, name: users.name }).from(users).where(eq(users.id, b.guestId))
    if (g) await emailPaymentExpired({ to: g.email, name: g.name, bookingCode: b.bookingCode, posadaNombre: p?.nombre ?? '', forHost: false }).catch(() => {})
  }
  const hc = [eq(bookings.status, 'pending'), lt(bookings.hostDueAt, now)]
  if (posadaId) hc.push(eq(bookings.posadaId, posadaId))
  const unanswered = await db.update(bookings)
    .set({ status: 'cancelled', hostNotes: 'La posada no respondió a tiempo. Te devolvemos el 100% de lo que pagaste.', updatedAt: now })
    .where(and(...hc)).returning()
  for (const b of unanswered) {
    const [p] = await db.select({ nombre: posadas.nombre }).from(posadas).where(eq(posadas.id, b.posadaId))
    const [g] = await db.select({ email: users.email, name: users.name }).from(users).where(eq(users.id, b.guestId))
    if (g) await emailGuestBookingCancelled({ guestEmail: g.email, guestName: g.name, posadaNombre: p?.nombre ?? '', bookingCode: b.bookingCode, reason: b.hostNotes, wasConfirmed: false, refund: b.paymentStatus !== 'pendiente' }).catch(() => {})
  }
  return expired.length + unanswered.length
}
