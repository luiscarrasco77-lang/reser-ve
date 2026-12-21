import { del } from '@vercel/blob'
import { eq } from 'drizzle-orm'
import { getDb } from './db'
import { users } from './db/schema'

export const AVATAR_DIR = 'avatares/'

// Borra del almacenamiento una foto de perfil anterior. Solo toca nuestra carpeta de avatares:
// nunca fotos de posadas ni direcciones externas. Si falla, no interrumpe lo demás.
export async function borrarArchivoAvatar(url: string | null | undefined) {
  if (!url || !process.env.BLOB_READ_WRITE_TOKEN) return
  try {
    if (!new URL(url).pathname.startsWith('/' + AVATAR_DIR)) return
    await del(url)
  } catch (e) {
    console.error('[avatar] no se pudo borrar la foto anterior', e)
  }
}

// Cambia (o quita, con null) la foto de un usuario y borra la anterior. Devuelve false si no existe.
export async function ponerAvatar(userId: number, url: string | null) {
  const db = getDb()
  const [antes] = await db.select({ avatarUrl: users.avatarUrl }).from(users).where(eq(users.id, userId))
  if (!antes) return false
  await db.update(users).set({ avatarUrl: url }).where(eq(users.id, userId))
  if (antes.avatarUrl !== url) await borrarArchivoAvatar(antes.avatarUrl)
  return true
}
