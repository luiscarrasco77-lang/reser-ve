import { getDb } from './db'
import { posadas as posadasTable, bookings } from './db/schema'
import { eq, and, inArray } from 'drizzle-orm'
import { normalizeStr } from './search'
import { isRangeAvailable } from './availability'
import { PAGO_PUBLICO } from './payments-client'

export type PosadaLite = {
  slug: string; nombre: string; destino: string; destinoSlug: string; tipo: string
  precio: number; rating: number; reviews: number; capacidad: number
  tags: string[]; servicios: string[]; metodoPago: string[]; descripcion: string; img: string
  // Posada del catálogo de demostración: no es real y no se puede reservar.
  isDemo: boolean
}

function toLite(p: any, forceDemo = false): PosadaLite {
  return {
    slug: p.slug, nombre: p.nombre, destino: p.destino, destinoSlug: p.destinoSlug, tipo: p.tipo,
    precio: p.precio, rating: p.rating ?? 0, reviews: p.reviews ?? 0, capacidad: p.capacidad ?? 2,
    tags: (p.tags as string[]) ?? [], servicios: (p.servicios as string[]) ?? [],
    metodoPago: PAGO_PUBLICO,
    descripcion: p.descripcion ?? '',
    img: ((p.imgs as string[]) ?? [])[0] ?? '',
    isDemo: forceDemo || !!p.isDemo,
  }
}

// Devuelve posadas activas que cumplen los filtros.
// Siempre incluye el catálogo curado (lib/data) para garantizar variedad, y
// además las posadas reales de la base de datos si está disponible. Nunca lanza.
export async function queryPosadas(opts: {
  destino?: string; precioMax?: number; huespedes?: number; texto?: string
} = {}): Promise<PosadaLite[]> {
  // Con base de datos, solo las posadas activas de la BD (lo que el admin aprueba o suspende).
  // Sin BD (desarrollo), el catálogo curado de lib/data.
  const bySlug = new Map<string, PosadaLite>()
  let fromDb = false
  if (process.env.DATABASE_URL) {
    try {
      const rows = await getDb().select().from(posadasTable).where(eq(posadasTable.status, 'active'))
      for (const r of rows) bySlug.set(r.slug, toLite(r))
      fromDb = true
    } catch {
      // BD no disponible: catálogo curado.
    }
  }
  if (!fromDb) {
    const { posadas } = await import('./data')
    for (const p of posadas) bySlug.set(p.slug, toLite(p, true))
  }

  const base = [...bySlug.values()]

  const destN = opts.destino ? normalizeStr(opts.destino) : ''
  const words = keywords(opts.texto ?? '')

  const filtered = base.filter(p => {
    if (opts.precioMax && p.precio > opts.precioMax) return false
    if (opts.huespedes && p.capacidad < opts.huespedes) return false
    if (destN && !normalizeStr(p.destino).includes(destN) && !normalizeStr(p.destinoSlug).includes(destN) && !normalizeStr(p.nombre).includes(destN)) return false
    return true
  })
  if (!words.length) return filtered
  // Cada palabra suma: "playa aventura" encuentra las de playa, las de aventura y primero las que tienen ambas.
  const scored = filtered.map(p => {
    const hay = normalizeStr(`${p.nombre} ${p.tipo} ${p.descripcion} ${p.tags.join(' ')} ${p.servicios.join(' ')} ${p.destino}`)
    return { p, score: words.filter(w => hay.includes(w)).length }
  })
  const hits = scored.filter(x => x.score > 0).sort((a, b) => b.score - a.score || a.p.precio - b.p.precio).map(x => x.p)
  return hits
}

// Palabras clave útiles de una búsqueda libre, en español y sin tildes (traduce las más comunes del inglés).
const STOP = new Set(['de', 'la', 'el', 'los', 'las', 'del', 'con', 'para', 'por', 'una', 'unos', 'and', 'the', 'with', 'for', 'que', 'muy', 'mas', 'entre', 'some', 'near', 'cerca'])
const SYN: Record<string, string> = {
  beach: 'playa', beaches: 'playa', playas: 'playa', mountain: 'montana', mountains: 'montana', montanas: 'montana', adventure: 'aventura', adventures: 'aventura',
  romantic: 'romantic', romantica: 'romantic', romantico: 'romantic', honeymoon: 'romantic', family: 'famil', familia: 'famil', familiar: 'famil', kids: 'nino', ninos: 'nino',
  diving: 'buceo', dive: 'buceo', island: 'isla', islands: 'isla', islas: 'isla', river: 'rio', rios: 'rio', waterfall: 'salto', waterfalls: 'salto', jungle: 'selva',
  nature: 'naturaleza', pool: 'piscina', sea: 'mar', ocean: 'mar', desert: 'medano', dunes: 'medano', fishing: 'pesca', hiking: 'sender', trekking: 'sender', senderismo: 'sender',
  cheap: '', budget: '', relax: 'relax', quiet: 'tranquil', tranquila: 'tranquil', tranquilo: 'tranquil',
}
function keywords(text: string): string[] {
  return [...new Set(normalizeStr(text).split(/\s+/).filter(w => w.length > 2 && !STOP.has(w)).map(w => (w in SYN ? SYN[w] : w)).filter(Boolean))]
}

// ¿Está la posada libre en ese rango? (sin reservas pendientes/confirmadas que se solapen)
// Ante cualquier error o sin DB, asume disponible para no bloquear al concierge.
export async function isAvailable(slug: string, checkIn: string, checkOut: string): Promise<boolean> {
  if (!process.env.DATABASE_URL) return true
  try {
    const db = getDb()
    const [p] = await db.select({ id: posadasTable.id, habitaciones: posadasTable.habitaciones, capacidad: posadasTable.capacidad }).from(posadasTable).where(eq(posadasTable.slug, slug))
    if (!p) return true
    return await isRangeAvailable(p, checkIn, checkOut, 1)
  } catch {
    return true
  }
}
