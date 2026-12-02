import { createHash, randomBytes } from 'crypto'
import { eq } from 'drizzle-orm'
import { getDb } from './db'
import { users } from './db/schema'
import { SITE_URL } from './constants'
import { emailVerifyAccount } from './email'

export const VERIFY_HOURS = 48
const hash = (t: string) => createHash('sha256').update(t).digest('hex')

// Crea un enlace nuevo (invalida el anterior) y envía el correo de confirmación.
export async function sendVerification(userId: number): Promise<boolean> {
  const db = getDb()
  const [u] = await db.select({ email: users.email, name: users.name, emailVerifiedAt: users.emailVerifiedAt }).from(users).where(eq(users.id, userId))
  if (!u || u.emailVerifiedAt) return false
  const token = randomBytes(32).toString('hex')
  await db.update(users).set({ verifyTokenHash: hash(token), verifySentAt: new Date() }).where(eq(users.id, userId))
  return emailVerifyAccount({ email: u.email, name: u.name, verifyUrl: `${SITE_URL}/verificar?token=${token}` }).catch(() => false)
}

// Confirma el correo con el token del enlace. Devuelve el resultado para mostrarlo.
export async function confirmVerification(token: string): Promise<'ok' | 'vencido' | 'invalido'> {
  if (!/^[a-f0-9]{64}$/.test(token)) return 'invalido'
  const db = getDb()
  const [u] = await db.select({ id: users.id, sentAt: users.verifySentAt }).from(users).where(eq(users.verifyTokenHash, hash(token)))
  if (!u) return 'invalido'
  if (!u.sentAt || Date.now() - u.sentAt.getTime() > VERIFY_HOURS * 3600_000) return 'vencido'
  await db.update(users).set({ emailVerifiedAt: new Date(), verifyTokenHash: null }).where(eq(users.id, u.id))
  return 'ok'
}

// ¿Puede este usuario usar funciones de cuenta? (admins siempre; sin BD, sí).
export async function isEmailVerified(userId: number): Promise<boolean> {
  if (!process.env.DATABASE_URL) return true
  const [u] = await getDb().select({ v: users.emailVerifiedAt, role: users.role }).from(users).where(eq(users.id, userId))
  return !!u && (u.role === 'admin' || !!u.v)
}
