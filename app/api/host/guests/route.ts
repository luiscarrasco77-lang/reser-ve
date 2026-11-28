import { NextRequest, NextResponse } from 'next/server'
import { getOwnedPosada } from '@/lib/host-auth'
import { listReservations } from '@/lib/pms'
import { round2 } from '@/lib/payments'

// Directorio de huéspedes de la posada (a partir de todas sus reservas).
export async function GET(req: NextRequest) {
  const p = await getOwnedPosada(req.nextUrl.searchParams.get('posada'))
  if (!p) return NextResponse.json({ error: 'No encontrada' }, { status: 404 })
  const list = (await listReservations(p)).filter(r => r.kind === 'manual' || r.kind === 'reserve')
  const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '')
  const map = new Map<string, { name: string; phone: string | null; email: string | null; doc: string | null; stays: number; nights: number; totalUsd: number; last: string; first: string; sources: Set<string>; keys: string[] }>()
  for (const r of list) {
    if (r.status === 'cancelada' || r.status === 'solicitud') continue
    const k = r.guestPhone ? 'p' + r.guestPhone.replace(/\D/g, '').slice(-10) : r.guestEmail ? 'e' + r.guestEmail.toLowerCase() : r.kind === 'reserve' ? 'r' + norm(r.guestName) : 'n' + norm(r.guestName)
    const g = map.get(k) ?? { name: r.guestName, phone: null, email: null, doc: null, stays: 0, nights: 0, totalUsd: 0, last: r.start, first: r.start, sources: new Set<string>(), keys: [] }
    g.stays++; g.nights += r.nights; g.totalUsd += r.totalUsd ?? 0
    g.phone ??= r.guestPhone; g.email ??= r.guestEmail; g.doc ??= r.guestDoc
    if (r.start > g.last) { g.last = r.start; g.name = r.guestName }
    if (r.start < g.first) g.first = r.start
    g.sources.add(r.source); g.keys.push(r.key)
    map.set(k, g)
  }
  const guests = [...map.values()].map(g => ({ ...g, totalUsd: round2(g.totalUsd), sources: [...g.sources] })).sort((a, b) => b.last.localeCompare(a.last))
  return NextResponse.json({ guests })
}
