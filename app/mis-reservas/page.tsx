'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import NavUser from '@/components/NavUser'
import { useLang, useT } from '@/components/LangProvider'
import { Dialogo, Icono, ViajeStyles, rango } from '@/components/viaje/ui'
import FotoPosada from '@/components/FotoPosada'

type Booking = {
  id: number; bookingCode: string; posadaId: number
  posadaNombre: string; posadaSlug: string; posadaImg: string; posadaDireccion?: string | null
  checkIn: string; checkOut: string; nights: number; totalPrice: number
  status: 'pending' | 'confirmed' | 'cancelled' | 'completed'
  paymentMethod: string | null; guestCount: number; notes: string | null
  roomSelection?: { label: string; qty: number }[]
  hostNotes: string | null; createdAt: string
  paymentStatus?: string; payDueAt?: string | null; refundPct?: number | null; cancelledBy?: string | null
}

type Tono = 'espera' | 'accion' | 'bien' | 'gris'
const STATUS: Record<string, { label: string; tono: Tono }> = {
  pending:   { label: 'Esperando a la posada', tono: 'espera' },
  porPagar:  { label: 'Aceptada: falta pagar', tono: 'accion' },
  revision:  { label: 'Verificando tu pago', tono: 'espera' },
  confirmed: { label: 'Confirmada', tono: 'bien' },
  cancelled: { label: 'Cancelada', tono: 'gris' },
  completed: { label: 'Completada', tono: 'gris' },
}

