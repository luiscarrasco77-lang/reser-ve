import { NextRequest, NextResponse } from 'next/server'
import { and, eq } from 'drizzle-orm'
import { auth } from '@/auth'
import { getDb } from '@/lib/db'
import { bookings, calendarBlocks, payments, posadaRooms } from '@/lib/db/schema'
import { getOwnedPosada } from '@/lib/host-auth'
import { readJson } from '@/lib/http'
import { CHANNEL_KEYS } from '@/lib/channels'
import { isRangeAvailable } from '@/lib/availability'
import { getRooms, listReservations } from '@/lib/pms'
import { METHODS, round2 } from '@/lib/payments'
import { currentRate, toBs } from '@/lib/fx'
import { autoAssign } from '@/lib/canales'
import { inArray } from 'drizzle-orm'

// Al hacer check-out, las habitaciones quedan por limpiar.
async function markDirty(roomIds: number[]) {
  if (roomIds.length) await getDb().update(posadaRooms).set({ housekeeping: 'sucia' }).where(inArray(posadaRooms.id, roomIds))
}

const DATE = /^\d{4}-\d{2}-\d{2}$/
const SOURCES = CHANNEL_KEYS.filter(k => k !== 'reserve' && k !== 'google')
const STATUSES = ['confirmada', 'en_casa', 'salio', 'cancelada']
const str = (v: unknown, n: number) => (typeof v === 'string' ? v.trim().slice(0, n) : '') || null

type Posada = NonNullable<Awaited<ReturnType<typeof getOwnedPosada>>>

// Valida fechas, habitaciones y que no haya overbooking (por número y por habitación asignada).
async function checkRooms(p: Posada, start: string, end: string, roomIds: number[], count: number, exclude: { blockId?: number; bookingId?: number }) {
  const nights = (Date.parse(end) - Date.parse(start)) / 86_400_000
  if (!DATE.test(start) || !DATE.test(end) || !(nights >= 1 && nights <= 366)) return 'Revisa las fechas: la salida debe ser después de la llegada (máximo 366 noches)'
  const rooms = await getRooms(p)
  const valid = new Set(rooms.map(r => r.id))
  if (roomIds.some(id => !valid.has(id))) return 'Alguna habitación no existe'
  if (!(await isRangeAvailable(p, start, end, count, exclude.bookingId, exclude.blockId))) return 'No quedan habitaciones libres en esas fechas'
  if (roomIds.length) {
    const others = (await listReservations(p, start, end)).filter(r => r.key !== (exclude.blockId ? `m-${exclude.blockId}` : `b-${exclude.bookingId}`))
    const clash = others.find(r => r.roomIds.some(id => roomIds.includes(id)))
    if (clash) {
      const name = rooms.find(r => clash.roomIds.includes(r.id) && roomIds.includes(r.id))?.name
      return `${name ?? 'Esa habitación'} ya está ocupada esas noches (${clash.guestName}, ${clash.start} → ${clash.end})`
    }
  }
  return null
}

function readFields(body: any) {
  const roomIds = Array.isArray(body.roomIds) ? [...new Set(body.roomIds.map((x: unknown) => parseInt(String(x))).filter((x: number) => Number.isInteger(x) && x > 0))] as number[] : []
  const total = body.totalUsd === '' || body.totalUsd == null ? null : Number(body.totalUsd)
  return {
    start: String(body.start ?? ''), end: String(body.end ?? ''), roomIds,
    guestName: str(body.guestName, 80), guestPhone: str(body.guestPhone, 30), guestEmail: str(body.guestEmail, 120), guestDoc: str(body.guestDoc, 30),
    guests: body.guests ? Math.min(50, Math.max(1, parseInt(body.guests) || 1)) : null,
    totalUsd: total != null && Number.isFinite(total) && total >= 0 && total <= 1_000_000 ? round2(total) : null,
    source: SOURCES.includes(body.source) ? body.source : 'otro',
    note: str(body.note, 500),
  }
}

