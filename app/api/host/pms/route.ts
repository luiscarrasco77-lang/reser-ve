import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import { getOwnedPosada } from '@/lib/host-auth'
import { getRooms, listReservations, managedPosadas } from '@/lib/pms'
import { currentRate } from '@/lib/fx'
import { syncStaleFeeds } from '@/lib/availability'

const DATE = /^\d{4}-\d{2}-\d{2}$/

// Recepción: posadas, habitaciones, reservas del rango y tasa del día (Binance).
// GET ?posada=<slug>&from=YYYY-MM-DD&to=YYYY-MM-DD (sin rango: todas, incluidas canceladas)
export async function GET(req: NextRequest) {
  const session = await auth()
  if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const mine = await managedPosadas(parseInt((session.user as any).id), (session.user as any).role)
  if (mine.length === 0) return NextResponse.json({ posadas: [], posada: null })
  const sp = req.nextUrl.searchParams
  const p = await getOwnedPosada(sp.get('posada') || mine[0].slug)
  if (!p) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  const from = sp.get('from'), to = sp.get('to')
  const ranged = !!(from && to && DATE.test(from) && DATE.test(to) && from < to)
  await syncStaleFeeds(p.id).catch(() => {})
  const [rooms, reservations, rate] = await Promise.all([
    getRooms(p),
    listReservations(p, ranged ? from! : undefined, ranged ? to! : undefined, { includeCancelled: !ranged }),
    currentRate(),
  ])
  return NextResponse.json({
    posadas: mine.map(x => ({ slug: x.slug, nombre: x.nombre, status: x.status, isDemo: x.isDemo, destino: x.destino })),
    posada: { slug: p.slug, nombre: p.nombre, habitaciones: p.habitaciones, capacidad: p.capacidad, precio: p.precio, precioModo: p.precioModo, suplementoIndividual: p.suplementoIndividual ?? null, extras: p.extras, enteraPrecio: p.enteraPrecio ?? null, alojamiento: p.alojamiento, ofertas: p.ofertas ?? null },
    isAdmin: (session.user as any).role === 'admin',
    // Las solicitudes aún sin pagar no se le muestran al posadero (ocupan la fecha mientras el huésped paga).
    rooms, reservations: reservations.filter(r => !(r.kind === 'reserve' && r.status === 'solicitud' && r.paymentStatus === 'pendiente')), rate: rate ? { usd: rate.usd, eur: rate.eur, fechaValor: rate.fechaValor } : null,
  })
}
