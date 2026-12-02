import { eq } from 'drizzle-orm'
import { getDb } from './db'
import { users } from './db/schema'

// Destinatarios de los avisos al equipo (posadas por revisar, moderación, tickets de soporte).
// Si ADMIN_NOTIFY_EMAILS está definida (lista separada por comas, p. ej. reservas@reser-ve.com),
// los avisos van SOLO a esas direcciones y no a los correos personales de los admins.
// Los admins siguen entrando al panel igual; esto solo cambia a dónde llegan los correos.
export async function adminRecipients(): Promise<{ email: string; name: string }[]> {
  const fromEnv = process.env.ADMIN_NOTIFY_EMAILS?.split(',').map(s => s.trim()).filter(Boolean) ?? []
  if (fromEnv.length) return fromEnv.map(email => ({ email, name: 'Equipo RESER-VE' }))
  const rows = await getDb().select({ email: users.email, name: users.name }).from(users).where(eq(users.role, 'admin'))
  return rows.map(r => ({ email: r.email, name: r.name ?? 'Equipo RESER-VE' }))
}
