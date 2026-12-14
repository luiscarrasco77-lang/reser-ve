import { generateText, Output, type ModelMessage } from 'ai'
import { z } from 'zod'
import { eq } from 'drizzle-orm'
import { getDb } from './db'
import { posadaRooms, posadas, users, type AiReview } from './db/schema'
import { AI_MODEL } from './constants'
import { offPlatformReason } from './contact-guard'
import { cancellationPolicy } from './cancellation'
import { sendAdminMessage } from './admin-message'
import { getVeraUserId } from './vera'

type PosadaRow = typeof posadas.$inferSelect
type RoomRow = typeof posadaRooms.$inferSelect

// Lo que falta sí o sí, sin depender de la IA: son hechos que se pueden comprobar.
export function faltantesDe(p: PosadaRow, rooms: RoomRow[]): string[] {
  const out: string[] = []
  const fotos = (p.imgs ?? []).length
  if (fotos < 5) out.push(`Sube al menos 5 fotos (ahora tiene ${fotos}): habitaciones, baño, áreas comunes y fachada. Son lo primero que mira el viajero.`)
  if ((p.descripcion ?? '').trim().length < 250) out.push('Amplía la descripción: cuenta cómo es la posada, qué hay cerca, cómo son las habitaciones y qué la hace especial (al menos 4 o 5 frases).')
  if (!p.direccion || p.direccion.trim().length < 15) out.push('Añade la dirección exacta y cómo llegar. Solo la ven los huéspedes con una reserva confirmada.')
  if (p.alojamiento !== 'casa' && rooms.length === 0) out.push('Añade tus habitaciones con su tipo, cuántas personas caben y su precio (en «Mis habitaciones y precios»).')
  if (p.alojamiento === 'casa' && (!p.dormitorios || !p.banos)) out.push('Indica cuántos dormitorios y baños tiene la casa.')
  if ((p.servicios ?? []).length < 3) out.push('Marca los servicios que ofreces (wifi, desayuno, aire acondicionado, estacionamiento…).')
  if (!cancellationPolicy(p.politicas)) out.push('Elige tu política de cancelación.')
  const contacto = offPlatformReason([p.nombre, p.descripcion, ...(p.servicios ?? []), ...(p.extras ?? []).map(e => `${e.nombre} ${e.desc ?? ''}`)].join('\n'))
  if (contacto) out.push(`Quita de la ficha los datos de contacto o redes (${contacto}): en RESER-VE todo se habla por el chat de la plataforma.`)
  const enVenezuela = p.lat >= 0.5 && p.lat <= 12.5 && p.lng >= -73.5 && p.lng <= -59.5
  if (!enVenezuela) out.push('Revisa la ubicación en el mapa: el punto no está en Venezuela.')
  return out
}

const Schema = z.object({
  veredicto: z.enum(['aprobar', 'rechazar', 'revisar']).describe('aprobar: lista para publicar; rechazar: le faltan cosas importantes o algo no cuadra; revisar: dudas que debe mirar una persona'),
  puntuacion: z.number().min(0).max(10).describe('Calidad de la ficha de 0 a 10'),
  resumen: z.string().describe('2 o 3 frases para el admin: qué tal está la ficha y por qué ese veredicto'),
  fuertes: z.array(z.string()).describe('Lo mejor de la ficha (máx. 4, frases cortas)'),
  problemas: z.array(z.object({ gravedad: z.enum(['alta', 'media', 'baja']), texto: z.string() })).describe('Problemas concretos (máx. 6). alta = impide publicar'),
  notaPosadero: z.string().describe('Mensaje para el posadero si hay que pedirle cambios: amable, en "tú", con una lista numerada de cambios concretos. Vacío si no hace falta nada.'),
})

