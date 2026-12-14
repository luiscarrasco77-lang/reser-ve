'use client'

import { useEffect, useState } from 'react'
import { WELCOME_PCT } from '@/lib/promo'

// ¿Al viajero le toca el 5% de bienvenida? Se pregunta una vez por visita y se comparte.
type Promo = { eligible: boolean; active: boolean; loggedIn: boolean; pct: number }
let cache: Promise<Promo> | null = null
const load = () => (cache ??= fetch('/api/promo').then(r => r.ok ? r.json() : null).then(d => ({
  eligible: !!d?.eligible, active: !!d?.active, loggedIn: !!d?.loggedIn, pct: d?.pct ?? WELCOME_PCT,
})).catch(() => ({ eligible: false, active: false, loggedIn: false, pct: WELCOME_PCT })))

export function useWelcomePromo(): Promo | null {
  const [p, setP] = useState<Promo | null>(null)
  useEffect(() => { let on = true; load().then(x => { if (on) setP(x) }); return () => { on = false } }, [])
  return p
}

// Precio por noche con el descuento de bienvenida (redondeado a centavos, sin ceros de sobra).
export const conDescuento = (precio: number, pct = WELCOME_PCT) => Math.round(precio * (100 - pct)) / 100
export const fmtUsd = (n: number) => `$${Number.isInteger(n) ? n : n.toFixed(2)}`
