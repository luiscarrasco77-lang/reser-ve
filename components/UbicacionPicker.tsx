'use client'

import { useEffect, useRef, useState } from 'react'

// Elegir la ubicación de la posada sin coordenadas: se busca la dirección o se mueve el mapa
// hasta que el pin (fijo en el centro) quede sobre la posada. Vista de mapa o satélite.
// Mapa: MapLibre + OpenFreeMap; satélite: Esri World Imagery. Sin API key.

/* eslint-disable @typescript-eslint/no-explicit-any */
const STREETS = 'https://tiles.openfreemap.org/styles/liberty'
const SATELLITE: any = {
  version: 8,
  sources: {
    sat: { type: 'raster', tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'], tileSize: 256, maxzoom: 16, attribution: 'Imágenes © Esri, Maxar, Earthstar Geographics' },
    labels: { type: 'raster', tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}'], tileSize: 256, maxzoom: 16 },
  },
  layers: [{ id: 'sat', type: 'raster', source: 'sat' }, { id: 'labels', type: 'raster', source: 'labels' }],
}

export const enVenezuela = (lat: number, lng: number) => lat >= 0.5 && lat <= 12.5 && lng >= -73.5 && lng <= -59.5

type Hit = { display_name: string; lat: string; lon: string }

export default function UbicacionPicker({ lat, lng, zoom = 13, onChange, touched, onTouched }: {
  lat: number; lng: number; zoom?: number
  onChange: (lat: number, lng: number) => void
  touched: boolean; onTouched: () => void
}) {
  const box = useRef<HTMLDivElement>(null)
  const mapRef = useRef<any>(null)
  const emitted = useRef<[number, number]>([lat, lng])
  const cb = useRef({ onChange, onTouched })
  useEffect(() => { cb.current = { onChange, onTouched } })
  const [sat, setSat] = useState(false)
  const [q, setQ] = useState('')
  const [hits, setHits] = useState<Hit[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')

  // Crear el mapa una vez.
  useEffect(() => {
    let cancelled = false
    import('maplibre-gl').then(lib => {
      if (cancelled || !box.current) return
      lib.setWorkerUrl('/maplibre/maplibre-gl-worker.mjs')
      const map = new lib.Map({ container: box.current, style: STREETS, center: [lng, lat], zoom, maxZoom: 19, attributionControl: { compact: true } })
      map.addControl(new lib.NavigationControl({ showCompass: false }), 'top-right')
      map.dragRotate.disable(); map.touchZoomRotate.disableRotation()
      map.on('moveend', (e: any) => {
        const c = map.getCenter()
        const v: [number, number] = [Math.round(c.lat * 1e6) / 1e6, Math.round(c.lng * 1e6) / 1e6]
        emitted.current = v
        cb.current.onChange(v[0], v[1])
        if (e.originalEvent || e.byUser) cb.current.onTouched()
      })
      mapRef.current = map
    })
    return () => { cancelled = true; mapRef.current?.remove(); mapRef.current = null }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Si el punto cambia desde fuera (otro destino), el mapa va hasta allí.
  useEffect(() => {
    const m = mapRef.current
    if (!m) return
    const [a, b] = emitted.current
    if (Math.abs(a - lat) > 1e-5 || Math.abs(b - lng) > 1e-5) { emitted.current = [lat, lng]; m.jumpTo({ center: [lng, lat], zoom }) }
  }, [lat, lng, zoom])

  useEffect(() => { mapRef.current?.setStyle(sat ? SATELLITE : STREETS) }, [sat])

  const goTo = (la: number, lo: number, z = 17) => { mapRef.current?.flyTo({ center: [lo, la], zoom: z }); mapRef.current?.once('moveend', () => cb.current.onTouched()) }

  async function search(e?: React.FormEvent | React.KeyboardEvent) {
    e?.preventDefault()
    if (q.trim().length < 3) return
    setBusy(true); setMsg('')
    const res = await fetch(`/api/geocode?q=${encodeURIComponent(q.trim())}`).catch(() => null)
    const data: Hit[] = res?.ok ? await res.json().catch(() => []) : []
    setBusy(false)
    if (!data.length) { setHits(null); setMsg('No encontramos esa dirección. Prueba con el sector o el pueblo, y luego mueve el mapa hasta tu posada.'); return }
    if (data.length === 1) { setHits(null); goTo(Number(data[0].lat), Number(data[0].lon)) } else setHits(data.slice(0, 6))
  }

  function myLocation() {
    if (!navigator.geolocation) { setMsg('Tu navegador no permite usar la ubicación.'); return }
    setMsg('Buscando tu ubicación…')
    navigator.geolocation.getCurrentPosition(
      p => { setMsg(''); goTo(p.coords.latitude, p.coords.longitude, 18) },
      () => setMsg('No pudimos usar tu ubicación. Busca la dirección o mueve el mapa.'),
      { enableHighAccuracy: true, timeout: 10000 },
    )
  }

  const fuera = touched && !enVenezuela(lat, lng)
  return (
    <div className="up">
      <style>{`
        .up-search{display:flex;gap:.4rem;margin-bottom:.5rem}
        .up-search input{flex:1;min-width:0}
        .up-b{font:inherit;font-size:.8rem;font-weight:700;padding:.55rem .85rem;border-radius:10px;border:1.5px solid rgba(26,43,76,.14);background:white;color:#1A2B4C;cursor:pointer;white-space:nowrap}
        .up-b.on{border-color:#E67E22;color:#B85A0D;background:rgba(230,126,34,.07)}
        .up-hits{border:1.5px solid rgba(26,43,76,.1);border-radius:10px;background:white;margin-bottom:.5rem;overflow:hidden}
        .up-hit{display:block;width:100%;text-align:left;font:inherit;font-size:.8rem;padding:.55rem .75rem;border:none;border-bottom:1px solid rgba(26,43,76,.06);background:white;cursor:pointer;color:#1A2B4C}
        .up-hit:hover{background:#FDFBF7}
        .up-map{position:relative;height:340px;border-radius:14px;overflow:hidden;border:1.5px solid rgba(26,43,76,.1)}
        .up-map > div:first-child{position:absolute;inset:0}
        .up-pin{position:absolute;left:50%;top:50%;transform:translate(-50%,-100%);pointer-events:none;z-index:2;filter:drop-shadow(0 3px 4px rgba(0,0,0,.35))}
        .up-tools{display:flex;gap:.4rem;flex-wrap:wrap;margin-top:.5rem}
        .up-msg{font-size:.78rem;margin-top:.45rem;line-height:1.45}
      `}</style>
      <div className="up-search">
        <input type="text" value={q} onChange={e => setQ(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') search(e) }} placeholder="Busca tu dirección, sector o pueblo" aria-label="Buscar dirección" />
        <button type="button" className="up-b" onClick={() => search()} disabled={busy}>{busy ? 'Buscando…' : 'Buscar'}</button>
      </div>
      {hits && (
        <div className="up-hits">
          {hits.map((h, i) => <button type="button" key={i} className="up-hit" onClick={() => { setHits(null); goTo(Number(h.lat), Number(h.lon)) }}>{h.display_name}</button>)}
        </div>
      )}
      <div className="up-map">
        <div ref={box} />
        <svg className="up-pin" width="38" height="48" viewBox="0 0 38 48" aria-hidden><path d="M19 0C8.5 0 0 8.4 0 18.8 0 32.9 19 48 19 48s19-15.1 19-29.2C38 8.4 29.5 0 19 0z" fill="#E67E22" /><circle cx="19" cy="18.5" r="7" fill="white" /></svg>
      </div>
      <div className="up-tools">
        <button type="button" className="up-b" onClick={myLocation}>📍 Estoy en la posada: usar mi ubicación</button>
        <button type="button" className={`up-b${sat ? ' on' : ''}`} onClick={() => setSat(s => !s)}>{sat ? '🗺️ Ver mapa' : '🛰️ Ver satélite'}</button>
      </div>
      <div className="up-msg" style={{ color: fuera ? '#B42318' : touched ? '#067647' : '#B85A0D', fontWeight: 600 }}>
        {fuera ? 'El punto está fuera de Venezuela. Mueve el mapa hasta tu posada.' : touched ? '✓ Listo. Si hace falta, sigue moviendo el mapa para afinar.' : 'Mueve el mapa hasta que el pin naranja quede justo sobre tu posada (acerca con + o con dos dedos).'}
      </div>
      {msg && <div className="up-msg" style={{ color: '#5E6A7D' }}>{msg}</div>}
    </div>
  )
}
