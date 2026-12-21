import NextAuth from 'next-auth'
import CredentialsProvider from 'next-auth/providers/credentials'
import Google from 'next-auth/providers/google'
import { DrizzleAdapter } from '@auth/drizzle-adapter'
import { getDb } from '@/lib/db'
import { users } from '@/lib/db/schema'
import { eq } from 'drizzle-orm'
import bcrypt from 'bcryptjs'

// Intentos de inicio de sesión recientes (ventana de 15 minutos).
const attempts = new Map<string, number[]>()
function tooManyAttempts(key: string, max: number) {
  const now = Date.now()
  const list = (attempts.get(key) ?? []).filter(t => now - t < 15 * 60_000)
  list.push(now)
  attempts.set(key, list)
  if (attempts.size > 10_000) attempts.clear()
  return list.length > max
}

// Only build the adapter when DATABASE_URL is present (guards against build-time crash)
const adapter = process.env.DATABASE_URL ? DrizzleAdapter(getDb()) : undefined

export const { handlers, signIn, signOut, auth } = NextAuth({
  adapter,
  session: { strategy: 'jwt' },
  pages: {
    signIn: '/login',
  },
  providers: [
    // Google OAuth disabled for now — will re-enable later
    // Google({
    //   clientId: process.env.GOOGLE_CLIENT_ID,
    //   clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    //   authorization: {
    //     params: {
    //       prompt: 'select_account',
    //     },
    //   },
    // }),
    CredentialsProvider({
      name: 'credentials',
      credentials: {
        email: { label: 'Email', type: 'email' },
        password: { label: 'Contraseña', type: 'password' },
      },
      async authorize(credentials, request) {
        if (!credentials?.email || !credentials?.password) return null
        if (!process.env.DATABASE_URL) return null
        const db = getDb()
        const email = String(credentials.email).trim().toLowerCase()
        // Freno a los intentos de adivinar contraseñas: por correo y por IP.
        const ip = (request?.headers?.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'anon'
        if (tooManyAttempts(`e:${email}`, 8) || tooManyAttempts(`i:${ip}`, 30)) return null
        const [user] = await db.select().from(users).where(eq(users.email, email))
        if (!user || !user.passwordHash) return null
        const ok = await bcrypt.compare(credentials.password as string, user.passwordHash)
        if (!ok) return null
        attempts.delete(`e:${email}`)
        // Para el CRM: última vez que entró (si falla, no impide el inicio de sesión).
        await db.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, user.id)).catch(() => {})
        return { id: String(user.id), name: user.name, email: user.email, role: user.role }
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      // En el login inicial viene el usuario.
      if (user) {
        token.id = (user as any).id ?? user.id
        token.role = (user as any).role
      }
      // El rol se relee de la BD en cada comprobación: así, promover o quitar admin
      // surte efecto de inmediato (sin esperar a que caduque el token).
      if (token.email && process.env.DATABASE_URL) {
        try {
          const [u] = await getDb()
            .select({ id: users.id, role: users.role, emailVerifiedAt: users.emailVerifiedAt, avatarUrl: users.avatarUrl })
            .from(users)
            .where(eq(users.email, String(token.email).toLowerCase()))
          if (!u) return null // cuenta borrada → cerrar sesión
          token.id = String(u.id)
          token.role = u.role
          token.picture = u.avatarUrl
          token.emailVerified = !!u.emailVerifiedAt
        } catch {
          // Si la BD falla, se mantiene el rol del token.
        }
      }
      if (!token.role) token.role = 'traveler'
      return token
    },
    async session({ session, token }) {
      if (session.user) {
        (session.user as any).id = token.id
        ;(session.user as any).role = token.role
        session.user.image = token.picture ?? null
        // Sin dato (token viejo o sin BD) se considera verificado, para no bloquear a nadie por error.
        ;(session.user as any).emailVerified = token.emailVerified !== false
      }
      return session
    },
  },
})
