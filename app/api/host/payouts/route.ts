import { NextResponse } from 'next/server'
import { desc, eq, inArray, and } from 'drizzle-orm'
import { auth } from '@/auth'
import { getDb } from '@/lib/db'
import { bookings, payments, posadas, users } from '@/lib/db/schema'
import { payoutFrom } from '@/lib/payout'
import { round2 } from '@/lib/payments'

// Pagos del posadero: dónde los recibe (por posada) y estado de cada reserva cobrada por RESER-VE.
export async function GET() {
  const session = await auth()
  if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const userId = parseInt((session.user as any).id)
  const db = getDb()
  const mine = await db.select({ id: posadas.id, slug: posadas.slug, nombre: posadas.nombre, datosPago: posadas.datosPago, pagoModalidad: posadas.pagoModalidad, anticipoPct: posadas.anticipoPct, politicas: posadas.politicas }).from(posadas).where(eq(posadas.hostId, userId))
  const ids = mine.map(p => p.id)
  const bk = ids.length ? await db.select().from(bookings).where(and(inArray(bookings.posadaId, ids), inArray(bookings.paymentStatus, ['pendiente', 'reportado', 'parcial', 'pagado', 'reembolsado']))).orderBy(desc(bookings.checkIn)) : []
  const guests = bk.length ? await db.select({ id: users.id, name: users.name }).from(users).where(inArray(users.id, [...new Set(bk.map(b => b.guestId))])) : []
  const gMap = new Map(guests.map(g => [g.id, g.name]))
  const outs = bk.length ? await db.select({ bookingId: payments.bookingId, method: payments.method, reference: payments.reference, amountUsd: payments.amountUsd, createdAt: payments.createdAt })
    .from(payments).where(and(inArray(payments.bookingId, bk.map(b => b.id)), eq(payments.kind, 'liquidacion'))) : []
  const oMap = new Map(outs.map(o => [o.bookingId, o]))
  const pName = new Map(mine.map(p => [p.id, p.nombre]))
  const rows = bk.map(b => ({
    id: b.id, code: b.bookingCode, posada: pName.get(b.posadaId) ?? '', guest: gMap.get(b.guestId) ?? '',
    checkIn: b.checkIn, checkOut: b.checkOut, status: b.status, paymentStatus: b.paymentStatus,
    total: b.totalPrice, commission: round2(b.totalPrice * b.commissionRate), payoutUsd: b.payoutUsd ?? round2(b.totalPrice * (1 - b.commissionRate)),
    payoutStatus: b.payoutStatus, payableFrom: payoutFrom(b.checkIn, mine.find(p => p.id === b.posadaId)?.politicas as string[] | undefined), payout: oMap.get(b.id) ?? null,
  }))
  const porRecibir = round2(rows.filter(r => r.payoutStatus === 'pendiente').reduce((s, r) => s + r.payoutUsd, 0))
  const recibido = round2(rows.filter(r => r.payoutStatus === 'pagado').reduce((s, r) => s + (r.payout?.amountUsd ?? r.payoutUsd), 0))
  return NextResponse.json({ posadas: mine, rows, porRecibir, recibido })
}
