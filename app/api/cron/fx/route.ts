import { NextRequest, NextResponse } from 'next/server'
import { refreshBinance, refreshRates } from '@/lib/fx'

// Fija la tasa Binance del día (con la que se cobra en Bs) y guarda la BCV como referencia.
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET
  if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const [binance, bcv] = await Promise.all([refreshBinance(true), refreshRates().catch(() => [])])
  return NextResponse.json({ ok: true, binance, bcv })
}
