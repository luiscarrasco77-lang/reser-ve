import { NextResponse } from 'next/server'
import { currentRate } from '@/lib/fx'

// Tasa oficial BCV vigente (Bs por USD y por EUR).
export async function GET() {
  const rate = await currentRate()
  if (!rate) return NextResponse.json({ error: 'Tasa no disponible' }, { status: 503 })
  return NextResponse.json(rate, { headers: { 'Cache-Control': 'public, s-maxage=600, stale-while-revalidate=3600' } })
}
