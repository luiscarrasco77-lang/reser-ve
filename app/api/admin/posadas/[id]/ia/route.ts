import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import { parseId, readJson } from '@/lib/http'
import { analyzePosada, avisarFaltantes } from '@/lib/posada-ai-review'

export const maxDuration = 60

// Admin: analizar una posada con la IA o avisar al posadero de lo que le falta.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth()
  if (!session?.user || (session.user as any).role !== 'admin') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  const posadaId = parseId((await params).id)
  if (!posadaId) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  const { action } = await readJson(req)
  if (action === 'analyze') {
    const review = await analyzePosada(posadaId)
    if (!review) return NextResponse.json({ error: 'La IA no pudo analizar esta posada ahora. Inténtalo de nuevo en un momento.' }, { status: 502 })
    return NextResponse.json({ ok: true, aiReview: review })
  }
  if (action === 'avisar') {
    const r = await avisarFaltantes(posadaId, { force: true, adminId: parseInt((session.user as any).id) })
    if (!r.sent) return NextResponse.json({ error: `No se envió: ${r.reason}` }, { status: 400 })
    return NextResponse.json({ ok: true })
  }
  return NextResponse.json({ error: 'Acción inválida' }, { status: 400 })
}
