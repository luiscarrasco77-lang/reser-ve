import { NextRequest, NextResponse } from 'next/server'
import { asc, desc, eq, inArray, or } from 'drizzle-orm'
import { auth } from '@/auth'
import { getDb } from '@/lib/db'
import { bookings, conversations, crmNotes, favorites, messages, payments, posadas, reviews, users } from '@/lib/db/schema'
import { parseId, readJson } from '@/lib/http'
import { ponerAvatar } from '@/lib/avatar'
import { sendAdminMessage } from '@/lib/admin-message'
import { anonymizeUser, deletionBlockers } from '@/lib/delete-account'

async function admin() {
  const session = await auth()
  if (!session?.user || (session.user as any).role !== 'admin') return null
  return { id: parseInt((session.user as any).id) }
}

// Perfil completo de un usuario para el equipo: datos, posadas (con su revisión), reservas,
// pagos, conversaciones con todos sus mensajes, reseñas, favoritos y notas del CRM.
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!(await admin())) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  const id = parseId((await params).id)
  if (!id) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  const db = getDb()
  const [u] = await db.select({
    id: users.id, name: users.name, avatarUrl: users.avatarUrl, email: users.email, role: users.role, phone: users.phone, country: users.country, region: users.region,
    birthDate: users.birthDate, howHeard: users.howHeard, marketingOptIn: users.marketingOptIn, perfil: users.perfil,
    crmStage: users.crmStage, crmTags: users.crmTags, lastLoginAt: users.lastLoginAt, createdAt: users.createdAt,
  }).from(users).where(eq(users.id, id))
  if (!u) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const misPosadas = await db.select({
    id: posadas.id, slug: posadas.slug, nombre: posadas.nombre, destino: posadas.destino, status: posadas.status, reviewNotes: posadas.reviewNotes,
    alojamiento: posadas.alojamiento, precio: posadas.precio, habitaciones: posadas.habitaciones, capacidad: posadas.capacidad, isDemo: posadas.isDemo,
    createdAt: posadas.createdAt, updatedAt: posadas.updatedAt,
  }).from(posadas).where(eq(posadas.hostId, id)).orderBy(desc(posadas.createdAt))
  const posadaIds = misPosadas.map(p => p.id)

  const bk = await db.select({
    id: bookings.id, code: bookings.bookingCode, posadaId: bookings.posadaId, guestId: bookings.guestId, checkIn: bookings.checkIn, checkOut: bookings.checkOut,
    nights: bookings.nights, total: bookings.totalPrice, status: bookings.status, paymentStatus: bookings.paymentStatus, payoutStatus: bookings.payoutStatus,
    guestCount: bookings.guestCount, createdAt: bookings.createdAt,
  }).from(bookings).where(posadaIds.length ? or(eq(bookings.guestId, id), inArray(bookings.posadaId, posadaIds)) : eq(bookings.guestId, id)).orderBy(desc(bookings.createdAt))

  const relPosadaIds = [...new Set(bk.map(b => b.posadaId))]
  const relUserIds = [...new Set(bk.map(b => b.guestId))]
  const [pNames, gNames] = await Promise.all([
    relPosadaIds.length ? db.select({ id: posadas.id, nombre: posadas.nombre, slug: posadas.slug }).from(posadas).where(inArray(posadas.id, relPosadaIds)) : [],
    relUserIds.length ? db.select({ id: users.id, name: users.name }).from(users).where(inArray(users.id, relUserIds)) : [],
  ])
  const pMap = new Map(pNames.map(p => [p.id, p])), gMap = new Map(gNames.map(g => [g.id, g.name]))
  const withNames = bk.map(b => ({ ...b, posada: pMap.get(b.posadaId)?.nombre ?? '', posadaSlug: pMap.get(b.posadaId)?.slug ?? '', guest: gMap.get(b.guestId) ?? '', asGuest: b.guestId === id }))

  const bookingIds = bk.map(b => b.id)
  const pays = bookingIds.length ? await db.select({
    id: payments.id, bookingId: payments.bookingId, kind: payments.kind, method: payments.method, amountUsd: payments.amountUsd, amountBs: payments.amountBs,
    reference: payments.reference, status: payments.status, note: payments.note, createdAt: payments.createdAt,
  }).from(payments).where(inArray(payments.bookingId, bookingIds)).orderBy(desc(payments.createdAt)) : []
  const codeOf = new Map(bk.map(b => [b.id, b.code]))

  const convs = await db.select().from(conversations).where(or(eq(conversations.userId, id), eq(conversations.hostId, id))).orderBy(desc(conversations.lastMessageAt))
  const msgs = convs.length ? await db.select({ id: messages.id, conversationId: messages.conversationId, senderName: messages.senderName, senderRole: messages.senderRole, body: messages.body, createdAt: messages.createdAt })
    .from(messages).where(inArray(messages.conversationId, convs.map(c => c.id))).orderBy(asc(messages.createdAt)) : []

  const [revs, favs, notes] = await Promise.all([
    db.select({ id: reviews.id, posadaId: reviews.posadaId, rating: reviews.rating, texto: reviews.texto, createdAt: reviews.createdAt }).from(reviews).where(eq(reviews.authorId, id)).orderBy(desc(reviews.createdAt)),
    db.select({ posadaId: favorites.posadaId }).from(favorites).where(eq(favorites.userId, id)),
    db.select().from(crmNotes).where(eq(crmNotes.userId, id)).orderBy(desc(crmNotes.createdAt)),
  ])

  return NextResponse.json({
    user: u,
    posadas: misPosadas,
    bookings: withNames,
    payments: pays.map(p => ({ ...p, code: p.bookingId ? codeOf.get(p.bookingId) ?? '' : '' })),
    conversations: convs.map(c => ({ id: c.id, type: c.type, subject: c.subject, lastMessageAt: c.lastMessageAt, messages: msgs.filter(m => m.conversationId === c.id) })),
    reviews: revs, favorites: favs.length, notes,
  })
}

