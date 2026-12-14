/* eslint-disable @typescript-eslint/no-explicit-any */
// Ofertas de una posada. Se usan igual en la ficha, al reservar y en el servidor (que es quien manda).
//  · finde:  fin de semana (llegada viernes, salida domingo = noches de viernes y sábado).
//            Casa completa: precio fijo por esas 2 noches. Por habitaciones: % de descuento en esas 2 noches.
//  · semana: % de descuento en las noches de domingo a jueves.
//  · larga:  % de descuento a partir de N noches (se aplica el mejor tramo, sobre el resto ya calculado).
// Sin base de datos: se usa también en el navegador.

export type Ofertas = {
  finde?: { precio?: number; pct?: number } | null
  semana?: { pct: number } | null
  larga?: { noches: number; pct: number }[] | null
}

export type Descuento = { tipo: 'finde' | 'semana' | 'larga'; monto: number; pct?: number; noches?: number; pares?: number }
export type Desglose = { base: number; descuentos: Descuento[]; total: number }

// Texto de cada descuento (con la función de traducción de la página).
type T = (s: string, v?: Record<string, string | number>) => string
export const descuentoLabel = (d: Descuento, t: T) =>
  d.tipo === 'finde' ? ((d.pares ?? 1) > 1 ? t('Oferta de fin de semana (×{n})', { n: d.pares! }) : t('Oferta de fin de semana'))
  : d.tipo === 'semana' ? t('Entre semana −{pct}%', { pct: d.pct! })
  : t('Estadía de {n}+ noches −{pct}%', { n: d.noches!, pct: d.pct! })

const r2 = (n: number) => Math.round(n * 100) / 100
const clampPct = (n: unknown) => { const v = Math.round(Number(n)); return v >= 1 && v <= 90 ? v : null }

// Limpia lo que manda el posadero (lista blanca). `casa`: la posada se alquila entera.
export function parseOfertas(raw: unknown, casa: boolean): Ofertas {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, any>
  const out: Ofertas = {}
  if (o.finde) {
    const precio = Math.round(Number(o.finde.precio))
    const pct = clampPct(o.finde.pct)
    if (casa && precio >= 1 && precio <= 100000) out.finde = { precio }
    else if (!casa && pct) out.finde = { pct }
  }
  const sp = clampPct(o.semana?.pct)
  if (sp) out.semana = { pct: sp }
  if (Array.isArray(o.larga)) {
    const tiers = o.larga.map((t: any) => ({ noches: Math.round(Number(t?.noches)), pct: clampPct(t?.pct) }))
      .filter((t: any) => t.noches >= 2 && t.noches <= 30 && t.pct) as { noches: number; pct: number }[]
    const uniq = [...new Map(tiers.map(t => [t.noches, t])).values()].sort((a, b) => a.noches - b.noches).slice(0, 3)
    if (uniq.length) out.larga = uniq
  }
  return out
}

export const hasOfertas = (o?: Ofertas | null) => !!(o && (o.finde || o.semana || o.larga?.length))

// Día de la semana de una fecha "YYYY-MM-DD" (0 = domingo … 6 = sábado), sin zonas horarias.
const dow = (d: string) => { const [y, m, dd] = d.split('-').map(Number); return new Date(Date.UTC(y, m - 1, dd)).getUTCDay() }
const addDay = (d: string, n = 1) => { const [y, m, dd] = d.split('-').map(Number); return new Date(Date.UTC(y, m - 1, dd + n)).toISOString().slice(0, 10) }

// Precio de las noches de una estadía. `porNoche`: lo que cuestan las habitaciones elegidas cada noche.
export function precioEstadia(porNoche: number, checkIn: string, noches: number, ofertas?: Ofertas | null): Desglose {
  const base = r2(porNoche * noches)
  if (!ofertas || !hasOfertas(ofertas) || noches < 1 || !/^\d{4}-\d{2}-\d{2}$/.test(checkIn)) return { base, descuentos: [], total: base }
  const dias = Array.from({ length: noches }, (_, i) => addDay(checkIn, i))
  const descuentos: Descuento[] = []
  let total = base

  // Fines de semana: cada viernes seguido de su sábado dentro de la estadía.
  if (ofertas.finde) {
    let pares = 0
    for (let i = 0; i < dias.length - 1; i++) if (dow(dias[i]) === 5 && dow(dias[i + 1]) === 6) { pares++; i++ }
    if (pares) {
      const normal = pares * 2 * porNoche
      const con = ofertas.finde.precio != null ? pares * ofertas.finde.precio : normal * (1 - (ofertas.finde.pct ?? 0) / 100)
      const ahorro = r2(normal - con)
      if (ahorro > 0) { descuentos.push({ tipo: 'finde', monto: ahorro, pares }); total -= ahorro }
    }
  }
  // Entre semana: noches de domingo a jueves.
  if (ofertas.semana) {
    const n = dias.filter(d => dow(d) <= 4).length
    const ahorro = r2(n * porNoche * ofertas.semana.pct / 100)
    if (ahorro > 0) { descuentos.push({ tipo: 'semana', monto: ahorro, pct: ofertas.semana.pct }); total -= ahorro }
  }
  // Estadía larga: el mejor tramo que alcance.
  const tramo = (ofertas.larga ?? []).filter(t => noches >= t.noches).sort((a, b) => b.pct - a.pct)[0]
  if (tramo) {
    const ahorro = r2(total * tramo.pct / 100)
    if (ahorro > 0) { descuentos.push({ tipo: 'larga', monto: ahorro, pct: tramo.pct, noches: tramo.noches }); total -= ahorro }
  }
  return { base, descuentos, total: r2(Math.max(0, total)) }
}

// Texto corto para mostrar las ofertas en la ficha.
export function ofertasTexto(o: Ofertas | null | undefined, t: T): string[] {
  if (!o) return []
  const out: string[] = []
  if (o.finde?.precio) out.push(t('Fin de semana (llegada viernes, salida domingo): ${p} en total', { p: o.finde.precio }))
  else if (o.finde?.pct) out.push(t('Fin de semana (noches de viernes y sábado): −{pct}%', { pct: o.finde.pct }))
  if (o.semana) out.push(t('Entre semana (noches de domingo a jueves): −{pct}%', { pct: o.semana.pct }))
  for (const x of o.larga ?? []) out.push(t('Desde {n} noches: −{pct}%', { n: x.noches, pct: x.pct }))
  return out
}
