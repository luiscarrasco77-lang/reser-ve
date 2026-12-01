import { NextRequest, NextResponse } from 'next/server'
import { and, eq } from 'drizzle-orm'
import { auth } from '@/auth'
import { getDb } from '@/lib/db'
import { calendarBlocks, calendarFeeds, posadas } from '@/lib/db/schema'
import { getOwnedPosada } from '@/lib/host-auth'
import { parseId, readJson, rateLimit } from '@/lib/http'
import { isSafeFeedUrl, syncFeed, syncStaleFeeds } from '@/lib/availability'
import { FEED_CHANNELS, channel } from '@/lib/channels'
import { ensureRoomTokens, feedConflicts, newToken } from '@/lib/canales'
import { getRooms, managedPosadas } from '@/lib/pms'
import { SITE_URL } from '@/lib/constants'

const ical = (t: string) => `${SITE_URL}/api/ical/${t}.ics`

// Gestor de canales: conexiones (canal ↔ habitaciones), enlaces de exportación y choques.
// GET ?posada=<slug>
export async function GET(req: NextRequest) {
  const session = await auth()
  if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const mine = await managedPosadas(parseInt((session.user as any).id), (session.user as any).role)
  if (!mine.length) return NextResponse.json({ posadas: [], posada: null })
  const p = await getOwnedPosada(req.nextUrl.searchParams.get('posada') || mine[0].slug)
  if (!p) return NextResponse.json({ error: 'No encontrada' }, { status: 404 })
  const db = getDb()
  await syncStaleFeeds(p.id).catch(() => {})

  const rooms = await getRooms(p)
  const tokens = await ensureRoomTokens(rooms)
  let feeds = await db.select().from(calendarFeeds).where(eq(calendarFeeds.posadaId, p.id))
  // Toda conexión tiene su enlace de exportación.
  for (const f of feeds.filter(f => !f.exportToken)) {
    const t = newToken()
    await db.update(calendarFeeds).set({ exportToken: t }).where(eq(calendarFeeds.id, f.id))
    f.exportToken = t
  }
  let posadaToken = p.icalToken
  if (!posadaToken) { posadaToken = newToken(); await db.update(posadas).set({ icalToken: posadaToken }).where(eq(posadas.id, p.id)) }

  const conflicts = (await Promise.all(feeds.map(async f => (await feedConflicts(p, f.id)).map(c => ({
    feedId: f.id, feed: f.name, start: c.res.start, end: c.res.end, guest: c.res.guestName,
    withGuest: c.with.guestName, withStart: c.with.start, withEnd: c.with.end, withKey: c.with.key,
    room: rooms.filter(r => c.res.roomIds.includes(r.id) && c.with.roomIds.includes(r.id)).map(r => r.name).join(', '),
  }))))).flat()
  feeds = feeds.sort((a, b) => a.id - b.id)

  return NextResponse.json({
    posadas: mine.map(x => ({ slug: x.slug, nombre: x.nombre, isDemo: x.isDemo, status: x.status, destino: x.destino })),
    posada: { slug: p.slug, nombre: p.nombre },
    rooms: rooms.map(r => ({ id: r.id, name: r.name, exportUrl: ical(tokens.get(r.id)!) })),
    posadaExportUrl: ical(posadaToken),
    feeds: feeds.map(f => ({
      id: f.id, name: f.name, source: f.source, url: f.url, roomIds: (f.roomIds as number[]) ?? [], rooms: f.rooms,
      exportUrl: ical(f.exportToken!), lastSyncAt: f.lastSyncAt, lastStatus: f.lastStatus, conflicts: f.conflicts,
    })),
    conflicts,
  })
}

function readRooms(v: unknown, valid: Set<number>) {
  return Array.isArray(v) ? [...new Set(v.map(x => parseInt(String(x))).filter(x => valid.has(x)))] : []
}

