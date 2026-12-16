import { and, asc, eq, gt, inArray, lt, ne } from 'drizzle-orm'
import { getDb } from './db'
import { bookings, calendarBlocks, payments, posadaRooms, posadas, users } from './db/schema'
import { roomsForGuests } from './availability'
import { round2 } from './payments'

// ─── Recepción (PMS) ──────────────────────────────────────────────────────────
// Une en una sola lista las reservas de RESER-VE, las que el posadero anota a mano
// (WhatsApp, teléfono, Booking…), las importadas por iCal y los cierres.

export type ResStatus = 'solicitud' | 'confirmada' | 'en_casa' | 'salio' | 'cancelada'
export type Reservation = {
  key: string // b-<id> (RESER-VE) | m-<id> (manual, iCal o cierre)
  kind: 'reserve' | 'manual' | 'ical' | 'cierre'
  id: number
  code: string | null
  start: string; end: string; nights: number
  rooms: number; roomIds: number[]
  guestName: string; guestPhone: string | null; guestEmail: string | null; guestDoc: string | null; guests: number | null
  source: string
  status: ResStatus
  totalUsd: number | null // lo que paga el huésped
  incomeUsd: number | null // lo que recibe la posada
  paidUsd: number // cobrado (manual: anotado por el posadero; RESER-VE: si está pagada)
  balanceUsd: number
  paymentStatus: string
  notes: string | null
  createdAt: string
  feedId: number | null // iCal: conexión de la que vino
  depositUsd: number | null // RESER-VE con anticipo: lo que se pagó online
  balanceStatus: string // anticipo: no_aplica | pendiente | pagado | no_pagado | no_show
}

export type Room = { id: number; name: string; capacity: number; sort: number; housekeeping: string; tipo: string | null; precio: number | null; porOcupacion?: Record<string, number> | null }

const nightsBetween = (a: string, b: string) => Math.max(0, Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000))

// Habitaciones de la posada; si aún no tiene, se crean según su número de habitaciones.
export async function getRooms(p: { id: number; habitaciones: number; capacidad: number; alojamiento?: string; precio?: number }): Promise<Room[]> {
  const db = getDb()
  let rows = await db.select().from(posadaRooms).where(eq(posadaRooms.posadaId, p.id)).orderBy(asc(posadaRooms.sort), asc(posadaRooms.id))
  if (rows.length === 0 && p.alojamiento === 'casa') {
    // Casa completa: una sola unidad para todas las personas.
    rows = await db.insert(posadaRooms).values({ posadaId: p.id, name: 'Casa completa', capacity: Math.max(1, p.capacidad), sort: 0, tipo: 'casa', precio: p.precio ?? null }).returning()
  } else if (rows.length === 0 && p.habitaciones > 0) {
    const per = Math.max(1, Math.ceil(p.capacidad / Math.max(1, p.habitaciones)))
    rows = await db.insert(posadaRooms).values(Array.from({ length: Math.min(p.habitaciones, 200) }, (_, i) => ({
      posadaId: p.id, name: `Habitación ${i + 1}`, capacity: per, sort: i,
    }))).returning()
  }
  return rows.map(r => ({ id: r.id, name: r.name, capacity: r.capacity, sort: r.sort, housekeeping: r.housekeeping, tipo: r.tipo, precio: r.precio, porOcupacion: r.porOcupacion ?? null }))
}

function stayStatus(start: string, end: string, today: string, explicit?: string | null): ResStatus {
  if (explicit === 'en_casa') return 'en_casa'
  if (explicit === 'salio') return 'salio'
  if (end <= today) return 'salio'
  return 'confirmada'
}

