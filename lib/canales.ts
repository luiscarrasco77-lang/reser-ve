import { randomBytes } from 'node:crypto'
import { eq } from 'drizzle-orm'
import { getDb } from './db'
import { calendarFeeds, posadaRooms, posadas } from './db/schema'
import { addDays } from './availability'
import { getRooms, listReservations, type Reservation, type Room } from './pms'
import { ENTERA, offerKey, parsePorOcupacion, roomTipo, type RoomOffer } from './room-types'

// ─── Canales (gestor de canales por iCal) ──────────────────────────────────────
// Cada "conexión" une un anuncio de Booking/Airbnb/Expedia/Google con una o varias
// habitaciones de la posada, en los dos sentidos:
//  · Importa: lo reservado en el canal ocupa esas habitaciones en RESER-VE.
//  · Exporta: un enlace propio de la conexión marca ocupado en el canal cuando alguna de
//    esas habitaciones está ocupada por cualquier otra vía (sin devolverle al canal lo suyo).

type P = { id: number; habitaciones: number; capacidad: number }

export const newToken = () => randomBytes(18).toString('hex') // 36 hex

const todayVE = () => new Date(Date.now() - 4 * 3600_000).toISOString().slice(0, 10)

function eachNight(start: string, end: string, from: string, to: string, fn: (d: string) => void) {
  for (let d = start < from ? from : start; d < end && d < to; d = addDays(d, 1)) fn(d)
}

// Habitaciones libres todas las noches de [start, end), en el orden del plano.
export async function freeRooms(p: P, start: string, end: string, excludeKey?: string, list?: Reservation[], rooms?: Room[]) {
  rooms = rooms ?? await getRooms(p)
  const res = (list ?? await listReservations(p, start, end)).filter(r => r.key !== excludeKey && r.start < end && r.end > start && r.status !== 'cancelada')
  const busy = new Set(res.flatMap(r => r.roomIds))
  return rooms.filter(r => !busy.has(r.id))
}

// Habitaciones agrupadas por tipo (tipo + capacidad + precio), con cuántas quedan libres en
// [start, end). Sin fechas, "libres" = todas. `freeIds` solo para uso interno (no exponer).
export async function roomOffers(p: P & { precio: number; enteraPrecio?: number | null }, start?: string, end?: string) {
  const rooms = await getRooms(p)
  const usable = rooms.filter(r => r.housekeeping !== 'fuera_servicio')
  const free = start && end ? new Set((await freeRooms(p, start, end, undefined, undefined, usable)).map(r => r.id)) : new Set(usable.map(r => r.id))
  const map = new Map<string, RoomOffer & { freeIds: number[] }>()
  for (const r of rooms) {
    const t = roomTipo(r.tipo)
    const precio = r.precio ?? p.precio
    const porOcupacion = parsePorOcupacion(r.porOcupacion, r.capacity, precio)
    const key = offerKey(t.key, r.capacity, precio, porOcupacion)
    const o = map.get(key) ?? { key, tipo: t.key, label: t.label, camas: t.camas, capacity: r.capacity, precio, porOcupacion, total: 0, libres: 0, freeIds: [] }
    o.total++
    if (free.has(r.id)) { o.libres++; o.freeIds.push(r.id) }
    map.set(key, o)
  }
  const list = [...map.values()].sort((a, b) => a.precio - b.precio || a.capacity - b.capacity)
  // Posada entera: solo si el posadero la ofrece; disponible si todas las habitaciones están libres.
  if (p.enteraPrecio && p.enteraPrecio > 0 && usable.length > 0) {
    const allFree = usable.every(r => free.has(r.id))
    list.push({ key: ENTERA, tipo: ENTERA, label: 'Posada entera', camas: '', capacity: p.capacidad, precio: p.enteraPrecio, total: 1, libres: allFree ? 1 : 0, freeIds: allFree ? usable.map(r => r.id) : [] })
  }
  return list
}

// Asigna automáticamente habitaciones libres (las primeras del plano que quepan).
export async function autoAssign(p: P, start: string, end: string, count: number, excludeKey?: string): Promise<number[]> {
  const free = await freeRooms(p, start, end, excludeKey)
  return free.length >= count ? free.slice(0, count).map(r => r.id) : []
}

