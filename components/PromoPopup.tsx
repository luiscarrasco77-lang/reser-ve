'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useT } from '@/components/LangProvider'
import { WELCOME_PCT, promoActive } from '@/lib/promo'

// Aviso emergente de la portada: el 5% de bienvenida para quien se registre como viajero
// hasta el 31 de diciembre. Diseño de billete de viaje: foto arriba, talón con los datos abajo.
// Se muestra una vez por navegador; al cerrarlo se recuerda.
const KEY = 'rv-promo-5-dic-2026'

export default function PromoPopup() {
  const t = useT()
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (!promoActive()) return
    let seen = false
    try { seen = localStorage.getItem(KEY) === '1' } catch { /* sin almacenamiento */ }
    if (seen) return
    const timer = setTimeout(() => setOpen(true), 1200)
    return () => clearTimeout(timer)
  }, [])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open])

  function close() {
    try { localStorage.setItem(KEY, '1') } catch { /* sin almacenamiento */ }
    setOpen(false)
  }

  if (!open) return null
  return (
    <div className="tk-bg" onClick={close}>
      <style>{`
        .tk-bg{position:fixed;inset:0;z-index:1000;background:rgba(10,18,32,.62);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);display:flex;align-items:center;justify-content:center;padding:1.25rem;font-family:var(--font-jakarta),'Plus Jakarta Sans',system-ui,sans-serif;animation:tkFade .35s ease}
        .tk-bg *{border-radius:0}
        .tk{position:relative;width:100%;max-width:360px;--cut:330px;animation:tkIn .55s cubic-bezier(.16,1,.3,1)}
        .tk-card{border-radius:22px !important;overflow:hidden;
          -webkit-mask:radial-gradient(circle 13px at 0 var(--cut),#0000 98%,#000) left/51% 100% no-repeat,radial-gradient(circle 13px at 100% var(--cut),#0000 98%,#000) right/51% 100% no-repeat;
          mask:radial-gradient(circle 13px at 0 var(--cut),#0000 98%,#000) left/51% 100% no-repeat,radial-gradient(circle 13px at 100% var(--cut),#0000 98%,#000) right/51% 100% no-repeat}
        /* Parte de arriba: foto a sangre con el 5% encima */
        .tk-top{position:relative;height:var(--cut);overflow:hidden;background:#1A2B4C url('/images/PalafitosEnElCielo.webp') center 35%/cover;color:#fff}
        .tk-top::before{content:'';position:absolute;inset:0;background:linear-gradient(180deg,rgba(10,18,32,.35) 0%,rgba(10,18,32,0) 28%,rgba(10,18,32,.15) 50%,rgba(10,18,32,.82) 100%)}
        .tk-head{position:absolute;top:1.1rem;left:1.3rem;right:1.1rem;display:flex;justify-content:space-between;align-items:center;font-size:.68rem;font-weight:600;letter-spacing:.16em;text-transform:uppercase;color:rgba(255,255,255,.78)}
        .tk-x{width:32px;height:32px;border:1px solid rgba(255,255,255,.35) !important;border-radius:50% !important;background:rgba(255,255,255,.08);color:#fff;font-size:1rem;line-height:1;cursor:pointer;transition:background .2s}
        .tk-x:hover{background:rgba(255,255,255,.22)}
        .tk-copy{position:absolute;left:1.3rem;right:1.3rem;bottom:1.35rem}
        .tk-pct{display:flex;align-items:flex-start;font-family:'Playfair Display',Georgia,serif;color:#fff;margin:0 0 .35rem;text-shadow:0 6px 30px rgba(10,18,32,.35)}
        .tk-pct .n{font-size:7.6rem;font-weight:500;line-height:.86;letter-spacing:-.04em;font-variant-numeric:lining-nums;font-feature-settings:"lnum" 1}
        .tk-pct .pc{font-size:2.5rem;font-weight:400;font-style:italic;line-height:1;margin:.85rem 0 0 .15rem;color:#F7B267}
        .tk-rule{display:block;width:44px;height:2px;background:#F7B267;margin:1.15rem 0 .75rem;opacity:.9}
        .tk-h{font-family:'Playfair Display',Georgia,serif;font-size:1.28rem;line-height:1.2;font-weight:500;margin:0 0 .3rem;color:rgba(255,255,255,.96);white-space:nowrap}
        .tk-p{margin:0;font-size:.8rem;line-height:1.45;color:rgba(255,255,255,.66);white-space:nowrap;letter-spacing:.01em}
        @media (max-width:360px){.tk-h{font-size:1.12rem}.tk-p{font-size:.74rem}}
        /* Talón: perforación y datos del billete */
        .tk-stub{position:relative;background:#FDFBF7;padding:1.25rem 1.3rem 1.05rem}
        .tk-stub::before{content:'';position:absolute;top:0;left:20px;right:20px;border-top:2px dashed rgba(26,43,76,.16)}
        .tk-fields{display:grid;grid-template-columns:1fr 1fr 1fr;gap:.5rem;margin:.15rem 0 1.1rem}
        .tk-f span{display:block;font-size:.6rem;font-weight:600;letter-spacing:.14em;text-transform:uppercase;color:rgba(26,43,76,.45);margin-bottom:.2rem}
        .tk-f b{display:block;font-size:.88rem;font-weight:600;color:#1A2B4C;white-space:nowrap}
        .tk-cta{display:flex;align-items:center;justify-content:center;gap:.5rem;background:#E67E22;color:#fff;font-weight:700;font-size:.95rem;padding:.95rem 1rem;border-radius:14px !important;text-decoration:none;transition:background .2s,transform .2s}
        .tk-cta:hover{background:#D35400;transform:translateY(-1px)}
        .tk-cta i{font-style:normal;transition:transform .2s}
        .tk-cta:hover i{transform:translateX(3px)}
        .tk-no{display:block;margin:.5rem auto 0;background:none;border:none;font:inherit;font-size:.82rem;color:rgba(26,43,76,.5);cursor:pointer;padding:.35rem .8rem}
        .tk-no:hover{color:#1A2B4C}
        @keyframes tkFade{from{opacity:0}to{opacity:1}}
        @keyframes tkIn{from{opacity:0;transform:translateY(24px) rotate(-1.5deg)}to{opacity:1;transform:none}}
        @media (prefers-reduced-motion:reduce){.tk-bg,.tk{animation:none}}
        @media (max-height:640px){.tk{--cut:270px}.tk-pct{font-size:5rem}}
      `}</style>
      <div className="tk" role="dialog" aria-modal="true" aria-labelledby="tk-h" onClick={e => e.stopPropagation()}>
        <div className="tk-card">
        <div className="tk-top">
          <div className="tk-head">
            <span>{t('Regalo de bienvenida')}</span>
            <button type="button" className="tk-x" aria-label={t('Cerrar')} onClick={close}>×</button>
          </div>
          <div className="tk-copy">
            <span className="tk-pct" aria-hidden><span className="n">{WELCOME_PCT}</span><span className="pc">%</span></span>
            <span className="tk-rule" aria-hidden />
            <h2 className="tk-h" id="tk-h">{t('menos en tu primera reserva')}</h2>
            <p className="tk-p">{t('Al registrarte como viajero en diciembre.')}</p>
          </div>
        </div>
        <div className="tk-stub">
          <div className="tk-fields">
            <div className="tk-f"><span>{t('Válido hasta')}</span><b>{t('31 dic')}</b></div>
            <div className="tk-f"><span>{t('Código')}</span><b>{t('No hace falta')}</b></div>
            <div className="tk-f"><span>{t('Se aplica')}</span><b>{t('Al reservar')}</b></div>
          </div>
          <Link href="/register" className="tk-cta" onClick={close}>{t('Crear mi cuenta')} <i aria-hidden>→</i></Link>
          <button type="button" className="tk-no" onClick={close}>{t('Ahora no')}</button>
        </div>
        </div>
      </div>
    </div>
  )
}
