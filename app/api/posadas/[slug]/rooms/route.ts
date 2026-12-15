import { NextRequest, NextResponse } from 'next/server'
import { eq } from 'drizzle-orm'
import { getDb } from '@/lib/db'
import { auth } from '@/auth'
import { posadas } from '@/lib/db/schema'
import { roomOffers } from '@/lib/canales'
import { isEntera, type Extra } from '@/lib/room-types'
import { addDays, getOccupancy } from '@/lib/availability'

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

// Tipos de habitación de una posada, con precio y cuántas quedan libres en las fechas
// (?checkIn=&checkOut=). Público: no expone reservas, nombres ni ids de habitaciones.
export async function GET(req: NextRequest, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  if (!process.env.DATABASE_URL) return NextResponse.json({ types: [] })
  const [p] = await getDb().select().from(posadas).where(eq(posadas.slug, slug))
  if (!p) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  // Las no publicadas solo las ven su dueño y los admins (para revisar la ficha completa, con precios).
  if (p.status !== 'active') {
    const session = await auth()
    const u = session?.user as { id?: string; role?: string } | undefined
    if (!u || (u.role !== 'admin' && Number(u.id) !== p.hostId)) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  }
  const sp = req.nextUrl.searchParams
  const ci = sp.get('checkIn') ?? '', co = sp.get('checkOut') ?? ''
  const dated = DATE_RE.test(ci) && DATE_RE.test(co) && co > ci
  const offers = await roomOffers(p, dated ? ci : undefined, dated ? co : undefined)
  // Reservas aún sin habitación asignada también ocupan cupo: limita el total libre.
  const roomsOnly = offers.filter(o => !isEntera(o))
  let maxRooms = roomsOnly.reduce((s, o) => s + o.libres, 0)
  const usableCount = roomsOnly.reduce((s, o) => s + o.total, 0)
  if (dated) {
    const { used } = await getOccupancy(p, ci, co)
    let peak = 0
    for (let d = ci; d < co; d = addDays(d, 1)) peak = Math.max(peak, used.get(d) ?? 0)
    maxRooms = Math.max(0, Math.min(maxRooms, p.habitaciones - peak))
  }
  return NextResponse.json({
    // La posada entera solo está libre si caben todas las habitaciones (también las reservas sin asignar).
    types: offers.map(({ freeIds: _f, ...o }) => ({ ...o, libres: isEntera(o) ? (o.libres && maxRooms >= usableCount ? 1 : 0) : Math.min(o.libres, maxRooms) })),
    maxRooms, dated,
    modo: p.precioModo === 'persona' ? 'persona' : 'habitacion',
    suplemento: p.precioModo === 'persona' ? p.suplementoIndividual ?? 0 : 0,
    ofertas: p.ofertas ?? null,
    extras: ((p.extras as Extra[]) ?? []).map(e => ({ id: e.id, nombre: e.nombre, precio: e.precio, unidad: e.unidad, desc: e.desc ?? '' })),
  })
}