export default function MisReservasPage() {
  const t = useT()
  const [bookings, setBookings] = useState<Booking[]>([])
  const [loading, setLoading] = useState(true)
  const [notLoggedIn, setNotLoggedIn] = useState(false)
  const [cancelling, setCancelling] = useState<number | null>(null)
  const [porCancelar, setPorCancelar] = useState<Booking | null>(null)
  const [errCancel, setErrCancel] = useState('')

  useEffect(() => {
    fetch('/api/bookings?as=guest')
      .then(r => { if (r.status === 401) { setNotLoggedIn(true); return null }; return r.json() })
      .then(data => { if (data) setBookings(data) })
      .finally(() => setLoading(false))
  }, [])

  async function cancel(id: number) {
    setCancelling(id); setErrCancel('')
    try {
      const res = await fetch(`/api/bookings/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'cancelled' }),
      })
      if (res.ok) {
        setBookings(prev => prev.map(b => b.id === id ? { ...b, status: 'cancelled', cancelledBy: 'guest' } : b))
        setPorCancelar(null)
      } else setErrCancel(t((await res.json().catch(() => ({}))).error ?? 'No se pudo cancelar. Intenta de nuevo.'))
    } catch {
      setErrCancel(t('No se pudo cancelar. Intenta de nuevo.'))
    } finally {
      setCancelling(null)
    }
  }

  const active   = bookings.filter(b => b.status === 'pending' || b.status === 'confirmed')
  const past     = bookings.filter(b => b.status === 'cancelled' || b.status === 'completed')

  return (
    <>
      <ViajeStyles />
      <style>{`
        .mr{max-width:1000px;margin:0 auto;padding:3rem 1.5rem 7rem}
        .mr-h2{margin:2.75rem 0 1.25rem}
        .mr-trip{display:grid;grid-template-columns:320px minmax(0,1fr);gap:2rem;padding-bottom:2.5rem;margin-bottom:2.5rem;border-bottom:1px solid var(--ln)}
        .mr-trip:last-child{border-bottom:none;margin-bottom:0}
        .mr-foto{position:relative;display:block;aspect-ratio:4/3;border-radius:16px;overflow:hidden;background:var(--soft);align-self:start}
        .mr-foto img{width:100%;height:100%;object-fit:cover;display:block}
        .mr-pill{position:absolute;top:.85rem;left:.85rem;background:#fff;color:var(--ink);font-size:.82rem;font-weight:700;padding:.4rem .8rem;border-radius:999px;display:inline-flex;align-items:center;gap:.45rem;box-shadow:0 1px 4px rgba(26,43,76,.2)}
        .mr-pill::before{content:'';width:8px;height:8px;border-radius:50%;background:#98A2B3}
        .mr-pill.bien::before{background:#0E9F6E}.mr-pill.accion::before{background:var(--cacao)}.mr-pill.espera::before{background:#E5B008}
        .mr-top{display:flex;justify-content:space-between;gap:1rem;align-items:flex-start}
        .mr-top .vj-name{font-size:1.5rem;color:var(--ink);text-decoration:none}
        .mr-total{font-weight:700;font-size:1.1rem;white-space:nowrap;padding-top:.3rem}
        .mr-fechas{margin-top:.35rem;font-weight:600}
        .mr-det{margin-top:.15rem;font-size:.95rem;line-height:1.5}
        .mr-aviso{margin-top:1.1rem;font-size:.95rem;line-height:1.5}
        .mr-aviso .vj-btn{margin-top:.9rem}
        .mr-filas{list-style:none;margin-top:1.1rem;border-top:1px solid var(--ln)}
        .mr-filas>li{border-bottom:1px solid var(--ln)}
        .mr-fila{display:flex;align-items:center;gap:.9rem;width:100%;min-height:56px;padding:.85rem 0;background:none;border:none;color:var(--ink);font-family:inherit;font-size:.98rem;font-weight:500;text-align:left;text-decoration:none;cursor:pointer;list-style:none}
        .mr-fila::-webkit-details-marker{display:none}
        .mr-fila .vj-ic:last-child{margin-left:auto;color:var(--mut);transition:transform 180ms var(--ease-out)}
        details[open]>.mr-fila .vj-ic:last-child{transform:rotate(90deg)}
        .mr-texto{white-space:pre-line;padding:0 0 1.1rem 2.3rem;line-height:1.6;color:var(--mut);overflow-wrap:anywhere}
        .mr-pie{display:flex;justify-content:space-between;align-items:center;gap:1rem;flex-wrap:wrap;margin-top:1.1rem;font-size:.88rem}
        .mr-pasada{display:grid;grid-template-columns:96px minmax(0,1fr);gap:1.1rem;align-items:start;padding:1.1rem 0}
        .mr-pasada .mr-foto{aspect-ratio:1;border-radius:12px}
        .mr-pasada.cancelada .mr-foto img{filter:grayscale(1);opacity:.7}
        .mr-pasada .vj-name{font-size:1.1rem;color:var(--ink);text-decoration:none}
        .mr-acciones{display:flex;gap:1.2rem;flex-wrap:wrap;margin-top:.6rem}
        .mr-resena{margin-top:.9rem;border:1px solid var(--ln);border-radius:14px;padding:1.1rem}
        .mr-resena textarea{width:100%;min-height:90px;border:1px solid #B9BFCA;border-radius:10px;padding:.8rem;font-family:inherit;font-size:1rem;color:var(--ink);resize:vertical}
        .mr-estrella{background:none;border:none;cursor:pointer;font-size:1.7rem;line-height:1;padding:.2rem;color:#D8DBE2}.mr-estrella.on{color:var(--cacao)}
        .mr-err{color:#B42318;font-size:.92rem;margin-top:.6rem}
        .mr-vacio{border-top:1px solid var(--ln);margin-top:1.75rem;padding-top:2.5rem;max-width:460px}
        .mr-vacio p{margin:.5rem 0 1.5rem;line-height:1.55}
        @media(max-width:760px){
          .mr{padding:2rem 1.25rem 8rem}
          .mr-trip{grid-template-columns:1fr;gap:1.1rem}
          .mr-foto{aspect-ratio:3/2}
          .mr-aviso .vj-btn{width:100%}
        }
      `}</style>

      <nav className="vj-nav">
        <a href="/" className="vj-logo">RESER<span>-VE</span></a>
        <NavUser />
      </nav>

      <main className="vj mr">
        <h1>{t('Mis reservas')}</h1>

        {loading && <p className="vj-mut" style={{ marginTop: '1.5rem' }}>{t('Cargando tus reservas…')}</p>}

        {notLoggedIn && (
          <div className="mr-vacio">
            <h2>{t('Inicia sesión para ver tus reservas')}</h2>
            <p />
            <a href="/login?callbackUrl=/mis-reservas" className="vj-btn">{t('Iniciar sesión')}</a>
          </div>
        )}

        {!loading && !notLoggedIn && bookings.length === 0 && (
          <div className="mr-vacio">
            <h2>{t('Aún no tienes reservas')}</h2>
            <p className="vj-mut">{t('Las reservas abren muy pronto. Mientras tanto, explora posadas y guarda tus favoritas')}</p>
            <a href="/buscar" className="vj-btn">{t('Explorar posadas')}</a>
            <p style={{ marginTop: '1.2rem' }}><a href="/favoritos" className="vj-link">{t('Ver mis favoritas →')}</a></p>
          </div>
        )}

        {!loading && active.length > 0 && (
          <section>
            <h2 className="mr-h2">{t('Próximos viajes')}</h2>
            {active.map(b => <BookingCard key={b.id} b={b} onCancel={() => { setErrCancel(''); setPorCancelar(b) }} />)}
          </section>
        )}

        {!loading && past.length > 0 && (
          <section>
            <h2 className="mr-h2">{t('Viajes anteriores y cancelados')}</h2>
            {past.map(b => <PastCard key={b.id} b={b} />)}
          </section>
        )}
      </main>

      <Dialogo abierto={!!porCancelar} onCerrar={() => setPorCancelar(null)} titulo={t(porCancelar?.status === 'pending' ? '¿Cancelar tu solicitud?' : '¿Cancelar tu reserva?')}>
        {porCancelar && <>
          <p>{porCancelar.refundPct == null ? t('Todavía no has pagado nada, así que no pierdes dinero. Las fechas quedarán libres para otras personas.')
            : porCancelar.refundPct > 0 ? t('Según la política de la posada, si cancelas hoy te devolvemos el {p}% de lo que pagaste.', { p: porCancelar.refundPct })
            : t('Según la política de la posada, a esta fecha ya no hay devolución: perderías lo que pagaste.')}</p>
          {errCancel && <p className="mr-err" role="alert">{errCancel}</p>}
          <button className="vj-btn dark full" disabled={cancelling !== null} aria-busy={cancelling !== null} onClick={() => cancel(porCancelar.id)}>{cancelling !== null ? t('Cancelando…') : t('Sí, cancelar')}</button>
          <button className="vj-btn sec full" onClick={() => setPorCancelar(null)}>{t('No, mantenerla')}</button>
        </>}
      </Dialogo>
    </>
  )
}

function ReviewForm({ posadaId }: { posadaId: number }) {
  const t = useT()
  const [open, setOpen] = useState(false)
  const [rating, setRating] = useState(5)
  const [hover, setHover] = useState(0)
  const [texto, setTexto] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  const [error, setError] = useState('')

  async function submit() {
    if (!texto.trim()) return
    setBusy(true); setError('')
    try {
      const res = await fetch('/api/reviews', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ posadaId, rating, texto }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) { setError(t(data.error || 'No se pudo enviar la reseña')); return }
      setDone(true)
    } catch { setError(t('Error de red. Intenta de nuevo.')) }
    finally { setBusy(false) }
  }

  if (done) return <p className="vj-mut" role="status" style={{ marginTop: '.6rem' }}>{t('¡Gracias por tu reseña!')}</p>
  if (!open) return <button className="vj-link" onClick={() => setOpen(true)}>{t('Dejar una reseña')}</button>
  return (
    <div className="mr-resena" style={{ flexBasis: '100%' }}>
      <div style={{ display: 'flex', marginBottom: '.7rem' }}>
        {[1, 2, 3, 4, 5].map(n => (
          <button key={n} className={`mr-estrella${(hover || rating) >= n ? ' on' : ''}`} onClick={() => setRating(n)} onMouseEnter={() => setHover(n)} onMouseLeave={() => setHover(0)}
            aria-label={t('{n} estrellas', { n })} aria-pressed={rating === n}>★</button>
        ))}
      </div>
      <textarea value={texto} onChange={e => setTexto(e.target.value)} placeholder={t('¿Cómo fue tu experiencia?')} aria-label={t('¿Cómo fue tu experiencia?')} />
      {error && <div className="mr-err" role="alert">{error}</div>}
      <div style={{ display: 'flex', gap: '1.2rem', marginTop: '.9rem', alignItems: 'center' }}>
        <button className="vj-btn" disabled={busy || !texto.trim()} onClick={submit}>{busy ? t('Enviando…') : t('Publicar reseña')}</button>
        <button className="vj-link" onClick={() => setOpen(false)}>{t('Cancelar')}</button>
      </div>
    </div>
  )
}

function detalle(b: Booking, t: ReturnType<typeof useT>) {
  return [t(b.nights > 1 ? '{n} noches' : '{n} noche', { n: b.nights }), t(b.guestCount > 1 ? '{n} huéspedes' : '{n} huésped', { n: b.guestCount }),
    ...(b.roomSelection?.length ? [b.roomSelection.map(r => `${r.qty} × ${t(r.label)}`).join(' + ')] : [])].join(' · ')
}

async function escribir(b: Booking) {
  const res = await fetch('/api/conversations/with-host', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ posadaId: b.posadaId, bookingId: b.id }),
  }).catch(() => null)
  if (res?.ok) { const d = await res.json(); if (d.id) window.location.href = `/mensajes/${d.id}` }
}

function BookingCard({ b, onCancel }: { b: Booking; onCancel: () => void }) {
  const { t, lang } = useLang()
  const hoy = new Date(Date.now() - 4 * 3600_000).toISOString().slice(0, 10)
  const canCancel = b.status === 'pending' || (b.status === 'confirmed' && b.checkIn > hoy)
  const needsPay = b.status === 'confirmed' && ['pendiente', 'reportado', 'parcial'].includes(b.paymentStatus ?? '')
  const enRevision = needsPay && b.paymentStatus === 'reportado'
  const s = enRevision ? STATUS.revision : needsPay ? STATUS.porPagar : STATUS[b.status] ?? STATUS.pending
  const pagada = b.paymentStatus === 'pagado'

  return (
    <article className="mr-trip">
      <Link href={`/posadas/${b.posadaSlug}`} className="mr-foto" aria-label={b.posadaNombre}>
        {b.posadaImg && <FotoPosada src={b.posadaImg} sizes="(max-width:640px) 80vw, 380px" alt="" />}
        <span className={`mr-pill ${s.tono}`}>{t(s.label)}</span>
      </Link>
      <div style={{ minWidth: 0 }}>
        <div className="mr-top">
          <Link href={`/posadas/${b.posadaSlug}`} className="vj-name">{b.posadaNombre}</Link>
          <span className="mr-total">${b.totalPrice}</span>
        </div>
        <div className="mr-fechas">{rango(b.checkIn, b.checkOut, lang)}</div>
        <div className="mr-det vj-mut">{detalle(b, t)}</div>

        {b.status === 'pending' && b.paymentStatus === 'no_aplica' && (
          <div className="mr-aviso">{t('La posada tiene 24 horas para aceptar. Todavía no tienes que pagar nada: te avisamos por correo.')}</div>
        )}
        {needsPay && (
          <div className="mr-aviso">
            {enRevision ? t('Te avisamos por correo en cuanto lo confirmemos.') : <>
              {t('La posada te aceptó. Paga para asegurar tus fechas.')}{' '}
              {b.payDueAt && <strong>{t('Tienes hasta el {date}.', { date: new Date(b.payDueAt).toLocaleString(lang === 'en' ? 'en-US' : 'es-VE', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).replace(/\.$/, '') })}</strong>}
            </>}
            <div><a href={`/reserva/${b.id}/pagar`} className={`vj-btn${enRevision ? ' sec' : ''}`}>{enRevision ? t('Ver mi pago') : t('Pagar ${n}', { n: b.totalPrice })}</a></div>
          </div>
        )}
        {pagada && b.status === 'confirmed' && <div className="mr-aviso">{t('Todo listo. No tienes que pagar nada más por el alojamiento.')}</div>}

        <ul className="mr-filas">
          {b.posadaDireccion && <li><details><summary className="mr-fila"><Icono n="pin" />{t('Cómo llegar')}<Icono n="flecha" s={18} /></summary><div className="mr-texto">{b.posadaDireccion}</div></details></li>}
          {b.hostNotes && b.status === 'confirmed' && <li><details><summary className="mr-fila"><Icono n="nota" />{t('Mensaje de la posada')}<Icono n="flecha" s={18} /></summary><div className="mr-texto">{b.hostNotes}</div></details></li>}
          <li><button className="mr-fila" onClick={() => escribir(b)}><Icono n="chat" />{t('Escribir a la posada')}<Icono n="flecha" s={18} /></button></li>
          {pagada && <li><a className="mr-fila" href={`/reserva/${b.id}/pagar`}><Icono n="recibo" />{t('Ver recibo')}<Icono n="flecha" s={18} /></a></li>}
        </ul>

        <div className="mr-pie">
          <span className="vj-mut">{t('Código')} {b.bookingCode}</span>
          {canCancel && <button className="vj-link" style={{ fontSize: '.88rem' }} onClick={onCancel}>{t(b.status === 'pending' ? 'Cancelar solicitud' : 'Cancelar reserva')}</button>}
          {b.status === 'confirmed' && !needsPay && b.checkOut <= hoy && <ReviewForm posadaId={b.posadaId} />}
        </div>
      </div>
    </article>
  )
}

// Viajes terminados o cancelados: una fila compacta.
function PastCard({ b }: { b: Booking }) {
  const { t, lang } = useLang()
  const devuelve = b.status === 'cancelled' && ['reportado', 'parcial', 'pagado', 'reembolsado', 'sin_reembolso'].includes(b.paymentStatus ?? '')
  return (
    <article className={`mr-pasada${b.status === 'cancelled' ? ' cancelada' : ''}`}>
      <Link href={`/posadas/${b.posadaSlug}`} className="mr-foto" aria-label={b.posadaNombre}>{b.posadaImg && <FotoPosada src={b.posadaImg} sizes="(max-width:640px) 80vw, 380px" alt="" />}</Link>
      <div style={{ minWidth: 0 }}>
        <Link href={`/posadas/${b.posadaSlug}`} className="vj-name">{b.posadaNombre}</Link>
        <div className="mr-det vj-mut">{rango(b.checkIn, b.checkOut, lang)} · {t((STATUS[b.status] ?? STATUS.cancelled).label)}</div>
        {/* Solo el motivo de quien canceló; nunca el mensaje de bienvenida, que puede llevar la dirección. */}
        {b.status === 'cancelled' && b.hostNotes && b.cancelledBy !== 'guest' && <div className="mr-det vj-mut">{t(b.hostNotes)}</div>}
        <div className="mr-acciones">
          {devuelve && <a href={`/reserva/${b.id}/pagar`} className="vj-link">{t('Ver mi devolución')}</a>}
          {b.status === 'completed' && <ReviewForm posadaId={b.posadaId} />}
        </div>
      </div>
    </article>
  )
}
