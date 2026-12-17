'use client'

import { useEffect, useRef } from 'react'
import { useLang } from '@/components/LangProvider'

// Mapa de la ficha: zona aproximada de la posada (un círculo de ~600 m, no el punto exacto).
// La dirección exacta se comparte al confirmar la reserva. MapLibre + OpenFreeMap, sin API key.
/* eslint-disable @typescript-eslint/no-explicit-any */
const STREETS = 'https://tiles.openfreemap.org/styles/liberty'

// Polígono de un círculo de `km` de radio alrededor de [lng, lat].
function circulo(lng: number, lat: number, km: number, n = 48) {
  const coords: [number, number][] = []
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * 2 * Math.PI
    coords.push([lng + (km / (111.32 * Math.cos(lat * Math.PI / 180))) * Math.cos(a), lat + (km / 110.57) * Math.sin(a)])
  }
  return { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [coords] } }
}

// Desplaza el centro hasta ~350 m (siempre igual para la misma posada), para que el centro
// del círculo no delate la dirección exacta.
function desplazar(lat: number, lng: number): [number, number] {
  const h = Math.abs(Math.sin(lat * 12.9898 + lng * 78.233) * 43758.5453) % 1
  const a = h * 2 * Math.PI, d = 0.15 + 0.2 * ((h * 7) % 1) // km
  return [lat + (d / 110.57) * Math.sin(a), lng + (d / (111.32 * Math.cos(lat * Math.PI / 180))) * Math.cos(a)]
}

export default function MapaFicha({ lat: latReal, lng: lngReal, lugar }: { lat: number; lng: number; lugar: string }) {
  const [lat, lng] = desplazar(latReal, lngReal)
  const { t } = useLang()
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let map: any
    let cancelled = false
    import('maplibre-gl').then(lib => {
      if (cancelled || !box.current) return
      lib.setWorkerUrl('/maplibre/maplibre-gl-worker.mjs')
      map = new lib.Map({
        container: box.current, style: STREETS, center: [lng, lat], zoom: 13.2, maxZoom: 15, attributionControl: { compact: true },
        cooperativeGestures: true,
        locale: {
          'CooperativeGesturesHandler.WindowsHelpText': t('Usa Ctrl + rueda para acercar el mapa'),
          'CooperativeGesturesHandler.MacHelpText': t('Usa ⌘ + rueda para acercar el mapa'),
          'CooperativeGesturesHandler.MobileHelpText': t('Usa dos dedos para mover el mapa'),
        },
      })
      map.addControl(new lib.NavigationControl({ showCompass: false }), 'top-right')
      map.dragRotate.disable(); map.touchZoomRotate.disableRotation()
      map.on('load', () => {
        map.addSource('zona', { type: 'geojson', data: circulo(lng, lat, 0.6) as any })
        map.addLayer({ id: 'zona-f', type: 'fill', source: 'zona', paint: { 'fill-color': '#E67E22', 'fill-opacity': 0.18 } })
        map.addLayer({ id: 'zona-l', type: 'line', source: 'zona', paint: { 'line-color': '#C96510', 'line-width': 2 } })
      })
    })
    return () => { cancelled = true; map?.remove() }
  }, [latReal, lngReal]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="mf">
      <style>{`
        .mf{margin-bottom:1.5rem}
        .mf-box{height:280px;border-radius:14px;overflow:hidden;border:1px solid var(--line);background:#EEF1F4}
        .mf-box *{border-radius:0}
        .mf p{font-size:.8rem;color:var(--muted);margin:.55rem 0 0;line-height:1.5}
        .mf b{color:var(--indigo)}
        @media(max-width:600px){.mf-box{height:220px}}
      `}</style>
      <div ref={box} className="mf-box" role="img" aria-label={t('Mapa de la zona de {x}', { x: lugar })} />
      <p><b>{lugar}</b> · {t('Zona aproximada. La dirección exacta te la damos al confirmar la reserva.')}</p>
    </div>
  )
}