// Nueva reserva manual o cierre: { posada, kind: 'reserva'|'cierre', start, end, roomIds?, rooms?, guestName, ..., payment? }
export async function POST(req: NextRequest) {
  const body = await readJson(req)
  const p = await getOwnedPosada(body.posada)
  if (!p) return NextResponse.json({ error: 'No encontrada' }, { status: 404 })
  const f = readFields(body)
  const cierre = body.kind === 'cierre'
  if (!cierre && !f.guestName) return NextResponse.json({ error: 'Escribe el nombre del huésped' }, { status: 400 })
  const rooms = await getRooms(p)
  let roomIds = cierre && f.roomIds.length === 0 ? rooms.map(r => r.id) : f.roomIds
  const count = roomIds.length || Math.min(p.habitaciones, Math.max(1, parseInt(body.rooms) || 1))
  // Sin habitación elegida: se asigna sola la primera libre (así los canales por habitación quedan exactos).
  if (!cierre && roomIds.length === 0 && /^\d{4}-\d{2}-\d{2}$/.test(f.start) && /^\d{4}-\d{2}-\d{2}$/.test(f.end)) roomIds = await autoAssign(p, f.start, f.end, count)
  const err = await checkRooms(p, f.start, f.end, roomIds, count, {})
  if (err && !body.force) return NextResponse.json({ error: err, conflict: true }, { status: 409 })

  const db = getDb()
  const [row] = await db.insert(calendarBlocks).values({
    posadaId: p.id, startDate: f.start, endDate: f.end, rooms: count, roomIds,
    kind: cierre ? 'cierre' : 'reserva', source: cierre ? 'cerrado' : f.source, note: f.note,
    guestName: cierre ? null : f.guestName, guestPhone: f.guestPhone, guestEmail: f.guestEmail, guestDoc: f.guestDoc,
    guests: f.guests, totalUsd: cierre ? null : f.totalUsd, status: 'confirmada', updatedAt: new Date(),
  }).returning()

  // Anticipo o pago inicial que ya recibió el posadero.
  const pay = body.payment
  if (!cierre && pay && Number(pay.amountUsd) > 0 && METHODS.some(m => m.key === pay.method)) {
    const session = await auth()
    const info = METHODS.find(m => m.key === pay.method)!
    const rate = info.bs ? await currentRate() : null
    await db.insert(payments).values({
      posadaId: p.id, blockId: row.id, kind: 'directo', method: pay.method, amountUsd: round2(Number(pay.amountUsd)),
      amountBs: rate ? toBs(Number(pay.amountUsd), rate.usd) : null, rate: rate?.usd ?? null,
      reference: str(pay.reference, 80), status: 'confirmado', createdBy: session?.user ? parseInt((session.user as any).id) : null, confirmedAt: new Date(),
    })
  }
  return NextResponse.json({ ok: true, key: `m-${row.id}`, warning: err }, { status: 201 })
}