// Escribirle: { subject, body } → hilo en su bandeja de Mensajes + correo.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const me = await admin()
  if (!me) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  const id = parseId((await params).id)
  if (!id) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  const { subject, body } = await readJson(req)
  const s = typeof subject === 'string' ? subject.trim() : ''
  const b = typeof body === 'string' ? body.trim() : ''
  if (!s || !b) return NextResponse.json({ error: 'Escribe el asunto y el mensaje' }, { status: 400 })
  try {
    const out = await sendAdminMessage({ adminId: me.id, userId: id, subject: s, body: b })
    return NextResponse.json({ ok: true, ...out })
  } catch {
    return NextResponse.json({ error: 'No se pudo enviar' }, { status: 500 })
  }
}

// Cambiar el rol (lo usa la pestaña "Usuarios" del panel de admin) o quitar la foto: { quitarFoto: true }.
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth()
  if (!session?.user || (session.user as any).role !== 'admin') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }
  const { id } = await params
  const targetId = parseId(id)
  if (!targetId) return NextResponse.json({ error: 'Usuario no encontrado' }, { status: 404 })
  const { role, quitarFoto } = await readJson(req)
  // Quitar una foto de perfil inapropiada (o que muestre un teléfono).
  if (quitarFoto === true) {
    if (!(await ponerAvatar(targetId, null))) return NextResponse.json({ error: 'Usuario no encontrado' }, { status: 404 })
    return NextResponse.json({ ok: true })
  }
  if (!['traveler', 'host', 'admin'].includes(role)) {
    return NextResponse.json({ error: 'Rol inválido' }, { status: 400 })
  }
  if (targetId === parseInt((session.user as any).id) && role !== 'admin') {
    return NextResponse.json({ error: 'No puedes quitarte a ti mismo el rol de admin. Pídeselo a otro admin.' }, { status: 400 })
  }
  const db = getDb()
  const [updated] = await db.update(users).set({ role }).where(eq(users.id, targetId))
    .returning({ id: users.id, name: users.name, email: users.email, role: users.role })
  if (!updated) return NextResponse.json({ error: 'Usuario no encontrado' }, { status: 404 })
  return NextResponse.json(updated)
}

// Eliminar a un usuario (viajero o posadero). Nunca a un admin. Si tiene reservas activas o posadas
// publicadas, avisa; con { force: true } las posadas quedan suspendidas y la cuenta se anonimiza igual.
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const me = await admin()
  if (!me) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  const id = parseId((await params).id)
  if (!id) return NextResponse.json({ error: 'Usuario no encontrado' }, { status: 404 })
  if (id === me.id) return NextResponse.json({ error: 'No puedes eliminarte a ti mismo desde aquí.' }, { status: 400 })
  const db = getDb()
  const [u] = await db.select({ role: users.role, email: users.email }).from(users).where(eq(users.id, id))
  if (!u || u.email.startsWith('eliminado-')) return NextResponse.json({ error: 'Usuario no encontrado' }, { status: 404 })
  if (u.role === 'admin') return NextResponse.json({ error: 'No se puede eliminar a un admin. Quítale el rol de admin primero.' }, { status: 403 })
  const force = (await readJson(req).catch(() => null) as { force?: boolean } | null)?.force === true
  const b = await deletionBlockers(id)
  if (!force && (b.activeBookings > 0 || b.activePosadas.length > 0)) {
    return NextResponse.json({ error: 'Tiene reservas activas o posadas publicadas.', ...b, needForce: true }, { status: 409 })
  }
  await anonymizeUser(id, 'Cuenta eliminada por el equipo de RESER-VE.')
  return NextResponse.json({ ok: true })
}
