import { NextResponse } from 'next/server'
import { and, eq, ne } from 'drizzle-orm'
import { auth } from '@/auth'
import { getDb } from '@/lib/db'
import { posadas } from '@/lib/db/schema'
import { analyzePosada } from '@/lib/posada-ai-review'

export const maxDuration = 300

// Admin: analiza con la IA todas las posadas reales (no las de demostración), de 3 en 3.
export async function POST() {
  const session = await auth()
  if (!session?.user || (session.user as any).role !== 'admin') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  const rows = await getDb().select({ id: posadas.id }).from(posadas).where(and(eq(posadas.isDemo, false), ne(posadas.status, 'draft')))
  let ok = 0, fail = 0
  for (let i = 0; i < rows.length; i += 3) {
    const res = await Promise.all(rows.slice(i, i + 3).map(r => analyzePosada(r.id).catch(() => null)))
    res.forEach(r => r ? ok++ : fail++)
  }
  return NextResponse.json({ ok, fail, total: rows.length })
}
