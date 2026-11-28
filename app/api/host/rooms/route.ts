import { NextRequest, NextResponse } from 'next/server'
import { and, eq, inArray, notInArray } from 'drizzle-orm'
import { getDb } from '@/lib/db'
import { posadaRooms, posadas } from '@/lib/db/schema'
import { getOwnedPosada } from '@/lib/host-auth'
import { readJson } from '@/lib/http'

// Guarda las habitaciones de una posada: { posada, rooms: [{ id?, name, capacity }] }.
// El número de habitaciones de la posada se ajusta a la lista (lo usa la disponibilidad).
export async function PUT(req: NextRequest) {
  const body = await readJson(req)
  const p = await getOwnedPosada(body.posada)
  if (!p) return NextResponse.json({ error: 'No encontrada' }, { status: 404 })
  const list = (Array.isArray(body.rooms) ? body.rooms : []).slice(0, 200)
    .map((r: any, i: number) => ({ id: Number.isInteger(r?.id) ? r.id : null, name: String(r?.name ?? '').trim().slice(0, 40) || `Habitación ${i + 1}`, capacity: Math.min(50, Math.max(1, parseInt(r?.capacity) || 2)), sort: i }))
  if (list.length === 0) return NextResponse.json({ error: 'Debe haber al menos una habitación' }, { status: 400 })
  const db = getDb()
  const keepIds = list.filter((r: any) => r.id).map((r: any) => r.id as number)
  // Quita las que ya no están (las reservas que las tenían asignadas quedan "sin asignar").
  await db.delete(posadaRooms).where(keepIds.length ? and(eq(posadaRooms.posadaId, p.id), notInArray(posadaRooms.id, keepIds)) : eq(posadaRooms.posadaId, p.id))
  const existing = keepIds.length ? await db.select({ id: posadaRooms.id }).from(posadaRooms).where(and(eq(posadaRooms.posadaId, p.id), inArray(posadaRooms.id, keepIds))) : []
  const own = new Set(existing.map(e => e.id))
  for (const r of list) {
    if (r.id && own.has(r.id)) await db.update(posadaRooms).set({ name: r.name, capacity: r.capacity, sort: r.sort }).where(eq(posadaRooms.id, r.id))
    else await db.insert(posadaRooms).values({ posadaId: p.id, name: r.name, capacity: r.capacity, sort: r.sort })
  }
  const capacidad = list.reduce((s: number, r: any) => s + r.capacity, 0)
  await db.update(posadas).set({ habitaciones: list.length, capacidad, updatedAt: new Date() }).where(eq(posadas.id, p.id))
  return NextResponse.json({ ok: true, habitaciones: list.length, capacidad })
}

// Estado de limpieza de una habitación: { posada, id, housekeeping }
export async function PATCH(req: NextRequest) {
  const body = await readJson(req)
  const p = await getOwnedPosada(body.posada)
  const id = parseInt(String(body.id))
  if (!p || !Number.isInteger(id)) return NextResponse.json({ error: 'No encontrada' }, { status: 404 })
  if (!['limpia', 'sucia', 'revisar', 'fuera_servicio'].includes(body.housekeeping)) return NextResponse.json({ error: 'Estado inválido' }, { status: 400 })
  const [row] = await getDb().update(posadaRooms).set({ housekeeping: body.housekeeping })
    .where(and(eq(posadaRooms.id, id), eq(posadaRooms.posadaId, p.id))).returning({ id: posadaRooms.id })
  if (!row) return NextResponse.json({ error: 'No encontrada' }, { status: 404 })
  return NextResponse.json({ ok: true })
}
