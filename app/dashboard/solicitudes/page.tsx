'use client'

import { useState, useEffect, Fragment } from 'react'
import { useRouter } from 'next/navigation'
import DashboardNav from '@/components/DashboardNav'
import { hostNet } from '@/lib/constants'
import { DEFAULT_CONFIRM_MESSAGE, renderConfirmMessage } from '@/lib/confirm-message'

type Booking = {
  id: number
  posadaId: number
  guestId: number
  bookingCode: string | null
  posadaNombre: string
  posadaSlug: string
  posadaImg: string | null
  guestName: string
  guestEmail: string
  checkIn: string
  checkOut: string
  nights: number
  totalPrice: number
  status: 'pending' | 'confirmed' | 'cancelled' | 'completed'
  paymentMethod: string | null
  guestCount: number
  ninos?: number[] | null
  roomSelection?: { label: string; qty: number; precio: number }[]
  extrasSelection?: { nombre: string; qty: number; total: number; unidad: string }[]
  notes: string | null
  hostNotes: string | null
  confirmTemplate?: string | null
  posadaDireccion?: string | null
  paymentStatus?: string
  createdAt: string
  guestRating?: { avg: number; count: number; comentarios: string[] } | null
  myGuestRating?: number | null
}

const hoyVE = () => new Date(Date.now() - 4 * 3600_000).toISOString().slice(0, 10)

// Valoración del huésped por el posadero, tras su salida.
function GuestRatingForm({ b, onDone }: { b: Booking; onDone: (rating: number) => void }) {
  const [rating, setRating] = useState(0)
  const [texto, setTexto] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  async function send() {
    if (!rating) { setErr('Elige de 1 a 5 estrellas'); return }
    setBusy(true); setErr('')
    const r = await fetch('/api/guest-reviews', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ bookingId: b.id, rating, texto }) }).catch(() => null)
    const d = r ? await r.json().catch(() => ({})) : {}
    setBusy(false)
    if (!r?.ok) { setErr(d.error ?? 'No se pudo guardar'); return }
    onDone(rating)
  }
  return (
    <div style={{ marginTop: '1rem', background: 'white', border: '1.5px solid var(--line)', borderRadius: 12, padding: '.9rem 1rem' }}>
      <div style={{ fontWeight: 700, fontSize: '.9rem', marginBottom: '.3rem' }}>¿Qué tal fue {b.guestName.split(' ')[0]} como huésped?</div>
      <div style={{ fontSize: '.78rem', color: 'var(--muted)', marginBottom: '.5rem' }}>Tu valoración ayuda a otros posaderos. El huésped no la ve.</div>
      <div role="radiogroup" aria-label="Estrellas" style={{ display: 'flex', gap: '.2rem', marginBottom: '.5rem' }}>
        {[1, 2, 3, 4, 5].map(n => <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={`${n} estrellas`} onClick={() => setRating(n)}
          style={{ background: 'none', border: 'none', fontSize: '1.6rem', cursor: 'pointer', color: n <= rating ? '#E67E22' : '#D0D5DD', padding: 0, lineHeight: 1 }}>★</button>)}
      </div>
      <textarea value={texto} onChange={e => setTexto(e.target.value)} maxLength={1000} rows={2} placeholder="Opcional: ¿respetó las normas, dejó todo en orden, se comunicó bien?"
        style={{ width: '100%', padding: '.6rem .8rem', border: '1.5px solid var(--line)', borderRadius: 10, font: 'inherit', fontSize: '.85rem', boxSizing: 'border-box' }} />
      {err && <div style={{ color: '#dc2626', fontSize: '.8rem', marginTop: '.3rem' }}>{err}</div>}
      <button type="button" className="act-btn act-expand" style={{ marginTop: '.5rem' }} disabled={busy} onClick={send}>{busy ? 'Guardando…' : 'Guardar valoración'}</button>
    </div>
  )
}

const statusColor: Record<string, string> = {
  pending: '#f59e0b',
  confirmed: '#10b981',
  cancelled: '#ef4444',
  completed: '#6366f1',
}
const statusLabel: Record<string, string> = {
  pending: 'Pendiente',
  confirmed: 'Confirmada',
  cancelled: 'Cancelada',
  completed: 'Completada',
}

