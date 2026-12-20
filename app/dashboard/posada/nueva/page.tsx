'use client'

import { useState, useRef, useEffect } from 'react'
import UbicacionPicker, { enVenezuela } from '@/components/UbicacionPicker'
import { DESTINOS, OTRO, slugify } from '@/lib/destinos-form'
import { uploadPosadaImage } from '@/lib/upload-image'
import { useRouter } from 'next/navigation'
import PoliciesPicker from '@/components/PoliciesPicker'
import { buildPolicies, type PolicyState, missingPolicies, cancelPolicyError } from '@/lib/policies'
import ConfirmMessageEditor from '@/components/ConfirmMessageEditor'
import { DEFAULT_CONFIRM_MESSAGE } from '@/lib/confirm-message'
import { ROOM_TIPOS, roomTipo } from '@/lib/room-types'

// Tipos de habitación al registrar (cada tipo con su cantidad, personas y precio).
type TipoRow = { tipo: string; qty: string; cap: string; precio: string; oc?: Record<string, string> }
const TIPOS_POSADA = ROOM_TIPOS.filter(t => t.key !== 'casa' && t.key !== 'estandar')


const tiposOpciones = [
  'Posada de playa', 'Posada de montaña', 'Posada rural', 'Posada urbana', 'Posada de aventura', 'Eco-posada',
]
const tiposCasa = ['Casa de playa', 'Casa de montaña', 'Casa de campo', 'Casa en la ciudad', 'Apartamento', 'Apartamento de playa', 'Cabaña']

const tagsOpciones = [
  'Frente al mar', 'Vista a la montaña', 'Desayuno incluido', 'Pet friendly',
  'Piscina', 'Wi-Fi', 'Aire acondicionado', 'Estacionamiento', 'Chimenea',
  'Acceso privado a playa', 'Rodeado de naturaleza', 'Vistas panorámicas',
]

const serviciosOpciones = [
  'Wi-Fi', 'Desayuno incluido', 'Aire acondicionado', 'Estacionamiento',
  'Piscina', 'Bar', 'Agua caliente', 'Cocina equipada', 'Lavandería',
  'Traslados', 'Tours guiados', 'Snorkel / Buceo', 'Kayak', 'Chimenea',
]

const metodosOpciones = [
  'Efectivo USD', 'Efectivo Bs', 'Pago Móvil', 'Zelle', 'Binance / USDT', 'Punto de venta (tarjeta)',
]

