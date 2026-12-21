import { HOST_COMMISSION_RATE } from '@/lib/constants'
import { NextResponse } from 'next/server'
import { getDb } from '@/lib/db'
import { users, posadas, bookings, calendarBlocks } from '@/lib/db/schema'
import { auth } from '@/auth'
import { esCierreIcal, resumirCanales } from '@/lib/canales-stats'
import { count, sum, eq, inArray, and, ne } from 'drizzle-orm'

export async function GET() {
  const session = await auth()
  if (!session?.user || (session.user as any).role !== 'admin') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  const db = getDb()
  const [
    [{ total: totalUsers }],
    [{ total: totalPosadas }],
    [{ total: totalBookings }],
    [{ total: pendingReview }],
    [{ total: pendingBookings }],
    [{ revenue }],
  ] = await Promise.all([
    db.select({ total: count() }).from(users),
    db.select({ total: count() }).from(posadas),
    db.select({ total: count() }).from(bookings),
    db.select({ total: count() }).from(posadas).where(eq(posadas.status, 'pending_review')),
    db.select({ total: count() }).from(bookings).where(eq(bookings.status, 'pending')),
    db.select({ revenue: sum(bookings.totalPrice) }).from(bookings)
      .where(inArray(bookings.status, ['confirmed', 'completed'])),
  ])

  // Canales de reserva de las posadas reales: lo que anotan o sincronizan en su calendario
  // (WhatsApp, Booking, Airbnb…) frente a las reservas de RESER-VE.
  const reales = await db.select({ id: posadas.id, nombre: posadas.nombre, slug: posadas.slug, status: posadas.status }).from(posadas).where(eq(posadas.isDemo, false))
  const realIds = reales.map(p => p.id)
  const [bloques, reservas] = realIds.length ? await Promise.all([
    db.select().from(calendarBlocks).where(and(inArray(calendarBlocks.posadaId, realIds), ne(calendarBlocks.source, 'cerrado'), ne(calendarBlocks.status, 'cancelada'))),
    db.select().from(bookings).where(and(inArray(bookings.posadaId, realIds), inArray(bookings.status, ['confirmed', 'completed']))),
  ]) : [[], []]
  const channels = resumirCanales(reales, [
    ...bloques.map(b => ({ posadaId: b.posadaId, source: b.source, desde: b.startDate, hasta: b.endDate, habitaciones: b.rooms, cerrada: esCierreIcal(b.kind, b.note) })),
    ...reservas.map(b => ({ posadaId: b.posadaId, source: 'reserve', desde: b.checkIn, hasta: b.checkOut, habitaciones: b.roomIds.length || 1, cerrada: false })),
  ])

  return NextResponse.json({ channels, totalUsers, totalPosadas, totalBookings, pendingReview, pendingBookings, revenue: Number(revenue ?? 0), commission: Math.round(Number(revenue ?? 0) * HOST_COMMISSION_RATE) })
}