// Editar: { posada, key, ...campos } — manual: todo; RESER-VE: habitaciones y check-in/out.
export async function PATCH(req: NextRequest) {
  const body = await readJson(req)
  const p = await getOwnedPosada(body.posada)
  if (!p) return NextResponse.json({ error: 'No encontrada' }, { status: 404 })
  const [kind, idStr] = String(body.key ?? '').split('-')
  const id = parseInt(idStr)
  if (!Number.isInteger(id)) return NextResponse.json({ error: 'No encontrada' }, { status: 404 })
  const db = getDb()

  if (kind === 'b') {
    const [b] = await db.select().from(bookings).where(and(eq(bookings.id, id), eq(bookings.posadaId, p.id)))
    if (!b) return NextResponse.json({ error: 'No encontrada' }, { status: 404 })
    if (b.status !== 'confirmed' && b.status !== 'completed') return NextResponse.json({ error: 'Solo puedes gestionar reservas confirmadas' }, { status: 400 })
    const set: Partial<typeof bookings.$inferInsert> = { updatedAt: new Date() }
    if (Array.isArray(body.roomIds)) {
      const f = readFields({ ...body, start: b.checkIn, end: b.checkOut })
      const err = await checkRooms(p, b.checkIn, b.checkOut, f.roomIds, f.roomIds.length || 1, { bookingId: b.id })
      if (err && !body.force) return NextResponse.json({ error: err, conflict: true }, { status: 409 })
      set.roomIds = f.roomIds
    }
    if (body.status !== undefined) {
      if (!['confirmada', 'en_casa', 'salio'].includes(body.status)) return NextResponse.json({ error: 'Estado inválido' }, { status: 400 })
      set.stayStatus = body.status === 'confirmada' ? null : body.status
    }
    // Anticipo: el posadero marca si cobró el resto en la posada.
    if (body.balanceStatus !== undefined) {
      if (b.depositUsd == null || !['pendiente', 'pagado', 'no_pagado', 'no_show'].includes(body.balanceStatus)) return NextResponse.json({ error: 'Estado inválido' }, { status: 400 })
      set.balanceStatus = body.balanceStatus
    }
    await db.update(bookings).set(set).where(eq(bookings.id, b.id))
    if (set.stayStatus === 'salio') await markDirty((set.roomIds ?? b.roomIds) as number[])
    return NextResponse.json({ ok: true })
  }

  const [m] = await db.select().from(calendarBlocks).where(and(eq(calendarBlocks.id, id), eq(calendarBlocks.posadaId, p.id)))
  if (!m) return NextResponse.json({ error: 'No encontrada' }, { status: 404 })
  // Reservas importadas de un canal: solo se puede elegir la habitación (lo demás viene del canal).
  if (m.feedId != null) {
    if (!Array.isArray(body.roomIds)) return NextResponse.json({ error: 'Esta reserva viene de otro canal: cámbiala allí' }, { status: 400 })
    const f = readFields({ ...body, start: m.startDate, end: m.endDate })
    const err = await checkRooms(p, m.startDate, m.endDate, f.roomIds, f.roomIds.length || m.rooms, { blockId: m.id })
    if (err && !body.force) return NextResponse.json({ error: err, conflict: true }, { status: 409 })
    await db.update(calendarBlocks).set({ roomIds: f.roomIds, rooms: f.roomIds.length || m.rooms }).where(eq(calendarBlocks.id, m.id))
    return NextResponse.json({ ok: true })
  }
  const set: Partial<typeof calendarBlocks.$inferInsert> = { updatedAt: new Date() }
  if (body.status !== undefined) {
    if (!STATUSES.includes(body.status)) return NextResponse.json({ error: 'Estado inválido' }, { status: 400 })
    set.status = body.status
  }
  const editing = ['start', 'end', 'roomIds', 'guestName', 'guestPhone', 'guestEmail', 'guestDoc', 'guests', 'totalUsd', 'source', 'note'].some(k => body[k] !== undefined)
  if (editing) {
    const f = readFields({
      start: m.startDate, end: m.endDate, roomIds: m.roomIds, guestName: m.guestName, guestPhone: m.guestPhone, guestEmail: m.guestEmail, guestDoc: m.guestDoc,
      guests: m.guests, totalUsd: m.totalUsd, source: m.source, note: m.note, ...body,
    })
    if (m.kind !== 'cierre' && !f.guestName) return NextResponse.json({ error: 'Escribe el nombre del huésped' }, { status: 400 })
    const count = f.roomIds.length || m.rooms
    if (set.status !== 'cancelada' && m.status !== 'cancelada') {
      const err = await checkRooms(p, f.start, f.end, f.roomIds, count, { blockId: m.id })
      if (err && !body.force) return NextResponse.json({ error: err, conflict: true }, { status: 409 })
    }
    Object.assign(set, {
      startDate: f.start, endDate: f.end, roomIds: f.roomIds, rooms: count, guestName: m.kind === 'cierre' ? null : f.guestName,
      guestPhone: f.guestPhone, guestEmail: f.guestEmail, guestDoc: f.guestDoc, guests: f.guests, totalUsd: m.kind === 'cierre' ? null : f.totalUsd,
      source: m.kind === 'cierre' ? 'cerrado' : f.source, note: f.note,
    })
  }
  await db.update(calendarBlocks).set(set).where(eq(calendarBlocks.id, m.id))
  if (set.status === 'salio') await markDirty(((set.roomIds ?? m.roomIds) as number[]) ?? [])
  return NextResponse.json({ ok: true })
}