// Reservas de la posada que se cruzan con [from, to) (o todas si no hay rango).
export async function listReservations(p: { id: number; habitaciones: number; capacidad: number }, from?: string, to?: string, opts: { includeCancelled?: boolean } = {}): Promise<Reservation[]> {
  const db = getDb()
  const today = new Date(Date.now() - 4 * 3600_000).toISOString().slice(0, 10)
  const bConds = [eq(bookings.posadaId, p.id)]
  const mConds = [eq(calendarBlocks.posadaId, p.id)]
  if (from && to) {
    bConds.push(lt(bookings.checkIn, to), gt(bookings.checkOut, from))
    mConds.push(lt(calendarBlocks.startDate, to), gt(calendarBlocks.endDate, from))
  }
  if (!opts.includeCancelled) {
    bConds.push(ne(bookings.status, 'cancelled'))
    mConds.push(ne(calendarBlocks.status, 'cancelada'))
  }
  const [bk, bl] = await Promise.all([
    db.select().from(bookings).where(and(...bConds)),
    db.select().from(calendarBlocks).where(and(...mConds)),
  ])
  const guestIds = [...new Set(bk.map(b => b.guestId))]
  const gs = guestIds.length ? await db.select({ id: users.id, name: users.name }).from(users).where(inArray(users.id, guestIds)) : []
  const gMap = new Map(gs.map(g => [g.id, g.name]))
  const pays = bl.length ? await db.select({ blockId: payments.blockId, amountUsd: payments.amountUsd, status: payments.status }).from(payments)
    .where(and(inArray(payments.blockId, bl.map(b => b.id)), eq(payments.kind, 'directo'))) : []
  const paidMap = new Map<number, number>()
  for (const x of pays) if (x.blockId && x.status === 'confirmado') paidMap.set(x.blockId, (paidMap.get(x.blockId) ?? 0) + x.amountUsd)

  const out: Reservation[] = []
  for (const b of bk) {
    const status: ResStatus = b.status === 'pending' ? 'solicitud' : b.status === 'cancelled' ? 'cancelada' : stayStatus(b.checkIn, b.checkOut, today, b.stayStatus)
    // Lo que recibe la posada: total − comisión. Con anticipo, RESER-VE liquida (anticipo − comisión)
    // y el resto lo cobra el posadero en la posada.
    const income = round2(b.totalPrice * (1 - b.commissionRate))
    const onlineNet = b.payoutUsd ?? round2((b.depositUsd ?? b.totalPrice) - b.totalPrice * b.commissionRate)
    const paid = round2((b.paymentStatus === 'pagado' ? onlineNet : 0) + (b.depositUsd != null && b.balanceStatus === 'pagado' ? b.totalPrice - b.depositUsd : 0))
    out.push({
      key: `b-${b.id}`, kind: 'reserve', id: b.id, code: b.bookingCode, start: b.checkIn, end: b.checkOut, nights: b.nights,
      rooms: ((b.roomIds as number[]) ?? []).length || roomsForGuests(p, b.guestCount), roomIds: (b.roomIds as number[]) ?? [],
      guestName: gMap.get(b.guestId) ?? 'Huésped', guestPhone: null, guestEmail: null, guestDoc: null, guests: b.guestCount,
      source: 'reserve', status, totalUsd: b.totalPrice, incomeUsd: income, paidUsd: paid, balanceUsd: round2(income - paid),
      paymentStatus: b.paymentStatus, notes: b.notes, createdAt: b.createdAt.toISOString(),
      feedId: null, depositUsd: b.depositUsd ?? null, balanceStatus: b.balanceStatus,
    })
  }
  for (const m of bl) {
    const kind = m.feedId != null || m.kind === 'ical' ? 'ical' : m.source === 'cerrado' || m.kind === 'cierre' ? 'cierre' : 'manual'
    const total = m.totalUsd ?? null
    const paid = round2(paidMap.get(m.id) ?? 0)
    out.push({
      key: `m-${m.id}`, kind, id: m.id, code: null, start: m.startDate, end: m.endDate, nights: nightsBetween(m.startDate, m.endDate),
      rooms: ((m.roomIds as number[]) ?? []).length || m.rooms, roomIds: (m.roomIds as number[]) ?? [],
      guestName: m.guestName ?? (kind === 'cierre' ? (m.note ? `Bloqueada · ${m.note}` : 'Bloqueada') : kind === 'ical' ? (m.note || 'Reserva importada') : (m.note || 'Sin nombre')),
      guestPhone: m.guestPhone, guestEmail: m.guestEmail, guestDoc: m.guestDoc, guests: m.guests,
      source: m.source, status: m.status === 'cancelada' ? 'cancelada' : kind === 'manual' ? stayStatus(m.startDate, m.endDate, today, m.status) : 'confirmada',
      totalUsd: total, incomeUsd: total, paidUsd: paid, balanceUsd: total != null ? round2(Math.max(0, total - paid)) : 0,
      paymentStatus: total == null ? 'no_aplica' : paid >= total - 0.01 ? 'pagado' : paid > 0 ? 'parcial' : 'sin_pagar',
      notes: m.note, createdAt: m.createdAt.toISOString(),
      feedId: m.feedId ?? null, depositUsd: null, balanceStatus: 'no_aplica',
    })
  }
  return out.sort((a, b) => a.start.localeCompare(b.start) || a.key.localeCompare(b.key))
}

// Posadas que puede gestionar el usuario (admin: todas, primero las reales).
export async function managedPosadas(userId: number, role: string) {
  const db = getDb()
  const cols = { id: posadas.id, slug: posadas.slug, nombre: posadas.nombre, status: posadas.status, isDemo: posadas.isDemo, destino: posadas.destino }
  return role === 'admin'
    ? (await db.select(cols).from(posadas)).sort((a, b) => Number(a.isDemo) - Number(b.isDemo) || a.nombre.localeCompare(b.nombre))
    : await db.select(cols).from(posadas).where(eq(posadas.hostId, userId))
}