const SYSTEM = `Eres el revisor de calidad de RESER-VE, la plataforma de reservas de posadas de Venezuela. Revisas la ficha de una posada antes de publicarla y le das al admin una recomendación honesta.

Criterios para publicar:
- Es un alojamiento real en Venezuela; nombre, destino, descripción y fotos cuadran entre sí.
- Fotos reales y útiles (mínimo 5): habitaciones, baño, áreas comunes, fachada o vistas. Señala fotos borrosas, oscuras, repetidas, capturas de pantalla, fotos con marca de agua de otra web, logos, texto con teléfonos o fotos que parecen de catálogo/IA y no del lugar.
- Descripción clara y en buen español, sin teléfonos, correos, enlaces ni redes sociales.
- Precios razonables en dólares por noche para Venezuela (normalmente entre 15 y 300 $; marca precios muy por fuera de eso).
- Habitaciones con tipo, capacidad y precio coherentes; política de cancelación elegida; dirección para el huésped.
- Señales de fraude o engaño: fotos de un hotel famoso, datos contradictorios, precios absurdos, contacto para pagar por fuera.

Veredicto: "rechazar" si hay algún problema de gravedad alta (faltan fotos, contacto en la ficha, datos falsos o incoherentes, no es en Venezuela). "aprobar" si está lista aunque tenga mejoras menores. "revisar" si no puedes juzgar algo importante.
Sé concreto. No inventes datos que no ves. Escribe en español.`

