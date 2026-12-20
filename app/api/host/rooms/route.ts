import { parseOfertas } from '@/lib/ofertas'
import { NextRequest, NextResponse } from 'next/server'
import { and, eq, gte, inArray, notInArray } from 'drizzle-orm'
import { getDb } from '@/lib/db'
import { bookings, posadaRooms, posadas } from '@/lib/db/schema'
import { getOwnedPosada } from '@/lib/host-auth'
import { readJson } from '@/lib/http'
import { EXTRA_UNIDADES, ROOM_TIPOS, parsePorOcupacion, precioMinimo } from '@/lib/room-types'

// Guarda las habitaciones de una posada: { posada, rooms: [{ id?, name, capacity, tipo, precio }] }.
// El número de habitaciones, la capacidad y el precio "desde" de la posada se ajustan a la lista.
export async function PUT(req: NextRequest) {
  const body = await readJson(req)
  const p = await getOwnedPosada(body.posada)
  if (!p) return NextResponse.json({ error: 'No encontrada' }, { status: 404 })
  const list = (Array.isArray(body.rooms) ? body.rooms : []).slice(0, 200)
    .map((r: any, i: number) => ({ id: Number.isInteger(r?.id) ? r.id : null, name: String(r?.name ?? '').trim().slice(0, 40) || `Habitación ${i + 1}`, capacity: Math.min(50, Math.max(1, parseInt(r?.capacity) || 2)), sort: i,
      tipo: ROOM_TIPOS.some(t => t.key === r?.tipo) ? String(r.tipo) : 'estandar', precio: Math.min(10000, Math.max(1, parseInt(r?.precio) || p.precio)), porOcupacion: r?.porOcupacion as unknown }))
    .map((r: any) => ({ ...r, porOcupacion: parsePorOcupacion(r.porOcupacion, r.capacity, r.precio) }))
  if (list.length === 0) return NextResponse.json({ error: 'Debe haber al menos una habitación' }, { status: 400 })
  // Pasar de casa completa a posada con varias cabañas o habitaciones (se equivocó al registrarla).
  const pasaAPosada = body.alojamiento === 'posada' && p.alojamiento === 'casa'
  if (pasaAPosada) {
    const hoy = new Date(Date.now() - 4 * 3600_000).toISOString().slice(0, 10)
    const [viva] = await getDb().select({ id: bookings.id }).from(bookings)
      .where(and(eq(bookings.posadaId, p.id), inArray(bookings.status, ['pending', 'confirmed']), gte(bookings.checkOut, hoy))).limit(1)
    if (viva) return NextResponse.json({ error: 'Tienes reservas activas de la casa completa. Escríbenos por el chat de ayuda y la cambiamos contigo.' }, { status: 409 })
  }
  const esCasa = p.alojamiento === 'casa' && !pasaAPosada
  const precioModo = body.precioModo === 'persona' ? 'persona' : 'habitacion'
  // El precio por ocupación solo aplica al cobro por habitación (por persona ya depende de cuántos van).
  if (precioModo === 'persona') for (const r of list) r.porOcupacion = null
  const db = getDb()
  const keepIds = list.filter((r: any) => r.id).map((r: any) => r.id as number)
  // Quita las que ya no están (las reservas que las tenían asignadas quedan "sin asignar").
  await db.delete(posadaRooms).where(keepIds.length ? and(eq(posadaRooms.posadaId, p.id), notInArray(posadaRooms.id, keepIds)) : eq(posadaRooms.posadaId, p.id))
  const existing = keepIds.length ? await db.select({ id: posadaRooms.id }).from(posadaRooms).where(and(eq(posadaRooms.posadaId, p.id), inArray(posadaRooms.id, keepIds))) : []
  const own = new Set(existing.map(e => e.id))
  for (const r of list) {
    if (r.id && own.has(r.id)) await db.update(posadaRooms).set({ name: r.name, capacity: r.capacity, sort: r.sort, tipo: r.tipo, precio: r.precio, porOcupacion: r.porOcupacion }).where(eq(posadaRooms.id, r.id))
    else await db.insert(posadaRooms).values({ posadaId: p.id, name: r.name, capacity: r.capacity, sort: r.sort, tipo: r.tipo, precio: r.precio, porOcupacion: r.porOcupacion })
  }
  const capacidad = list.reduce((s: number, r: any) => s + r.capacity, 0)
  const precio = Math.min(...list.map((r: any) => precioMinimo(r)))
  // Suplemento individual (USD/noche); vacío o 0 = no se cobra. Solo tiene sentido por persona.
  const sv = Math.round(Number(body.suplementoIndividual))
  const suplementoIndividual = precioModo === 'persona' && sv > 0 ? Math.min(10000, sv) : null
  const extras = (Array.isArray(body.extras) ? body.extras : []).slice(0, 30).map((e: any, i: number) => ({
    id: typeof e?.id === 'string' && /^[\w-]{1,40}$/.test(e.id) ? e.id : `x${Date.now().toString(36)}${i}`,
    nombre: String(e?.nombre ?? '').trim().slice(0, 60),
    precio: Math.min(10000, Math.max(0, Math.round(Number(e?.precio) * 100) / 100 || 0)),
    unidad: EXTRA_UNIDADES.some(u => u.key === e?.unidad) ? String(e.unidad) : 'estancia',
    desc: String(e?.desc ?? '').trim().slice(0, 160),
  })).filter((e: { nombre: string; precio: number }) => e.nombre && e.precio > 0)
  // Posada entera (opcional): precio por noche de toda la posada; vacío o 0 = no se ofrece.
  const ep = Number(body.enteraPrecio)
  const enteraPrecio = body.enteraPrecio == null || body.enteraPrecio === '' || !ep ? null : Math.min(50000, Math.max(1, Math.round(ep)))
  const ofertas = 'ofertas' in body ? parseOfertas(body.ofertas, esCasa) : p.ofertas
  await db.update(posadas).set({ habitaciones: list.length, capacidad, precio, precioModo, suplementoIndividual, extras, enteraPrecio, ofertas, ...(pasaAPosada ? { alojamiento: 'posada', dormitorios: null, banos: null } : {}), updatedAt: new Date() }).where(eq(posadas.id, p.id))
  return NextResponse.json({ ok: true, habitaciones: list.length, capacidad, precio })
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
