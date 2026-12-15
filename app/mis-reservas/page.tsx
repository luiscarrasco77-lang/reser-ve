'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import NavUser from '@/components/NavUser'
import { useLang, useT } from '@/components/LangProvider'
import type { Lang } from '@/lib/i18n'

type Booking = {
  id: number; bookingCode: string; posadaId: number
  posadaNombre: string; posadaSlug: string; posadaImg: string; posadaDireccion?: string | null
  checkIn: string; checkOut: string; nights: number; totalPrice: number
  status: 'pending' | 'confirmed' | 'cancelled' | 'completed'
  paymentMethod: string | null; guestCount: number; notes: string | null
  roomSelection?: { label: string; qty: number }[]
  hostNotes: string | null; createdAt: string
  paymentStatus?: string; payDueAt?: string | null
}

const STATUS: Record<string, { label: string; color: string; bg: string; icon: string }> = {
  pending:   { label: 'Pendiente de confirmación', color: '#92400e', bg: 'rgba(245,158,11,0.1)',  icon: '⏳' },
  confirmed: { label: 'Confirmada',                color: '#047857', bg: 'rgba(16,185,129,0.1)', icon: '✓' },
  cancelled: { label: 'Cancelada',                 color: '#b91c1c', bg: 'rgba(239,68,68,0.08)', icon: '✕' },
  completed: { label: 'Completada',                color: '#4338ca', bg: 'rgba(99,102,241,0.1)', icon: '⭐' },
}

const MONTHS: Record<Lang, string[]> = {
  es: ['ene','feb','mar','abr','may','jun','jul','ago','sep','oct','nov','dic'],
  en: ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'],
}
function fmt(d: string, lang: Lang) {
  if (!d) return ''
  const [y, m, day] = d.split('-')
  return lang === 'en' ? `${MONTHS.en[+m-1]} ${+day}, ${y}` : `${day} ${MONTHS.es[+m-1]} ${y}`
}

