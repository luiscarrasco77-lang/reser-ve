import { NextRequest, NextResponse } from 'next/server'
import { and, eq, gte, inArray, lt } from 'drizzle-orm'
import { getDb } from '@/lib/db'
import { payments } from '@/lib/db/schema'
import { getOwnedPosada } from '@/lib/host-auth'
import { addDays } from '@/lib/availability'
import { getRooms, listReservations } from '@/lib/pms'
import { round2 } from '@/lib/payments'

// Informe mensual: ocupación, noches vendidas, ingresos, tarifa promedio, canales, habitaciones y cobros.
// GET ?posada=<slug>&month=YYYY-MM
export async function GET(req: NextRequest) {
  const p = await getOwnedPosada(req.nextUrl.searchParams.get('posada'))
  if (!p) return NextResponse.json({ error: 'No encontrada' }, { status: 404 })
  const mq = req.nextUrl.searchParams.get('month') ?? ''
  const month = /^\d{4}-\d{2}$/.test(mq) ? mq : new Date().toISOString().slice(0, 7)
  const from = `${month}-01`
  const to = addDays(from, 32).slice(0, 7) + '-01'
  const days = Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000)
  const rooms = await getRooms(p)
  const list = await listReservations(p, from, to)

  const overlap = (s: string, e: string) => Math.max(0, Math.round((Date.parse(e < to ? e : to) - Date.parse(s > from ? s : from)) / 86_400_000))
  let sold = 0, closed = 0, revenue = 0, stays = 0, guests = 0
  const byChannel: Record<string, { nights: number; revenue: number; stays: number }> = {}
  const byRoom: Record<number, number> = {}
  for (const r of list) {
    const n = overlap(r.start, r.end)
    if (n <= 0) continue
    if (r.kind === 'cierre') { closed += n * r.rooms; continue }
    if (r.status === 'solicitud') continue
    const roomNights = n * r.rooms
    const inc = r.incomeUsd != null && r.nights > 0 ? (r.incomeUsd * n) / r.nights : 0
    sold += roomNights; revenue += inc
    if (r.start >= from) { stays++; guests += r.guests ?? 0 }
    const ch = (byChannel[r.source] ??= { nights: 0, revenue: 0, stays: 0 })
    ch.nights += roomNights; ch.revenue += inc; if (r.start >= from) ch.stays++
    for (const id of r.roomIds) byRoom[id] = (byRoom[id] ?? 0) + n
  }
  const available = Math.max(0, rooms.length * days - closed)

  // Dinero recibido en el mes: cobros anotados por el posadero y pagos de RESER-VE.
  const recv = await getDb().select({ kind: payments.kind, method: payments.method, amountUsd: payments.amountUsd }).from(payments)
    .where(and(eq(payments.posadaId, p.id), inArray(payments.kind, ['directo', 'liquidacion']), eq(payments.status, 'confirmado'), gte(payments.createdAt, new Date(from + 'T04:00:00Z')), lt(payments.createdAt, new Date(to + 'T04:00:00Z'))))
  const byMethod: Record<string, number> = {}
  for (const x of recv) { const k = x.kind === 'liquidacion' ? 'reserve' : x.method; byMethod[k] = round2((byMethod[k] ?? 0) + x.amountUsd) }

  return NextResponse.json({
    month, days, rooms: rooms.length,
    available, sold, closed,
    occupancy: available ? Math.round((sold / available) * 1000) / 10 : 0,
    revenue: round2(revenue), adr: sold ? round2(revenue / sold) : 0, revpar: available ? round2(revenue / available) : 0,
    stays, guests,
    byChannel: Object.entries(byChannel).map(([k, v]) => ({ source: k, nights: v.nights, stays: v.stays, revenue: round2(v.revenue) })).sort((a, b) => b.nights - a.nights),
    byRoom: rooms.map(r => ({ id: r.id, name: r.name, nights: byRoom[r.id] ?? 0, occupancy: days ? Math.round(((byRoom[r.id] ?? 0) / days) * 1000) / 10 : 0 })),
    received: round2(recv.reduce((s, x) => s + x.amountUsd, 0)),
    byMethod: Object.entries(byMethod).map(([k, v]) => ({ method: k, amountUsd: v })),
    unassigned: list.filter(r => r.kind !== 'cierre' && r.status !== 'solicitud' && r.roomIds.length === 0).length,
  })
}
