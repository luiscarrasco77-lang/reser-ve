import { forViewer } from '@/lib/internal-messages'
import { NextRequest, NextResponse, after } from 'next/server'
import { readJson, rateLimit } from '@/lib/http'
import { emailNewMessage } from '@/lib/email'
import { getDb } from '@/lib/db'
import { conversations, messages, users, bookings, posadas } from '@/lib/db/schema'
import { auth } from '@/auth'
import { eq, or, desc } from 'drizzle-orm'
import { generateVeraReply } from '@/lib/vera'
import { MAX_MESSAGE } from '@/lib/constants'

export async function GET() {
  const session = await auth()
  if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const userId = parseInt((session.user as any).id)
  const role = (session.user as any).role
  const db = getDb()

  // Admins see all support conversations; others see their own
  let rows
  if (role === 'admin') {
    rows = await db.select().from(conversations).orderBy(desc(conversations.lastMessageAt))
  } else {
    rows = await db.select().from(conversations)
      .where(or(eq(conversations.userId, userId), eq(conversations.hostId, userId)))
      .orderBy(desc(conversations.lastMessageAt))
  }

  // Enrich with last message + unread count + participant names
  const enriched = await Promise.all(rows.map(async (conv) => {
    const [rawLast] = await db.select().from(messages)
      .where(eq(messages.conversationId, conv.id))
      .orderBy(desc(messages.createdAt))
      .limit(1)
    const [lastMsg] = rawLast ? forViewer([rawLast], role === 'admin') : []

    const unread = (await db.select().from(messages)
      .where(eq(messages.conversationId, conv.id))).filter(
        m => !m.readAt && m.senderId !== userId
      ).length

    // Get participant names
    const [user1] = await db.select({ name: users.name }).from(users).where(eq(users.id, conv.userId))
    const host = conv.hostId
      ? (await db.select({ name: users.name }).from(users).where(eq(users.id, conv.hostId)))[0]
      : null

    // Get booking/posada info for booking conversations
    let posadaNombre: string | null = null
    if (conv.bookingId) {
      const [bk] = await db.select({ posadaId: bookings.posadaId }).from(bookings).where(eq(bookings.id, conv.bookingId!))
      if (bk) {
        const [pos] = await db.select({ nombre: posadas.nombre }).from(posadas).where(eq(posadas.id, bk.posadaId))
        posadaNombre = pos?.nombre ?? null
      }
    }

    return {
      ...conv,
      lastMessage: lastMsg ?? null,
      unread,
      userName: user1?.name ?? 'Usuario',
      hostName: host?.name ?? null,
      posadaNombre,
    }
  }))

  return NextResponse.json(enriched)
}

export async function POST(req: NextRequest) {
  const limited = rateLimit(req, 'ticket', 5, 60 * 60_000)
  if (limited) return limited
  const session = await auth()
  if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const userId = parseInt((session.user as any).id)
  const payload = await readJson(req)
  const subject = String(payload.subject ?? '').trim().slice(0, 150)
  const body = String(payload.body ?? '').trim()

  // Esta ruta solo abre tickets de soporte. Los chats con posaderos se abren desde
  // /api/conversations/with-host, que deriva el posadero de la posada (nunca del cliente).
  if (payload.type !== 'support') return NextResponse.json({ error: 'Tipo de conversación inválido' }, { status: 400 })
  if (!subject || !body) return NextResponse.json({ error: 'Faltan campos requeridos' }, { status: 400 })
  if (body.length > MAX_MESSAGE) return NextResponse.json({ error: `El mensaje no puede superar ${MAX_MESSAGE} caracteres` }, { status: 400 })

  const db = getDb()
  const type = 'support' as const
  const [conv] = await db.insert(conversations).values({
    type,
    bookingId: null,
    userId,
    hostId: null,
    subject,
    lastMessageAt: new Date(),
  }).returning()

  // Insert the first message
  const userName = session.user.name ?? 'Usuario'
  const userRole = (session.user as any).role ?? 'traveler'
  await db.insert(messages).values({
    conversationId: conv.id,
    senderId: userId,
    senderName: userName,
    senderRole: userRole,
    body,
  })

  // Avisa a los admins del nuevo ticket.
  after(async () => {
    const admins = await db.select({ email: users.email, name: users.name }).from(users).where(eq(users.role, 'admin'))
    await Promise.all(admins.map(a => emailNewMessage({
      recipientEmail: a.email, recipientName: a.name, senderName: userName,
      subject: `[Soporte] ${subject}`, body, conversationId: conv.id,
    })))
  })

  // En tickets de soporte, Vera (IA) responde de inmediato al primer mensaje.
  if (type === 'support') {
    await generateVeraReply(conv.id)
  }

  return NextResponse.json(conv, { status: 201 })
}
