import { NextRequest, NextResponse } from 'next/server'
import { asc, desc, eq } from 'drizzle-orm'
import { auth } from '@/auth'
import { getDb } from '@/lib/db'
import { bookings, crmNotes, posadas, users } from '@/lib/db/schema'
import { readJson } from '@/lib/http'
import { CRM_STAGES } from '@/lib/crm'

async function admin() {
  const session = await auth()
  if (!session?.user || (session.user as any).role !== 'admin') return null
  return { id: parseInt((session.user as any).id), name: session.user.name ?? 'Admin' }
}

// CRM: todos los usuarios con su perfil y su actividad (reservas, gasto, posadas).
// GET ?userId=N → además, las notas de ese usuario.
export async function GET(req: NextRequest) {
  if (!(await admin())) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  const db = getDb()
  const uid = Number(req.nextUrl.searchParams.get('userId'))
  if (Number.isInteger(uid) && uid > 0) {
    const notes = await db.select().from(crmNotes).where(eq(crmNotes.userId, uid)).orderBy(desc(crmNotes.createdAt))
    return NextResponse.json({ notes })
  }

  const [us, ps, bs] = await Promise.all([
    db.select({
      id: users.id, name: users.name, email: users.email, role: users.role, phone: users.phone, country: users.country, region: users.region,
      birthDate: users.birthDate, howHeard: users.howHeard, marketingOptIn: users.marketingOptIn, perfil: users.perfil,
      crmStage: users.crmStage, crmTags: users.crmTags, lastLoginAt: users.lastLoginAt, createdAt: users.createdAt,
    }).from(users).orderBy(desc(users.createdAt)),
    db.select({ id: posadas.id, hostId: posadas.hostId, nombre: posadas.nombre, slug: posadas.slug, status: posadas.status, destino: posadas.destino, alojamiento: posadas.alojamiento, isDemo: posadas.isDemo }).from(posadas).orderBy(asc(posadas.id)),
    db.select({ guestId: bookings.guestId, posadaId: bookings.posadaId, status: bookings.status, paymentStatus: bookings.paymentStatus, totalPrice: bookings.totalPrice, checkIn: bookings.checkIn, createdAt: bookings.createdAt }).from(bookings),
  ])

  const hostOf = new Map(ps.map(p => [p.id, p.hostId]))
  const paid = (b: typeof bs[number]) => b.paymentStatus === 'pagado' || b.status === 'confirmed' || b.status === 'completed'
  const list = us.filter(u => !u.email.endsWith('@system.reser-ve.com') && !u.email.startsWith('eliminado-')).map(u => {
    const mine = bs.filter(b => b.guestId === u.id)
    const misPosadas = ps.filter(p => p.hostId === u.id && !p.isDemo)
    const recibidas = bs.filter(b => hostOf.get(b.posadaId) === u.id)
    return {
      ...u,
      reservas: mine.length,
      reservasPagadas: mine.filter(paid).length,
      gastoUsd: mine.filter(paid).reduce((s, b) => s + b.totalPrice, 0),
      ultimaReserva: mine.map(b => b.createdAt).sort().at(-1) ?? null,
      posadas: misPosadas.map(p => ({ nombre: p.nombre, slug: p.slug, status: p.status, destino: p.destino, alojamiento: p.alojamiento })),
      reservasRecibidas: recibidas.length,
      ventasUsd: recibidas.filter(paid).reduce((s, b) => s + b.totalPrice, 0),
    }
  })
  return NextResponse.json({ users: list })
}

// Cambia etapa/etiquetas: { userId, crmStage?, crmTags? } — o añade una nota: { userId, note }.
export async function POST(req: NextRequest) {
  const me = await admin()
  if (!me) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  const body = await readJson(req)
  const userId = Number(body.userId)
  if (!Number.isInteger(userId) || userId < 1) return NextResponse.json({ error: 'Usuario inválido' }, { status: 400 })
  const db = getDb()
  if (typeof body.note === 'string') {
    const text = body.note.trim().slice(0, 2000)
    if (!text) return NextResponse.json({ error: 'Escribe la nota' }, { status: 400 })
    const [n] = await db.insert(crmNotes).values({ userId, authorId: me.id, authorName: me.name, body: text }).returning()
    return NextResponse.json({ note: n })
  }
  const set: { crmStage?: string | null; crmTags?: string[] } = {}
  if ('crmStage' in body) set.crmStage = CRM_STAGES.some(s => s.key === body.crmStage) ? String(body.crmStage) : null
  if ('crmTags' in body) set.crmTags = Array.isArray(body.crmTags) ? [...new Set(body.crmTags.map((t: unknown) => String(t).trim().slice(0, 30)).filter(Boolean))].slice(0, 20) as string[] : []
  if (!Object.keys(set).length) return NextResponse.json({ error: 'Nada que guardar' }, { status: 400 })
  await db.update(users).set(set).where(eq(users.id, userId))
  return NextResponse.json({ ok: true })
}

// Borra una nota: ?noteId=N
export async function DELETE(req: NextRequest) {
  if (!(await admin())) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  const id = Number(req.nextUrl.searchParams.get('noteId'))
  if (!Number.isInteger(id)) return NextResponse.json({ error: 'Nota inválida' }, { status: 400 })
  await getDb().delete(crmNotes).where(eq(crmNotes.id, id))
  return NextResponse.json({ ok: true })
}
