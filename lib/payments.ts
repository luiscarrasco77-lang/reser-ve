import { and, eq, lt } from 'drizzle-orm'
import { getDb } from './db'
import { appSettings, bookings, payments, posadas, users } from './db/schema'
import { emailPaymentExpired } from './email'

// ─── Cobro centralizado ───────────────────────────────────────────────────────
// El huésped paga el 100% a RESER-VE (una sola vez). RESER-VE verifica el pago, retiene
// su comisión y liquida el resto a la posada al recibirlo o al vencer el plazo de cancelación (lib/payout).

import { METHODS, method, type Account, type MethodKey } from './payments-client'
export { METHODS, method, type Account, type MethodKey }

// Métodos con los que el huésped puede pagarle a RESER-VE.
export const GUEST_METHODS: MethodKey[] = ['zelle', 'pago_movil', 'binance', 'tarjeta']

export const PAY_WINDOW_HOURS = 24
export const COMMISSION_RATE = 0.1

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
export const depositFor = (total: number, modalidad: string, pct: number) =>
  modalidad === 'anticipo' && ANTICIPO_PCTS.includes(pct) ? round2(total * pct / 100) : null
// Lo que el huésped le paga a RESER-VE (el anticipo, o el total).
export const dueOnline = (b: { totalPrice: number; depositUsd: number | null }) => b.depositUsd ?? b.totalPrice
// Lo que RESER-VE le transfiere a la posada: lo cobrado online menos la comisión sobre el total.
export const payoutOnline = (b: { totalPrice: number; depositUsd: number | null; commissionRate: number }) =>
  round2(dueOnline(b) - b.totalPrice * b.commissionRate)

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

// Cancela las reservas confirmadas cuyo plazo de pago venció sin pago reportado.
// Se llama desde el cron diario y al consultar disponibilidad (libera fechas a tiempo).
export async function expireUnpaid(posadaId?: number) {
  const db = getDb()
  const conds = [eq(bookings.status, 'confirmed'), eq(bookings.paymentStatus, 'pendiente'), lt(bookings.payDueAt, new Date())]
  if (posadaId) conds.push(eq(bookings.posadaId, posadaId))
  const expired = await db.update(bookings)
    .set({ status: 'cancelled', paymentStatus: 'no_aplica', hostNotes: 'Cancelada automáticamente: no se recibió el pago a tiempo.', updatedAt: new Date() })
    .where(and(...conds)).returning()
  if (expired.length) {
    for (const b of expired) {
      const [p] = await db.select({ nombre: posadas.nombre, hostId: posadas.hostId }).from(posadas).where(eq(posadas.id, b.posadaId))
      const [g] = await db.select({ email: users.email, name: users.name }).from(users).where(eq(users.id, b.guestId))
      const [h] = p?.hostId ? await db.select({ email: users.email, name: users.name }).from(users).where(eq(users.id, p.hostId)) : []
      if (g) await emailPaymentExpired({ to: g.email, name: g.name, bookingCode: b.bookingCode, posadaNombre: p?.nombre ?? '', forHost: false }).catch(() => {})
      if (h) await emailPaymentExpired({ to: h.email, name: h.name, bookingCode: b.bookingCode, posadaNombre: p?.nombre ?? '', forHost: true }).catch(() => {})
    }
  }
  return expired.length
}