type FilterTab = 'all' | 'pending' | 'confirmed' | 'completed' | 'cancelled'

export default function ReservasPage() {
  const [bookings, setBookings] = useState<Booking[]>([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState<FilterTab>('all')
  const [updating, setUpdating] = useState<number | null>(null)
  const [expanded, setExpanded] = useState<number | null>(null)
  const [hostNoteInput, setHostNoteInput] = useState<Record<number, string>>({})

  const router = useRouter()
  const [loadError, setLoadError] = useState(false)
  const [openingChat, setOpeningChat] = useState<number | null>(null)

  useEffect(() => {
    fetch('/api/bookings')
      .then(r => { if (!r.ok) throw new Error(); return r.json() })
      .then(data => { setBookings(Array.isArray(data) ? data : []); setLoading(false) })
      .catch(() => { setLoadError(true); setLoading(false) })
  }, [])

  // Abre/cierra el detalle. En una solicitud pendiente, rellena el mensaje de confirmación
  // con la plantilla de la posada y los datos de la reserva (se puede editar antes de enviar).
  function toggle(b: Booking) {
    const open = expanded !== b.id
    setExpanded(open ? b.id : null)
    if (open && b.status === 'pending' && hostNoteInput[b.id] === undefined) {
      const text = renderConfirmMessage(b.confirmTemplate || DEFAULT_CONFIRM_MESSAGE, {
        huesped: b.guestName, posada: b.posadaNombre, checkIn: b.checkIn, checkOut: b.checkOut,
        nights: b.nights, guests: b.guestCount, total: b.totalPrice, metodo: b.paymentMethod, codigo: b.bookingCode ?? '', direccion: b.posadaDireccion,
      })
      setHostNoteInput(prev => ({ ...prev, [b.id]: text }))
    }
  }

  // Abre (o crea) el chat con el huésped de esta reserva.
  async function openChat(id: number) {
    setOpeningChat(id)
    const res = await fetch(`/api/bookings/${id}/chat`, { method: 'POST' })
    const data = await res.json().catch(() => ({}))
    setOpeningChat(null)
    if (res.ok && data.id) router.push(`/mensajes/${data.id}`)
    else alert(data.error ?? 'No se pudo abrir el chat')
  }

  async function updateStatus(id: number, status: string, hostNotes?: string) {
    if (status === 'cancelled') {
      const b = bookings.find(x => x.id === id)
      const msg = b?.status === 'confirmed'
        ? '¿Cancelar esta reserva confirmada? El viajero recibirá un correo y, si ya pagó, RESER-VE le devuelve el 100%.'
        : '¿Rechazar esta solicitud? El viajero recibirá un correo.'
      if (!confirm(msg)) return
    }
    setUpdating(id)
    const body: Record<string, string> = { status }
    if (hostNotes) body.hostNotes = hostNotes
    const res = await fetch(`/api/bookings/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    if (res.ok) {
      const updated = await res.json()
      setBookings(prev => prev.map(b => b.id === id ? { ...b, ...updated } : b))
      setExpanded(null)
    } else {
      alert((await res.json().catch(() => ({}))).error ?? 'No se pudo actualizar la reserva')
    }
    setUpdating(null)
  }

  const filtered = filter === 'all' ? bookings : bookings.filter(b => b.status === filter)

  return (
    <>
      <style>{`
        :root{--indigo:#1A2B4C;--cacao:#E67E22;--cacao-dark:#C96510;--sand:#FDFBF7;--muted:#5E6A7D;--line:rgba(26,43,76,0.08);}
        *,*::before,*::after{box-sizing:border-box;}
        body{font-family:var(--font-jakarta),'Plus Jakarta Sans',sans-serif;background:var(--sand);color:var(--indigo);margin:0;}
        .nav{background:white;border-bottom:1.5px solid var(--line);padding:0 2rem;height:64px;display:flex;align-items:center;justify-content:space-between;}
        .nav-logo{font-size:1.3rem;font-weight:800;letter-spacing:-0.04em;color:var(--indigo);text-decoration:none;}
        .nav-logo span{color:var(--cacao);}
        .nav-links{display:flex;align-items:center;gap:1.5rem;}
        .nav-link{font-size:0.84rem;font-weight:600;color:var(--muted);text-decoration:none;transition:color 0.18s;}
        .nav-link:hover{color:var(--indigo);}
        .main{max-width:1100px;width:100%;box-sizing:border-box;margin:0 auto;padding:2.5rem 1.5rem;}@media(max-width:600px){.main{padding:1.5rem 1rem}}
        .page-title{font-family:'Playfair Display',Georgia,serif;font-size:1.8rem;font-weight:700;margin-bottom:0.4rem;}
        .page-sub{font-size:0.9rem;color:var(--muted);margin-bottom:2rem;}
        .tabs{display:flex;gap:0.5rem;margin-bottom:1.5rem;border-bottom:1.5px solid var(--line);padding-bottom:0;overflow-x:auto;scrollbar-width:none;}
        .tab{padding:0.6rem 1.1rem;font-size:0.85rem;font-weight:600;font-family:inherit;background:none;border:none;border-bottom:2.5px solid transparent;cursor:pointer;color:var(--muted);transition:transform 0.15s var(--ease-out),background-color 0.15s ease,color 0.15s ease,border-color 0.15s ease,box-shadow 0.15s ease,opacity 0.15s ease;margin-bottom:-1.5px;}
        .tab.active{color:var(--cacao);border-bottom-color:var(--cacao);}
        .tab:hover:not(.active){color:var(--indigo);}
        .table-wrap{background:white;border:1.5px solid var(--line);border-radius:10px;overflow:hidden;box-shadow:0 8px 32px rgba(26,43,76,0.06);}
        .t-head{display:grid;grid-template-columns:1fr 1.4fr 1fr 110px 130px;padding:0.8rem 1.4rem;background:rgba(26,43,76,0.03);font-size:0.74rem;font-weight:700;letter-spacing:0;color:var(--muted);border-bottom:1.5px solid var(--line);}
        .t-row{display:grid;grid-template-columns:1fr 1.4fr 1fr 110px 130px;padding:1rem 1.4rem;border-bottom:1px solid var(--line);font-size:0.85rem;align-items:start;transition:background 0.15s;cursor:pointer;}
        .t-row:last-child{border-bottom:none;}
        .t-row:hover{background:rgba(26,43,76,0.015);}
        .badge{display:inline-flex;align-items:center;padding:0.25rem 0.65rem;border-radius:99px;font-size:0.72rem;font-weight:700;}
        .actions{display:flex;gap:0.4rem;flex-wrap:wrap;}
        .act-btn{padding:0.35rem 0.7rem;border-radius:8px;font-size:0.76rem;font-weight:700;font-family:inherit;border:none;cursor:pointer;transition:transform 0.15s var(--ease-out),background-color 0.15s ease,color 0.15s ease,border-color 0.15s ease,box-shadow 0.15s ease,opacity 0.15s ease;}
        .act-btn:disabled{opacity:0.5;cursor:not-allowed;}
        .act-confirm{background:rgba(16,185,129,0.1);color:#10b981;}
        .act-confirm:hover:not(:disabled){background:rgba(16,185,129,0.2);}
        .act-cancel{background:rgba(239,68,68,0.08);color:#ef4444;}
        .act-cancel:hover:not(:disabled){background:rgba(239,68,68,0.16);}
        .act-expand{background:rgba(26,43,76,0.06);color:var(--indigo);}
        .act-expand:hover:not(:disabled){background:rgba(26,43,76,0.11);}
        .empty{text-align:center;padding:3rem;color:var(--muted);font-size:0.9rem;}
        .loading{text-align:center;padding:3rem;color:var(--muted);}
        .expand-panel{padding:1rem 1.4rem 1.2rem;background:rgba(26,43,76,0.018);border-bottom:1px solid var(--line);}
        .expand-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:0.8rem;margin-bottom:1rem;}
        .expand-field label{font-size:0.74rem;font-weight:700;letter-spacing:0;color:var(--muted);display:block;margin-bottom:0.2rem;}
        .expand-field span{font-size:0.85rem;color:var(--indigo);}
        .note-textarea{width:100%;padding:0.55rem 0.8rem;border:1.5px solid var(--line);border-radius:10px;font-family:inherit;font-size:0.84rem;color:var(--indigo);background:white;resize:vertical;min-height:72px;outline:none;transition:border 0.15s;}
        .note-textarea:focus{border-color:var(--cacao);}
        .code-chip{display:inline-block;font-size:0.72rem;font-weight:700;font-family:monospace;background:rgba(26,43,76,0.07);color:var(--indigo);padding:0.15rem 0.5rem;border-radius:6px;letter-spacing:0.04em;}
        @media(max-width:700px){
          .t-head,.t-row{grid-template-columns:1fr 100px 120px;}
          .t-head>*:nth-child(2),.t-row>*:nth-child(2),
          .t-head>*:nth-child(3),.t-row>*:nth-child(3){display:none;}
        }
      `}</style>

      <DashboardNav />

      <main className="main">
        <div className="page-title">Gestión de reservas</div>
        <div className="page-sub">Confirma, cancela o revisa todas las reservas de tus posadas</div>

        <div className="tabs">
          {(['all', 'pending', 'confirmed', 'completed', 'cancelled'] as FilterTab[]).map(t => (
            <button key={t} className={`tab${filter === t ? ' active' : ''}`} onClick={() => setFilter(t)}>
              {t === 'all' ? 'Todas' : t === 'pending' ? 'Pendientes' : t === 'confirmed' ? 'Confirmadas' : t === 'completed' ? 'Completadas' : 'Canceladas'}
              <span style={{marginLeft:'0.4rem',fontSize:'0.7rem',fontWeight:600,color:'inherit',opacity:0.7}}>
                ({t === 'all' ? bookings.length : bookings.filter(b => b.status === t).length})
              </span>
            </button>
          ))}
        </div>

        <div className="table-wrap">
          {loading ? (
            <div className="loading">Cargando reservas…</div>
          ) : loadError ? (
            <div className="empty">No pudimos cargar tus reservas. Recarga la página.</div>
          ) : filtered.length === 0 ? (
            <div className="empty">No hay reservas en esta categoría.</div>
          ) : (
            <>
              <div className="t-head">
                <span>Huésped</span>
                <span>Posada</span>
                <span>Fechas</span>
                <span>Estado</span>
                <span>Acciones</span>
              </div>
              {filtered.map(b => (
                <Fragment key={b.id}>
                  <div className="t-row" onClick={() => toggle(b)}>
                    <div>
                      <div style={{fontWeight:600}}>{b.guestName || `Huésped #${b.guestId}`}</div>
                      <div style={{fontSize:'0.74rem',color: b.guestRating ? '#B85A0D' : 'var(--muted)',fontWeight:600,marginTop:2}}>
                        {b.guestRating ? `★ ${b.guestRating.avg} · ${b.guestRating.count} ${b.guestRating.count === 1 ? 'valoración' : 'valoraciones'} de posaderos` : 'Sin valoraciones aún'}
                      </div>
                      {b.bookingCode && <span className="code-chip" style={{marginTop:3,display:'inline-block'}}>{b.bookingCode}</span>}
                    </div>
                    <div>
                      <div style={{fontWeight:500}}>{b.posadaNombre || `Posada #${b.posadaId}`}</div>
                      <div style={{fontSize:'0.76rem',color:'var(--muted)'}}>{b.guestCount} pers.{b.ninos?.length ? ` · ${b.ninos.length} ${b.ninos.length === 1 ? 'niño' : 'niños'}` : ''}</div>
                    </div>
                    <div>
                      <div style={{fontSize:'0.84rem'}}>{b.checkIn}</div>
                      <div style={{fontSize:'0.78rem',color:'var(--muted)'}}>→ {b.checkOut} · {b.nights}n</div>
                      <div style={{fontWeight:700,marginTop:2}}>${hostNet(b.totalPrice)}</div>
                    </div>
                    <span>
                      <span className="badge" style={{background:`${statusColor[b.status]}18`,color:statusColor[b.status]}}>
                        {b.status === 'confirmed' && ['pendiente', 'reportado', 'parcial'].includes(b.paymentStatus ?? '') ? 'Aceptada' : statusLabel[b.status]}
                      </span>
                      {(b.status === 'confirmed' || b.status === 'pending') && b.paymentStatus && b.paymentStatus !== 'no_aplica' && (
                        <span style={{display:'block',marginTop:4,fontSize:'0.72rem',fontWeight:700,color: b.paymentStatus === 'pagado' ? '#0E9F6E' : '#C96510'}}>
                          {b.paymentStatus === 'pagado' ? '✓ Pagada (te la pagamos tras la llegada)' : b.paymentStatus === 'reportado' ? 'Verificando el pago' : 'Esperando el pago del huésped'}
                        </span>
                      )}
                    </span>
                    <div className="actions" onClick={e => e.stopPropagation()}>
                      {b.status === 'pending' && (
                        <>
                          <button className="act-btn act-expand" onClick={() => toggle(b)}>
                            {expanded === b.id ? 'Cerrar' : 'Revisar'}
                          </button>
                          <button className="act-btn act-cancel" disabled={updating === b.id} onClick={() => updateStatus(b.id, 'cancelled')}>
                            Rechazar
                          </button>
                        </>
                      )}
                      {(b.status === 'pending' || b.status === 'confirmed' || b.status === 'completed') && (
                        <button className="act-btn act-expand" disabled={openingChat === b.id} onClick={() => openChat(b.id)}>
                          Chat
                        </button>
                      )}
                      {b.status === 'confirmed' && (
                        <button className="act-btn act-cancel" disabled={updating === b.id} onClick={() => updateStatus(b.id, 'cancelled')}>
                          Cancelar
                        </button>
                      )}
                    </div>
                  </div>

                  {expanded === b.id && (
                    <div key={`exp-${b.id}`} className="expand-panel">
                      {b.guestRating && b.guestRating.comentarios.length > 0 && (
                        <div style={{ marginBottom: '1rem', fontSize: '.84rem' }}>
                          <div style={{ fontWeight: 700, marginBottom: '.3rem' }}>Lo que dicen otros posaderos de {b.guestName.split(' ')[0]}</div>
                          {b.guestRating.comentarios.map((c, i) => <div key={i} style={{ background: 'white', border: '1.5px solid var(--line)', borderRadius: 10, padding: '.5rem .75rem', marginBottom: '.35rem' }}>“{c}”</div>)}
                        </div>
                      )}
                      <div className="expand-grid">
                        <div className="expand-field">
                          <label>Huésped</label>
                          <span>{b.guestName}</span>
                        </div>
                        <div className="expand-field">
                          <label>Código</label>
                          <span className="code-chip">{b.bookingCode ?? '—'}</span>
                        </div>
                        <div className="expand-field">
                          <label>Check-in</label>
                          <span>{b.checkIn}</span>
                        </div>
                        <div className="expand-field">
                          <label>Check-out</label>
                          <span>{b.checkOut}</span>
                        </div>
                        <div className="expand-field">
                          <label>Noches</label>
                          <span>{b.nights}</span>
                        </div>
                        <div className="expand-field">
                          <label>Huéspedes</label>
                          <span>{b.guestCount} personas{b.ninos?.length ? ` (${b.ninos.length} ${b.ninos.length === 1 ? 'niño' : 'niños'}: ${b.ninos.map(e => e === 0 ? 'bebé' : `${e} ${e === 1 ? 'año' : 'años'}`).join(', ')})` : ''}</span>
                        </div>
                        {b.roomSelection && b.roomSelection.length > 0 && (
                          <div className="expand-field">
                            <label>Habitaciones</label>
                            <span>{b.roomSelection.map(r => `${r.qty} × ${r.label}`).join(' + ')}</span>
                          </div>
                        )}
                        {b.extrasSelection && b.extrasSelection.length > 0 && (
                          <div className="expand-field">
                            <label>Servicios adicionales</label>
                            <span>{b.extrasSelection.map(e => `${e.nombre}${e.unidad === 'unidad' ? ` × ${e.qty}` : ''} ($${e.total})`).join(' · ')}</span>
                          </div>
                        )}
                        <div className="expand-field">
                          <label>Tu ingreso</label>
                          <span style={{fontWeight:700}}>${hostNet(b.totalPrice)}</span>
                        </div>
                        <div className="expand-field">
                          <label>Precio que paga el huésped</label>
                          <span>${b.totalPrice}</span>
                        </div>
                        {b.paymentMethod && (
                          <div className="expand-field">
                            <label>Pago</label>
                            <span>{b.paymentMethod}</span>
                          </div>
                        )}
                      </div>
                      {b.notes && (
                        <div style={{marginBottom:'1rem'}}>
                          <div style={{fontSize:'0.72rem',fontWeight:700,textTransform:'uppercase',letterSpacing:'0.06em',color:'var(--muted)',marginBottom:'0.3rem'}}>Notas del huésped</div>
                          <div style={{fontSize:'0.84rem',background:'white',padding:'0.6rem 0.8rem',borderRadius:10,border:'1.5px solid var(--line)'}}>{b.notes}</div>
                        </div>
                      )}
                      {b.status === 'pending' && (
                        <div>
                          <div style={{fontSize:'0.72rem',fontWeight:700,textTransform:'uppercase',letterSpacing:'0.06em',color:'var(--muted)',marginBottom:'0.4rem'}}>
                            Mensaje de bienvenida al huésped
                          </div>
                          <div style={{ fontSize: '0.78rem', color: 'var(--muted)', marginBottom: '0.5rem', lineHeight: 1.5 }}>Le llega por el chat y por correo cuando verifiquemos su pago, no antes: así tu dirección solo la ve quien ya pagó. Puedes editarlo aquí; tu texto predeterminado se cambia en <a href={`/dashboard/posada/${b.posadaSlug}/editar`} style={{ color: 'var(--cacao)', fontWeight: 600 }}>tu posada</a>.</div>
                          <div style={{ fontSize: '0.78rem', color: '#92400e', background: 'rgba(245,158,11,0.08)', borderRadius: 8, padding: '0.5rem 0.7rem', marginBottom: '0.5rem' }}>Al aceptar, el huésped tiene hasta 12 horas para pagar; si no paga, las fechas se liberan solas. Antes de aceptar, revisa que tengas la habitación libre esas fechas (en tu cuaderno, WhatsApp o tu <a href="/dashboard/calendario" style={{ color: 'inherit', fontWeight: 700 }}>calendario</a>).</div>
                          <textarea
                            className="note-textarea"
                            placeholder="Mensaje de bienvenida o instrucciones de llegada."
                            rows={9}
                            value={hostNoteInput[b.id] ?? ''}
                            onChange={e => setHostNoteInput(prev => ({ ...prev, [b.id]: e.target.value }))}
                          />
                          <div style={{display:'flex',gap:'0.6rem',marginTop:'0.8rem'}}>
                            <button
                              className="act-btn act-confirm"
                              style={{padding:'0.5rem 1.2rem',fontSize:'0.82rem'}}
                              disabled={updating === b.id}
                              onClick={() => updateStatus(b.id, 'confirmed', hostNoteInput[b.id])}
                            >
                              {updating === b.id ? 'Aceptando…' : 'Aceptar solicitud'}
                            </button>
                            <button
                              className="act-btn act-cancel"
                              style={{padding:'0.5rem 1.2rem',fontSize:'0.82rem'}}
                              disabled={updating === b.id}
                              onClick={() => updateStatus(b.id, 'cancelled')}
                            >
                              Rechazar
                            </button>
                          </div>
                        </div>
                      )}
                      {(b.status === 'confirmed' || b.status === 'completed') && b.checkOut <= hoyVE() && (
                        b.myGuestRating
                          ? <div style={{ marginTop: '1rem', fontSize: '.85rem', fontWeight: 600 }}>Tu valoración del huésped: <span style={{ color: '#E67E22' }}>{'★'.repeat(b.myGuestRating)}</span><span style={{ color: '#D0D5DD' }}>{'★'.repeat(5 - b.myGuestRating)}</span></div>
                          : <GuestRatingForm b={b} onDone={rating => setBookings(prev => prev.map(x => x.id === b.id ? { ...x, myGuestRating: rating } : x))} />
                      )}
                      {b.hostNotes && b.status !== 'pending' && (
                        <div>
                          <div style={{fontSize:'0.72rem',fontWeight:700,textTransform:'uppercase',letterSpacing:'0.06em',color:'var(--muted)',marginBottom:'0.3rem'}}>Tu mensaje al huésped</div>
                          <div style={{fontSize:'0.84rem',background:'white',padding:'0.6rem 0.8rem',borderRadius:10,border:'1.5px solid var(--line)',whiteSpace:'pre-line'}}>{b.hostNotes}</div>
                        </div>
                      )}
                    </div>
                  )}
                </Fragment>
              ))}
            </>
          )}
        </div>
      </main>
    </>
  )
}
