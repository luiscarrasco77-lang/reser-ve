'use client'

import { useEffect, type RefObject } from 'react'

// En el teléfono, cuando se abre un panel del buscador (fechas, sugerencias de destino),
// desplaza la página para que el campo quede arriba y el panel se vea entero debajo.
// En escritorio no hace nada: ahí el panel ya cabe.
export function useRevealOnMobile(open: boolean, ref: RefObject<HTMLElement | null>, maxWidth = 780) {
  useEffect(() => {
    if (!open || typeof window === 'undefined' || window.innerWidth > maxWidth) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    // Un frame después, para que el panel ya esté en el DOM y el teclado no lo tape.
    const id = requestAnimationFrame(() => ref.current?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' }))
    return () => cancelAnimationFrame(id)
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
