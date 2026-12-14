import { generateText, type ModelMessage } from 'ai'
import { eq, asc } from 'drizzle-orm'
import { getDb } from './db'
import { conversations, messages, users } from './db/schema'
import { SUPPORT_SYSTEM_PROMPT } from './support-kb'
import { AI_MODEL } from './constants'
import { emailNewMessage } from './email'

const MODEL = AI_MODEL
// Cuenta de sistema sin contraseña ni permisos: no puede iniciar sesión ni restablecer contraseña.
const VERA_EMAIL = 'vera@system.reser-ve.com'
const VERA_NAME = 'Chigüi · Ayuda RESER-VE'

// Usuario "bot" que firma las respuestas de la IA dentro de /mensajes.
export async function getVeraUserId(): Promise<number> {
  const db = getDb()
  const [existing] = await db.select().from(users).where(eq(users.email, VERA_EMAIL))
  if (existing) return existing.id
  const [created] = await db.insert(users).values({
    name: VERA_NAME, email: VERA_EMAIL, role: 'traveler',
  }).returning()
  return created.id
}

/**
 * Genera y guarda una respuesta de Vera en un hilo de soporte.
 * - Solo actúa en conversaciones tipo "support".
 * - No responde si un admin HUMANO ya tomó el caso (no habla por encima de un humano).
 * - Si no puede resolver, escala con un mensaje claro (el ticket ya es visible para admins).
 * Falla en silencio (p.ej. sin AI_GATEWAY_API_KEY) para que un humano atienda.
 */
export async function generateVeraReply(conversationId: number): Promise<void> {
  try {
    const db = getDb()
    const [conv] = await db.select().from(conversations).where(eq(conversations.id, conversationId))
    if (!conv || conv.type !== 'support') return

    const veraId = await getVeraUserId()

    const history = await db.select().from(messages)
      .where(eq(messages.conversationId, conversationId))
      .orderBy(asc(messages.createdAt))

    // Si un admin humano (distinto de Vera) ya respondió, Vera se retira.
    const humanTookOver = history.some(m => m.senderRole === 'admin' && m.senderId !== veraId)
    if (humanTookOver) return

    // Las notas internas (resumen del ticket para el equipo) se pasan como contexto, no como mensaje del usuario.
    const modelMessages: ModelMessage[] = history.map(m => ({
      role: m.senderId === veraId ? 'assistant' : 'user',
      content: m.senderRole === 'internal' ? `[Contexto interno del ticket, no lo cites]\n${m.body}` : m.body,
    }))
    if (modelMessages.length === 0) return

    const system = SUPPORT_SYSTEM_PROMPT + `

# Estás dentro de un ticket de soporte (no el widget)
Responde como en un chat de ayuda. Sé concreta y resuelve si puedes.
Si el caso NO se puede resolver solo con información general (problema con un pago/reserva específica, queja, datos de una posada que no tienes, o el usuario pide una persona), responde brevemente reconociendo el caso y di EXACTAMENTE que has dejado el ticket para que un agente humano del equipo RESER-VE lo atienda pronto. No inventes soluciones.

# Si el mensaje no se entiende bien
Mucha gente escribe muy corto o sin contexto (ej.: "7 dolares", "no puedo", "hola", "la reserva", un número suelto). NUNCA adivines qué quiso decir ni respondas como si lo supieras.
- Salúdalo por su nombre si lo sabes, con cariño y sin hacerle sentir mal.
- Dile con tus palabras lo que entendiste (o que no lo entendiste del todo) y pídele que te explique un poco más.
- Hazle 2 o 3 preguntas concretas y fáciles para entenderlo. Ej. para "7 dolares": ¿Es sobre una reserva, un pago, el precio de una posada o una comisión? ¿Tienes el código de reserva (RV-…) o el nombre de la posada? ¿Qué pasó o qué esperabas?
- Si es posadero, pregunta también por qué parte del panel lo dice.
- Termina con algo amable tipo "Así te ayudo mejor 🙌".
No digas que lo pasaste a un agente hasta entender el caso, salvo que pida hablar con una persona.`

    const { text } = await generateText({
      model: MODEL,
      system,
      messages: modelMessages,
    })

    if (!text?.trim()) return

    await db.insert(messages).values({
      conversationId,
      senderId: veraId,
      senderName: VERA_NAME,
      senderRole: 'admin',
      body: text.trim(),
    })
    await db.update(conversations).set({ lastMessageAt: new Date() }).where(eq(conversations.id, conversationId))
    // El usuario recibe la respuesta también por correo (si no, solo la vería al entrar a Mensajes).
    if (conv.userId) {
      const [u] = await db.select({ email: users.email, name: users.name }).from(users).where(eq(users.id, conv.userId))
      if (u) await emailNewMessage({ recipientEmail: u.email, recipientName: u.name, senderName: 'Equipo RESER-VE', subject: conv.subject, body: text.trim(), conversationId }).catch(() => false)
    }
  } catch {
    // Silencio: si la IA no está disponible, el ticket queda para un admin humano.
  }
}
