'use client'

import { useState, useRef, useEffect } from 'react'
import UbicacionPicker, { enVenezuela } from '@/components/UbicacionPicker'
import { DESTINOS, OTRO, slugify } from '@/lib/destinos-form'
import { uploadPosadaImage } from '@/lib/upload-image'
import { useRouter } from 'next/navigation'
import PoliciesPicker from '@/components/PoliciesPicker'
import { buildPolicies, parsePolicies, type PolicyState, missingPolicies, cancelPolicyError } from '@/lib/policies'
import ConfirmMessageEditor from '@/components/ConfirmMessageEditor'
import { DEFAULT_CONFIRM_MESSAGE } from '@/lib/confirm-message'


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

type Posada = {
  id: number
  slug: string
  nombre: string
  destino: string
  destinoSlug: string
  politicas: unknown
  tipo: string
  descripcion: string
  precio: number
  habitaciones: number
  capacidad: number
  alojamiento?: string
  dormitorios?: number | null
  banos?: number | null
  tags: unknown
  servicios: unknown
  metodoPago: unknown
  imgs: unknown
  lat: number | null
  lng: number | null
  status: string
  reviewNotes: string | null
}

function toggle(list: string[], item: string) {
  return list.includes(item) ? list.filter(x => x !== item) : [...list, item]
}

