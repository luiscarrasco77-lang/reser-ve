import { NextRequest, NextResponse } from 'next/server'
import { rateLimit } from '@/lib/http'

async function nominatim(q: string): Promise<unknown[] | null> {
  const url =
    `https://nominatim.openstreetmap.org/search?` +
    `q=${encodeURIComponent(q)}` +
    `&countrycodes=ve&format=json&limit=8&addressdetails=1&accept-language=es`
  const res = await fetch(url, {
    headers: {
      'User-Agent': 'RESER-VE/1.0 (https://reser-ve.com; hola@reser-ve.com)',
      'Accept': 'application/json',
      'Referer': 'https://reser-ve.com',
    },
    next: { revalidate: 3600 }, // cache 1h
  })
  if (!res.ok) return null
  const data = await res.json()
  return Array.isArray(data) ? data : []
}

// Busca una dirección en Venezuela. OpenStreetMap es estricto con direcciones largas
// ("Calle X, sector Y, pueblo Z"): si no encuentra nada, prueba con versiones más cortas.
export async function GET(req: NextRequest) {
  const limited = rateLimit(req, 'geocode', 60, 60_000)
  if (limited) return limited
  const q = req.nextUrl.searchParams.get('q')?.slice(0, 120).trim()
  if (!q) return NextResponse.json([], { status: 400 })

  const parts = q.split(',').map(s => s.trim()).filter(Boolean)
  try {
    const first = await nominatim(q)
    if (first === null) return NextResponse.json([], { status: 502 })
    if (first.length || parts.length < 2) return NextResponse.json(first)
    // Sin resultados: lo más concreto (antes de la primera coma) y la zona (después), y se ofrecen ambos.
    const out: unknown[] = []
    for (const t of [parts[0], parts.slice(1).join(', ')]) {
      const d = await nominatim(t)
      if (d?.length) out.push(...d.slice(0, 4))
    }
    return NextResponse.json(out)
  } catch {
    return NextResponse.json([], { status: 500 })
  }
}
