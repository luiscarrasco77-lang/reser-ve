import { eq } from 'drizzle-orm'
import { getDb } from './db'
import { conversations, messages, users } from './db/schema'
import { emailNewMessage } from './email'

// El equipo le escribe a un usuario: abre un hilo de "Servicio al cliente" en su bandeja de
// Mensajes (así queda guardado y puede responder) y le avisa por correo.
// Devuelve el id de la conversación y si el correo salió.
export async function sendAdminMessage(opts: {
  adminId: number; userId: number; subject: string; body: string; email?: boolean
}): Promise<{ conversationId: number; emailed: boolean }> {
  const db = getDb()
  const [u] = await db.select({ email: users.email, name: users.name }).from(users).where(eq(users.id, opts.userId))
  if (!u) throw new Error('Usuario no encontrado')
  const [conv] = await db.insert(conversations).values({
    type: 'support', userId: opts.userId, subject: opts.subject.slice(0, 160), lastMessageAt: new Date(),
  }).returning()
  await db.insert(messages).values({
    conversationId: conv.id, senderId: opts.adminId, senderName: 'Equipo RESER-VE', senderRole: 'admin', body: opts.body.slice(0, 4000),
  })
  let emailed = false
  if (opts.email !== false) {
    emailed = await emailNewMessage({
      recipientEmail: u.email, recipientName: u.name, senderName: 'Equipo RESER-VE',
      subject: opts.subject, body: opts.body, conversationId: conv.id,
    }).catch(() => false)
  }
  return { conversationId: conv.id, emailed }
}
