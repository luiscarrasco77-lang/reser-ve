import { eq } from 'drizzle-orm'
import { getDb } from './db'
import { conversations, messages, moderationFlags } from './db/schema'
import { adminRecipients } from './admin-recipients'
import { emailAdminModeration } from './email'
import { FROZEN_NOTE } from './contact-guard'

// Congela una conversación viajero ↔ posadero: nadie puede escribir hasta que un admin la reactive.
// Deja un aviso visible para los dos, una alerta para el equipo y un correo a los admins.
export async function freezeConversation(o: { conversationId: number; userId: number; who: string; reason: string; excerpt: string; posadaId?: number | null; messageId?: number | null; kind?: string }) {
  const db = getDb()
  const [conv] = await db.select({ frozenAt: conversations.frozenAt }).from(conversations).where(eq(conversations.id, o.conversationId))
  if (!conv) return
  if (!conv.frozenAt) {
    await db.update(conversations).set({ frozenAt: new Date(), frozenReason: o.reason.slice(0, 300), lastMessageAt: new Date() }).where(eq(conversations.id, o.conversationId))
    await db.insert(messages).values({ conversationId: o.conversationId, senderId: o.userId, senderName: 'RESER-VE', senderRole: 'system', body: FROZEN_NOTE })
  }
  await db.insert(moderationFlags).values({
    kind: o.kind ?? 'fuera_de_plataforma', severity: 'alta', reason: `Conversación congelada: ${o.reason}`.slice(0, 500),
    excerpt: o.excerpt.slice(0, 500), conversationId: o.conversationId, messageId: o.messageId ?? null, posadaId: o.posadaId ?? null, userId: o.userId,
  })
  const admins = await adminRecipients()
  await emailAdminModeration({
    to: admins.map(a => a.email), kind: o.kind ?? 'fuera_de_plataforma', severity: 'alta', reason: `Conversación congelada: ${o.reason}. Revísala y reactívala si fue un error.`,
    excerpt: o.excerpt, who: o.who, conversationId: o.conversationId,
  }).catch(() => {})
}
