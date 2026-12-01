import { NextRequest, NextResponse, after } from 'next/server'
import { and, desc, eq, isNull, or } from 'drizzle-orm'
import { auth } from '@/auth'
import { getDb } from '@/lib/db'
import { teamMessages, teamTodos, users } from '@/lib/db/schema'
import { readJson } from '@/lib/http'
import { emailTeamNotice } from '@/lib/email'

async function admin() {
  const session = await auth()
  if (!session?.user || (session.user as any).role !== 'admin') return null
  return { id: parseInt((session.user as any).id), name: session.user.name ?? 'Admin' }
}
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

// Equipo: los admins, los mensajes que me tocan (para todos, para mí o míos) y las tareas.
export async function GET() {
  const me = await admin()
  if (!me) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  const db = getDb()
  const [admins, msgs, todos] = await Promise.all([
    db.select({ id: users.id, name: users.name, email: users.email }).from(users).where(eq(users.role, 'admin')),
    db.select().from(teamMessages).where(or(isNull(teamMessages.toUserId), eq(teamMessages.toUserId, me.id), eq(teamMessages.authorId, me.id))).orderBy(desc(teamMessages.createdAt)).limit(200),
    db.select().from(teamTodos).orderBy(teamTodos.done, desc(teamTodos.createdAt)).limit(300),
  ])
  const unread = msgs.filter(m => m.authorId !== me.id && !(m.readBy ?? []).includes(me.id)).length
  return NextResponse.json({ me: me.id, admins, messages: msgs, todos, unread })
}

// Crear: { kind: 'message', body, to: 'all' | adminId } · { kind: 'todo', title, notes?, assigneeId?, dueDate? }
// Marcar leído: { kind: 'read' }
export async function POST(req: NextRequest) {
  const me = await admin()
  if (!me) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  const b = await readJson(req)
  const db = getDb()
  const admins = await db.select({ id: users.id, name: users.name, email: users.email }).from(users).where(eq(users.role, 'admin'))
  const isAdminId = (v: unknown) => admins.some(a => a.id === Number(v))

  if (b.kind === 'read') {
    const unread = await db.select({ id: teamMessages.id, readBy: teamMessages.readBy }).from(teamMessages)
      .where(or(isNull(teamMessages.toUserId), eq(teamMessages.toUserId, me.id)))
    for (const m of unread.filter(m => !(m.readBy ?? []).includes(me.id))) {
      await db.update(teamMessages).set({ readBy: [...(m.readBy ?? []), me.id] }).where(eq(teamMessages.id, m.id))
    }
    return NextResponse.json({ ok: true })
  }

  if (b.kind === 'message') {
    const body = typeof b.body === 'string' ? b.body.trim().slice(0, 4000) : ''
    if (!body) return NextResponse.json({ error: 'Escribe el mensaje' }, { status: 400 })
    const toUserId = b.to === 'all' || b.to == null || b.to === '' ? null : Number(b.to)
    if (toUserId !== null && !isAdminId(toUserId)) return NextResponse.json({ error: 'Ese admin no existe' }, { status: 400 })
    const [m] = await db.insert(teamMessages).values({ authorId: me.id, authorName: me.name, toUserId, body, readBy: [me.id] }).returning()
    const to = admins.filter(a => a.id !== me.id && (toUserId === null || a.id === toUserId)).map(a => a.email)
    after(() => emailTeamNotice({ to, fromName: me.name, kind: 'mensaje', body, forAll: toUserId === null }).then(() => {}))
    return NextResponse.json({ message: m })
  }

  if (b.kind === 'todo') {
    const title = typeof b.title === 'string' ? b.title.trim().slice(0, 200) : ''
    if (!title) return NextResponse.json({ error: 'Escribe la tarea' }, { status: 400 })
    const assigneeId = b.assigneeId && isAdminId(b.assigneeId) ? Number(b.assigneeId) : null
    const [t] = await db.insert(teamTodos).values({
      title, notes: typeof b.notes === 'string' ? b.notes.trim().slice(0, 2000) || null : null, assigneeId,
      dueDate: typeof b.dueDate === 'string' && DATE_RE.test(b.dueDate) ? b.dueDate : null,
      createdBy: me.id, createdByName: me.name,
    }).returning()
    const who = admins.find(a => a.id === assigneeId)
    if (who && who.id !== me.id) after(() => emailTeamNotice({ to: [who.email], fromName: me.name, kind: 'tarea', body: title, forAll: false }).then(() => {}))
    return NextResponse.json({ todo: t })
  }
  return NextResponse.json({ error: 'Acción inválida' }, { status: 400 })
}

// Editar tarea: { id, done?, title?, assigneeId?, dueDate?, notes? }
export async function PATCH(req: NextRequest) {
  const me = await admin()
  if (!me) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  const b = await readJson(req)
  const id = Number(b.id)
  if (!Number.isInteger(id)) return NextResponse.json({ error: 'Tarea inválida' }, { status: 400 })
  const db = getDb()
  const set: Partial<typeof teamTodos.$inferInsert> = {}
  if (typeof b.done === 'boolean') Object.assign(set, b.done ? { done: true, doneBy: me.id, doneAt: new Date() } : { done: false, doneBy: null, doneAt: null })
  if (typeof b.title === 'string' && b.title.trim()) set.title = b.title.trim().slice(0, 200)
  if ('notes' in b) set.notes = typeof b.notes === 'string' ? b.notes.trim().slice(0, 2000) || null : null
  if ('dueDate' in b) set.dueDate = typeof b.dueDate === 'string' && DATE_RE.test(b.dueDate) ? b.dueDate : null
  if ('assigneeId' in b) {
    const ok = b.assigneeId ? (await db.select({ id: users.id }).from(users).where(and(eq(users.id, Number(b.assigneeId)), eq(users.role, 'admin'))))[0] : null
    set.assigneeId = ok ? ok.id : null
  }
  if (!Object.keys(set).length) return NextResponse.json({ error: 'Nada que guardar' }, { status: 400 })
  const [t] = await db.update(teamTodos).set(set).where(eq(teamTodos.id, id)).returning()
  return NextResponse.json({ todo: t })
}

// Borrar: ?todo=ID  o  ?message=ID (solo mensajes propios)
export async function DELETE(req: NextRequest) {
  const me = await admin()
  if (!me) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  const db = getDb()
  const todo = Number(req.nextUrl.searchParams.get('todo'))
  const message = Number(req.nextUrl.searchParams.get('message'))
  if (Number.isInteger(todo) && todo > 0) await db.delete(teamTodos).where(eq(teamTodos.id, todo))
  else if (Number.isInteger(message) && message > 0) await db.delete(teamMessages).where(and(eq(teamMessages.id, message), eq(teamMessages.authorId, me.id)))
  else return NextResponse.json({ error: 'Nada que borrar' }, { status: 400 })
  return NextResponse.json({ ok: true })
}

