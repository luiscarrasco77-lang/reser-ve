'use client'

import { Suspense, useCallback, useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import DashboardNav from '@/components/DashboardNav'
import { PmsStyles, fmtDay } from '@/components/pms/shared'
import { channel } from '@/lib/channels'

type Feed = { id: number; name: string; source: string; url: string | null; roomIds: number[]; rooms: number; exportUrl: string; lastSyncAt: string | null; lastStatus: string | null; conflicts: number }
type Conflict = { feedId: number; feed: string; start: string; end: string; guest: string; withGuest: string; withStart: string; withEnd: string; room: string }
type Data = {
  posadas: { slug: string; nombre: string; isDemo?: boolean }[]
  posada: { slug: string; nombre: string } | null
  rooms: { id: number; name: string; exportUrl: string }[]
  posadaExportUrl: string
  feeds: Feed[]
  conflicts: Conflict[]
}

const CHS = ['booking', 'airbnb', 'expedia', 'vrbo', 'hostelworld', 'google', 'otro']

// Dónde está cada cosa en cada canal (lo más preguntado).
const HOW: Record<string, { pegar: string; copiar: string }> = {
  booking: {
    pegar: 'Extranet de Booking → Tarifas y disponibilidad → Sincronizar calendarios → elige la habitación → “Añadir conexión de calendario” → pega el enlace de RESER-VE y ponle de nombre “RESER-VE”.',
    copiar: 'Extranet de Booking → Tarifas y disponibilidad → Sincronizar calendarios → elige la habitación → “Exportar calendario” → copia el enlace (.ics).',
  },
  airbnb: {
    pegar: 'Airbnb → Anuncios → tu anuncio → Disponibilidad → “Conectar calendarios” → “Conectar otro sitio web” → pega el enlace de RESER-VE.',
    copiar: 'Airbnb → Anuncios → tu anuncio → Disponibilidad → “Conectar calendarios” → “Exportar calendario” → copia el enlace.',
  },
  expedia: {
    pegar: 'Expedia Partner Central → Habitaciones y tarifas → Sincronización de calendario → “Importar calendario” → pega el enlace de RESER-VE.',
    copiar: 'Expedia Partner Central → Habitaciones y tarifas → Sincronización de calendario → “Exportar calendario” → copia el enlace de la habitación.',
  },
  vrbo: {
    pegar: 'Vrbo → Calendario → Importar/Exportar → “Importar calendario” → pega el enlace de RESER-VE.',
    copiar: 'Calendario → Importar/Exportar → “Exportar” → copia el enlace.',
  },
  hostelworld: {
    pegar: 'Inbox de Hostelworld → Calendario → Sincronizar (iCal) → pega el enlace de RESER-VE.',
    copiar: 'Inbox de Hostelworld → Calendario → Sincronizar (iCal) → copia el enlace de exportación.',
  },
  google: {
    pegar: 'Google Calendar → Otros calendarios (+) → “Desde URL” → pega el enlace de RESER-VE. Verás tus ocupaciones en tu teléfono.',
    copiar: 'Configuración del calendario → “Dirección secreta en formato iCal” (solo si quieres que lo que anotes en Google cierre fechas aquí).',
  },
  otro: {
    pegar: 'Busca en el otro sistema “iCal”, “Importar calendario” o “Sincronizar calendario” y pega el enlace de RESER-VE.',
    copiar: 'Busca “Exportar calendario” o “enlace iCal” y copia ese enlace.',
  },
}

function ago(d: string | null) {
  if (!d) return 'nunca'
  const m = Math.round((Date.now() - Date.parse(d)) / 60000)
  return m < 1 ? 'ahora' : m < 60 ? `hace ${m} min` : m < 1440 ? `hace ${Math.round(m / 60)} h` : `hace ${Math.round(m / 1440)} d`
}

function Copy({ text, label = 'Copiar' }: { text: string; label?: string }) {
  const [ok, setOk] = useState(false)
  return <button className="pms-btn ghost cn-copy" onClick={() => { navigator.clipboard.writeText(text); setOk(true); setTimeout(() => setOk(false), 1800) }}>{ok ? '✓ Copiado' : label}</button>
}

function CanalesInner() {
  const sp = useSearchParams()
  const router = useRouter()
  const slug = sp.get('posada') ?? ''
  const [data, setData] = useState<Data | null>(null)
  const [busy, setBusy] = useState(false)
  const [form, setForm] = useState<{ id?: number; source: string; roomIds: number[]; url: string; name: string } | null>(null)
  const [done, setDone] = useState<{ source: string; exportUrl: string; count: number; hasUrl: boolean } | null>(null)
  const [err, setErr] = useState('')
  const [showRooms, setShowRooms] = useState(false)

  const load = useCallback(async () => {
    const r = await fetch(`/api/host/canales${slug ? `?posada=${slug}` : ''}`)
    if (r.status === 401) { location.href = '/login?callbackUrl=/dashboard/canales'; return }
    setData(r.ok ? await r.json() : null)
  }, [slug])
  useEffect(() => { load() }, [load])

  async function syncAll() {
    setBusy(true)
    await fetch('/api/host/canales', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ posada: data!.posada!.slug, action: 'sync' }) })
    await load(); setBusy(false)
  }
  async function save() {
    if (!form || !data?.posada) return
    setBusy(true); setErr('')
    const r = await fetch('/api/host/canales', {
      method: form.id ? 'PATCH' : 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ posada: data.posada.slug, id: form.id, source: form.source, roomIds: form.roomIds, url: form.url, ...(form.name ? { name: form.name } : {}) }),
    })
    const d = await r.json().catch(() => ({}))
    setBusy(false)
    if (!r.ok) { setErr(d.error ?? 'No se pudo guardar'); return }
    if (!form.id) setDone({ source: form.source, exportUrl: d.exportUrl, count: d.count ?? 0, hasUrl: !!form.url.trim() })
    else setForm(null)
    await load()
  }
  async function remove(f: Feed) {
    if (!confirm(`¿Desconectar “${f.name}”? Las reservas importadas de ese canal se quitan de tu panel. Recuerda quitar también el enlace de RESER-VE en ${channel(f.source).label}.`)) return
    await fetch(`/api/host/canales?posada=${data!.posada!.slug}&id=${f.id}`, { method: 'DELETE' })
    load()
  }

  const roomName = (id: number) => data?.rooms.find(r => r.id === id)?.name ?? '—'
  const multi = data?.feeds.filter(f => f.roomIds.length !== 1) ?? []

  const FeedRow = ({ f }: { f: Feed }) => {
    const bad = f.lastStatus?.startsWith('Error')
    return (
      <div className="cn-feed">
        <span className="cn-logo" style={{ background: channel(f.source).color }}>{channel(f.source).label.slice(0, 1)}</span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <b>{channel(f.source).label}</b>{f.name !== `${channel(f.source).label} · ${f.roomIds.map(roomName).join(', ')}` && <span className="pms-muted"> · {f.name}</span>}
          <div className="pms-small" style={{ color: bad ? '#B42318' : f.conflicts ? '#B54708' : '#7A8699' }}>
            {f.roomIds.length !== 1 && <>{f.roomIds.length ? f.roomIds.map(roomName).join(', ') : `${f.rooms} hab. sin asignar`} · </>}
            {f.url ? <>⇄ Ida y vuelta · {bad ? f.lastStatus : f.lastStatus ?? '—'} · {ago(f.lastSyncAt)}</> : <>→ Solo enviamos tu ocupación</>}
          </div>
        </div>
        <div className="cn-acts">
          <Copy text={f.exportUrl} label="Enlace RESER-VE" />
          <button className="pms-chip" onClick={() => { setDone(null); setErr(''); setForm({ id: f.id, source: f.source, roomIds: f.roomIds, url: f.url ?? '', name: f.name }) }}>Editar</button>
          <button className="pms-chip" style={{ color: '#B42318' }} onClick={() => remove(f)} title="Desconectar">✕</button>
        </div>
      </div>
    )
  }

  return (
    <>
      <DashboardNav />
      <PmsStyles />
      <style>{`
        .cn-how{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:.7rem;margin-bottom:1rem}@media(max-width:760px){.cn-how{grid-template-columns:minmax(0,1fr)}}
        .cn-how div{background:white;border:1.5px solid rgba(26,43,76,.08);border-radius:10px;padding:.85rem 1rem;font-size:.82rem;line-height:1.45;color:#5B6B82}
        .cn-how b{display:block;color:#1A2B4C;font-size:.9rem;margin-bottom:.15rem}
        .cn-room{background:white;border:1.5px solid rgba(26,43,76,.08);border-radius:10px;padding:1rem 1.1rem;margin-bottom:.7rem}
        .cn-room h3{margin:0;font-size:1rem;display:flex;justify-content:space-between;align-items:center;gap:.6rem;flex-wrap:wrap}
        .cn-feed{display:flex;align-items:center;gap:.7rem;padding:.65rem 0;border-top:1px solid rgba(26,43,76,.06);flex-wrap:wrap}
        .cn-feed:first-of-type{margin-top:.6rem}
        .cn-logo{width:30px;height:30px;border-radius:9px !important;color:white;font-weight:800;display:flex;align-items:center;justify-content:center;flex-shrink:0;font-size:.85rem}
        .cn-acts{display:flex;gap:.35rem;align-items:center;flex-wrap:wrap}
        .cn-copy{padding:.4rem .7rem;font-size:.78rem}
        .cn-empty{color:#7A8699;font-size:.84rem;margin-top:.5rem}
        .cn-alert{background:rgba(180,35,24,.06);border:1.5px solid rgba(180,35,24,.25);border-radius:10px;padding:.9rem 1rem;margin-bottom:1rem;font-size:.86rem}
        .cn-step{display:flex;gap:.7rem;align-items:flex-start;margin:.9rem 0}
        .cn-n{width:26px;height:26px;border-radius:50%;background:#1A2B4C;color:white;font-weight:800;font-size:.8rem;display:flex;align-items:center;justify-content:center;flex-shrink:0}
        .cn-url{display:flex;gap:.4rem;margin-top:.4rem}.cn-url input{flex:1;min-width:0}
        .cn-tip{background:#FFFCF8;border:1px dashed rgba(230,126,34,.45);border-radius:12px;padding:.7rem .85rem;font-size:.8rem;line-height:1.5;color:#5B6B82;margin-top:.5rem}
      `}</style>
      <div className="pms" style={{ maxWidth: 980 }}>
        <div className="pms-head">
          <div>
            <h1>Booking, Airbnb y otras webs</h1>
            <p className="pms-sub">Conecta cada habitación con Booking, Airbnb, Expedia o Google. Lo que se reserve en un lado se cierra solo en los demás.</p>
          </div>
          <div style={{ display: 'flex', gap: '.5rem', flexWrap: 'wrap' }}>
            {data && data.posadas.length > 1 && (
              <select className="pms-select" value={data.posada?.slug} onChange={e => router.push(`?posada=${e.target.value}`)}>
                {data.posadas.map(p => <option key={p.slug} value={p.slug}>{p.nombre}{p.isDemo ? ' (demo)' : ''}</option>)}
              </select>
            )}
            {data?.feeds.some(f => f.url) && <button className="pms-btn ghost" disabled={busy} onClick={syncAll}>{busy ? 'Sincronizando…' : '↻ Sincronizar ahora'}</button>}
          </div>
        </div>

        {!data ? <div className="pms-card pms-muted">Cargando…</div> : !data.posada ? <div className="pms-card pms-muted">Publica una posada para conectar tus canales.</div> : (
          <>
            {data.conflicts.length > 0 && (
              <div className="cn-alert">
                <b style={{ color: '#B42318' }}>⚠️ {data.conflicts.length === 1 ? 'Hay 1 posible overbooking' : `Hay ${data.conflicts.length} posibles overbookings`}</b>
                {data.conflicts.slice(0, 5).map((c, i) => (
                  <div key={i} style={{ marginTop: '.35rem' }}>{c.room || 'Habitación'}: <b>{c.guest}</b> ({c.feed}, {fmtDay(c.start)} → {fmtDay(c.end)}) choca con <b>{c.withGuest}</b> ({fmtDay(c.withStart)} → {fmtDay(c.withEnd)}).</div>
                ))}
                <div className="pms-small pms-muted" style={{ marginTop: '.4rem' }}>Muévela a otra habitación libre en el <a href="/dashboard/planning" style={{ color: '#E67E22', fontWeight: 700 }}>Plano</a> (arrastrando la barra) o contacta al huésped.</div>
              </div>
            )}

            <div className="cn-how">
              <div><b>1 · Conecta una habitación</b>Eliges el canal y la habitación que vendes allí.</div>
              <div><b>2 · Pega nuestro enlace allá</b>Así el canal cierra las fechas que se ocupen por RESER-VE, WhatsApp o cualquier otro lado.</div>
              <div><b>3 · Pega su enlace aquí</b>Así lo que se reserve en el canal aparece en tu panel y se cierra en RESER-VE.</div>
            </div>

            {data.rooms.map(room => {
              const feeds = data.feeds.filter(f => f.roomIds.length === 1 && f.roomIds[0] === room.id)
              return (
                <div className="cn-room" key={room.id}>
                  <h3><span>{room.name}</span>
                    <button className="pms-btn" style={{ padding: '.45rem .85rem', fontSize: '.8rem' }} onClick={() => { setDone(null); setErr(''); setForm({ source: 'booking', roomIds: [room.id], url: '', name: '' }) }}>+ Conectar canal</button>
                  </h3>
                  {feeds.length ? feeds.map(f => <FeedRow key={f.id} f={f} />) : <div className="cn-empty">Sin canales: esta habitación solo se vende por RESER-VE y lo que anotes a mano.</div>}
                </div>
              )
            })}

            <div className="cn-room">
              <h3><span>Anuncios de varias habitaciones <span className="pms-muted pms-small" style={{ fontWeight: 500 }}>(p. ej. la posada entera en Airbnb)</span></span>
                <button className="pms-btn ghost" style={{ padding: '.45rem .85rem', fontSize: '.8rem' }} onClick={() => { setDone(null); setErr(''); setForm({ source: 'airbnb', roomIds: data.rooms.map(r => r.id), url: '', name: '' }) }}>+ Conectar</button>
              </h3>
              {multi.length ? multi.map(f => <FeedRow key={f.id} f={f} />) : <div className="cn-empty">Si vendes toda la posada (o un grupo de habitaciones) como un solo anuncio, conéctalo aquí: se cierra en cuanto se ocupe cualquiera de ellas.</div>}
            </div>

            <details className="pms-card" style={{ marginTop: '.4rem' }} open={showRooms} onToggle={e => setShowRooms((e.target as HTMLDetailsElement).open)}>
              <summary style={{ cursor: 'pointer', fontWeight: 700 }}>Enlaces sueltos (para Google Calendar o tu equipo)</summary>
              <div className="pms-small pms-muted" style={{ margin: '.5rem 0' }}>Solo lectura: muestran las noches ocupadas, sin datos de huéspedes.</div>
              <div className="pms-row"><span>Toda la posada (noches sin habitaciones libres)</span><Copy text={data.posadaExportUrl} /></div>
              {data.rooms.map(r => <div className="pms-row" key={r.id}><span>{r.name}</span><Copy text={r.exportUrl} /></div>)}
            </details>

            <p className="pms-muted pms-small" style={{ marginTop: '1rem', lineHeight: 1.6 }}>
              Leemos tus canales cada vez que abres el panel (si pasaron más de 30 min), antes de aceptar cada reserva de RESER-VE y cada día de forma automática.
              Booking, Airbnb y los demás leen tu enlace de RESER-VE cada pocas horas (lo deciden ellos): para fechas muy cercanas, revisa antes de confirmar.
            </p>
          </>
        )}
      </div>

      {form && data?.posada && (
        <div className="pms-overlay" onClick={() => setForm(null)}>
          <div className="pms-drawer" onClick={e => e.stopPropagation()}>
            <button className="pms-x" onClick={() => setForm(null)} aria-label="Cerrar">✕</button>
            {done ? (
              <>
                <div className="pms-small" style={{ fontWeight: 800, color: '#0E9F6E', letterSpacing: '.06em', textTransform: 'uppercase' }}>✓ Conectado</div>
                <h2>Último paso en {channel(done.source).label}</h2>
                {done.hasUrl && <div className="pms-ok">Leímos {done.count} {done.count === 1 ? 'reserva' : 'reservas'} de {channel(done.source).label}: ya están en tu plano.</div>}
                <div className="cn-step"><span className="cn-n">1</span><div style={{ flex: 1, minWidth: 0 }}>
                  <b>Copia el enlace de RESER-VE</b>
                  <div className="cn-url"><input className="pms-in" readOnly value={done.exportUrl} onFocus={e => e.target.select()} /><Copy text={done.exportUrl} /></div>
                </div></div>
                <div className="cn-step"><span className="cn-n">2</span><div><b>Pégalo en {channel(done.source).label}</b><div className="cn-tip">{HOW[done.source]?.pegar ?? HOW.otro.pegar}</div></div></div>
                <div className="pms-actions"><button className="pms-btn" onClick={() => { setForm(null); setDone(null) }}>Listo</button></div>
              </>
            ) : (
              <>
                <h2>{form.id ? 'Editar conexión' : 'Conectar un canal'}</h2>
                <div className="pms-field" style={{ marginTop: '1rem' }}>Canal
                  <div className="pms-chips" style={{ marginTop: '.4rem' }}>
                    {CHS.map(k => <button key={k} type="button" disabled={!!form.id} className={`pms-chip${form.source === k ? ' on' : ''}`} onClick={() => setForm({ ...form, source: k })}><span className="pms-dot" style={{ background: channel(k).color }} />{channel(k).label}</button>)}
                  </div>
                </div>
                <div className="pms-field">¿Qué habitación vendes en ese anuncio?
                  <div className="pms-chips" style={{ marginTop: '.4rem' }}>
                    {data.rooms.map(r => { const on = form.roomIds.includes(r.id); return <button key={r.id} type="button" className={`pms-chip${on ? ' on' : ''}`} onClick={() => setForm({ ...form, roomIds: on ? form.roomIds.filter(x => x !== r.id) : [...form.roomIds, r.id] })}>{r.name}</button> })}
                  </div>
                  <div className="pms-muted" style={{ textTransform: 'none', letterSpacing: 0, fontWeight: 500, marginTop: '.4rem' }}>Una habitación por anuncio es lo normal en Booking. Elige varias solo si el anuncio vende la posada entera o un grupo.</div>
                </div>
                <label className="pms-field">Enlace iCal de {channel(form.source).label} {form.source === 'google' ? '(opcional)' : '(recomendado)'}
                  <input className="pms-in" placeholder="https://…ics" value={form.url} onChange={e => setForm({ ...form, url: e.target.value })} />
                </label>
                <div className="cn-tip" style={{ marginTop: '-.3rem' }}><b>¿Dónde lo encuentro?</b> {HOW[form.source]?.copiar ?? HOW.otro.copiar}<br />Sin este enlace, solo le avisamos a {channel(form.source).label} lo que se ocupa aquí (no al revés).</div>
                {err && <div className="pms-err">{err}</div>}
                <div className="pms-actions">
                  <button className="pms-btn" disabled={busy || form.roomIds.length === 0} onClick={save}>{busy ? 'Conectando…' : form.id ? 'Guardar' : 'Conectar'}</button>
                  <button className="pms-btn ghost" onClick={() => setForm(null)}>Cancelar</button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </>
  )
}

export default function CanalesPage() { return <Suspense><CanalesInner /></Suspense> }
