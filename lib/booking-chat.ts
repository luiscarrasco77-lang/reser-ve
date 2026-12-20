import { after } from 'next/server'
import { and, eq } from 'drizzle-orm'
import { getDb } from '@/lib/db'
import { conversations, messages, posadas, users } from '@/lib/db/schema'
import { moderateMessage } from '@/lib/moderation'

// Devuelve el chat de una reserva (huésped ↔ posadero) y lo crea si aún no existe.
export async function ensureBookingConversation(b: { id: number; guestId: number; bookingCode: string }, p: { hostId: number; nombre: string }) {
  const db = getDb()
  const [existing] = await db.select({ id: conversations.id }).from(conversations).where(and(
    eq(conversations.type, 'booking'), eq(conversations.userId, b.guestId), eq(conversations.hostId, p.hostId), eq(conversations.bookingId, b.id),
  ))
  if (existing) return { id: existing.id, created: false }
  const [conv] = await db.insert(conversations).values({
    type: 'booking', userId: b.guestId, hostId: p.hostId, bookingId: b.id,
    subject: `${p.nombre} · ${b.bookingCode}`, lastMessageAt: new Date(),
  }).returning({ id: conversations.id })
  return { id: conv.id, created: true }
}

// Mensaje de bienvenida que el posadero escribió al aceptar (con la dirección) → chat de la reserva.
// Se publica cuando el pago queda verificado, como los mensajes programados de Airbnb.
export async function postHostConfirmation(b: { id: number; guestId: number; bookingCode: string; posadaId: number; hostNotes: string | null }) {
  if (!b.hostNotes) return
  const db = getDb()
  const [p] = await db.select({ hostId: posadas.hostId, nombre: posadas.nombre }).from(posadas).where(eq(posadas.id, b.posadaId))
  if (!p?.hostId) return
  const conv = await ensureBookingConversation(b, { hostId: p.hostId, nombre: p.nombre })
  const [host] = await db.select({ name: users.name }).from(users).where(eq(users.id, p.hostId))
  const [msg] = await db.insert(messages).values({
    conversationId: conv.id, senderId: p.hostId, senderName: host?.name ?? 'Posadero', senderRole: 'host', body: b.hostNotes,
  }).returning({ id: messages.id })
  await db.update(conversations).set({ lastMessageAt: new Date() }).where(eq(conversations.id, conv.id))
  after(() => moderateMessage(msg.id))
}
