'use client'

import { Suspense, useEffect, useState } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useLang, useT } from '@/components/LangProvider'
import NavUser from '@/components/NavUser'
import { Icono, ViajeStyles, rango } from '@/components/viaje/ui'
import FotoPosada from '@/components/FotoPosada'

function ConfirmadaContent() {
  const sp = useSearchParams()
  const { t, lang } = useLang()
  const id = sp.get('id')
  const [b, setB] = useState<any>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!id) { setLoading(false); return }
    fetch(`/api/bookings/${id}`)
      .then(r => r.ok ? r.json() : null)
      .then(setB)
      .finally(() => setLoading(false))
  }, [id])

  if (loading) {
    return <div style={{minHeight:'100vh',background:'#fff',display:'flex',alignItems:'center',justifyContent:'center',fontFamily:'var(--font-jakarta), sans-serif',color:'#1A2B4C'}}>{t("Cargando tu reserva…")}</div>
  }
  if (!b) {
    return (
      <div style={{minHeight:'100vh',background:'#fff',display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',fontFamily:'var(--font-jakarta), sans-serif',color:'#1A2B4C',gap:'1rem'}}>
        <p style={{fontSize:'1rem',color:'#5E6A7D'}}>{t("No se encontraron datos de reserva.")}</p>
        <Link href="/mis-reservas" style={{color:'#E67E22',textDecoration:'none',fontWeight:600}}>{t("Ver mis reservas →")}</Link>
      </div>
    )
  }

  const noches = b.nights ?? 0
  const huespedes = b.guestCount ?? 1
  const total = b.totalPrice ?? 0
  const extras: any[] = Array.isArray(b.extrasSelection) ? b.extrasSelection : []
  // El alojamiento se muestra como lo calculó el servidor (temporadas, ofertas, niños, ocupación): total menos servicios.
  const alojamiento = Math.round((total - extras.reduce((n, e) => n + (Number(e.total) || 0), 0)) * 100) / 100
  const habitaciones = Array.isArray(b.roomSelection) ? b.roomSelection.map((r: any) => `${r.qty} × ${t(r.label)}`).join(' + ') : ''
  const pasos = [
    { n: 'check' as const, hecho: true, tt: t('Solicitud enviada'), d: t('Tus fechas quedan apartadas. No has pagado nada.') },
    { n: 'casa' as const, hecho: false, tt: t('La posada responde'), d: t('Tiene 24 horas para aceptar. Te avisamos por correo.') },
    { n: 'tarjeta' as const, hecho: false, tt: t('Pagas a RESER-VE'), d: t('Tendrás hasta 12 horas para pagar ${total}. Nunca le pagues a nadie por fuera de RESER-VE.', { total }) },
    { n: 'pin' as const, hecho: false, tt: t('¡A viajar!'), d: t('Recibes la dirección y el mensaje de la posada.') },
  ]

  return (
    <>
      <ViajeStyles />
      <style>{`
        .cf{max-width:1040px;margin:0 auto;padding:3rem 1.5rem 7rem;display:grid;grid-template-columns:minmax(0,1fr) 380px;gap:5rem;align-items:start}
        .cf-sub{margin:.7rem 0 2.5rem;font-size:1.05rem;line-height:1.55}
        .cf-pasos{list-style:none;margin:1.5rem 0 2.5rem}
        .cf-pasos li{display:grid;grid-template-columns:44px minmax(0,1fr);gap:1rem;position:relative;padding-bottom:1.75rem}
        .cf-pasos li:not(:last-child)::before{content:'';position:absolute;left:21.5px;top:44px;bottom:0;width:1px;background:#D8DBE2}
        .cf-punto{width:44px;height:44px;border-radius:50%;background:var(--soft);display:flex;align-items:center;justify-content:center}
        .cf-pasos li.hecho .cf-punto{background:#0E9F6E;color:#fff}
        .cf-pasos b{display:block;font-size:1.02rem;padding-top:.15rem}
        .cf-pasos p{margin-top:.15rem;color:var(--mut);line-height:1.5}
        .cf-btns{display:flex;gap:.8rem;flex-wrap:wrap}
        .cf-card{border:1px solid var(--ln);border-radius:16px;overflow:hidden}
        .cf-card img{width:100%;aspect-ratio:3/2;object-fit:cover;display:block}
        .cf-in{padding:1.5rem}
        .cf-in .vj-name{font-size:1.35rem}
        .cf-lin{display:flex;justify-content:space-between;gap:1rem;padding:.35rem 0;line-height:1.45}
        .cf-sep{border-top:1px solid var(--ln);margin-top:1rem;padding-top:1rem}
        @media(max-width:900px){.cf{grid-template-columns:1fr;gap:1.5rem;padding:2rem 1.25rem 8rem}.cf-btns .vj-btn{width:100%}}
      `}</style>
      <nav className="vj-nav"><Link href="/" className="vj-logo">RESER<span>-VE</span></Link><NavUser /></nav>
      <main className="vj cf">
        <div>
          <h1>{t('¡Solicitud enviada!')}</h1>
          <p className="cf-sub vj-mut">{t('La posada ya la recibió. Todavía no tienes que pagar nada.')}</p>
          <h2>{t('Qué sigue')}</h2>
          <ol className="cf-pasos">
            {pasos.map(p => <li key={p.tt} className={p.hecho ? 'hecho' : ''}><span className="cf-punto"><Icono n={p.n} /></span><div><b>{p.tt}</b><p>{p.d}</p></div></li>)}
          </ol>
          <div className="cf-btns">
            <Link href="/mis-reservas" className="vj-btn">{t('Ver mis reservas')}</Link>
            {b.posadaSlug && <Link href={`/posadas/${b.posadaSlug}`} className="vj-btn sec">{t('Ver la posada')}</Link>}
          </div>
        </div>
        <aside className="cf-card">
          {b.posadaImg && <FotoPosada src={b.posadaImg} sizes="(max-width:640px) 90vw, 560px" alt="" />}
          <div className="cf-in">
            <div className="vj-name">{b.posadaNombre}</div>
            <div style={{ fontWeight: 600, marginTop: '.35rem' }}>{rango(b.checkIn, b.checkOut, lang)}</div>
            <div className="vj-mut">{t(noches > 1 ? '{n} noches' : '{n} noche', { n: noches })} · {t(huespedes > 1 ? '{n} huéspedes' : '{n} huésped', { n: huespedes })}</div>
            {total > 0 && <div className="cf-sep">
              <div className="cf-lin"><span>{habitaciones || t('Alojamiento')}</span><span>${alojamiento}</span></div>
              {extras.map((e, i) => <div className="cf-lin" key={i}><span>{e.nombre}{e.unidad === 'unidad' ? ` × ${e.qty}` : ''}</span><span>${e.total}</span></div>)}
              <div className="cf-lin" style={{ fontWeight: 700 }}><span>{t('Total')}</span><span>${total}</span></div>
            </div>}
            <div className="cf-sep cf-lin"><span className="vj-mut">{t('Código de reserva')}</span><b>{b.bookingCode}</b></div>
          </div>
        </aside>
      </main>
    </>
  )
}

export default function ConfirmadaPage() {
  return (
    <Suspense fallback={<div style={{minHeight:'100vh',background:'#fff',display:'flex',alignItems:'center',justifyContent:'center',fontFamily:'var(--font-jakarta), sans-serif',color:'#1A2B4C'}}><LoadingText /></div>}>
      <ConfirmadaContent />
    </Suspense>
  )
}

function LoadingText() { return <>{useT()('Cargando…')}</> }
