import { NextRequest, NextResponse } from 'next/server'
import { rateLimit } from '@/lib/http'

type Hit = { display_name: string; lat: string; lon: string }

async function nominatim(q: string): Promise<Hit[] | null> {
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
    signal: AbortSignal.timeout(8000),
    next: { revalidate: 3600 }, // cache 1h
  })
  if (!res.ok) return null
  const data = await res.json()
  return Array.isArray(data) ? data : []
}

// Sugerencias mientras se escribe (Photon, de Komoot: permite autocompletar; Nominatim no).
// Limitado a Venezuela y con preferencia por la zona que se está mirando en el mapa.
async function photon(q: string, lat?: number, lon?: number): Promise<Hit[] | null> {
  const bias = Number.isFinite(lat) && Number.isFinite(lon) ? `&lat=${lat}&lon=${lon}` : ''
  const res = await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=6&bbox=-73.5,0.5,-59.5,12.5${bias}`, {
    headers: { 'User-Agent': 'RESER-VE/1.0 (https://reser-ve.com)' },
    signal: AbortSignal.timeout(8000),
    next: { revalidate: 3600 },
  })
  if (!res.ok) return null
  const data = await res.json().catch(() => null)
  const feats: any[] = Array.isArray(data?.features) ? data.features : [] // eslint-disable-line @typescript-eslint/no-explicit-any
  const seen = new Set<string>()
  return feats.map(f => {
    const p = f.properties ?? {}
    const parts = [p.name, p.street && p.street !== p.name ? `${p.street}${p.housenumber ? ' ' + p.housenumber : ''}` : null, p.district, p.city ?? p.county, p.state].filter(Boolean)
    return { display_name: [...new Set(parts)].join(', '), lat: String(f.geometry?.coordinates?.[1]), lon: String(f.geometry?.coordinates?.[0]) }
  }).filter(h => h.display_name && !seen.has(h.display_name) && seen.add(h.display_name))
}

// Busca una dirección en Venezuela. ?sugerir=1 → sugerencias al escribir.
// OpenStreetMap es estricto con direcciones largas: si no encuentra nada, prueba por partes.
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams
  // ?reverse=1&lat=…&lon=… → nombre del sitio (para confirmar dónde quedó el pin).
  if (sp.get('reverse') === '1') {
    const limited = rateLimit(req, 'geocode-r', 40, 60_000)
    if (limited) return limited
    const lat = parseFloat(sp.get('lat') ?? ''), lon = parseFloat(sp.get('lon') ?? '')
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return NextResponse.json({ lugar: '' }, { status: 400 })
    try {
      const r = await fetch(`https://nominatim.openstreetmap.org/reverse?lat=${lat.toFixed(5)}&lon=${lon.toFixed(5)}&format=json&zoom=17&accept-language=es`, {
        headers: { 'User-Agent': 'RESER-VE/1.0 (https://reser-ve.com; hola@reser-ve.com)', Accept: 'application/json', Referer: 'https://reser-ve.com' },
        signal: AbortSignal.timeout(8000),
    next: { revalidate: 86400 },
      })
      const d = r.ok ? await r.json().catch(() => null) : null
      // Solo las primeras partes (calle, sector, pueblo): el país y el código postal sobran.
      const parts = String(d?.display_name ?? '').split(',').map((x: string) => x.trim()).filter((x: string) => x && !/^\d+$/.test(x) && x !== 'Venezuela')
      return NextResponse.json({ lugar: parts.slice(0, 4).join(', ') })
    } catch {
      return NextResponse.json({ lugar: '' })
    }
  }
  const sugerir = sp.get('sugerir') === '1'
  const limited = rateLimit(req, sugerir ? 'geocode-s' : 'geocode', sugerir ? 120 : 60, 60_000)
  if (limited) return limited
  const q = sp.get('q')?.slice(0, 120).trim()
  if (!q) return NextResponse.json([], { status: 400 })

  try {
    if (sugerir) {
      const lat = parseFloat(sp.get('lat') ?? ''), lon = parseFloat(sp.get('lon') ?? '')
      const first = (await photon(q, lat, lon)) ?? []
      if (first.length) return NextResponse.json(first)
      // Calle + lugar juntos ("camino real playa el agua") no da resultados: prueba por partes
      // (lo de después y lo de antes de la coma, o el final y el principio de lo escrito).
      const words = q.split(/\s+/).filter(Boolean)
      const parts = q.includes(',') ? q.split(',').map(x => x.trim()).filter(Boolean) : []
      const cands = new Set<string>(parts.length > 1 ? parts : [])
      for (let k = words.length - 1; k >= 2 && cands.size < 6; k--) { cands.add(words.slice(-k).join(' ')); cands.add(words.slice(0, k).join(' ')) }
      const res = await Promise.all([...cands].slice(0, 6).map(c => photon(c, lat, lon).catch(() => null)))
      // Orden: las que contienen más palabras de lo escrito (la última puede estar a medias: "ag" → "Agua").
      const norm = (x: string) => x.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      const qw = norm(q).split(/[\s,]+/).filter(w => w.length >= 2)
      const score = (h: Hit) => {
        const dw = norm(h.display_name).split(/[\s,]+/)
        return qw.reduce((n, w, i) => { const last = i === qw.length - 1; return n + (dw.some(d => (last ? d.startsWith(w) : d === w)) ? (last ? 3 : w.length >= 4 ? 2 : 1) : 0) }, 0)
      }
      const out: Hit[] = []
      for (const d of res) for (const h of d ?? []) if (!out.some(o => o.display_name === h.display_name)) out.push(h)
      return NextResponse.json(out.map(h => ({ h, s: score(h) })).sort((a, b) => b.s - a.s).slice(0, 6).map(x => x.h))
    }
    const parts = q.split(',').map(s => s.trim()).filter(Boolean)
    const first = await nominatim(q)
    if (first === null) return NextResponse.json([], { status: 502 })
    if (first.length) return NextResponse.json(first)
    // Sin resultados: Photon (más flexible) y luego por partes.
    const ph = await photon(q).catch(() => null)
    if (ph?.length) return NextResponse.json(ph)
    if (parts.length < 2) return NextResponse.json([])
    const out: Hit[] = []
    for (const t of [parts[0], parts.slice(1).join(', ')]) {
      const d = await nominatim(t)
      if (d?.length) out.push(...d.slice(0, 4))
    }
    return NextResponse.json(out)
  } catch {
    return NextResponse.json([], { status: 500 })
  }
}
