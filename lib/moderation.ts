import { generateText, Output } from 'ai'
import { z } from 'zod'
import { asc, eq } from 'drizzle-orm'
import { getDb } from './db'
import { bookings, conversations, messages, moderationFlags, posadas, users } from './db/schema'
import { AI_MODEL } from './constants'
import { emailAdminModeration } from './email'
import { adminRecipients } from './admin-recipients'
import { freezeConversation } from './chat-freeze'

// ─── Agente moderador ─────────────────────────────────────────────────────────
// Revisa cada mensaje de los chats viajero ↔ posadero y avisa a los admins si detecta:
//  · intentos de llevar la reserva o el pago fuera de RESER-VE (desintermediación),
//  · ofertas de precio distintas al publicado (precios desleales / falta de paridad),
//  · conductas inapropiadas (acoso, insultos, estafa).
// Si es un intento claro (severidad alta) de sacar el pago fuera o de estafa, congela la conversación;
// en los demás casos crea una alerta para que un humano la revise.

const RULES = `Eres el moderador de RESER-VE, una plataforma de reservas de posadas en Venezuela.
Analizas UN mensaje de un chat entre un viajero y un posadero, con el contexto de la conversación.

Reglas de la plataforma:
- Toda reserva y su pago se hacen a través de RESER-VE: el viajero le paga el alojamiento a RESER-VE (nunca al posadero) y RESER-VE le paga luego a la posada.
- Está PERMITIDO y es normal: coordinar la llegada, indicaciones, horarios, desayuno, tours, y hablar de extras que se pagan en la posada (comidas, traslados, excursiones).
- Es SOSPECHOSO (marca 'fuera_de_plataforma'): que el posadero comparta datos de pago propios (correo de Zelle, Pago Móvil, cuenta bancaria, Binance) o pida que le paguen el alojamiento directamente a él.
- Está PROHIBIDO: proponer reservar o pagar por fuera ("escríbeme al WhatsApp y te sale más barato", "la próxima reserva hazla directo conmigo", "cancela aquí y te la hago por Instagram"), compartir contacto para seguir la relación fuera de la plataforma sin relación con la reserva actual, ofrecer un precio distinto al publicado o descuentos que no están en RESER-VE (paridad de precios), pedir pagos extra no acordados.
- También es una falta: insultos, acoso, amenazas, contenido sexual, discriminación o intentos de estafa.

Si el mensaje no incumple nada, flag=false. Sé prudente: no marques mensajes normales de coordinación ni el pago de extras en la posada.`

const Verdict = z.object({
  flag: z.boolean().describe('true si el mensaje incumple las reglas'),
  kind: z.enum(['fuera_de_plataforma', 'precio', 'conducta', 'ninguno']),
  severity: z.enum(['media', 'alta']).describe('alta: intento claro y explícito; media: sospechoso o ambiguo'),
  reason: z.string().describe('Explicación breve en español para el admin (máx. 2 frases)'),
})

export async function moderateMessage(messageId: number) {
  const db = getDb()
  const [msg] = await db.select().from(messages).where(eq(messages.id, messageId))
  if (!msg) return
  const [conv] = await db.select().from(conversations).where(eq(conversations.id, msg.conversationId))
  if (!conv || conv.type !== 'booking') return

  // Contexto: últimos mensajes, posada y precio publicado.
  const history = (await db.select().from(messages).where(eq(messages.conversationId, conv.id)).orderBy(asc(messages.createdAt)))
    .filter(m => m.id < msg.id).slice(-8)
  let posadaInfo = ''
  let posadaId: number | null = null
  if (conv.bookingId) {
    const [b] = await db.select({ posadaId: bookings.posadaId, total: bookings.totalPrice, nights: bookings.nights }).from(bookings).where(eq(bookings.id, conv.bookingId))
    if (b) {
      const [p] = await db.select({ nombre: posadas.nombre, precio: posadas.precio }).from(posadas).where(eq(posadas.id, b.posadaId))
      posadaId = b.posadaId
      if (p) posadaInfo = `Posada: ${p.nombre}. Precio publicado: ${p.precio} USDT/noche. Reserva en RESER-VE: ${b.nights} noches, total ${b.total} USDT.`
    }
  }
  const role = (r: string) => r === 'host' ? 'Posadero' : r === 'admin' ? 'Equipo RESER-VE' : 'Viajero'
  const prompt = `${posadaInfo}
Conversación previa:
${history.map(m => `${role(m.senderRole)}: ${m.body.slice(0, 500)}`).join('\n') || '(sin mensajes previos)'}

MENSAJE A EVALUAR (${role(msg.senderRole)}):
${msg.body.slice(0, 2000)}`

  try {
    const { output } = await generateText({ model: AI_MODEL, system: RULES, prompt, output: Output.object({ schema: Verdict }) })
    if (!output?.flag || output.kind === 'ninguno') return
    // Intento claro de pagar/reservar por fuera o de estafa: se congela la conversación al momento.
    if (output.severity === 'alta' && (output.kind === 'fuera_de_plataforma' || /estaf/i.test(output.reason))) {
      await freezeConversation({ conversationId: conv.id, userId: msg.senderId, who: `${msg.senderName} (${role(msg.senderRole).toLowerCase()})`, reason: output.reason, excerpt: msg.body, posadaId, messageId: msg.id, kind: output.kind })
      return
    }
    await db.insert(moderationFlags).values({
      kind: output.kind, severity: output.severity, reason: output.reason.slice(0, 500),
      excerpt: msg.body.slice(0, 500), conversationId: conv.id, messageId: msg.id, posadaId, userId: msg.senderId,
    })
    const admins = await adminRecipients()
    await emailAdminModeration({
      to: admins.map(a => a.email), kind: output.kind, severity: output.severity, reason: output.reason,
      excerpt: msg.body, who: `${msg.senderName} (${role(msg.senderRole).toLowerCase()})`, conversationId: conv.id,
    })
  } catch (e) {
    console.error('[moderacion] fallo al analizar', e)
  }
}
