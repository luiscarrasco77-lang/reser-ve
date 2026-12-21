import { and, eq, inArray, or } from 'drizzle-orm'
import { borrarArchivoAvatar } from './avatar'
import { getDb } from './db'
import { bookings, favorites, messages, passwordResets, posadas, reviews, users } from './db/schema'

// Qué impide borrar una cuenta: reservas activas (como huésped o en sus posadas) y posadas publicadas o en revisión.
export async function deletionBlockers(userId: number) {
  const db = getDb()
  const mine = await db.select({ id: posadas.id, nombre: posadas.nombre, status: posadas.status }).from(posadas).where(eq(posadas.hostId, userId))
  const activePosadas = mine.filter(p => p.status === 'active' || p.status === 'pending_review')
  const ids = mine.map(p => p.id)
  const active = await db.select({ id: bookings.id }).from(bookings).where(and(
    inArray(bookings.status, ['pending', 'confirmed']),
    ids.length ? or(eq(bookings.guestId, userId), inArray(bookings.posadaId, ids)) : eq(bookings.guestId, userId),
  ))
  return { activeBookings: active.length, activePosadas: activePosadas.map(p => p.nombre) }
}

// Borra los datos personales y anonimiza la cuenta. El historial de reservas y mensajes se conserva
// sin datos personales (lo necesitan la otra parte y la contabilidad). Sus posadas quedan suspendidas.
export async function anonymizeUser(userId: number, note = 'Cuenta del posadero eliminada.') {
  const db = getDb()
  const [u] = await db.select({ email: users.email, avatarUrl: users.avatarUrl }).from(users).where(eq(users.id, userId))
  if (!u) return false
  await db.delete(favorites).where(eq(favorites.userId, userId))
  await db.delete(passwordResets).where(eq(passwordResets.email, u.email))
  await db.update(posadas).set({ status: 'suspended', reviewNotes: note, updatedAt: new Date() }).where(eq(posadas.hostId, userId))
  await db.update(messages).set({ senderName: 'Usuario eliminado' }).where(eq(messages.senderId, userId))
  await db.update(reviews).set({ authorName: 'Usuario eliminado', authorCountry: null }).where(eq(reviews.authorId, userId))
  await db.update(users).set({
    name: 'Usuario eliminado', email: `eliminado-${userId}-${Date.now()}@reserve.test`,
    passwordHash: null, phone: null, country: null, avatarUrl: null, role: 'traveler',
    birthDate: null, region: null, howHeard: null, marketingOptIn: false, perfil: {}, crmTags: [], crmStage: null,
    verifyTokenHash: null,
  }).where(eq(users.id, userId))
  await borrarArchivoAvatar(u.avatarUrl)
  return true
}
