import { NextRequest, NextResponse } from 'next/server'
import { refreshRates } from '@/lib/fx'

// Actualiza la tasa BCV (el BCV publica por la tarde la del próximo día hábil).
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET
  if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  return NextResponse.json({ ok: true, rates: await refreshRates() })
}
