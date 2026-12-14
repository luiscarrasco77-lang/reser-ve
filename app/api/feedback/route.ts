import { NextRequest, NextResponse, after } from 'next/server'
import { and, eq } from 'drizzle-orm'
import { auth } from '@/auth'
import { getDb } from '@/lib/db'
import { feedback, posadas } from '@/lib/db/schema'
import { rateLimit, readJson } from '@/lib/http'
import { DIFICULTADES, FACILIDAD, RECOMIENDA } from '@/lib/feedback'
import { adminRecipients } from '@/lib/admin-recipients'
import { emailAdminFeedback } from '@/lib/email'

// El posadero deja su opinión sobre el registro de su posada (una por posada).
export async function POST(req: NextRequest) {
  const limited = rateLimit(req, 'feedback', 10, 60 * 60_000)
  if (limited) return limited
  const session = await auth()
  if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const userId = parseInt((session.user as any).id)
  const b = await readJson(req)
  const rating = Number.isInteger(b.rating) && b.rating >= 1 && b.rating <= 5 ? b.rating as number : null
  if (!rating) return NextResponse.json({ error: 'Elige una carita para contarnos cómo te fue' }, { status: 400 })
  const facilidad = FACILIDAD.some(f => f.id === b.facilidad) ? b.facilidad as string : null
  const dificultades = Array.isArray(b.dificultades) ? b.dificultades.filter((x: unknown) => typeof x === 'string' && DIFICULTADES.includes(x)).slice(0, DIFICULTADES.length) : []
  const recomienda = RECOMIENDA.some(r => r.id === b.recomienda) ? b.recomienda as string : null
  const falta = typeof b.falta === 'string' ? b.falta.trim().slice(0, 2000) : ''
  const comentario = typeof b.comentario === 'string' ? b.comentario.trim().slice(0, 2000) : ''
  const contactar = b.contactar === true

  const db = getDb()
  let posadaId: number | null = null
  let posadaNombre = ''
  if (typeof b.posada === 'string' && b.posada) {
    const [p] = await db.select({ id: posadas.id, nombre: posadas.nombre }).from(posadas).where(and(eq(posadas.slug, b.posada), eq(posadas.hostId, userId)))
    if (p) { posadaId = p.id; posadaNombre = p.nombre }
  }
  const [row] = await db.insert(feedback).values({
    userId, posadaId, kind: 'registro_posada', rating, facilidad,
    data: { dificultades, recomienda, falta, contactar }, comentario: comentario || null,
  }).returning({ id: feedback.id })

  // Aviso al equipo con el resumen.
  after(async () => {
    const admins = await adminRecipients()
    const body = [
      `Valoración: ${rating}/5 · Registro: ${facilidad ?? '—'} · ¿Nos recomendaría?: ${recomienda ?? '—'}`,
      dificultades.length ? `Le costó: ${dificultades.join(', ')}` : '',
      falta ? `Qué le falta a RESER-VE: ${falta}` : '',
      comentario ? `Comentario: ${comentario}` : '',
      contactar ? 'Acepta que le escribamos para hablar de su experiencia.' : '',
    ].filter(Boolean).join('\n')
    await emailAdminFeedback({ to: admins.map(a => a.email), hostName: session.user?.name ?? 'Posadero', posadaNombre, summary: body }).catch(() => false)
  })
  return NextResponse.json({ ok: true, id: row.id }, { status: 201 })
}
