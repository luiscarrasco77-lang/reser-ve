'use client'

import { useSyncExternalStore } from 'react'
import { useT } from '@/components/LangProvider'

// Aviso de la portada: estamos en beta. Se puede cerrar (se recuerda en este navegador).
const KEY = 'rv-beta-aviso-cerrado'
const listeners = new Set<() => void>()
const subscribe = (cb: () => void) => { listeners.add(cb); return () => { listeners.delete(cb) } }
const closed = () => { try { return localStorage.getItem(KEY) === '1' } catch { return false } }

export default function BetaNotice() {
  const t = useT()
  // En el servidor se muestra; en el navegador se oculta si ya lo cerró.
  const hidden = useSyncExternalStore(subscribe, closed, () => false)
  if (hidden) return null
  const close = () => { try { localStorage.setItem(KEY, '1') } catch {} listeners.forEach(l => l()) }
  return (
    <div className="beta-note" role="note">
      <style>{`
        .beta-note{position:relative;max-width:1100px;margin:1.6rem auto 0;padding:1rem 3rem 1rem 1.2rem;background:linear-gradient(135deg,rgba(230,126,34,.09),rgba(26,43,76,.04));border:1.5px solid rgba(230,126,34,.28);border-radius:16px;display:flex;gap:.9rem;align-items:flex-start;font-family:var(--font-jakarta),'Plus Jakarta Sans',sans-serif;color:#1A2B4C}
        @media(max-width:1160px){.beta-note{margin:1.4rem 1rem 0}}
        .beta-note .bn-ic{font-size:1.4rem;line-height:1}
        .beta-note .bn-t{font-size:.9rem;font-weight:800;margin-bottom:.2rem}
        .beta-note .bn-p{font-size:.86rem;line-height:1.55;color:#4A5568;margin:0}
        .beta-note .bn-p a{color:#B85A0D;font-weight:700;text-decoration:none}
        .beta-note .bn-x{position:absolute;top:.55rem;right:.6rem;width:32px;height:32px;border:none;background:transparent;border-radius:50%;cursor:pointer;color:#5E6A7D;font-size:1.1rem}
        .beta-note .bn-x:hover{background:rgba(26,43,76,.06)}
      `}</style>
      <span className="bn-ic" aria-hidden>🚧</span>
      <div>
        <div className="bn-t">{t('Estamos en fase beta')}</div>
        <p className="bn-p">{t('Todavía hay muchas funciones que no han salido. Estamos mejorándolo todo para activar las reservas lo antes posible y que empieces a viajar por Venezuela. ¡Gracias por acompañarnos desde el principio!')}</p>
        <p className="bn-p" style={{ marginTop: '.4rem' }}>{t('Cualquier idea para mejorar tu experiencia es bienvenida: escríbenos a')} <a href="mailto:hola@reser-ve.com">hola@reser-ve.com</a> {t('o en Instagram')} <a href="https://instagram.com/reserve.venezuela" target="_blank" rel="noopener noreferrer">@reserve.venezuela</a>.</p>
      </div>
      <button type="button" className="bn-x" aria-label={t('Cerrar aviso')} onClick={close}>×</button>
    </div>
  )
}
