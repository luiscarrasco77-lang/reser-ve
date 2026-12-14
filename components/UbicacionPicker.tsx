'use client'

import { useEffect, useRef, useState } from 'react'

// Ubicación de la posada en 3 pasos, sin coordenadas:
//  1. Escribe la dirección o el sector y elige una sugerencia (aparecen mientras escribes).
//  2. Ajusta: mueve el mapa o toca el lugar exacto. Vista satélite y pantalla completa para afinar.
//  3. Listo: el pin naranja marca la posada.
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

export default function UbicacionPicker({ lat, lng, zoom = 13, onChange, touched, onTouched, zona }: {
  lat: number; lng: number; zoom?: number
  onChange: (lat: number, lng: number) => void
  touched: boolean; onTouched: () => void
  zona?: string // destino elegido (para orientar la búsqueda)
}) {
  const box = useRef<HTMLDivElement>(null)
  const mapRef = useRef<any>(null)
  const emitted = useRef<[number, number]>([lat, lng])
  const cb = useRef({ onChange, onTouched })
  useEffect(() => { cb.current = { onChange, onTouched } })
  const [sat, setSat] = useState(false)
  const [full, setFull] = useState(false)
  const [q, setQ] = useState('')
  const [hits, setHits] = useState<Hit[]>([])
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [elegido, setElegido] = useState('')
  const [lugar, setLugar] = useState('') // nombre del sitio donde está el pin (para confirmar)
  const lugarTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Crear el mapa una vez.
  useEffect(() => {
    let cancelled = false
    import('maplibre-gl').then(lib => {
      if (cancelled || !box.current) return
      lib.setWorkerUrl('/maplibre/maplibre-gl-worker.mjs')
      const map = new lib.Map({
        container: box.current, style: STREETS, center: [lng, lat], zoom, maxZoom: 19, attributionControl: { compact: true },
        // En la página, el mapa no se mueve al bajar con el dedo o la rueda (se movía sin querer).
        cooperativeGestures: true,
        locale: {
          'CooperativeGesturesHandler.WindowsHelpText': 'Usa Ctrl + rueda para acercar, o toca «Ampliar mapa»',
          'CooperativeGesturesHandler.MacHelpText': 'Usa ⌘ + rueda para acercar, o toca «Ampliar mapa»',
          'CooperativeGesturesHandler.MobileHelpText': 'Toca «Ampliar mapa» para moverlo con un dedo',
        },
      })
      map.addControl(new lib.NavigationControl({ showCompass: false }), 'top-right')
      map.dragRotate.disable(); map.touchZoomRotate.disableRotation()
      map.on('moveend', (e: any) => {
        const c = map.getCenter()
        const v: [number, number] = [Math.round(c.lat * 1e6) / 1e6, Math.round(c.lng * 1e6) / 1e6]
        emitted.current = v
        cb.current.onChange(v[0], v[1])
        if (e.originalEvent) cb.current.onTouched()
        // Qué sitio queda bajo el pin, para que el posadero confirme que es el suyo.
        if (lugarTimer.current) clearTimeout(lugarTimer.current)
        lugarTimer.current = setTimeout(() => {
          fetch(`/api/geocode?reverse=1&lat=${v[0]}&lon=${v[1]}`).then(r => r.ok ? r.json() : null)
            .then(d => setLugar(typeof d?.lugar === 'string' ? d.lugar : '')).catch(() => {})
        }, 700)
      })
      // Tocar el mapa lleva el pin a ese punto.
      map.on('click', (e: any) => { map.easeTo({ center: e.lngLat, zoom: Math.max(map.getZoom(), 16) }); cb.current.onTouched() })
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
  // Al entrar o salir de pantalla completa, el mapa se ajusta al nuevo tamaño.
  useEffect(() => {
    const m = mapRef.current
    if (m) { if (full) m.cooperativeGestures.disable(); else m.cooperativeGestures.enable() }
    const t = setTimeout(() => mapRef.current?.resize(), 60)
    document.body.style.overflow = full ? 'hidden' : ''
    return () => { clearTimeout(t); document.body.style.overflow = '' }
  }, [full])

  // Sugerencias mientras escribe (con preferencia por la zona que se ve en el mapa).
  useEffect(() => {
    const term = q.trim()
    if (term.length < 3 || term === elegido) return
    const c = mapRef.current?.getCenter()
    const ctl = new AbortController()
    const t = setTimeout(() => {
      fetch(`/api/geocode?sugerir=1&q=${encodeURIComponent(term)}${c ? `&lat=${c.lat.toFixed(4)}&lon=${c.lng.toFixed(4)}` : ''}`, { signal: ctl.signal })
        .then(r => r.ok ? r.json() : []).then((d: Hit[]) => { setHits(Array.isArray(d) ? d : []); setOpen(true) }).catch(() => {})
    }, 300)
    return () => { clearTimeout(t); ctl.abort() }
  }, [q, elegido])

  const goTo = (la: number, lo: number, z = 17) => { mapRef.current?.flyTo({ center: [lo, la], zoom: z, speed: 1.6 }); cb.current.onTouched() }
  const pick = (h: Hit) => { setElegido(h.display_name); setQ(h.display_name); setHits([]); setOpen(false); setMsg(''); goTo(Number(h.lat), Number(h.lon)) }

  // Enter o «Buscar» sin elegir sugerencia: búsqueda completa (con la zona si no encuentra nada).
  async function search() {
    const term = q.trim()
    if (term.length < 3) return
    if (hits.length && open) { pick(hits[0]); return }
    setBusy(true); setMsg('')
    const get = (s: string): Promise<Hit[]> => fetch(`/api/geocode?q=${encodeURIComponent(s)}`).then(r => r.ok ? r.json() : []).catch(() => [])
    let d = await get(term)
    if (!d.length && zona && !term.toLowerCase().includes(zona.toLowerCase())) d = await get(`${term}, ${zona}`)
    setBusy(false)
    if (d.length) { pick(d[0]); return }
    setMsg(`No encontramos «${term}». Escribe solo el sector o el pueblo (por ejemplo «${zona || 'Playa El Agua'}») y luego mueve el mapa hasta tu posada.`)
  }

  function myLocation() {
    if (!navigator.geolocation) { setMsg('Tu teléfono no permite usar la ubicación. Busca la dirección o mueve el mapa.'); return }
    setMsg('Buscando dónde estás…')
    navigator.geolocation.getCurrentPosition(
      p => { setMsg(''); goTo(p.coords.latitude, p.coords.longitude, 18) },
      () => setMsg('No pudimos usar tu ubicación (revisa el permiso). Busca la dirección o mueve el mapa.'),
      { enableHighAccuracy: true, timeout: 10000 },
    )
  }

  const fuera = touched && !enVenezuela(lat, lng)
  const showHits = open && hits.length > 0 && q.trim().length >= 3 && q.trim() !== elegido
  return (
    <div className="up">
      <style>{`
        .up-step{display:flex;gap:.55rem;align-items:center;font-size:.84rem;font-weight:800;color:#1A2B4C;margin:.2rem 0 .45rem}
        .up-n{width:22px;height:22px;border-radius:50%;background:#E67E22;color:white;font-size:.75rem;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0}
        .up-n.ok{background:#067647}
        .up-search{position:relative;display:flex;gap:.4rem;margin-bottom:.9rem}
        .up-search input{flex:1;min-width:0;font-size:16px !important}
        .up-b{font:inherit;font-size:.8rem;font-weight:700;padding:.6rem .85rem;border-radius:10px;border:1.5px solid rgba(26,43,76,.14);background:white;color:#1A2B4C;cursor:pointer;white-space:nowrap}
        .up-b.on{border-color:#E67E22;color:#B85A0D;background:rgba(230,126,34,.07)}
        .up-b.main{background:#E67E22;border-color:#E67E22;color:white}
        .up-hits{position:absolute;left:0;right:0;top:calc(100% + 4px);z-index:20;border:1.5px solid rgba(26,43,76,.12);border-radius:12px;background:white;overflow:hidden;box-shadow:0 12px 30px rgba(26,43,76,.16)}
        .up-hit{display:flex;gap:.5rem;align-items:flex-start;width:100%;text-align:left;font:inherit;font-size:.84rem;padding:.65rem .8rem;border:none;border-bottom:1px solid rgba(26,43,76,.06);background:white;cursor:pointer;color:#1A2B4C;line-height:1.35}
        .up-hit:hover,.up-hit:focus{background:#FDF4EA;outline:none}
        .up-wrap.full{position:fixed;inset:0;z-index:1000;background:white;display:flex;flex-direction:column;padding:max(.7rem,env(safe-area-inset-top)) .7rem max(.7rem,env(safe-area-inset-bottom))}
        .up-map{position:relative;height:340px;border-radius:14px;overflow:hidden;border:1.5px solid rgba(26,43,76,.1)}
        @media(max-width:600px){.up-map{height:300px}}
        .up-wrap.full .up-map{flex:1;height:auto}
        .up-map > div:first-child{position:absolute;inset:0}
        .up-pin{position:absolute;left:50%;top:50%;transform:translate(-50%,-100%);pointer-events:none;z-index:2;filter:drop-shadow(0 3px 4px rgba(0,0,0,.35))}
        .up-hint{position:absolute;left:50%;bottom:12px;transform:translateX(-50%);z-index:3;background:rgba(26,43,76,.88);color:white;font-size:.75rem;font-weight:600;padding:.4rem .75rem;border-radius:99px;white-space:nowrap;pointer-events:none}
        .up-tools{display:flex;gap:.4rem;flex-wrap:wrap;margin-top:.55rem}
        .up-full-top{display:flex;justify-content:space-between;align-items:center;gap:.5rem;margin-bottom:.55rem;font-weight:800;color:#1A2B4C;font-size:.9rem}
        .up-msg{font-size:.8rem;margin-top:.5rem;line-height:1.45}
        .up-ok{display:flex;gap:.5rem;align-items:center;background:rgba(6,118,71,.07);border:1px solid rgba(6,118,71,.25);color:#067647;border-radius:10px;padding:.55rem .75rem;font-size:.82rem;font-weight:700;margin-top:.55rem}
      `}</style>

      <div className="up-step"><span className={`up-n${elegido ? ' ok' : ''}`}>{elegido ? '✓' : '1'}</span>Escribe la dirección o el sector de tu posada</div>
      <div className="up-search">
        <input type="search" value={q} autoComplete="off" enterKeyHint="search"
          onChange={e => { setQ(e.target.value); setElegido('') }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 180)}
          onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); search() } }}
          placeholder={zona ? `Ej: Calle Camino Real, ${zona}` : 'Ej: Calle Camino Real, Playa El Agua'} aria-label="Dirección de la posada" />
        <button type="button" className="up-b main" onClick={search} disabled={busy}>{busy ? 'Buscando…' : 'Buscar'}</button>
        {showHits && (
          <div className="up-hits" role="listbox">
            {hits.map((h, i) => <button type="button" role="option" aria-selected={false} key={i} className="up-hit" onMouseDown={e => e.preventDefault()} onClick={() => pick(h)}><span aria-hidden>📍</span><span>{h.display_name}</span></button>)}
          </div>
        )}
      </div>

      <div className="up-step"><span className={`up-n${touched && !fuera ? ' ok' : ''}`}>{touched && !fuera ? '✓' : '2'}</span>Pon el pin justo sobre tu posada</div>
      <div className={`up-wrap${full ? ' full' : ''}`}>
        {full && <div className="up-full-top"><span>Mueve el mapa o toca tu posada{lugar && <small style={{ display: 'block', fontWeight: 600, color: '#5E6A7D', fontSize: '.78rem', marginTop: '.15rem' }}>📍 {lugar}</small>}</span><button type="button" className="up-b main" onClick={() => { setFull(false); onTouched() }}>✓ Listo, está aquí</button></div>}
        <div className="up-map">
          <div ref={box} />
          <svg className="up-pin" width="38" height="48" viewBox="0 0 38 48" aria-hidden><path d="M19 0C8.5 0 0 8.4 0 18.8 0 32.9 19 48 19 48s19-15.1 19-29.2C38 8.4 29.5 0 19 0z" fill="#E67E22" /><circle cx="19" cy="18.5" r="7" fill="white" /></svg>
          {!touched && <div className="up-hint">{full ? 'Mueve el mapa o toca donde está tu posada' : 'Toca donde está tu posada'}</div>}
        </div>
        <div className="up-tools">
          <button type="button" className={`up-b${sat ? ' on' : ''}`} onClick={() => setSat(s => !s)}>{sat ? '🗺️ Ver mapa' : '🛰️ Ver satélite (techos)'}</button>
          {!full && <button type="button" className="up-b main" onClick={() => setFull(true)}>⤢ Ampliar mapa</button>}
          <button type="button" className="up-b" onClick={myLocation}>📍 Estoy en la posada</button>
        </div>
      </div>
      {fuera ? <div className="up-msg" style={{ color: '#B42318', fontWeight: 700 }}>El pin está fuera de Venezuela. Busca tu dirección o mueve el mapa hasta tu posada.</div>
        : touched ? <div className="up-ok">✓ Listo, tu posada quedó marcada{lugar ? <> en: <span style={{ fontWeight: 600 }}>{lugar}</span></> : ' en el mapa'}. Si no es el sitio correcto, amplía el mapa y muévelo.</div>
        : <div className="up-msg" style={{ color: '#B85A0D', fontWeight: 600 }}>Busca tu dirección arriba o toca tu posada en el mapa. Para moverlo con el dedo, toca «Ampliar mapa».</div>}
      {msg && <div className="up-msg" style={{ color: '#5E6A7D' }}>{msg}</div>}
    </div>
  )
}
