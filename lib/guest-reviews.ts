import { desc, inArray } from 'drizzle-orm'
import { getDb } from './db'
import { guestReviews } from './db/schema'

// Valoraciones de huéspedes que dejan los posaderos tras la salida. Solo las ven los posaderos
// (al recibir una solicitud de ese huésped) y el equipo de RESER-VE; el huésped no las ve.
export type GuestRating = { avg: number; count: number; comentarios: string[] }

export async function guestRatings(guestIds: number[]): Promise<Record<number, GuestRating>> {
  const ids = [...new Set(guestIds)].filter(Boolean)
  if (!ids.length) return {}
  const rows = await getDb().select({ guestId: guestReviews.guestId, rating: guestReviews.rating, texto: guestReviews.texto })
    .from(guestReviews).where(inArray(guestReviews.guestId, ids)).orderBy(desc(guestReviews.createdAt))
  const out: Record<number, GuestRating> = {}
  for (const r of rows) {
    const g = (out[r.guestId] ??= { avg: 0, count: 0, comentarios: [] })
    g.avg += r.rating
    g.count++
    if (r.texto && g.comentarios.length < 3) g.comentarios.push(r.texto)
  }
  for (const g of Object.values(out)) g.avg = Math.round((g.avg / g.count) * 10) / 10
  return out
}
