import { NextRequest, NextResponse } from 'next/server'
import { parseId, readJson } from '@/lib/http'
import { recomputeRatings } from '@/lib/reviews'
import { getDb } from '@/lib/db'
import { reviews, bookings, posadas, users } from '@/lib/db/schema'
import { eq, and } from 'drizzle-orm'
import { auth } from '@/auth'

// Crea una reseña. Solo un huésped con una reserva confirmada/completada en esa posada, y ya
// pasada su fecha de salida, puede reseñar, y solo una vez. Recalcula el rating de la posada.
const todayVE = () => new Date(Date.now() - 4 * 3600_000).toISOString().slice(0, 10)
export async function POST(req: NextRequest) {
  const session = await auth()
  if (!session?.user) return NextResponse.json({ error: 'Inicia sesión para reseñar' }, { status: 401 })

  const userId = parseInt((session.user as any).id)
  const body = await readJson(req)
  const posadaId = parseId(body.posadaId)
  const { rating } = body
  const texto = typeof body.texto === 'string' ? body.texto.slice(0, 2000) : ''

  const r = Math.round(Number(rating))
  if (!posadaId || !(r >= 1 && r <= 5) || !texto?.trim()) {
    return NextResponse.json({ error: 'Datos inválidos' }, { status: 400 })
  }

  const db = getDb()

  // Debe existir una reserva del usuario en esa posada (confirmada o completada).
  const userBookings = await db.select().from(bookings)
    .where(and(eq(bookings.guestId, userId), eq(bookings.posadaId, posadaId)))
  const validas = userBookings.filter(b => b.status === 'confirmed' || b.status === 'completed')
  if (!validas.length) {
    return NextResponse.json({ error: 'Solo puedes reseñar posadas donde te hospedaste' }, { status: 403 })
  }
  // Solo después de la salida: así la reseña cuenta la estancia real.
  const estancia = validas.filter(b => b.checkOut <= todayVE()).sort((a, b) => b.checkOut.localeCompare(a.checkOut))[0]
  if (!estancia) {
    return NextResponse.json({ error: 'Podrás dejar tu reseña después de tu fecha de salida' }, { status: 403 })
  }

  // Una reseña por usuario y posada.
  const existing = await db.select().from(reviews)
    .where(and(eq(reviews.authorId, userId), eq(reviews.posadaId, posadaId)))
  if (existing.length > 0) {
    return NextResponse.json({ error: 'Ya dejaste una reseña para esta posada' }, { status: 409 })
  }

  const [me] = await db.select({ name: users.name, country: users.country }).from(users).where(eq(users.id, userId))

  const [review] = await db.insert(reviews).values({
    posadaId,
    bookingId: estancia.id,
    authorId: userId,
    authorName: me?.name ?? session.user.name ?? 'Viajero',
    authorCountry: me?.country ?? null,
    rating: r,
    texto: texto.trim(),
  }).returning()

  // Recalcular rating y conteo (solo reseñas verificadas).
  await recomputeRatings([posadaId])

  return NextResponse.json(review, { status: 201 })
}
