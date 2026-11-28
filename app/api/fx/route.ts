import { NextResponse } from 'next/server'
import { currentRate } from '@/lib/fx'

// Tasa del día con la que RESER-VE cobra en bolívares (Binance P2P, fijada cada mañana).
export async function GET() {
  const rate = await currentRate()
  if (!rate) return NextResponse.json({ error: 'Tasa no disponible' }, { status: 503 })
  return NextResponse.json(rate, { headers: { 'Cache-Control': 'public, s-maxage=600, stale-while-revalidate=3600' } })
}
