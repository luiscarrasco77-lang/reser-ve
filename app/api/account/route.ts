import { NextRequest, NextResponse } from 'next/server'
import { eq } from 'drizzle-orm'
import bcrypt from 'bcryptjs'
import { auth } from '@/auth'
import { getDb } from '@/lib/db'
import { users } from '@/lib/db/schema'
import { readJson, rateLimit } from '@/lib/http'
import { cleanProfileInput } from '@/lib/profile'
import { anonymizeUser, deletionBlockers } from '@/lib/delete-account'

const blockers = deletionBlockers

export async function GET() {
  const session = await auth()
  if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const userId = parseInt((session.user as any).id)
  const [u] = await getDb().select({ name: users.name, avatarUrl: users.avatarUrl, email: users.email, role: users.role, createdAt: users.createdAt, birthDate: users.birthDate, country: users.country, region: users.region, phone: users.phone, howHeard: users.howHeard, marketingOptIn: users.marketingOptIn, perfil: users.perfil }).from(users).where(eq(users.id, userId))
  return NextResponse.json({ user: u, ...(await blockers(userId)) })
}

// Actualiza el perfil (Mi cuenta): nombre, fecha de nacimiento, residencia, teléfono y preferencias.
export async function PATCH(req: NextRequest) {
  const session = await auth()
  if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const userId = parseInt((session.user as any).id)
  const body = await readJson(req)
  const prof = cleanProfileInput(body)
  if ('birthDate' in body && body.birthDate && !prof.birthDate) return NextResponse.json({ error: 'Revisa tu fecha de nacimiento (debes ser mayor de edad)' }, { status: 400 })
  const name = typeof body.name === 'string' && body.name.trim() ? body.name.trim().slice(0, 80) : undefined
  await getDb().update(users).set({ ...prof, ...(name ? { name } : {}) }).where(eq(users.id, userId))
  return NextResponse.json({ ok: true })
}

// Elimina la cuenta. Los datos personales se borran o anonimizan; el historial de reservas
// y mensajes se conserva sin datos personales (lo necesitan la otra parte y la contabilidad).
export async function DELETE(req: NextRequest) {
  const limited = rateLimit(req, 'delete-account', 5, 60 * 60_000)
  if (limited) return limited
  const session = await auth()
  if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const userId = parseInt((session.user as any).id)
  const role = (session.user as any).role
  const { password } = await readJson(req)
  const db = getDb()
  const [u] = await db.select().from(users).where(eq(users.id, userId))
  if (!u) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (typeof password !== 'string' || !u.passwordHash || !(await bcrypt.compare(password, u.passwordHash))) {
    return NextResponse.json({ error: 'La contraseña no es correcta' }, { status: 400 })
  }
  if (role === 'admin') {
    const admins = await db.select({ id: users.id }).from(users).where(eq(users.role, 'admin'))
    if (admins.length <= 1) return NextResponse.json({ error: 'Eres el único admin: nombra a otro admin antes de eliminar tu cuenta.' }, { status: 400 })
  }
  const b = await blockers(userId)
  if (b.activeBookings > 0 || b.activePosadas.length > 0) {
    return NextResponse.json({ error: 'Primero cancela tus reservas activas y pausa tus posadas.', ...b }, { status: 409 })
  }

  await anonymizeUser(userId)
  return NextResponse.json({ ok: true })
}
