import { cache } from 'react'
import { eq } from 'drizzle-orm'
import { getDb } from './db'
import { posadas, users } from './db/schema'
import { verifiedReviewsFor } from './reviews'

// Datos públicos de una posada, tal como los sirve GET /api/posadas/[slug].
// Lo usan la API y la ficha (que la renderiza en el servidor para no esperar a la API).
// Devuelve null si no existe. `status`, `hostId` y `reviewNotes` van aparte para que
// quien llame decida si el visitante puede verla (las no activas solo las ven dueño y admin).
export const loadPosadaPublic = cache(async (slug: string) => {
  if (!process.env.DATABASE_URL) {
    const { getPosada, posadas: posadasData } = await import('./data')
    const p = getPosada(slug)
    if (!p) return null
    return {
      status: 'active' as string,
      hostId: null as number | null,
      reviewNotes: null as string | null,
      pub: {
        ...p,
        id: posadasData.findIndex(x => x.slug === slug) + 1,
        hostNombre: p.host.nombre, hostDesde: p.host.desde, hostIdiomas: p.host.idiomas,
        status: 'active',
        isDemo: true,
      } as Record<string, unknown>,
    }
  }

  const [posada] = await getDb().select().from(posadas).where(eq(posadas.slug, slug))
  if (!posada) return null

  // Foto de perfil del posadero (las demos no tienen posadero real).
  const [dueno] = posada.hostId && !posada.isDemo ? await getDb().select({ foto: users.avatarUrl }).from(users).where(eq(users.id, posada.hostId)) : []

  // Solo reseñas verificadas (autor con reserva confirmada o completada).
  const rows = (await verifiedReviewsFor(posada.id)).sort((x, y) => +y.createdAt - +x.createdAt)
  const reseñas = rows.map(r => ({ autor: r.authorName, pais: r.authorCountry ?? '', rating: r.rating, texto: r.texto }))

  // El token iCal, el mensaje de confirmación, los datos de pago y la dirección exacta nunca salen al público.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { reviewNotes, hostId, icalToken, mensajeConfirmacion, datosPago, replacedDemoId, direccion, aiReview: _ai, ...pub } = posada
  return { status: posada.status as string, hostId, reviewNotes, pub: { ...pub, hostFoto: dueno?.foto ?? null, reseñas } as Record<string, unknown> }
})