export async function analyzePosada(posadaId: number): Promise<AiReview | null> {
  const db = getDb()
  const [p] = await db.select().from(posadas).where(eq(posadas.id, posadaId))
  if (!p || p.isDemo) return null
  const rooms = await db.select().from(posadaRooms).where(eq(posadaRooms.posadaId, p.id))
  const [host] = p.hostId ? await db.select({ name: users.name, phone: users.phone, verified: users.emailVerifiedAt, createdAt: users.createdAt }).from(users).where(eq(users.id, p.hostId)) : []
  const faltantes = faltantesDe(p, rooms)

  const ficha = `FICHA DE LA POSADA
Nombre: ${p.nombre}
Tipo: ${p.tipo} · Se publica como: ${p.alojamiento === 'casa' ? 'casa completa' : 'posada por habitaciones'}
Destino: ${p.destino} · Coordenadas: ${p.lat}, ${p.lng}
Precio base: $${p.precio}/noche · Cobro: ${p.precioModo === 'persona' ? 'por persona' : 'por habitación'}${p.enteraPrecio ? ` · Entera: $${p.enteraPrecio}/noche` : ''}
Habitaciones declaradas: ${p.habitaciones} · Capacidad total: ${p.capacidad}${p.alojamiento === 'casa' ? ` · Dormitorios: ${p.dormitorios ?? '?'} · Baños: ${p.banos ?? '?'}` : ''}
Habitaciones cargadas (${rooms.length}): ${rooms.map(r => `${r.name} (${r.tipo ?? 'estándar'}, ${r.capacity} pers., $${r.precio ?? p.precio})`).join('; ') || (p.alojamiento === 'casa' ? 'no hace falta: se alquila entera' : 'ninguna')}
Descripción: ${p.descripcion}
Servicios: ${(p.servicios ?? []).join(', ') || 'ninguno'}
Etiquetas: ${(p.tags ?? []).join(', ') || 'ninguna'}
Políticas: ${(p.politicas ?? []).join(' | ') || 'ninguna'}
Ofertas: ${p.ofertas ? JSON.stringify(p.ofertas) : 'ninguna'}
Extras: ${(p.extras ?? []).map(e => `${e.nombre} $${e.precio}/${e.unidad}`).join('; ') || 'ninguno'}
Dirección para el huésped: ${p.direccion ? 'sí la tiene' : 'NO tiene'}
Fotos: ${(p.imgs ?? []).length} (te muestro hasta 6)
Posadero: ${host?.name ?? '?'} · Teléfono en su perfil: ${host?.phone ? 'sí' : 'no'} · Correo verificado: ${host?.verified ? 'sí' : 'no'}

Faltas comprobadas automáticamente (inclúyelas en problemas y en la nota si aplican):
${faltantes.map(f => `- ${f}`).join('\n') || '- ninguna'}`

  const imgs = (p.imgs ?? []).slice(0, 6).filter(u => /^https:\/\//.test(u))
  const ask = async (withImages: boolean) => {
    const messages: ModelMessage[] = [{
      role: 'user',
      content: [{ type: 'text', text: ficha }, ...(withImages ? imgs.map(u => ({ type: 'image' as const, image: new URL(u) })) : [])],
    }]
    const { output } = await generateText({ model: AI_MODEL, system: SYSTEM, messages, output: Output.object({ schema: Schema }), maxOutputTokens: 8000 })
    return output
  }
  let out: z.infer<typeof Schema> | null = null
  try { out = await ask(imgs.length > 0) } catch (e) {
    console.error('[revision-ia] con fotos falló, reintento sin fotos', e)
    try { out = await ask(false) } catch (e2) { console.error('[revision-ia] falló', e2) }
  }
  if (!out) return null

  // Una falta comprobada de gravedad (sin fotos, contacto en la ficha) no se aprueba.
  const grave = faltantes.some(f => /^Sube al menos|^Quita de la ficha|^Revisa la ubicación/.test(f))
  const review: AiReview = {
    at: new Date().toISOString(),
    veredicto: grave && out.veredicto === 'aprobar' ? 'revisar' : out.veredicto,
    puntuacion: Math.round(out.puntuacion * 10) / 10,
    resumen: out.resumen.slice(0, 800),
    fuertes: out.fuertes.slice(0, 4).map(s => s.slice(0, 200)),
    problemas: out.problemas.slice(0, 6).map(x => ({ gravedad: x.gravedad, texto: x.texto.slice(0, 300) })),
    faltantes,
    notaPosadero: out.notaPosadero.slice(0, 2000),
    avisadoAt: p.aiReview?.avisadoAt ?? null,
  }
  await db.update(posadas).set({ aiReview: review }).where(eq(posadas.id, p.id))
  return review
}

// Le escribe al posadero lo que le falta (por Mensajes y correo). Solo con faltas comprobadas, y una
// vez por envío a revisión, para no llenarle la bandeja.
export async function avisarFaltantes(posadaId: number, opts: { force?: boolean; adminId?: number } = {}): Promise<{ sent: boolean; reason?: string }> {
  const db = getDb()
  const [p] = await db.select().from(posadas).where(eq(posadas.id, posadaId))
  if (!p?.hostId || p.isDemo) return { sent: false, reason: 'sin posadero' }
  const review = p.aiReview
  const faltantes = review?.faltantes ?? faltantesDe(p, await db.select().from(posadaRooms).where(eq(posadaRooms.posadaId, p.id)))
  if (!faltantes.length) return { sent: false, reason: 'no le falta nada' }
  if (review?.avisadoAt && !opts.force) return { sent: false, reason: 'ya se le avisó' }
  const [host] = await db.select({ name: users.name }).from(users).where(eq(users.id, p.hostId))
  const nombre = host?.name?.split(' ')[0] ?? ''
  const body = `Hola ${nombre}, gracias por sumar «${p.nombre}» a RESER-VE. 🙌\n\nRevisamos tu ficha y, para que quede lista y atraiga más reservas, te falta:\n\n${faltantes.map((f, i) => `${i + 1}. ${f}`).join('\n')}\n\nPuedes completarlo desde Mi posada → Editar. Si tienes cualquier duda, respóndenos aquí mismo y te ayudamos.`
  const adminId = opts.adminId ?? await getVeraUserId()
  await sendAdminMessage({ adminId, userId: p.hostId, subject: `Para terminar «${p.nombre}»`, body })
  if (review) await db.update(posadas).set({ aiReview: { ...review, avisadoAt: new Date().toISOString() } }).where(eq(posadas.id, p.id))
  return { sent: true }
}

// Al enviar a revisión: analiza y, si falta algo comprobable, avisa al posadero.
export async function reviewOnSubmit(posadaId: number, waitMs = 20_000) {
  // El formulario guarda las habitaciones justo después de crear la posada: esperamos un poco.
  if (waitMs) await new Promise(r => setTimeout(r, waitMs))
  const db = getDb()
  const [p] = await db.select({ aiReview: posadas.aiReview }).from(posadas).where(eq(posadas.id, posadaId))
  if (p?.aiReview) await db.update(posadas).set({ aiReview: { ...p.aiReview, avisadoAt: null } }).where(eq(posadas.id, posadaId))
  const r = await analyzePosada(posadaId)
  if (r?.faltantes.length) await avisarFaltantes(posadaId).catch(e => console.error('[revision-ia] aviso', e))
}
