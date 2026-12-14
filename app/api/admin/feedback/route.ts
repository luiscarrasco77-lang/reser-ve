import { NextResponse } from 'next/server'
import { desc, eq } from 'drizzle-orm'
import { auth } from '@/auth'
import { getDb } from '@/lib/db'
import { feedback, posadas, users } from '@/lib/db/schema'

// Admin: opiniones de los posaderos sobre el registro (beta).
export async function GET() {
  const session = await auth()
  if (!session?.user || (session.user as any).role !== 'admin') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  const rows = await getDb().select({
    id: feedback.id, rating: feedback.rating, facilidad: feedback.facilidad, data: feedback.data, comentario: feedback.comentario,
    createdAt: feedback.createdAt, userId: feedback.userId, userName: users.name, userEmail: users.email,
    posadaNombre: posadas.nombre, posadaSlug: posadas.slug,
  }).from(feedback).leftJoin(users, eq(users.id, feedback.userId)).leftJoin(posadas, eq(posadas.id, feedback.posadaId))
    .orderBy(desc(feedback.createdAt)).limit(500)
  return NextResponse.json(rows)
}
