'use client'

import { useEffect, useState } from 'react'
import { useT } from './LangProvider'

// Flechas y aviso para filas que se deslizan en horizontal (recomendaciones, pasos…).
// Se apagan al llegar a cada extremo y desaparecen si todo cabe sin deslizar.
// En pantallas táctiles muestra además "Desliza para ver más".
export default function ScrollArrows({ targetId, dark = false }: { targetId: string; dark?: boolean }) {
  const t = useT()
  const [state, setState] = useState({ overflow: false, start: true, end: false })

  useEffect(() => {
    const el = document.getElementById(targetId)
    if (!el) return
    const update = () => {
      const max = el.scrollWidth - el.clientWidth
      setState({ overflow: max > 4, start: el.scrollLeft <= 4, end: el.scrollLeft >= max - 4 })
    }
    update()
    el.addEventListener('scroll', update, { passive: true })
    const ro = new ResizeObserver(update)
    ro.observe(el)
    // Las tarjetas pueden llegar después (datos de la API): vuelve a medir cuando cambia el contenido.
    const mo = new MutationObserver(update)
    mo.observe(el, { childList: true })
    return () => { el.removeEventListener('scroll', update); ro.disconnect(); mo.disconnect() }
  }, [targetId])

  if (!state.overflow) return null
  const go = (dir: number) => {
    const el = document.getElementById(targetId)
    if (!el) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    el.scrollBy({ left: dir * el.clientWidth * 0.85, behavior: reduce ? 'auto' : 'smooth' })
  }
  return (
    <div className={`sa${dark ? ' sa-dark' : ''}`}>
      <span className="sa-hint" aria-hidden="true">{t('Desliza para ver más')} <span className="sa-hint-arrow">→</span></span>
      <span className="sa-btns">
      <button type="button" className="sa-btn" onClick={() => go(-1)} disabled={state.start} aria-label={t('Anterior')} aria-controls={targetId}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>
      </button>
      <button type="button" className="sa-btn" onClick={() => go(1)} disabled={state.end} aria-label={t('Siguiente')} aria-controls={targetId}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 18l6-6-6-6" /></svg>
      </button>
      </span>
    </div>
  )
}