export default function EditarPosadaForm({ posada }: { posada: Posada }) {
  const router = useRouter()

  const initDestino = DESTINOS.find(d => d.slug === posada.destinoSlug || d.label === posada.destino)

  const [nombre, setNombre] = useState(posada.nombre)
  const [destinoSlug, setDestinoSlug] = useState(initDestino?.slug ?? OTRO)
  const [localidad, setLocalidad] = useState(initDestino ? '' : posada.destino)
  const [tipo, setTipo] = useState(posada.tipo ?? tiposOpciones[0])
  const [politicas, setPoliticas] = useState<PolicyState>(() => parsePolicies((posada.politicas as string[]) ?? []))
  const [mensajeConfirmacion, setMensajeConfirmacion] = useState<string>((posada as any).mensajeConfirmacion ?? DEFAULT_CONFIRM_MESSAGE)
  const [descripcion, setDescripcion] = useState(posada.descripcion ?? '')
  const [precio, setPrecio] = useState(String(posada.precio ?? ''))
  const [habitaciones, setHabitaciones] = useState(String(posada.habitaciones ?? 4))
  const [capacidad, setCapacidad] = useState(String(posada.capacidad ?? 8))
  const esCasa = posada.alojamiento === 'casa'
  const [dormitorios, setDormitorios] = useState(String(posada.dormitorios ?? ''))
  const [banos, setBanos] = useState(String(posada.banos ?? ''))
  const [tags, setTags] = useState<string[]>((posada.tags as string[]) ?? [])
  const [servicios, setServicios] = useState<string[]>((posada.servicios as string[]) ?? [])
  const [metodosPago, setMetodosPago] = useState<string[]>((posada.metodoPago as string[]) ?? [])
  const [imgs, setImgs] = useState<string[]>((posada.imgs as string[]) ?? [])
  const [direccion, setDireccion] = useState<string>((posada as any).direccion ?? '')
  const [latStr, setLatStr] = useState(String(posada.lat ?? ''))
  const [lngStr, setLngStr] = useState(String(posada.lng ?? ''))

  const [saving, setSaving] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [uploadingImg, setUploadingImg] = useState(false)
  const [error, setError] = useState('')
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

  function buildBody() {
    return {
      nombre,
      destino: destinoLabel,
      destinoSlug: destinoSlugFinal,
      tipo,
      descripcion,
      precio: parseInt(precio),
      habitaciones: parseInt(habitaciones),
      capacidad: parseInt(capacidad),
      ...(esCasa ? { dormitorios: dormitorios === '' ? null : parseInt(dormitorios), banos: banos === '' ? null : parseInt(banos) } : {}),
      tags,
      servicios,
      metodoPago: metodosPago,
      politicas: buildPolicies(politicas),
      mensajeConfirmacion,
      imgs,
      direccion: direccion.trim(),
      lat: Number.isFinite(lat) ? lat : null,
      lng: Number.isFinite(lng) ? lng : null,
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault()
    if (!destinoLabel) { setError('Escribe el nombre de la localidad de tu posada'); return }
    if (!(Number.isFinite(lat) && Number.isFinite(lng) && enVenezuela(lat, lng))) { setError('La ubicación en el mapa está fuera de Venezuela. Mueve el mapa hasta tu posada.'); document.getElementById('ubicacion')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); return }
    if (!nombre || !descripcion || !precio) { setError('Completa todos los campos obligatorios'); return }
    { const f = missingPolicies(politicas); if (f.length) { setError(`Elige ${f.join(', ')} en las políticas (son obligatorias).`); return } }
    { const ce = cancelPolicyError(buildPolicies(politicas)); if (ce) { setError(ce); return } }
    setSaving(true)
    setError('')
    const res = await fetch(`/api/posadas/${posada.slug}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(buildBody()),
    })
    setSaving(false)
    if (!res.ok) { setError((await res.json()).error ?? 'Error al guardar'); return }
    router.push('/dashboard/posadas')
  }

  async function handleSaveAndSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!destinoLabel) { setError('Escribe el nombre de la localidad de tu posada'); return }
    if (!(Number.isFinite(lat) && Number.isFinite(lng) && enVenezuela(lat, lng))) { setError('La ubicación en el mapa está fuera de Venezuela. Mueve el mapa hasta tu posada.'); document.getElementById('ubicacion')?.scrollIntoView({ behavior: 'smooth', block: 'center' }); return }
    if (!nombre || !descripcion || !precio) { setError('Completa todos los campos obligatorios'); return }
    setSubmitting(true)
    setError('')
    // First save fields
    const r1 = await fetch(`/api/posadas/${posada.slug}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(buildBody()),
    })
    if (!r1.ok) { setError((await r1.json()).error ?? 'Error al guardar'); setSubmitting(false); return }
    // Then resubmit
    const r2 = await fetch(`/api/posadas/${posada.slug}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'resubmit' }),
    })
    setSubmitting(false)
    if (!r2.ok) { setError((await r2.json()).error ?? 'Error al enviar a revisión'); return }
    router.push(`/dashboard/opinion?posada=${encodeURIComponent(posada.slug)}&enviada=1`)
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
        .form-sub{font-size:0.9rem;color:var(--muted);margin-bottom:0.5rem;}
        .rejection-banner{background:rgba(239,68,68,0.06);border:1.5px solid rgba(239,68,68,0.18);border-radius:10px;padding:1rem 1.25rem;margin-bottom:1.8rem;}
        .rejection-banner-title{font-size:0.74rem;font-weight:700;letter-spacing:0;color:#ef4444;margin-bottom:0.4rem;}
        .rejection-banner-notes{font-size:0.88rem;color:var(--indigo);line-height:1.6;}
        .form-section{background:white;border:1.5px solid var(--line);border-radius:10px;padding:1.8rem;margin-bottom:1.5rem;box-shadow:0 4px 16px rgba(26,43,76,0.05);}
        .section-head{font-size:0.95rem;font-weight:700;color:var(--indigo);margin-bottom:1.2rem;padding-bottom:0.8rem;border-bottom:1px solid var(--line);}
        .field{margin-bottom:1.1rem;}
        .field label{display:block;font-size:0.75rem;font-weight:700;letter-spacing:0;color:var(--muted);margin-bottom:0.4rem;}
        .field input,.field textarea,.field select{width:100%;padding:0.82rem 1rem;border:1.5px solid var(--line);border-radius:12px;font-size:0.9rem;font-family:inherit;color:var(--indigo);background:white;transition:border-color 0.2s;outline:none;resize:vertical;}
        .field input:focus,.field textarea:focus,.field select:focus{border-color:var(--cacao);}
        .field-row{display:grid;grid-template-columns:1fr 1fr;gap:1rem;}
        .checkbox-grid{display:flex;flex-wrap:wrap;gap:0.5rem;}
        .cb-item{display:flex;align-items:center;gap:0.4rem;padding:0.4rem 0.75rem;border:1.5px solid var(--line);border-radius:8px;cursor:pointer;font-size:0.82rem;font-weight:500;transition:transform 0.15s var(--ease-out),background-color 0.15s ease,color 0.15s ease,border-color 0.15s ease,box-shadow 0.15s ease,opacity 0.15s ease;user-select:none;}
        .cb-item:hover{border-color:rgba(230,126,34,0.4);}
        .cb-item.checked{border-color:var(--cacao);background:rgba(230,126,34,0.07);color:var(--cacao);}
        .img-drop{border:2px dashed var(--line);border-radius:10px;padding:2rem;text-align:center;cursor:pointer;transition:transform 0.2s var(--ease-out),background-color 0.2s ease,color 0.2s ease,border-color 0.2s ease,box-shadow 0.2s ease,opacity 0.2s ease;position:relative;}
        .img-drop:hover{border-color:rgba(230,126,34,0.4);background:rgba(230,126,34,0.02);}
        .img-drop input{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer;}
        .img-drop.drag{border-color:var(--cacao);background:rgba(230,126,34,0.06);}
        .img-previews{display:flex;flex-wrap:wrap;gap:0.6rem;margin-top:1rem;}
        .img-preview-wrap{position:relative;width:80px;height:80px;}
        .img-preview{width:80px;height:80px;border-radius:10px;object-fit:cover;border:1.5px solid var(--line);}
        .img-remove{position:absolute;top:-6px;right:-6px;width:20px;height:20px;border-radius:50%;background:#ef4444;color:white;border:none;cursor:pointer;font-size:0.65rem;font-weight:700;display:flex;align-items:center;justify-content:center;line-height:1;}
        .form-error{background:rgba(220,38,38,0.07);border:1px solid rgba(220,38,38,0.2);border-radius:10px;padding:0.7rem 1rem;font-size:0.84rem;color:#dc2626;margin-bottom:1rem;text-align:center;}
        .actions-bar{display:flex;gap:0.8rem;align-items:center;flex-wrap:wrap;margin-top:0.5rem;}
        .btn-submit{padding:0.9rem 2rem;border-radius:12px;background:var(--cacao);color:white;border:none;font-size:0.9rem;font-weight:700;font-family:inherit;cursor:pointer;transition:transform 0.2s var(--ease-out),background-color 0.2s ease,color 0.2s ease,border-color 0.2s ease,box-shadow 0.2s ease,opacity 0.2s ease;}
        @media(hover:hover) and (pointer:fine){ .btn-submit:hover:not(:disabled){background:var(--cacao-dark);transform:translateY(-1px);} }
        .btn-submit:disabled{opacity:0.6;cursor:not-allowed;}
        .btn-save{padding:0.9rem 2rem;border-radius:12px;background:white;color:var(--indigo);border:1.5px solid var(--line);font-size:0.9rem;font-weight:700;font-family:inherit;cursor:pointer;transition:transform 0.2s var(--ease-out),background-color 0.2s ease,color 0.2s ease,border-color 0.2s ease,box-shadow 0.2s ease,opacity 0.2s ease;}
        .btn-save:hover:not(:disabled){border-color:rgba(26,43,76,0.3);}
        .btn-save:disabled{opacity:0.6;cursor:not-allowed;}
        .hint{font-size:0.75rem;color:var(--muted);margin-top:0.3rem;}
      `}</style>

      <nav className="form-nav">
        <a href="/dashboard" className="form-nav-logo">RESER<span>-VE</span></a>
        <a href="/dashboard/posadas" style={{ fontSize: '0.85rem', color: 'var(--muted)', textDecoration: 'none' }}>← Mis posadas</a>
      </nav>

      <div className="form-wrap">
        <div className="form-title">Editar posada</div>
        <div className="form-sub" style={{ marginBottom: '1.2rem' }}>{posada.status === 'active' ? 'Los cambios se publican al guardar. El equipo de RESER-VE recibe un aviso de cada edición.' : posada.status === 'pending_review' ? 'Tu posada está en revisión: puedes ajustar los datos mientras tanto.' : 'Modifica los datos y envíala a revisión cuando esté lista.'}</div>

        {posada.status === 'rejected' && posada.reviewNotes && (
          <div className="rejection-banner">
            <div className="rejection-banner-title">✎ Cambios que necesita antes de publicarse</div>
            <div className="rejection-banner-notes">{posada.reviewNotes}</div>
          </div>
        )}

        {error && <div className="form-error">{error}</div>}

        <form>
          {/* Basic info */}
          <div className="form-section">
            <div className="section-head">Información básica</div>
            <div className="field">
              <label>Nombre de la posada *</label>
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
                <label>{esCasa ? 'Tipo de casa *' : 'Tipo de posada *'}</label>
                <select value={tipo} onChange={e => setTipo(e.target.value)}>
                  {[...new Set([tipo, ...(esCasa ? tiposCasa : tiposOpciones)])].map(t => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
            </div>
            <div className="field">
              <label>Descripción *</label>
              <textarea value={descripcion} onChange={e => setDescripcion(e.target.value)} required placeholder="Describe tu posada…" rows={4} />
              <div className="hint" style={{ marginTop: '0.4rem' }}>No incluyas teléfonos, correos ni enlaces: toda la comunicación con huéspedes va por el chat de RESER-VE.</div>
            </div>
            <div className="field">
              <label>Políticas de la posada</label>
              <PoliciesPicker value={politicas} onChange={setPoliticas} />
            </div>
          </div>

          {/* Pricing & capacity */}
          <div className="form-section">
            <div className="section-head">Precio y capacidad</div>
            {esCasa ? (
              <>
                <p style={{ fontSize: '.85rem', color: '#5E6A7D', margin: '-.4rem 0 .8rem', lineHeight: 1.5 }}>Es una <strong>casa completa</strong>: se alquila entera. El precio por noche y para cuántas personas es se cambian en <a href={`/dashboard/habitaciones?posada=${posada.slug}`} style={{ color: '#C96510', fontWeight: 700 }}>Mi casa y precio</a>. ¿Tienes varias cabañas o habitaciones? Ahí mismo puedes cambiarla a posada.</p>
                <div className="field-row">
                  <div className="field"><label>Dormitorios</label><input type="number" value={dormitorios} onChange={e => setDormitorios(e.target.value)} min="0" max="50" /></div>
                  <div className="field"><label>Baños</label><input type="number" value={banos} onChange={e => setBanos(e.target.value)} min="0" max="50" /></div>
                </div>
              </>
            ) : (<>
            <p style={{ fontSize: '.8rem', color: '#5E6A7D', margin: '-.4rem 0 .8rem', lineHeight: 1.5 }}>Los <strong>tipos de habitación</strong> (individual, matrimonial, cuádruple…), cuántas tienes de cada una y su precio se editan en <a href={`/dashboard/habitaciones?posada=${posada.slug}`} style={{ color: '#E67E22', fontWeight: 700 }}>Habitaciones</a>. Si todas tus habitaciones cuestan lo mismo, puedes cambiar el precio aquí; si tienen precios distintos, cámbialos en Habitaciones (aquí se muestra el más barato).</p>
            <div className="field-row">
              <div className="field">
                <label>Precio por noche (USD) *</label>
                <input type="number" value={precio} onChange={e => setPrecio(e.target.value)} required min="1" placeholder="80" />
              </div>
              <div className="field">
                <label>Habitaciones</label>
                <input type="number" value={habitaciones} onChange={e => setHabitaciones(e.target.value)} min="1" />
              </div>
            </div>
            <div className="field" style={{ maxWidth: '240px' }}>
              <label>Capacidad máxima (personas)</label>
              <input type="number" value={capacidad} onChange={e => setCapacidad(e.target.value)} min="1" />
            </div>
            </>)}
          </div>

          {/* Tags */}
          <div className="form-section">
            <div className="section-head">Características destacadas</div>
            <div className="checkbox-grid">
              {tagsOpciones.map(t => (
                <div key={t} className={`cb-item${tags.includes(t) ? ' checked' : ''}`} onClick={() => setTags(toggle(tags, t))}>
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
                <div key={s} className={`cb-item${servicios.includes(s) ? ' checked' : ''}`} onClick={() => setServicios(toggle(servicios, s))}>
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
              <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" style={{ color: 'var(--muted)', marginBottom: '0.5rem' }}>
                <rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/>
              </svg>
              <div style={{ fontSize: '0.88rem', color: 'var(--muted)' }}>
                {uploadingImg ? 'Subiendo fotos…' : 'Haz clic o arrastra fotos aquí'}
              </div>
              <div className="hint">Sube al menos 5 fotos reales (horizontales y con luz natural). Las optimizamos automáticamente.</div>
            </div>
            {imgs.length > 0 && (
              <div className="img-previews">
                {imgs.map((url, i) => (
                  <div key={i} className="img-preview-wrap">
                    <img src={url} alt={`Foto ${i + 1}`} className="img-preview" />
                    <button
                      type="button"
                      className="img-remove"
                      onClick={() => setImgs(imgs.filter((_, idx) => idx !== i))}
                      title="Eliminar foto"
                    >✕</button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Ubicación: mapa + dirección escrita */}
          <div className="form-section" id="ubicacion">
            <div className="section-head">Ubicación de tu posada *</div>
            <div className="hint" style={{ marginBottom: '0.8rem' }}>Busca tu dirección o mueve el mapa hasta que el pin quede sobre tu posada.</div>
            <UbicacionPicker
              lat={Number.isFinite(lat) ? lat : 8} lng={Number.isFinite(lng) ? lng : -66.5} zoom={Number.isFinite(lat) ? 15 : 5}
              onChange={(a, b) => { setLatStr(String(a)); setLngStr(String(b)) }}
              touched onTouched={() => {}} zona={destinoLabel || undefined} />
            <div className="field" style={{ marginTop: '1.1rem' }}>
              <label htmlFor="direccion">Dirección exacta y cómo llegar *</label>
              <textarea id="direccion" rows={4} value={direccion} onChange={e => setDireccion(e.target.value)} required minLength={10}
                placeholder="Ej: Calle Principal de Choroní, casa azul frente a la plaza Bolívar. Desde el malecón, sube 200 m por la calle de la iglesia; la entrada tiene un portón de madera." />
              <div className="hint">Calle, sector, puntos de referencia y cómo llegar. Solo la verá el huésped cuando su reserva esté confirmada.</div>
            </div>
          </div>

          <div className="actions-bar">
            {['draft', 'rejected', 'suspended'].includes(posada.status) ? (<>
              <button type="button" className="btn-submit" disabled={submitting || saving || uploadingImg} onClick={handleSaveAndSubmit}>
                {submitting ? 'Enviando a revisión…' : '↩ Guardar y enviar a revisión'}
              </button>
              <button type="button" className="btn-save" disabled={saving || submitting || uploadingImg} onClick={handleSave}>
                {saving ? 'Guardando…' : 'Guardar sin enviar'}
              </button>
            </>) : (
              <button type="button" className="btn-submit" disabled={saving || uploadingImg} onClick={handleSave}>
                {saving ? 'Guardando…' : 'Guardar cambios'}
              </button>
            )}
            <a href="/dashboard/posadas" style={{ fontSize: '0.86rem', color: 'var(--muted)', textDecoration: 'none' }}>Cancelar</a>
          </div>
        </form>
      </div>
    </>
  )
}
