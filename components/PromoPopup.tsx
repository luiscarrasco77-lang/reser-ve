'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useT } from '@/components/LangProvider'
import { WELCOME_PCT, promoActive } from '@/lib/promo'

// Aviso emergente de la portada: el 5% de bienvenida para quien se registre como viajero
// hasta el 31 de diciembre. Se muestra una vez por navegador; al cerrarlo se recuerda.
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
    <div className="promo-pop-bg" onClick={close}>
      <style>{`
        .promo-pop-bg{position:fixed;inset:0;z-index:1000;background:rgba(15,27,48,.55);display:flex;align-items:center;justify-content:center;padding:1.25rem;font-family:var(--font-jakarta),'Plus Jakarta Sans',system-ui,sans-serif;animation:promoFade .25s ease}
        .promo-pop{position:relative;background:#fff;border-radius:18px;max-width:420px;width:100%;padding:2rem 1.75rem 1.6rem;text-align:center;color:#1A2B4C;box-shadow:0 24px 70px rgba(15,27,48,.3);animation:promoUp .3s ease}
        .promo-pop .pp-badge{display:inline-flex;align-items:center;justify-content:center;width:72px;height:72px;border-radius:50%;background:linear-gradient(135deg,#E67E22,#F5A24A);color:#fff;font-family:'Playfair Display',Georgia,serif;font-size:1.45rem;font-weight:800;white-space:nowrap;margin:0 auto .9rem;box-shadow:0 10px 26px rgba(230,126,34,.35)}
        .promo-pop h2{font-family:'Playfair Display',Georgia,serif;font-size:1.5rem;line-height:1.2;margin:0 0 .6rem}
        .promo-pop p{font-size:.95rem;line-height:1.6;color:#4A5568;margin:0 0 1.1rem}
        .promo-pop .pp-btn{display:inline-block;width:100%;box-sizing:border-box;background:#E67E22;color:#fff;font-weight:700;font-size:.98rem;padding:.9rem 1rem;border-radius:12px;text-decoration:none}
        .promo-pop .pp-btn:hover{background:#D35400}
        .promo-pop .pp-link{display:block;margin-top:.7rem;background:none;border:none;color:#5E6A7D;font:inherit;font-size:.88rem;text-decoration:underline;cursor:pointer}
        .promo-pop .pp-x{position:absolute;top:.6rem;right:.6rem;width:34px;height:34px;border:none;background:transparent;border-radius:50%;cursor:pointer;color:#5E6A7D;font-size:1.3rem;line-height:1}
        .promo-pop .pp-x:hover{background:rgba(26,43,76,.06)}
        @keyframes promoFade{from{opacity:0}to{opacity:1}}
        @keyframes promoUp{from{opacity:0;transform:translateY(12px) scale(.98)}to{opacity:1;transform:none}}
      `}</style>
      <div className="promo-pop" role="dialog" aria-modal="true" aria-labelledby="promo-pop-t" onClick={e => e.stopPropagation()}>
        <button type="button" className="pp-x" aria-label={t('Cerrar')} onClick={close}>×</button>
        <div className="pp-badge" aria-hidden>{WELCOME_PCT}%</div>
        <h2 id="promo-pop-t">{t('Tu primera reserva con {n}% de descuento', { n: WELCOME_PCT })}</h2>
        <p>{t('Por sumarte a RESER-VE en diciembre, tu primera reserva tiene un {n}% menos. Regístrate como viajero hasta el 31 de diciembre: el descuento se aplica solo al reservar, sin código.', { n: WELCOME_PCT })}</p>
        <Link href="/register" className="pp-btn" onClick={close}>{t('Crear mi cuenta')}</Link>
        <button type="button" className="pp-link" onClick={close}>{t('Ahora no')}</button>
      </div>
    </div>
  )
}