// Crear conexión: { posada, source, name?, url?, roomIds[] } — o sincronizar todo: { posada, action:'sync' }
export async function POST(req: NextRequest) {
  const limited = rateLimit(req, 'canales', 60, 60 * 60_000)
  if (limited) return limited
  const body = await readJson(req)
  const p = await getOwnedPosada(body.posada)
  if (!p) return NextResponse.json({ error: 'No encontrada' }, { status: 404 })
  const db = getDb()
  if (body.action === 'sync') {
    const feeds = await db.select({ id: calendarFeeds.id }).from(calendarFeeds).where(eq(calendarFeeds.posadaId, p.id))
    const results = await Promise.all(feeds.map(f => syncFeed(f.id)))
    return NextResponse.json({ ok: true, results })
  }
  const rooms = await getRooms(p)
  const roomIds = readRooms(body.roomIds, new Set(rooms.map(r => r.id)))
  if (!roomIds.length) return NextResponse.json({ error: 'Elige qué habitación (o habitaciones) vende este anuncio' }, { status: 400 })
  const url = String(body.url ?? '').trim()
  if (url && !isSafeFeedUrl(url)) return NextResponse.json({ error: 'Pega el enlace iCal completo (empieza por https://)' }, { status: 400 })
  const existing = await db.select({ id: calendarFeeds.id }).from(calendarFeeds).where(eq(calendarFeeds.posadaId, p.id))
  if (existing.length >= 60) return NextResponse.json({ error: 'Máximo 60 conexiones por posada' }, { status: 400 })
  const source = FEED_CHANNELS.includes(body.source) ? body.source : 'otro'
  const roomNames = rooms.filter(r => roomIds.includes(r.id)).map(r => r.name).join(', ')
  const name = String(body.name ?? '').trim().slice(0, 60) || `${channel(source).label} · ${roomNames}`.slice(0, 60)
  const [feed] = await db.insert(calendarFeeds).values({
    posadaId: p.id, name, source, url: url || null, rooms: roomIds.length, roomIds, exportToken: newToken(),
  }).returning()
  const result = await syncFeed(feed.id)
  if (!result.ok) {
    await db.delete(calendarFeeds).where(eq(calendarFeeds.id, feed.id))
    return NextResponse.json({ error: `No pudimos leer ese calendario: ${result.error}` }, { status: 400 })
  }
  return NextResponse.json({ ok: true, id: feed.id, count: result.count, exportUrl: ical(feed.exportToken!) }, { status: 201 })
}

// Editar conexión: { posada, id, name?, url?, roomIds? }
export async function PATCH(req: NextRequest) {
  const body = await readJson(req)
  const p = await getOwnedPosada(body.posada)
  const id = parseId(body.id)
  if (!p || !id) return NextResponse.json({ error: 'No encontrado' }, { status: 404 })
  const db = getDb()
  const [feed] = await db.select().from(calendarFeeds).where(and(eq(calendarFeeds.id, id), eq(calendarFeeds.posadaId, p.id)))
  if (!feed) return NextResponse.json({ error: 'No encontrado' }, { status: 404 })
  const set: Partial<typeof calendarFeeds.$inferInsert> = {}
  if (body.roomIds !== undefined) {
    const rooms = await getRooms(p)
    const roomIds = readRooms(body.roomIds, new Set(rooms.map(r => r.id)))
    if (!roomIds.length) return NextResponse.json({ error: 'Elige al menos una habitación' }, { status: 400 })
    set.roomIds = roomIds; set.rooms = roomIds.length
  }
  if (body.url !== undefined) {
    const url = String(body.url ?? '').trim()
    if (url && !isSafeFeedUrl(url)) return NextResponse.json({ error: 'Pega el enlace iCal completo (empieza por https://)' }, { status: 400 })
    set.url = url || null
  }
  if (typeof body.name === 'string' && body.name.trim()) set.name = body.name.trim().slice(0, 60)
  if (Object.keys(set).length) await db.update(calendarFeeds).set(set).where(eq(calendarFeeds.id, id))
  if (set.roomIds && !set.url && feed.url == null) {
    // Solo exportación: las reservas viejas no existen; nada que mover.
  } else if (set.roomIds) {
    await db.update(calendarBlocks).set({ roomIds: set.roomIds, rooms: set.rooms! }).where(eq(calendarBlocks.feedId, id))
  }
  const result = await syncFeed(id)
  if (!result.ok) return NextResponse.json({ error: `Guardado, pero no pudimos leer el calendario: ${result.error}` }, { status: 400 })
  return NextResponse.json({ ok: true, count: result.count })
}

// Desconectar: ?id=&posada=
export async function DELETE(req: NextRequest) {
  const p = await getOwnedPosada(req.nextUrl.searchParams.get('posada'))
  const id = parseId(req.nextUrl.searchParams.get('id'))
  if (!p || !id) return NextResponse.json({ error: 'No encontrado' }, { status: 404 })
  const db = getDb()
  const [feed] = await db.select().from(calendarFeeds).where(and(eq(calendarFeeds.id, id), eq(calendarFeeds.posadaId, p.id)))
  if (!feed) return NextResponse.json({ error: 'No encontrado' }, { status: 404 })
  await db.delete(calendarBlocks).where(eq(calendarBlocks.feedId, feed.id))
  await db.delete(calendarFeeds).where(eq(calendarFeeds.id, feed.id))
  return NextResponse.json({ ok: true })
}
