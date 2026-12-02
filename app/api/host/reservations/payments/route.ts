import { NextRequest, NextResponse } from 'next/server'
import { and, desc, eq } from 'drizzle-orm'
import { auth } from '@/auth'
import { getDb } from '@/lib/db'
import { calendarBlocks, payments } from '@/lib/db/schema'
import { getOwnedPosada } from '@/lib/host-auth'
import { parseId, readJson } from '@/lib/http'
import { METHODS, round2 } from '@/lib/payments'
import { currentRate, toBs } from '@/lib/fx'

// Cobros que el posadero anota en sus reservas manuales (anticipo, saldo, pago en la posada).

async function block(posadaSlug: unknown, key: unknown) {
  const p = await getOwnedPosada(posadaSlug)
  const m = String(key ?? '').match(/^m-(\d+)$/)
  if (!p || !m) return null
  const [b] = await getDb().select().from(calendarBlocks).where(and(eq(calendarBlocks.id, parseInt(m[1])), eq(calendarBlocks.posadaId, p.id)))
  return b && b.feedId == null && b.kind !== 'cierre' ? { p, b } : null
}

// GET ?posada&key → pagos anotados
export async function GET(req: NextRequest) {
  const r = await block(req.nextUrl.searchParams.get('posada'), req.nextUrl.searchParams.get('key'))
  if (!r) return NextResponse.json({ error: 'No encontrada' }, { status: 404 })
  const rows = await getDb().select({ id: payments.id, method: payments.method, amountUsd: payments.amountUsd, amountBs: payments.amountBs, rate: payments.rate, reference: payments.reference, note: payments.note, createdAt: payments.createdAt })
    .from(payments).where(and(eq(payments.blockId, r.b.id), eq(payments.kind, 'directo'), eq(payments.status, 'confirmado'))).orderBy(desc(payments.createdAt))
  return NextResponse.json({ payments: rows })
}

// POST { posada, key, method, amountUsd | amountBs, reference, note }
export async function POST(req: NextRequest) {
  const body = await readJson(req)
  const r = await block(body.posada, body.key)
  if (!r) return NextResponse.json({ error: 'No encontrada' }, { status: 404 })
  const info = METHODS.find(m => m.key === body.method)
  if (!info) return NextResponse.json({ error: 'Elige cómo te pagó' }, { status: 400 })
  // En bolívares se puede anotar el monto en Bs: se convierte a USDT con la tasa Binance del día.
  const rate = info.bs ? await currentRate() : null
  let usd = Number(body.amountUsd)
  let bsAmount: number | null = null
  if (info.bs && Number(body.amountBs) > 0) {
    if (!rate) return NextResponse.json({ error: 'No pudimos obtener la tasa del día. Anota el monto en USDT.' }, { status: 503 })
    bsAmount = round2(Number(body.amountBs)); usd = round2(bsAmount / rate.usd)
  } else if (rate && usd > 0) bsAmount = toBs(usd, rate.usd)
  if (!(usd > 0) || usd > 1_000_000) return NextResponse.json({ error: 'Monto inválido' }, { status: 400 })
  const session = await auth()
  const [row] = await getDb().insert(payments).values({
    posadaId: r.p.id, blockId: r.b.id, kind: 'directo', method: info.key, amountUsd: round2(usd), amountBs: bsAmount, rate: rate?.usd ?? null,
    reference: String(body.reference ?? '').trim().slice(0, 80) || null, note: String(body.note ?? '').trim().slice(0, 200) || null,
    status: 'confirmado', createdBy: session?.user ? parseInt((session.user as any).id) : null, confirmedAt: new Date(),
  }).returning({ id: payments.id })
  return NextResponse.json({ ok: true, id: row.id }, { status: 201 })
}

// DELETE ?posada&key&id
export async function DELETE(req: NextRequest) {
  const sp = req.nextUrl.searchParams
  const r = await block(sp.get('posada'), sp.get('key'))
  const id = parseId(sp.get('id'))
  if (!r || !id) return NextResponse.json({ error: 'No encontrada' }, { status: 404 })
  const del = await getDb().delete(payments).where(and(eq(payments.id, id), eq(payments.blockId, r.b.id), eq(payments.kind, 'directo'))).returning({ id: payments.id })
  if (!del.length) return NextResponse.json({ error: 'No encontrado' }, { status: 404 })
  return NextResponse.json({ ok: true })
}
