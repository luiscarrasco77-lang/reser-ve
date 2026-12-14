import { NextResponse } from 'next/server'
import { asc, eq } from 'drizzle-orm'
import { auth } from '@/auth'
import { parseId } from '@/lib/http'
import { getDb } from '@/lib/db'
import { posadaRooms, posadas, users } from '@/lib/db/schema'

// Admin: la solicitud completa de una posada (todos los datos, habitaciones y el posadero),
// para comprobar a mano lo que dice la IA.
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth()
  if (!session?.user || (session.user as { role?: string }).role !== 'admin') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  const id = parseId((await params).id)
  if (!id) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  const db = getDb()
  const [p] = await db.select().from(posadas).where(eq(posadas.id, id))
  if (!p) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  const rooms = await db.select().from(posadaRooms).where(eq(posadaRooms.posadaId, id)).orderBy(asc(posadaRooms.sort), asc(posadaRooms.id))
  const [host] = p.hostId ? await db.select({
    id: users.id, name: users.name, email: users.email, phone: users.phone, country: users.country, region: users.region,
    verified: users.emailVerifiedAt, createdAt: users.createdAt, perfil: users.perfil,
  }).from(users).where(eq(users.id, p.hostId)) : []
  const posada = { ...p, icalToken: undefined }
  return NextResponse.json({ posada, rooms, host: host ?? null })
}
