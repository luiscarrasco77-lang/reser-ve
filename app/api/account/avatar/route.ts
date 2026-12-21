import { NextRequest, NextResponse } from 'next/server'
import { put } from '@vercel/blob'
import { auth } from '@/auth'
import { rateLimit } from '@/lib/http'
import { AVATAR_DIR, borrarArchivoAvatar, ponerAvatar } from '@/lib/avatar'

// Foto de perfil. El navegador la recorta a un cuadrado y la convierte a JPEG (lib/upload-image.ts),
// lo que además elimina la ubicación GPS que guardan los teléfonos.
export async function POST(req: NextRequest) {
  const session = await auth()
  if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const limited = rateLimit(req, 'avatar', 20, 60 * 60_000)
  if (limited) return limited
  if (!process.env.BLOB_READ_WRITE_TOKEN) return NextResponse.json({ error: 'No se pudo subir la foto. Inténtalo de nuevo.' }, { status: 503 })

  const file = (await req.formData().catch(() => null))?.get('file')
  if (!(file instanceof File)) return NextResponse.json({ error: 'Falta la imagen' }, { status: 400 })
  if (file.size > 1024 * 1024) return NextResponse.json({ error: 'La foto es demasiado pesada. Prueba con otra o redúcela.' }, { status: 400 })
  const head = new Uint8Array(await file.slice(0, 3).arrayBuffer())
  if (head[0] !== 0xff || head[1] !== 0xd8 || head[2] !== 0xff) return NextResponse.json({ error: 'El archivo no es una imagen válida' }, { status: 400 })

  let url: string
  try {
    // Nombre al azar: la dirección pública no revela de quién es la foto.
    url = (await put(`${AVATAR_DIR}${crypto.randomUUID()}.jpg`, file, { access: 'public', contentType: 'image/jpeg' })).url
  } catch (e) {
    console.error('[avatar]', e)
    return NextResponse.json({ error: 'No se pudo subir la foto. Inténtalo de nuevo.' }, { status: 500 })
  }
  try {
    if (!(await ponerAvatar(parseInt((session.user as any).id), url))) throw new Error('usuario no encontrado')
  } catch (e) {
    console.error('[avatar]', e)
    await borrarArchivoAvatar(url)
    return NextResponse.json({ error: 'No se pudo subir la foto. Inténtalo de nuevo.' }, { status: 500 })
  }
  return NextResponse.json({ url })
}

export async function DELETE() {
  const session = await auth()
  if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  await ponerAvatar(parseInt((session.user as any).id), null)
  return NextResponse.json({ ok: true })
}
