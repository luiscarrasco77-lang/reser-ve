import { sendWelcomePromoMessage } from '@/lib/welcome'
import { NextRequest, NextResponse, after } from 'next/server'
import { rateLimit, readJson } from '@/lib/http'
import { getDb } from '@/lib/db'
import { users } from '@/lib/db/schema'
import { eq } from 'drizzle-orm'
import bcrypt from 'bcryptjs'
import { emailWelcome } from '@/lib/email'
import { cleanProfileInput } from '@/lib/profile'
import { sendVerification } from '@/lib/email-verify'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export async function POST(req: NextRequest) {
  const limited = rateLimit(req, 'register', 10, 60 * 60_000)
  if (limited) return limited
  const body = await readJson(req)
  const { name, email, password, role } = body
  if (typeof name !== 'string' || typeof email !== 'string' || typeof password !== 'string' || !name.trim() || !email || !password) return NextResponse.json({ error: 'Faltan campos' }, { status: 400 })

  // Never trust the client for privilege: only traveler/host can self-register.
  // Admins are promoted server-side via scripts/make-admin.ts.
  const safeRole = role === 'host' ? 'host' : 'traveler'

  const cleanName = name.trim().slice(0, 80)
  const cleanEmail = String(email).trim().toLowerCase()
  if (!EMAIL_RE.test(cleanEmail)) return NextResponse.json({ error: 'Email inválido' }, { status: 400 })
  if (password.length < 8 || password.length > 128) return NextResponse.json({ error: 'La contraseña debe tener entre 8 y 128 caracteres' }, { status: 400 })

  const db = getDb()
  const [existing] = await db.select().from(users).where(eq(users.email, cleanEmail))
  if (existing) return NextResponse.json({ error: 'Email ya registrado' }, { status: 400 })

  // Perfil: edad (18+), residencia y, para posaderos, su rol en la posada.
  const prof = cleanProfileInput(body)
  if (!prof.birthDate) return NextResponse.json({ error: 'Indica tu fecha de nacimiento (debes ser mayor de edad)' }, { status: 400 })
  if (!prof.country) return NextResponse.json({ error: 'Indica tu país de residencia' }, { status: 400 })
  if (!prof.phone) return NextResponse.json({ error: 'Escribe tu teléfono o WhatsApp' }, { status: 400 })
  if (prof.country === 'Venezuela' && !prof.region) return NextResponse.json({ error: 'Indica tu estado de residencia' }, { status: 400 })
  if (safeRole === 'host' && !prof.perfil?.rolPosada) return NextResponse.json({ error: 'Cuéntanos cuál es tu rol en la posada' }, { status: 400 })

  const passwordHash = await bcrypt.hash(password, 12)
  const [user] = await db.insert(users).values({ name: cleanName, email: cleanEmail, passwordHash, role: safeRole, ...prof, lastLoginAt: new Date() }).returning()

  // Correo de bienvenida tras responder (after mantiene viva la función hasta enviarlo).
  // Primero confirmar el correo (como las plataformas grandes); luego la bienvenida.
  after(async () => {
    await sendVerification(user.id)
    await emailWelcome({ email: user.email, name: user.name, role: user.role })
    await sendWelcomePromoMessage(user).catch(e => console.error('[bienvenida]', e))
  })

  return NextResponse.json({ id: user.id, name: user.name, email: user.email, role: user.role }, { status: 201 })
}
