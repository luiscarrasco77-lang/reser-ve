import { NextRequest, NextResponse } from 'next/server'
import { and, eq } from 'drizzle-orm'
import { auth } from '@/auth'
import { getDb } from '@/lib/db'
import { bookings, guestReviews, posadas } from '@/lib/db/schema'
import { parseId, rateLimit, readJson } from '@/lib/http'

const todayVE = () => new Date(Date.now() - 4 * 3600_000).toISOString().slice(0, 10)

// El posadero valora al huésped de una reserva, después de su salida: { bookingId, rating 1-5, texto? }
// Una valoración por reserva. Solo el dueño de la posada (o un admin).
export async function POST(req: NextRequest) {
  const limited = rateLimit(req, 'guest-review', 30, 60 * 60_000)
  if (limited) return limited
  const session = await auth()
  if (!session?.user) return NextResponse.json({ error: 'Inicia sesión' }, { status: 401 })
  const userId = parseInt((session.user as { id?: string }).id ?? '')
  const role = (session.user as { role?: string }).role

  const body = await readJson(req)
  const bookingId = parseId(body.bookingId)
  const rating = Math.round(Number(body.rating))
  const texto = typeof body.texto === 'string' ? body.texto.trim().slice(0, 1000) || null : null
  if (!bookingId || !(rating >= 1 && rating <= 5)) return NextResponse.json({ error: 'Elige de 1 a 5 estrellas' }, { status: 400 })

  const db = getDb()
  const [b] = await db.select().from(bookings).where(eq(bookings.id, bookingId))
  if (!b) return NextResponse.json({ error: 'Reserva no encontrada' }, { status: 404 })
  const [p] = await db.select({ hostId: posadas.hostId }).from(posadas).where(eq(posadas.id, b.posadaId))
  if (!p || (p.hostId !== userId && role !== 'admin')) return NextResponse.json({ error: 'No autorizado' }, { status: 403 })
  if (!['confirmed', 'completed'].includes(b.status)) return NextResponse.json({ error: 'Solo se valoran huéspedes de reservas confirmadas' }, { status: 400 })
  if (b.checkOut > todayVE()) return NextResponse.json({ error: 'Podrás valorar al huésped después de su salida' }, { status: 400 })

  const [ya] = await db.select({ id: guestReviews.id }).from(guestReviews).where(and(eq(guestReviews.bookingId, bookingId)))
  if (ya) return NextResponse.json({ error: 'Ya valoraste a este huésped en esta reserva' }, { status: 409 })

  const [r] = await db.insert(guestReviews).values({ bookingId, posadaId: b.posadaId, guestId: b.guestId, authorId: userId, rating, texto }).returning()
  return NextResponse.json({ ok: true, rating: r.rating }, { status: 201 })
}