export default function MisReservasPage() {
  const t = useT()
  const [bookings, setBookings] = useState<Booking[]>([])
  const [loading, setLoading] = useState(true)
  const [notLoggedIn, setNotLoggedIn] = useState(false)
  const [cancelling, setCancelling] = useState<number | null>(null)

  useEffect(() => {
    fetch('/api/bookings?as=guest')
      .then(r => { if (r.status === 401) { setNotLoggedIn(true); return null }; return r.json() })
      .then(data => { if (data) setBookings(data) })
      .finally(() => setLoading(false))
  }, [])

  async function cancel(id: number) {
    if (!confirm(t('¿Cancelar esta reserva?'))) return
    setCancelling(id)
    try {
      const res = await fetch(`/api/bookings/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'cancelled' }),
      })
      if (res.ok) setBookings(prev => prev.map(b => b.id === id ? { ...b, status: 'cancelled' } : b))
    } finally {
      setCancelling(null)
    }
  }

  const active   = bookings.filter(b => b.status === 'pending' || b.status === 'confirmed')
  const past     = bookings.filter(b => b.status === 'cancelled' || b.status === 'completed')

  return (
    <>
      <style>{`
        :root{--indigo:#1A2B4C;--cacao:#E67E22;--cacao-dark:#C96510;--sand:#FDFBF7;--muted:#5E6A7D;--line:rgba(26,43,76,0.08);}
        *,*::before,*::after{box-sizing:border-box;margin:0;padding:0;}
        body{font-family:var(--font-jakarta),'Plus Jakarta Sans',sans-serif;background:var(--sand);color:var(--indigo);}
        .nav{background:white;border-bottom:1.5px solid var(--line);padding:0 2rem;height:64px;display:flex;align-items:center;justify-content:space-between;}
        .nav-logo{font-size:1.3rem;font-weight:800;letter-spacing:-0.04em;color:var(--indigo);text-decoration:none;}
        .nav-logo span{color:var(--cacao);}
        .main{max-width:860px;margin:0 auto;padding:2.5rem 1.5rem 5rem;}
        .page-title{font-size:1.8rem;font-weight:800;letter-spacing:-0.03em;margin-bottom:0.3rem;}
        .page-sub{font-size:0.88rem;color:var(--muted);margin-bottom:2rem;}
        .section-label{font-size:0.74rem;font-weight:700;letter-spacing:0;color:var(--cacao);margin-bottom:0.85rem;margin-top:1.75rem;display:flex;align-items:center;gap:0.5rem;}
        .section-label::before{content:'';width:0.8rem;height:2px;background:var(--cacao);border-radius:2px;}
        .card{background:white;border:1.5px solid var(--line);border-radius:10px;padding:1.4rem 1.5rem;margin-bottom:0.85rem;box-shadow:0 4px 16px rgba(26,43,76,0.05);display:grid;grid-template-columns:80px 1fr;gap:1.25rem;align-items:start;transition:box-shadow 0.18s;}
        .card:hover{box-shadow:0 8px 28px rgba(26,43,76,0.09);}
        .card-img{width:80px;height:70px;border-radius:10px;object-fit:cover;background:rgba(26,43,76,0.06);}
        .card-img-ph{width:80px;height:70px;border-radius:10px;background:linear-gradient(135deg,rgba(26,43,76,0.07),rgba(230,126,34,0.08));display:flex;align-items:center;justify-content:center;font-size:1.6rem;}
        .card-body{min-width:0;}
        .card-top{display:flex;align-items:flex-start;justify-content:space-between;gap:0.5rem;margin-bottom:0.3rem;}
        .card-nombre{font-size:0.98rem;font-weight:700;color:var(--indigo);}
        .badge{display:inline-flex;align-items:center;gap:0.3rem;padding:0.22rem 0.6rem;border-radius:99px;font-size:0.72rem;font-weight:700;flex-shrink:0;}
        .card-dates{font-size:0.83rem;color:var(--muted);margin-bottom:0.5rem;}
        .card-dates strong{color:var(--indigo);}
        .card-footer{display:flex;align-items:center;gap:1rem;flex-wrap:wrap;margin-top:0.5rem;}
        .card-price{font-weight:800;font-size:1rem;color:var(--indigo);}
        .card-code{font-size:0.75rem;color:var(--muted);font-variant-numeric:tabular-nums;}
        .card-pay{font-size:0.78rem;color:var(--muted);}
        .card-actions{display:flex;align-items:center;gap:0.5rem;margin-top:0.6rem;flex-wrap:wrap;}
        .btn-view{font-size:0.8rem;font-weight:600;color:var(--cacao);text-decoration:none;padding:0.3rem 0;border-bottom:1px solid transparent;transition:border-color 0.18s;}
        .btn-view:hover{border-color:var(--cacao);}
        .btn-cancel{font-size:0.78rem;font-weight:600;color:#b91c1c;background:rgba(239,68,68,0.07);border:1px solid rgba(239,68,68,0.2);border-radius:8px;padding:0.28rem 0.75rem;cursor:pointer;font-family:inherit;transition:transform 0.18s var(--ease-out),background-color 0.18s ease,color 0.18s ease,border-color 0.18s ease,box-shadow 0.18s ease,opacity 0.18s ease;}
        .btn-cancel:hover:not(:disabled){background:rgba(239,68,68,0.13);}
        .btn-cancel:disabled{opacity:0.5;cursor:not-allowed;}
        .host-note{white-space:pre-line;background:rgba(16,185,129,0.07);border-left:3px solid #10b981;border-radius:0 8px 8px 0;padding:0.6rem 0.85rem;font-size:0.8rem;color:#047857;margin-top:0.6rem;line-height:1.5;}
        .pay-instructions{background:rgba(230,126,34,0.06);border-left:3px solid var(--cacao);border-radius:0 8px 8px 0;padding:0.6rem 0.85rem;font-size:0.8rem;color:#92400e;margin-top:0.6rem;line-height:1.5;}
        .empty{text-align:center;padding:3.5rem 1rem;}
        .empty-icon{font-size:2.5rem;margin-bottom:0.75rem;}
        .empty-title{font-size:1rem;font-weight:700;margin-bottom:0.4rem;}
        .empty-sub{font-size:0.85rem;color:var(--muted);margin-bottom:1.25rem;}
        .btn-explore{display:inline-block;padding:0.75rem 1.5rem;background:var(--cacao);color:white;border-radius:12px;text-decoration:none;font-weight:700;font-size:0.88rem;transition:transform 0.2s var(--ease-out),background-color 0.2s ease,color 0.2s ease,border-color 0.2s ease,box-shadow 0.2s ease,opacity 0.2s ease;}
        @media(hover:hover) and (pointer:fine){ .btn-explore:hover{background:var(--cacao-dark);transform:translateY(-1px);} }
        .loading{text-align:center;padding:3rem;color:var(--muted);font-size:0.9rem;}
      `}</style>

      <nav className="nav">
        <a href="/" className="nav-logo">RESER<span>-VE</span></a>
        <NavUser />
      </nav>

      <main className="main">
        <div className="page-title">{t("Mis reservas")}</div>
        <div className="page-sub">{t("Historial de tus estadías en posadas venezolanas")}</div>

        {loading && <div className="loading">{t("Cargando tus reservas…")}</div>}

        {notLoggedIn && (
          <div className="empty">
            
            <div className="empty-title">{t("Inicia sesión para ver tus reservas")}</div>
            <a href="/login?callbackUrl=/mis-reservas" className="btn-explore">{t("Iniciar sesión")}</a>
          </div>
        )}

        {!loading && !notLoggedIn && bookings.length === 0 && (
          <div className="empty">
            
            <div className="empty-title">{t("Aún no tienes reservas")}</div>
            <div className="empty-sub">{t("Las reservas abren muy pronto. Mientras tanto, explora posadas y guarda tus favoritas")}</div>
            <a href="/buscar" className="btn-explore">{t("Explorar posadas")}</a>
            <a href="/favoritos" style={{ display: 'block', marginTop: '0.8rem', color: 'var(--cacao)', fontWeight: 700, fontSize: '0.86rem', textDecoration: 'none' }}>{t("Ver mis favoritas →")}</a>
          </div>
        )}

        {!loading && active.length > 0 && (
          <>
            <div className="section-label">{t('Reservas activas ({n})', { n: active.length })}</div>
            {active.map(b => <BookingCard key={b.id} b={b} onCancel={cancel} cancelling={cancelling === b.id} />)}
          </>
        )}

        {!loading && past.length > 0 && (
          <>
            <div className="section-label">{t("Historial")}</div>
            {past.map(b => <BookingCard key={b.id} b={b} onCancel={cancel} cancelling={cancelling === b.id} />)}
          </>
        )}
      </main>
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

  if (done) return <div className="host-note" style={{ marginTop: '0.6rem' }}>{t("¡Gracias por tu reseña! ⭐")}</div>
  if (!open) {
    return (
      <button className="btn-cancel" style={{ color: 'var(--cacao)', background: 'rgba(230,126,34,0.08)', borderColor: 'rgba(230,126,34,0.25)' }} onClick={() => setOpen(true)}>
        {t("⭐ Dejar una reseña")}
      </button>
    )
  }
  return (
    <div style={{ marginTop: '0.6rem', background: 'rgba(26,43,76,0.03)', border: '1px solid var(--line)', borderRadius: 12, padding: '0.85rem 1rem' }}>
      <div style={{ display: 'flex', gap: '0.2rem', marginBottom: '0.5rem' }}>
        {[1, 2, 3, 4, 5].map(n => (
          <button key={n} onClick={() => setRating(n)} onMouseEnter={() => setHover(n)} onMouseLeave={() => setHover(0)}
            aria-label={t('{n} estrellas', { n })}
            style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '1.3rem', padding: 0, color: (hover || rating) >= n ? '#E67E22' : 'rgba(26,43,76,0.2)' }}>★</button>
        ))}
      </div>
      <textarea value={texto} onChange={e => setTexto(e.target.value)} placeholder={t('¿Cómo fue tu experiencia?')}
        style={{ width: '100%', minHeight: 70, border: '1.5px solid var(--line)', borderRadius: 10, padding: '0.6rem 0.8rem', fontFamily: 'inherit', fontSize: '0.85rem', resize: 'vertical', outline: 'none' }} />
      {error && <div style={{ color: '#dc2626', fontSize: '0.78rem', marginTop: '0.4rem' }}>{error}</div>}
      <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.6rem' }}>
        <button className="btn-explore" style={{ padding: '0.5rem 1.1rem', fontSize: '0.82rem' }} disabled={busy || !texto.trim()} onClick={submit}>
          {busy ? t('Enviando…') : t('Publicar reseña')}
        </button>
        <button className="btn-cancel" onClick={() => setOpen(false)}>{t("Cancelar")}</button>
      </div>
    </div>
  )
}

function BookingCard({ b, onCancel, cancelling }: { b: Booking; onCancel: (id: number) => void; cancelling: boolean }) {
  const { t, lang } = useLang()
  const s = STATUS[b.status] ?? STATUS.pending
  const canCancel = b.status === 'pending'

  const needsPay = b.status === 'confirmed' && ['pendiente', 'reportado', 'parcial'].includes(b.paymentStatus ?? '')

  return (
    <div className="card">
      {b.posadaImg
        ? <img src={b.posadaImg} alt={b.posadaNombre} className="card-img" />
        : <div className="card-img-ph" />
      }
      <div className="card-body">
        <div className="card-top">
          <div className="card-nombre">{b.posadaNombre}</div>
          <span className="badge" style={{background: s.bg, color: s.color}}>{s.icon} {t(s.label)}</span>
        </div>
        <div className="card-dates">
          <strong>{fmt(b.checkIn, lang)}</strong> → <strong>{fmt(b.checkOut, lang)}</strong>
          &nbsp;·&nbsp;{t(b.nights > 1 ? '{n} noches' : '{n} noche', { n: b.nights })}&nbsp;·&nbsp;{t(b.guestCount > 1 ? '{n} huéspedes' : '{n} huésped', { n: b.guestCount })}{b.roomSelection?.length ? <>&nbsp;·&nbsp;{b.roomSelection.map(r => `${r.qty} × ${t(r.label)}`).join(' + ')}</> : null}
        </div>
        <div className="card-footer">
          <span className="card-price">${b.totalPrice}</span>
          <span className="card-code">{b.bookingCode}</span>
          {b.paymentMethod && <span className="card-pay">· {t(b.paymentMethod)}</span>}
        </div>

        {needsPay && (
          <div className="pay-instructions" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.8rem', flexWrap: 'wrap' }}>
            <span>
              <strong>{b.paymentStatus === 'reportado' ? t('Verificando tu pago') : t('Paga tu reserva para asegurarla')}</strong>{' '}
              {b.paymentStatus === 'reportado' ? t('Te avisamos por correo en cuanto lo confirmemos.') : b.payDueAt ? t('Tienes hasta el {date}.', { date: new Date(b.payDueAt).toLocaleString(lang === 'en' ? 'en-US' : 'es-VE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) }) : ''}
            </span>
            <a href={`/reserva/${b.id}/pagar`} style={{ background: '#E67E22', color: 'white', padding: '0.55rem 1rem', borderRadius: 999, fontWeight: 700, fontSize: '0.85rem', textDecoration: 'none', whiteSpace: 'nowrap' }}>{b.paymentStatus === 'reportado' ? t('Ver mi pago') : t('Pagar ahora →')}</a>
          </div>
        )}
        {b.paymentStatus === 'pagado' && b.status !== 'cancelled' && (
          <div className="host-note" style={{ marginTop: '0.6rem' }}>✓ {t('Pagada y asegurada. No tienes que pagar nada más por el alojamiento.')} <a href={`/reserva/${b.id}/pagar`} style={{ color: 'inherit', fontWeight: 700 }}>{t('Ver recibo')}</a></div>
        )}
        {b.posadaDireccion && (b.status === 'confirmed' || b.status === 'completed') && (
          <div className="host-note" style={{ whiteSpace: 'pre-wrap' }}><strong>📍 {t("Cómo llegar:")}</strong> {b.posadaDireccion}</div>
        )}
        {b.hostNotes && b.status === 'confirmed' && (
          <div className="host-note"><strong>{t("Mensaje del posadero:")}</strong> {b.hostNotes}</div>
        )}

        <div className="card-actions">
          {b.posadaSlug && (
            <Link href={`/posadas/${b.posadaSlug}`} className="btn-view">{t("Ver posada →")}</Link>
          )}
          <button className="btn-view" style={{ background: 'none', border: 'none', cursor: 'pointer', fontFamily: 'inherit' }} onClick={async () => {
            const res = await fetch('/api/conversations/with-host', {
              method: 'POST', headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ posadaId: b.posadaId, bookingId: b.id }),
            }).catch(() => null)
            if (res && res.ok) { const d = await res.json(); if (d.id) window.location.href = `/mensajes/${d.id}` }
          }}>{t("Mensaje al posadero →")}</button>
          {canCancel && (
            <button className="btn-cancel" disabled={cancelling} onClick={() => onCancel(b.id)}>
              {cancelling ? t('Cancelando…') : t('Cancelar solicitud')}
            </button>
          )}
          {(b.status === 'completed' || b.status === 'confirmed') && (b.checkOut <= new Date(Date.now() - 4 * 3600_000).toISOString().slice(0, 10)
            ? <ReviewForm posadaId={b.posadaId} />
            : <div className="host-note" style={{ marginTop: '0.6rem' }}>{t('Podrás valorar tu estancia después de tu fecha de salida.')}</div>)}
        </div>
      </div>
    </div>
  )
}