// Noches ocupadas (para exportar) de un conjunto de habitaciones, o de toda la posada si no hay.
// Una noche cuenta como ocupada si alguna habitación del conjunto lo está, o si la posada está llena
// (cubre reservas aún sin habitación asignada). `excludeFeedId` evita el "eco" hacia el mismo canal.
export async function busyNights(p: P, roomIds: number[], excludeFeedId?: number) {
  const from = addDays(todayVE(), -30)
  const to = addDays(todayVE(), 730)
  const list = (await listReservations(p, from, to)).filter(r => r.feedId == null || r.feedId !== excludeFeedId)
  // Por noche: habitaciones asignadas (sin contar dos veces la misma) + las que piden las reservas sin asignar.
  const assigned = new Map<string, Set<number>>()
  const loose = new Map<string, number>()
  const roomBusy = new Set<string>()
  const set = new Set(roomIds)
  for (const r of list) {
    eachNight(r.start, r.end, from, to, d => {
      if (r.roomIds.length) { const s = assigned.get(d) ?? new Set<number>(); r.roomIds.forEach(id => s.add(id)); assigned.set(d, s) }
      else loose.set(d, (loose.get(d) ?? 0) + r.rooms)
      if (set.size && r.roomIds.some(id => set.has(id))) roomBusy.add(d)
    })
  }
  const nights = new Set<string>(roomBusy)
  for (const d of new Set([...assigned.keys(), ...loose.keys()])) {
    if ((assigned.get(d)?.size ?? 0) + (loose.get(d) ?? 0) >= p.habitaciones) nights.add(d)
  }
  return [...nights].sort()
}

function toRanges(nights: string[]) {
  const out: { start: string; end: string }[] = []
  for (const d of nights) {
    const last = out[out.length - 1]
    if (last && last.end === d) last.end = addDays(d, 1)
    else out.push({ start: d, end: addDays(d, 1) })
  }
  return out
}

export function icalText(name: string, uidBase: string, ranges: { start: string; end: string }[]) {
  const fmt = (d: string) => d.replace(/-/g, '')
  const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z'
  const esc = (s: string) => s.replace(/[\\;,]/g, m => '\\' + m).replace(/\n/g, ' ')
  const ev = ranges.map(r => [
    'BEGIN:VEVENT', `UID:${uidBase}-${r.start}@reser-ve.com`, `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${fmt(r.start)}`, `DTEND;VALUE=DATE:${fmt(r.end)}`, 'SUMMARY:Ocupado (RESER-VE)', 'END:VEVENT',
  ].join('\r\n'))
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//RESER-VE//Canales//ES', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    `X-WR-CALNAME:${esc(name)}`, ...ev, 'END:VCALENDAR'].join('\r\n') + '\r\n'
}

// Resuelve un token de exportación: conexión, habitación o posada completa.
export async function icalForToken(token: string): Promise<string | null> {
  const db = getDb()
  const [feed] = await db.select().from(calendarFeeds).where(eq(calendarFeeds.exportToken, token))
  if (feed) {
    const [p] = await db.select().from(posadas).where(eq(posadas.id, feed.posadaId))
    if (!p) return null
    const roomIds = (feed.roomIds as number[]) ?? []
    return icalText(`${p.nombre} · ${feed.name}`, `c${feed.id}`, toRanges(await busyNights(p, roomIds, feed.id)))
  }
  const [room] = await db.select().from(posadaRooms).where(eq(posadaRooms.icalToken, token))
  if (room) {
    const [p] = await db.select().from(posadas).where(eq(posadas.id, room.posadaId))
    if (!p) return null
    return icalText(`${p.nombre} · ${room.name}`, `h${room.id}`, toRanges(await busyNights(p, [room.id])))
  }
  const [p] = await db.select().from(posadas).where(eq(posadas.icalToken, token))
  if (p) return icalText(`${p.nombre} · RESER-VE`, `p${p.id}`, toRanges(await busyNights(p, [])))
  return null
}

// Token de exportación de cada habitación (se crea la primera vez).
export async function ensureRoomTokens(rooms: { id: number }[]) {
  const db = getDb()
  const rows = await db.select({ id: posadaRooms.id, icalToken: posadaRooms.icalToken }).from(posadaRooms)
  const map = new Map(rows.map(r => [r.id, r.icalToken]))
  const out = new Map<number, string>()
  for (const r of rooms) {
    let t = map.get(r.id)
    if (!t) { t = newToken(); await db.update(posadaRooms).set({ icalToken: t }).where(eq(posadaRooms.id, r.id)) }
    out.set(r.id, t)
  }
  return out
}

// Reservas importadas que chocan con otra reserva en la misma habitación (o que desbordan la posada).
export async function feedConflicts(p: P, feedId: number) {
  const list = await listReservations(p, addDays(todayVE(), -1), addDays(todayVE(), 730))
  const mine = list.filter(r => r.feedId === feedId)
  const others = list.filter(r => r.feedId !== feedId && r.kind !== 'cierre')
  const out: { res: Reservation; with: Reservation }[] = []
  for (const m of mine) {
    const clash = others.find(o => o.start < m.end && o.end > m.start && (m.roomIds.length ? o.roomIds.some(id => m.roomIds.includes(id)) : false))
    if (clash) out.push({ res: m, with: clash })
  }
  return out
}
