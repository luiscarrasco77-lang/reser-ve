'use client'

import { useEffect, type RefObject } from 'react'

// En el teléfono, cuando se abre un panel del buscador (fechas, sugerencias de destino),
// desplaza la página SOLO lo necesario para que el panel se vea entero (como Airbnb):
// si ya cabe, no se mueve nada; si no, baja lo justo, sin esconder el campo bajo la cabecera.
// En escritorio no hace nada: ahí el panel ya cabe.
const PANEL = '.sb-date-panel, .sb-suggest, .sb-date-drop, .sb-drop'
const BOTTOM_BAR = 84   // barra inferior del teléfono (Explorar · Favoritos · Entrar) + aire
const TOP_CHROME = 110  // franja de fase privada + cabecera

export function useRevealOnMobile(open: boolean, ref: RefObject<HTMLElement | null>, maxWidth = 780) {
  useEffect(() => {
    if (!open || typeof window === 'undefined' || window.innerWidth > maxWidth) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    // Dos frames: el panel ya está pintado con su altura real.
    let id2 = 0
    const id = requestAnimationFrame(() => {
      id2 = requestAnimationFrame(() => {
        const seg = ref.current
        const panel = seg?.querySelector<HTMLElement>(PANEL)
        if (!seg || !panel) return
        const overflow = panel.getBoundingClientRect().bottom - (window.innerHeight - BOTTOM_BAR)
        if (overflow <= 0) return
        // Nunca subir el campo por encima de la cabecera.
        const room = seg.getBoundingClientRect().top - TOP_CHROME
        const by = Math.min(overflow, Math.max(0, room))
        if (by > 0) window.scrollBy({ top: by, behavior: reduce ? 'auto' : 'smooth' })
      })
    })
    return () => { cancelAnimationFrame(id); cancelAnimationFrame(id2) }
  }, [open, ref, maxWidth])
}

// Mes con el que abre el calendario: el actual, o el siguiente si a este le quedan menos de 7 días
// (a fin de mes casi todo estaría deshabilitado). Si ya hay una fecha elegida, su mes.
export function initialCalendarMonth(selected?: Date | null): Date {
  if (selected) return new Date(selected.getFullYear(), selected.getMonth(), 1)
  const d = new Date()
  const daysInMonth = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()
  const left = daysInMonth - d.getDate()
  return new Date(d.getFullYear(), d.getMonth() + (left < 7 ? 1 : 0), 1)
}