export default function NuevaPosadaPage() {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const errorRef = useRef<HTMLDivElement>(null)
  // Cualquier error se muestra junto al botón de enviar y la página baja hasta él (antes salía arriba y no se veía).
  useEffect(() => { if (error) errorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }) }, [error])
  const [uploadingImg, setUploadingImg] = useState(false)

  // Form state
  const [nombre, setNombre] = useState('')
  const [destinoSlug, setDestinoSlug] = useState(DESTINOS[0].slug)
  const [localidad, setLocalidad] = useState('')
  const [alojamiento, setAlojamiento] = useState<'posada' | 'casa'>('posada')
  const [tipo, setTipo] = useState(tiposOpciones[0])
  const [dormitorios, setDormitorios] = useState('2')
  const [banos, setBanos] = useState('1')
  const [politicas, setPoliticas] = useState<PolicyState>({ values: { checkin: 'Check-in desde las 2:00 pm', checkout: 'Check-out hasta las 12:00 pm', pago: 'Se paga el 100% al confirmar la reserva' }, extras: [], otras: '' })
  const [mensajeConfirmacion, setMensajeConfirmacion] = useState(DEFAULT_CONFIRM_MESSAGE)
  const [descripcion, setDescripcion] = useState('')
  const [precio, setPrecio] = useState('')
  const [habitaciones, setHabitaciones] = useState('4')
  const [capacidad, setCapacidad] = useState('8')
  const [tiposHab, setTiposHab] = useState<TipoRow[]>([{ tipo: 'matrimonial', qty: '2', cap: '2', precio: '' }, { tipo: 'cuadruple', qty: '1', cap: '4', precio: '' }])
  const setTipoRow = (i: number, v: Partial<TipoRow>) => setTiposHab(rs => rs.map((x, j) => j === i ? { ...x, ...v } : x))
  const [tags, setTags] = useState<string[]>([])
  const [servicios, setServicios] = useState<string[]>([])
  const [metodosPago, setMetodosPago] = useState<string[]>([])
  const [imgs, setImgs] = useState<string[]>([])
  const [direccion, setDireccion] = useState<string>('')
  const [latStr, setLatStr] = useState(String(DESTINOS[0].lat))
  const [lngStr, setLngStr] = useState(String(DESTINOS[0].lng))
  const [ubicTocada, setUbicTocada] = useState(false)
  const [precioModo, setPrecioModo] = useState<'habitacion' | 'persona'>('habitacion')
  const [sinCobrosAparte, setSinCobrosAparte] = useState(false)
  const [suplemento, setSuplemento] = useState('')
  // Precio según cuántas personas ocupan la habitación (ej.: cuádruple que se cobra como matrimonial si van 2).
  const [porOcup, setPorOcup] = useState(false)
  // Parece una casa o apartamento completo pero está marcada como posada por habitaciones.
  const textoFicha = `${nombre} ${tipo} ${descripcion}`
  // Varias cabañas o apartamentos: cada uno se reserva aparte, así que es una posada (no una casa completa).
  const variasUnidades = /(caba[ñn]as|apartamentos|habitaciones|bungal[oó]s|suites)\b/i.test(textoFicha)
  const pareceVarias = alojamiento === 'casa' && /(caba[ñn]as|apartamentos|bungal[oó]s)\b/i.test(textoFicha)
  const pareceCasa = alojamiento === 'posada' && !variasUnidades && /apartamento|\bcasa\b|caba[ñn]a|\bvilla\b/i.test(textoFicha)
  const fileRef = useRef<HTMLInputElement>(null)
  const [dragOver, setDragOver] = useState(false)

  // Soltar una foto fuera de la zona no debe abrirla en la pestaña (se perdería el formulario).
  useEffect(() => {
    const stop = (e: DragEvent) => { if (!(e.target as HTMLElement)?.closest?.('.img-drop')) e.preventDefault() }
    window.addEventListener('dragover', stop)
    window.addEventListener('drop', stop)
    return () => { window.removeEventListener('dragover', stop); window.removeEventListener('drop', stop) }
  }, [])

  // Con "Otro", busca las coordenadas de la localidad escrita.
  async function geocodeLocalidad() {
    if (destinoSlug !== OTRO || localidad.trim().length < 3) return
    const res = await fetch(`/api/geocode?q=${encodeURIComponent(localidad.trim())}`).catch(() => null)
    const data = res?.ok ? await res.json().catch(() => []) : []
    if (Array.isArray(data) && data[0]?.lat) { setLatStr(String(Number(data[0].lat).toFixed(4))); setLngStr(String(Number(data[0].lon).toFixed(4))) }
  }

  const destino = DESTINOS.find(d => d.slug === destinoSlug)
  const destinoLabel = destino ? destino.label : localidad.trim()
  const destinoSlugFinal = destino ? destino.slug : slugify(localidad)
  const lat = parseFloat(latStr.replace(',', '.'))
  const lng = parseFloat(lngStr.replace(',', '.'))
  // Al cambiar de destino, las coordenadas pasan a las del nuevo destino.
  function changeDestino(slug: string) {
    setDestinoSlug(slug)
    const d = DESTINOS.find(x => x.slug === slug)
    if (d) { setLatStr(String(d.lat)); setLngStr(String(d.lng)) } else { setLatStr(''); setLngStr('') }
  }

  function toggleItem(list: string[], setList: (v: string[]) => void, item: string) {
    setList(list.includes(item) ? list.filter(x => x !== item) : [...list, item])
  }

  async function handleImageUpload(files: File[]) {
    if (files.length === 0) return
    setUploadingImg(true)
    setError('')
    const uploaded: string[] = []
    const errores: string[] = []
    for (const file of files) {
      try {
        uploaded.push(await uploadPosadaImage(file))
      } catch (e: any) {
        errores.push(`${file.name}: ${e?.message ?? 'no se pudo subir'}`)
      }
    }
    if (errores.length) setError(errores.join(' · '))
    setImgs(prev => [...prev, ...uploaded])
    setUploadingImg(false)
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!destinoLabel) { setError('Escribe el nombre de la localidad de tu posada'); return }
    if (!sinCobrosAparte) { setError('Confirma en «Cobros» que el precio incluye todo lo que paga el huésped (súmalo al precio si hay cargos obligatorios).'); document.getElementById('cobros')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); return }
    { const f = missingPolicies(politicas); if (f.length) { setError(`Elige ${f.join(', ')} en las políticas (son obligatorias).`); return } }
    { const ce = cancelPolicyError(buildPolicies(politicas)); if (ce) { setError(ce); return } }
    if (!ubicTocada) { setError('Marca en el mapa dónde está tu posada (busca la dirección o mueve el mapa)'); document.getElementById('ubicacion')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); return }
    if (!(Number.isFinite(lat) && Number.isFinite(lng) && enVenezuela(lat, lng))) { setError('La ubicación en el mapa está fuera de Venezuela. Mueve el mapa hasta tu posada.'); return }
    if (direccion.trim().length < 10) { setError('Escribe la dirección exacta de tu posada y cómo llegar'); return }
    const validTipos = tiposHab.filter(r => Number(r.qty) > 0)
    if (alojamiento === 'posada') {
      if (!validTipos.length) { setError('Añade al menos un tipo de habitación'); return }
      if (validTipos.some(r => !(Number(r.precio) >= 1) || !(Number(r.cap) >= 1))) { setError('Pon el precio por noche y las personas de cada tipo de habitación'); return }
    }
    const precioFinal = alojamiento === 'posada' ? Math.min(...validTipos.map(r => Math.round(Number(r.precio)))) : parseInt(precio)
    if (!nombre || !descripcion || !(precioFinal >= 1)) {
      setError('Completa todos los campos obligatorios')
      return
    }
    setLoading(true)
    setError('')

    const body = {
      nombre,
      destino: destinoLabel,
      destinoSlug: destinoSlugFinal,
      tipo,
      descripcion,
      precio: precioFinal,
      alojamiento,
      habitaciones: alojamiento === 'casa' ? 1 : validTipos.reduce((n, r) => n + Number(r.qty), 0),
      capacidad: alojamiento === 'casa' ? parseInt(capacidad) : validTipos.reduce((n, r) => n + Number(r.qty) * Number(r.cap), 0),
      ...(alojamiento === 'casa' ? { dormitorios: parseInt(dormitorios) || null, banos: parseInt(banos) || null } : {}),
      tags,
      servicios,
      politicas: buildPolicies(politicas),
      mensajeConfirmacion,
      imgs,
      direccion: direccion.trim(),
      lat: Number.isFinite(lat) ? lat : null,
      lng: Number.isFinite(lng) ? lng : null,
      metodoPago: metodosPago,
    }

    const res = await fetch('/api/posadas', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }).catch(() => null)

    setLoading(false)
    if (!res || !res.ok) {
      const data = res ? await res.json().catch(() => ({})) : {}
      setError(data.error || 'No se pudo enviar la posada. Revisa tu conexión e inténtalo de nuevo.')
      return
    }

    const created = await res.clone().json().catch(() => null)
    // Posada: guardar cada habitación con su tipo, personas y precio (luego se edita en «Mis habitaciones y precios»).
    if (alojamiento === 'posada') {
      if (created?.slug) {
        const rooms = validTipos.flatMap(r => Array.from({ length: Math.min(50, Number(r.qty)) }, (_, k) => ({
          name: `${roomTipo(r.tipo).label} ${k + 1}`, tipo: r.tipo, capacity: Number(r.cap), precio: Math.round(Number(r.precio)),
          porOcupacion: porOcup && precioModo === 'habitacion' && r.oc ? Object.fromEntries(Object.entries(r.oc).filter(([, v]) => Number(v) > 0).map(([n, v]) => [n, Math.round(Number(v))])) : null,
        })))
        await fetch('/api/host/rooms', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ posada: created.slug, rooms, precioModo, suplementoIndividual: precioModo === 'persona' && Number(suplemento) > 0 ? Math.round(Number(suplemento)) : null, extras: [], enteraPrecio: null }) }).catch(() => null)
      }
    }
    // Al terminar: qué pasa ahora y le pedimos su opinión (beta).
    router.push(created?.slug ? `/dashboard/opinion?posada=${encodeURIComponent(created.slug)}&enviada=1` : '/dashboard')
  }

  return (
    <>
      <style>{`
        :root{--indigo:#1A2B4C;--cacao:#E67E22;--cacao-dark:#C96510;--sand:#FDFBF7;--muted:#5E6A7D;--line:rgba(26,43,76,0.08);}
        *,*::before,*::after{box-sizing:border-box;}
        body{font-family:var(--font-jakarta),'Plus Jakarta Sans',sans-serif;background:var(--sand);color:var(--indigo);margin:0;}
        .form-nav{background:white;border-bottom:1.5px solid var(--line);padding:0 2rem;height:64px;display:flex;align-items:center;justify-content:space-between;}
        .form-nav-logo{font-size:1.3rem;font-weight:800;letter-spacing:-0.04em;color:var(--indigo);text-decoration:none;}
        .form-nav-logo span{color:var(--cacao);}
        .form-wrap{max-width:720px;margin:0 auto;padding:2.5rem 1.5rem;}
        .form-title{font-family:'Playfair Display',Georgia,serif;font-size:1.8rem;font-weight:700;margin-bottom:0.4rem;}
        .form-sub{font-size:0.9rem;color:var(--muted);margin-bottom:2rem;}
        .form-section{background:white;border:1.5px solid var(--line);border-radius:10px;padding:1.8rem;margin-bottom:1.5rem;box-shadow:0 4px 16px rgba(26,43,76,0.05);}
        .pm-modo{display:flex;flex-wrap:wrap;gap:.6rem;margin:-.2rem 0 1.1rem}.pm-modo>span{width:100%;font-weight:700;font-size:.85rem;color:var(--indigo)}.pm-modo button{flex:1 1 220px;text-align:left;border:1.5px solid rgba(26,43,76,.12);background:#fff;border-radius:12px;padding:.7rem .85rem;font:inherit;font-weight:700;font-size:.88rem;color:var(--indigo);cursor:pointer;display:flex;flex-direction:column;gap:.2rem}.pm-modo button small{font-weight:500;font-size:.75rem;color:var(--muted)}.pm-modo button.on{border-color:var(--cacao);background:rgba(230,126,34,.06)}
        .section-head{font-size:0.95rem;font-weight:700;color:var(--indigo);margin-bottom:1.2rem;padding-bottom:0.8rem;border-bottom:1px solid var(--line);}
        .field{margin-bottom:1.1rem;}
        .field label{display:block;font-size:0.75rem;font-weight:700;letter-spacing:0;color:var(--muted);margin-bottom:0.4rem;}
        .field input,.field textarea,.field select{width:100%;padding:0.82rem 1rem;border:1.5px solid var(--line);border-radius:12px;font-size:0.9rem;font-family:inherit;color:var(--indigo);background:white;transition:border-color 0.2s;outline:none;resize:vertical;}
        .field input:focus,.field textarea:focus,.field select:focus{border-color:var(--cacao);}
        .field-row{display:grid;grid-template-columns:1fr 1fr;gap:1rem;}
        .th-head,.th-row{display:grid;grid-template-columns:minmax(0,1.5fr) .7fr .8fr 1fr 36px;gap:.5rem;align-items:center}
        .th-head{font-size:.72rem;font-weight:700;color:var(--muted);margin-bottom:.35rem}
        .th-row{margin-bottom:.5rem}
        .th-row select,.th-row input{width:100%;padding:.6rem .65rem;border:1.5px solid var(--line);border-radius:8px;font:inherit;font-size:.88rem;background:#fff;color:var(--indigo);min-width:0;box-sizing:border-box}
        .th-x{width:36px;height:36px;border:1.5px solid var(--line);background:#fff;border-radius:8px !important;cursor:pointer;color:#B42318}
        .th-x:disabled{opacity:.35;cursor:not-allowed}
        .oc-toggle{display:flex;gap:.7rem;align-items:flex-start;cursor:pointer;color:var(--indigo);border:1.5px dashed rgba(230,126,34,.45);background:#FFFBF5;border-radius:12px;padding:.8rem .95rem;margin:-.3rem 0 1rem}
        .oc-toggle input{width:18px;height:18px;margin-top:2px;accent-color:#C96510;flex:none}
        .oc-toggle span{display:flex;flex-direction:column;gap:.2rem;font-size:.9rem}.oc-toggle small{color:var(--muted);font-size:.8rem;line-height:1.45}
        .oc-row{grid-column:1/-1;display:flex;flex-wrap:wrap;gap:.45rem .7rem;align-items:flex-end;background:#FBF6EE;border-radius:10px;padding:.6rem .75rem}
        .oc-row label{display:flex;flex-direction:column;gap:.2rem;font-size:.72rem;font-weight:700;color:var(--indigo)}
        .oc-row input{width:88px !important}
        .oc-t{width:100%;font-size:.76rem;font-weight:700;color:var(--muted)}
        .oc-row small{width:100%;font-size:.74rem;color:var(--muted)}
        .th-cell{display:block;min-width:0;margin:0}
        .th-lab{display:none}
        .th-add{border:1.5px dashed rgba(230,126,34,.5);background:rgba(230,126,34,.05);color:#B85A0D;font:inherit;font-weight:700;font-size:.86rem;padding:.6rem .9rem;border-radius:8px !important;cursor:pointer;margin-top:.2rem}
        @media(max-width:560px){
          .th-head{display:none}
          .th-row{grid-template-columns:1fr 1fr;padding:.7rem;border:1.5px solid var(--line);border-radius:10px;background:#fffdf9}
          .th-row select{grid-column:1/-1}
          .th-x{justify-self:end;align-self:end}
          .th-lab{display:block;font-size:.7rem;font-weight:700;color:var(--muted);margin-bottom:.2rem}
        }
        .aloj-grid{display:grid;grid-template-columns:1fr 1fr;gap:.8rem;margin-bottom:1.3rem;}
        @media(max-width:560px){.aloj-grid{grid-template-columns:1fr;}}
        .aloj{text-align:left;border:2px solid var(--line);background:white;padding:1rem;cursor:pointer;font-family:inherit;color:var(--indigo);border-radius:10px !important;}
        .aloj b{display:block;font-size:.95rem;margin-bottom:.25rem;}
        .aloj span{font-size:.8rem;color:var(--muted);line-height:1.45;}
        .aloj.on{border-color:var(--cacao);background:rgba(230,126,34,.05);}
        .checkbox-grid{display:flex;flex-wrap:wrap;gap:0.5rem;}
        .cb-item{display:flex;align-items:center;gap:0.4rem;padding:0.4rem 0.75rem;border:1.5px solid var(--line);border-radius:8px;cursor:pointer;font-size:0.82rem;font-weight:500;transition:transform 0.15s var(--ease-out),background-color 0.15s ease,color 0.15s ease,border-color 0.15s ease,box-shadow 0.15s ease,opacity 0.15s ease;user-select:none;}
        .cb-item:hover{border-color:rgba(230,126,34,0.4);}
        .cb-item.checked{border-color:var(--cacao);background:rgba(230,126,34,0.07);color:var(--cacao);}
        .img-drop{border:2px dashed var(--line);border-radius:10px;padding:2rem;text-align:center;cursor:pointer;transition:transform 0.2s var(--ease-out),background-color 0.2s ease,color 0.2s ease,border-color 0.2s ease,box-shadow 0.2s ease,opacity 0.2s ease;position:relative;}
        .img-drop:hover{border-color:rgba(230,126,34,0.4);background:rgba(230,126,34,0.02);}
        .img-drop input{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer;}
        .img-drop.drag{border-color:var(--cacao);background:rgba(230,126,34,0.06);}
        .img-previews{display:flex;flex-wrap:wrap;gap:0.6rem;margin-top:1rem;}
        .img-preview{width:80px;height:80px;border-radius:10px;object-fit:cover;border:1.5px solid var(--line);}
        .form-error{background:rgba(220,38,38,0.07);border:1px solid rgba(220,38,38,0.2);border-radius:10px;padding:0.7rem 1rem;font-size:0.84rem;color:#dc2626;margin-bottom:1rem;text-align:center;}
        .btn-submit{padding:0.95rem 2.5rem;border-radius:12px;background:var(--cacao);color:white;border:none;font-size:0.93rem;font-weight:700;font-family:inherit;cursor:pointer;transition:transform 0.2s var(--ease-out),background-color 0.2s ease,color 0.2s ease,border-color 0.2s ease,box-shadow 0.2s ease,opacity 0.2s ease;}
        @media(hover:hover) and (pointer:fine){ .btn-submit:hover:not(:disabled){background:var(--cacao-dark);transform:translateY(-1px);} }
        .btn-submit:disabled{opacity:0.6;cursor:not-allowed;}
        .hint{font-size:0.75rem;color:var(--muted);margin-top:0.3rem;}
      `}</style>

      <nav className="form-nav">
        <a href="/dashboard" className="form-nav-logo">RESER<span>-VE</span></a>
        <a href="/dashboard" style={{fontSize:'0.85rem',color:'var(--muted)',textDecoration:'none'}}>← Volver al dashboard</a>
      </nav>

      <div className="form-wrap">
        <div className="form-title">Publicar nueva posada</div>
        <div className="form-sub">Completa la información para que los viajeros encuentren tu posada</div>


        <form onSubmit={handleSubmit}>
          {/* Basic info */}
          <div className="form-section">
            <div className="section-head">¿Qué vas a publicar?</div>
            <div className="aloj-grid">
              <button type="button" className={`aloj${alojamiento === 'posada' ? ' on' : ''}`} aria-pressed={alojamiento === 'posada'} onClick={() => { setAlojamiento('posada'); setTipo(tiposOpciones[0]); setCapacidad('8') }}>
                <b>Una posada con varias habitaciones o cabañas</b><span>Hotel, hostal, posada o grupo de cabañas. Cada habitación o cabaña se reserva por separado (ej.: 3 dobles y 2 cabañas para 5).</span>
              </button>
              <button type="button" className={`aloj${alojamiento === 'casa' ? ' on' : ''}`} aria-pressed={alojamiento === 'casa'} onClick={() => { setAlojamiento('casa'); setTipo(tiposCasa[0]); setCapacidad('6') }}>
                <b>Una sola casa, apartamento o cabaña</b><span>Tienes una sola y se alquila entera a un solo grupo. Elige esta opción aunque esté dentro de un complejo o edificio.</span>
              </button>
            </div>
            <div className="field">
              <label>{alojamiento === 'casa' ? 'Nombre de la casa *' : 'Nombre de la posada *'}</label>
              <input type="text" value={nombre} onChange={e => setNombre(e.target.value)} required placeholder="Ej: Posada La Brisa del Mar" />
            </div>
            <div className="field-row">
              <div className="field">
                <label>Destino *</label>
                <select value={destinoSlug} onChange={e => changeDestino(e.target.value)}>
                  {DESTINOS.map(d => <option key={d.slug} value={d.slug}>{d.label}</option>)}
                  <option value={OTRO}>Otro (escríbelo)</option>
                </select>
                {destinoSlug === OTRO && (
                  <input type="text" style={{ marginTop: '0.5rem' }} value={localidad} onChange={e => setLocalidad(e.target.value)} onBlur={geocodeLocalidad} placeholder="Ej: Colonia Tovar, Aragua" required />
                )}
              </div>
              <div className="field">
                <label>{alojamiento === 'casa' ? 'Tipo de casa *' : 'Tipo de posada *'}</label>
                <select value={tipo} onChange={e => setTipo(e.target.value)}>
                  {(alojamiento === 'casa' ? tiposCasa : tiposOpciones).map(t => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
            </div>
            {pareceVarias && (
              <div className="form-error" style={{ textAlign: 'left' }}>
                ¿Tienes varias cabañas o apartamentos? Elige «posada»: así pones cuántas hay de cada tipo, para cuántas personas y si cobras por noche o por persona.{' '}
                <button type="button" style={{ marginLeft: '.4rem', background: 'var(--cacao)', color: '#fff', border: 'none', borderRadius: 8, padding: '.35rem .7rem', fontWeight: 700, cursor: 'pointer', font: 'inherit' }}
                  onClick={() => { setAlojamiento('posada'); setTipo(tiposOpciones[0]); setCapacidad('8') }}>Tengo varias: cambiar a posada</button>
              </div>
            )}
            {pareceCasa && (
              <div className="form-error" style={{ textAlign: 'left' }}>
                Parece que es una casa, apartamento o cabaña completa, no una posada con habitaciones. Si se alquila entera a un solo grupo, cámbialo aquí:{' '}
                <button type="button" style={{ marginLeft: '.4rem', background: 'var(--cacao)', color: '#fff', border: 'none', borderRadius: 8, padding: '.35rem .7rem', fontWeight: 700, cursor: 'pointer', font: 'inherit' }}
                  onClick={() => { setAlojamiento('casa'); setTipo(tiposCasa[0]); setCapacidad('6') }}>Cambiar a casa completa</button>
              </div>
            )}
            <div className="field">
              <label>Descripción *</label>
              <textarea value={descripcion} onChange={e => setDescripcion(e.target.value)} required placeholder="Describe tu posada: qué la hace especial, qué pueden esperar los huéspedes…" rows={4} />
              <div className="hint" style={{ marginTop: '0.4rem' }}>No incluyas teléfonos, correos ni enlaces: toda la comunicación con huéspedes va por el chat de RESER-VE.</div>
            </div>
            <div className="field">
              <label>Políticas de la posada</label>
              <PoliciesPicker value={politicas} onChange={setPoliticas} />
            </div>
          </div>

          {/* Pricing & capacity */}
          <div className="form-section">
            <div className="section-head">{alojamiento === 'casa' ? 'Precio y capacidad' : 'Habitaciones y precios'}</div>
            {alojamiento === 'casa' ? (
              <>
                <div className="field-row">
                  <div className="field">
                    <label>Precio por noche de la casa (USD) *</label>
                    <input type="number" value={precio} onChange={e => setPrecio(e.target.value)} required min="1" placeholder="150" />
                  </div>
                  <div className="field">
                    <label>¿Para cuántas personas? *</label>
                    <input type="number" value={capacidad} onChange={e => setCapacidad(e.target.value)} min="1" max="100" required />
                  </div>
                </div>
                <div className="field-row">
                  <div className="field"><label>Dormitorios</label><input type="number" value={dormitorios} onChange={e => setDormitorios(e.target.value)} min="0" max="50" /></div>
                  <div className="field"><label>Baños</label><input type="number" value={banos} onChange={e => setBanos(e.target.value)} min="0" max="50" /></div>
                </div>
              </>
            ) : (
              <>
                <div className="pm-modo" role="radiogroup" aria-label="¿Cómo cobras?">
                  <span>¿Cómo cobras?</span>
                  <button type="button" role="radio" aria-checked={precioModo === 'habitacion'} className={precioModo === 'habitacion' ? 'on' : ''} onClick={() => setPrecioModo('habitacion')}>Por habitación<small>Cada habitación tiene su precio por noche. Lo normal si solo ofreces alojamiento.</small></button>
                  <button type="button" role="radio" aria-checked={precioModo === 'persona'} className={precioModo === 'persona' ? 'on' : ''} onClick={() => setPrecioModo('persona')}>Por persona<small>Cada persona paga su noche. Lo normal si incluyes comidas, paseos o excursiones (como en Los Roques).</small></button>
                </div>
                {precioModo === 'persona' && (
                  <div className="field" style={{ background: '#FDF4EA', border: '1.5px solid rgba(230,126,34,.25)', borderRadius: 12, padding: '.8rem .9rem' }}>
                    <label htmlFor="suplemento">¿Y si alguien viaja solo? Suplemento por noche cuando 1 sola persona ocupa una habitación para 2 o más (USD)</label>
                    <input id="suplemento" type="number" min="0" max="10000" placeholder="Ej: 30 (déjalo vacío si no cobras recargo)" value={suplemento} onChange={e => setSuplemento(e.target.value)} />
                    <div className="hint">Ejemplo: con $60 por persona y un suplemento de $30, una persona sola paga $90 la noche y dos personas pagan $120. Las habitaciones individuales nunca llevan suplemento.</div>
                  </div>
                )}
                {precioModo === 'habitacion' && (
                  <label className="oc-toggle">
                    <input type="checkbox" checked={porOcup} onChange={e => setPorOcup(e.target.checked)} />
                    <span><b>El precio cambia según cuántas personas la ocupan</b><small>Por ejemplo, una habitación para 4 que cobras como matrimonial si van 2, como triple si van 3 y como cuádruple si van 4. Debajo de cada tipo pones cuánto cuesta con menos personas.</small></span>
                  </label>
                )}
                <p className="hint" style={{ margin: '-.4rem 0 .9rem' }}>Añade cada tipo de habitación con su propio precio: por ejemplo, las dobles no cuestan lo mismo que las cuádruples. El viajero verá cuántas quedan libres de cada tipo.</p>
                <div className="th-head"><span>Tipo</span><span>Cuántas</span><span>Personas c/u</span><span>{precioModo === 'persona' ? 'Precio/persona/noche (USD)' : 'Precio/noche (USD)'}</span><span /></div>
                {tiposHab.map((r, i) => (
                  <div className="th-row" key={i}>
                    <select aria-label="Tipo de habitación" value={r.tipo} onChange={e => setTipoRow(i, { tipo: e.target.value, cap: String(roomTipo(e.target.value).cap) })}>
                      {TIPOS_POSADA.map(t => <option key={t.key} value={t.key}>{t.label}</option>)}
                    </select>
                    <label className="th-cell"><span className="th-lab">Cuántas</span><input aria-label="Cuántas" type="number" min="1" max="50" value={r.qty} onChange={e => setTipoRow(i, { qty: e.target.value })} /></label>
                    <label className="th-cell"><span className="th-lab">Personas c/u</span><input aria-label="Personas por habitación" type="number" min="1" max="20" value={r.cap} onChange={e => setTipoRow(i, { cap: e.target.value })} /></label>
                    <label className="th-cell"><span className="th-lab">{precioModo === 'persona' ? 'Precio/persona/noche (USD)' : 'Precio/noche (USD)'}</span><input aria-label={precioModo === 'persona' ? 'Precio por persona y noche' : 'Precio por noche'} type="number" min="1" placeholder="Ej: 45" value={r.precio} onChange={e => setTipoRow(i, { precio: e.target.value })} required /></label>
                    <button type="button" className="th-x" aria-label="Quitar este tipo" onClick={() => setTiposHab(rs => rs.filter((_, j) => j !== i))} disabled={tiposHab.length === 1}>✕</button>
                    {porOcup && precioModo === 'habitacion' && Number(r.cap) >= 2 && (
                      <div className="oc-row">
                        <span className="oc-t">Si van menos personas:</span>
                        {Array.from({ length: Math.min(19, Number(r.cap) - 1) }, (_, k) => k + 1).map(n => (
                          <label key={n}>{n} {n === 1 ? 'persona' : 'personas'}
                            <input type="number" min="1" placeholder={(() => { for (let k = n; k < Number(r.cap); k++) if (Number(r.oc?.[String(k)]) > 0) return `$${r.oc![String(k)]}`; return r.precio ? `$${r.precio}` : 'USD' })()} value={r.oc?.[String(n)] ?? ''} onChange={e => setTipoRow(i, { oc: { ...(r.oc ?? {}), [String(n)]: e.target.value } })} />
                          </label>
                        ))}
                        <label>{r.cap} personas<input disabled value={r.precio ? `$${r.precio}` : '—'} /></label>
                        <small>Déjalo vacío si cuesta lo mismo que con más personas.{r.oc && r.precio && Object.values(r.oc).some(v => Number(v) >= Number(r.precio)) ? ' Con menos personas el precio debe ser menor.' : ''}</small>
                      </div>
                    )}
                  </div>
                ))}
                <button type="button" className="th-add" onClick={() => setTiposHab(rs => [...rs, { tipo: 'doble', qty: '1', cap: '2', precio: '' }])}>+ Añadir otro tipo de habitación</button>
                <div className="hint" style={{ marginTop: '.7rem' }}>
                  Total: <strong>{tiposHab.reduce((n, r) => n + (Number(r.qty) || 0), 0)} habitaciones</strong> para <strong>{tiposHab.reduce((n, r) => n + (Number(r.qty) || 0) * (Number(r.cap) || 0), 0)} personas</strong>. Después puedes ponerles nombre (“Cabaña Azul”), cambiar cómo cobras o añadir desayunos en «Mis habitaciones y precios».
                </div>
              </>
            )}
          </div>

          <div className="form-section" id="cobros">
            <div className="section-head">Cobros</div>
            <label className="cb-item checked" style={{ display: 'flex', alignItems: 'flex-start', gap: '.6rem', cursor: 'pointer', lineHeight: 1.5 }}>
              <input type="checkbox" checked={sinCobrosAparte} onChange={e => setSinCobrosAparte(e.target.checked)} style={{ marginTop: '.2rem' }} />
              <span>Confirmo que el precio por noche incluye todo lo que el huésped paga (por ejemplo: brazaletes, limpieza, cuota de piscina o de condominio, mascotas). Si algo es obligatorio, súmalo al precio: el huésped paga todo a RESER-VE antes de llegar y no tiene que pagar nada más en el lugar.</span>
            </label>
          </div>

          {/* Tags */}
          <div className="form-section">
            <div className="section-head">Características destacadas</div>
            <div className="checkbox-grid">
              {tagsOpciones.map(t => (
                <div key={t} className={`cb-item${tags.includes(t) ? ' checked' : ''}`} onClick={() => toggleItem(tags, setTags, t)}>
                  {tags.includes(t) && '✓ '}{t}
                </div>
              ))}
            </div>
          </div>

          {/* Servicios */}
          <div className="form-section">
            <div className="section-head">Servicios incluidos</div>
            <div className="checkbox-grid">
              {serviciosOpciones.map(s => (
                <div key={s} className={`cb-item${servicios.includes(s) ? ' checked' : ''}`} onClick={() => toggleItem(servicios, setServicios, s)}>
                  {servicios.includes(s) && '✓ '}{s}
                </div>
              ))}
            </div>
          </div>

          {/* Photos */}
          <div className="form-section">
            <div className="section-head">Mensaje al confirmar una reserva</div>
            <ConfirmMessageEditor value={mensajeConfirmacion} onChange={setMensajeConfirmacion} posadaNombre={nombre} />
          </div>
          <div className="form-section">
            <div className="section-head">Fotos de la posada</div>
            <div className={`img-drop${dragOver ? ' drag' : ''}`} onDragEnter={() => setDragOver(true)} onDragLeave={() => setDragOver(false)} onDrop={() => setDragOver(false)}>
              <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" disabled={uploadingImg} multiple onChange={e => { const list = Array.from(e.target.files ?? []); e.target.value = ''; handleImageUpload(list) }} />
              <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" style={{color:'var(--muted)',marginBottom:'0.5rem'}}><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>
              <div style={{fontSize:'0.88rem',color:'var(--muted)'}}>
                {uploadingImg ? 'Subiendo fotos…' : 'Haz clic o arrastra fotos aquí'}
              </div>
              <div className="hint">Sube al menos 5 fotos reales (horizontales y con luz natural). Las optimizamos automáticamente.</div>
            </div>
            {imgs.length > 0 && (
              <div className="img-previews">
                {imgs.map((url, i) => (
                  <div key={i} style={{ position: 'relative' }}>
                    <img src={url} alt={`Foto ${i + 1}`} className="img-preview" />
                    <button type="button" onClick={() => setImgs(imgs.filter((_, idx) => idx !== i))} title="Quitar foto"
                      style={{ position: 'absolute', top: -6, right: -6, width: 20, height: 20, borderRadius: '50%', background: '#ef4444', color: 'white', border: 'none', cursor: 'pointer', fontSize: '0.65rem', fontWeight: 700 }}>✕</button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Ubicación: mapa + dirección escrita (obligatorias) */}
          <div className="form-section" id="ubicacion">
            <div className="section-head">Ubicación de tu posada *</div>
            <div className="hint" style={{ marginBottom: '0.8rem' }}>Busca tu dirección o mueve el mapa hasta que el pin quede sobre tu posada. Así los viajeros la encuentran en el mapa.</div>
            <UbicacionPicker
              lat={Number.isFinite(lat) ? lat : 8} lng={Number.isFinite(lng) ? lng : -66.5} zoom={Number.isFinite(lat) ? 13 : 5}
              onChange={(a, b) => { setLatStr(String(a)); setLngStr(String(b)) }}
              touched={ubicTocada} onTouched={() => setUbicTocada(true)} zona={destinoLabel || undefined} />
            <div className="field" style={{ marginTop: '1.1rem' }}>
              <label htmlFor="direccion">Dirección exacta y cómo llegar *</label>
              <textarea id="direccion" rows={4} value={direccion} onChange={e => setDireccion(e.target.value)} required minLength={10}
                placeholder="Ej: Calle Principal de Choroní, casa azul frente a la plaza Bolívar. Desde el malecón, sube 200 m por la calle de la iglesia; la entrada tiene un portón de madera." />
              <div className="hint">Calle, sector, puntos de referencia y cómo llegar. Solo la verá el huésped cuando su reserva esté confirmada.</div>
            </div>
          </div>

          {error && <div ref={errorRef} className="form-error" role="alert" style={{ textAlign: 'left' }}>{error}</div>}
          <div style={{display:'flex',gap:'1rem',alignItems:'center'}}>
            <button type="submit" className="btn-submit" disabled={loading || uploadingImg}>
              {loading ? 'Enviando…' : 'Enviar a revisión'}
            </button>
            <a href="/dashboard" style={{fontSize:'0.86rem',color:'var(--muted)',textDecoration:'none'}}>Cancelar</a>
          </div>
        </form>
      </div>
    </>
  )
}
