/* eslint-disable @typescript-eslint/no-explicit-any */
// Ofertas de una posada. Se usan igual en la ficha, al reservar y en el servidor (que es quien manda).
//  · finde:  fin de semana (llegada viernes, salida domingo = noches de viernes y sábado).
//            Casa completa: precio fijo por esas 2 noches. Por habitaciones: % de descuento en esas 2 noches.
//  · semana: % de descuento en las noches de domingo a jueves.
//  · larga:  % de descuento a partir de N noches (se aplica el mejor tramo, sobre el resto ya calculado).
// Sin base de datos: se usa también en el navegador.

//  · temporadas: fechas con otro precio (Carnaval, Semana Santa, diciembre…): % de recargo (o de
//            descuento si es negativo) en las noches que caen dentro, y mínimo de noches opcional.
//  · ninos: reglas para niños según la edad (gratis, con descuento, bebés sin cama).
export type Temporada = { nombre: string; desde: string; hasta: string; pct: number; minNoches?: number | null }
export type Ninos = {
  gratisHasta?: number | null   // edad máxima que no paga (ej. 2 → de 0 a 2 años gratis)
  descHasta?: number | null     // edad máxima con descuento (ej. 11)
  descPct?: number | null       // % de descuento para esos niños (100 = gratis)
  sinCama?: boolean             // los que no pagan duermen con sus padres: no ocupan plaza
}
export type Ofertas = {
  finde?: { precio?: number; pct?: number } | null
  semana?: { pct: number } | null
  larga?: { noches: number; pct: number }[] | null
  temporadas?: Temporada[] | null
  ninos?: Ninos | null
}

export type Descuento = { tipo: 'finde' | 'semana' | 'larga'; monto: number; pct?: number; noches?: number; pares?: number }
// Temporada aplicada: monto > 0 es recargo, < 0 es descuento.
export type TemporadaAplicada = { nombre: string; pct: number; noches: number; monto: number }
export type Desglose = { base: number; temporadas: TemporadaAplicada[]; descuentos: Descuento[]; total: number }

// Texto de cada descuento (con la función de traducción de la página).
type T = (s: string, v?: Record<string, string | number>) => string
export const descuentoLabel = (d: Descuento, t: T) =>
  d.tipo === 'finde' ? ((d.pares ?? 1) > 1 ? t('Oferta de fin de semana (×{n})', { n: d.pares! }) : t('Oferta de fin de semana'))
  : d.tipo === 'semana' ? t('Entre semana −{pct}%', { pct: d.pct! })
  : t('Estadía de {n}+ noches −{pct}%', { n: d.noches!, pct: d.pct! })

const r2 = (n: number) => Math.round(n * 100) / 100
const clampPct = (n: unknown) => { const v = Math.round(Number(n)); return v >= 1 && v <= 90 ? v : null }

export const temporadaLabel = (x: TemporadaAplicada, t: T) =>
  `${x.nombre} ${x.pct > 0 ? '+' : '−'}${Math.abs(x.pct)}% · ${t(x.noches > 1 ? '{n} noches' : '{n} noche', { n: x.noches })}`

const DATE = /^\d{4}-\d{2}-\d{2}$/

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
  if (Array.isArray(o.temporadas)) {
    const ts = o.temporadas.slice(0, 20).map((x: any) => {
      const pct = Math.round(Number(x?.pct)) || 0
      const min = Math.round(Number(x?.minNoches)) || 0
      const desde = String(x?.desde ?? ''), hasta = String(x?.hasta ?? '')
      return { nombre: String(x?.nombre ?? '').trim().slice(0, 40) || 'Temporada alta', desde, hasta, pct: Math.max(-90, Math.min(300, pct)), minNoches: min >= 2 && min <= 30 ? min : null }
    }).filter((x: Temporada) => DATE.test(x.desde) && DATE.test(x.hasta) && x.desde <= x.hasta && (x.pct !== 0 || x.minNoches))
    if (ts.length) out.temporadas = ts.sort((a: Temporada, b: Temporada) => a.desde.localeCompare(b.desde))
  }
  if (o.ninos && typeof o.ninos === 'object') {
    const edad = (v: unknown) => { const n = Math.round(Number(v)); return v !== '' && v != null && n >= 0 && n <= 17 ? n : null }
    const gratisHasta = edad(o.ninos.gratisHasta)
    let descHasta = edad(o.ninos.descHasta)
    const descPct = clampPct(o.ninos.descPct) ?? (Math.round(Number(o.ninos.descPct)) === 100 ? 100 : null)
    if (descHasta != null && gratisHasta != null && descHasta <= gratisHasta) descHasta = null
    const n: Ninos = { gratisHasta, descHasta: descPct ? descHasta : null, descPct: descHasta != null ? descPct : null, sinCama: gratisHasta != null && !!o.ninos.sinCama }
    if (n.gratisHasta != null || n.descHasta != null) out.ninos = n
  }
  return out
}

// ─── Niños ─────────────────────────────────────────────────────────────────────
// Cuánto paga un niño de `edad` años: 0 (gratis), 1 - pct/100 (con descuento) o 1 (como adulto).
export function pesoNino(edad: number, n?: Ninos | null): number {
  if (!n) return 1
  if (n.gratisHasta != null && edad <= n.gratisHasta) return 0
  if (n.descHasta != null && n.descPct && edad <= n.descHasta) return Math.max(0, 1 - n.descPct / 100)
  return 1
}
// Personas que ocupan plaza (cama): los niños gratis no cuentan si el posadero dice que duermen con los padres.
export function plazas(adultos: number, edades: number[], n?: Ninos | null): number {
  return Math.max(1, adultos + edades.filter(e => !(n?.sinCama && n.gratisHasta != null && e <= n.gratisHasta)).length)
}
// Personas "que pagan" (un niño con 50% cuenta 0,5): para el precio por persona y los servicios por persona.
export function pesoPago(adultos: number, edades: number[], n?: Ninos | null): number {
  return Math.round((adultos + edades.reduce((s, e) => s + pesoNino(e, n), 0)) * 100) / 100
}
// `soloServicios`: cobro por habitación o casa completa: el descuento no rebaja el alojamiento,
// solo los servicios por persona (desayuno, tours…).
export function ninosTexto(n: Ninos | null | undefined, t: T, soloServicios = false): string[] {
  if (!n) return []
  const out: string[] = []
  if (n.gratisHasta != null && soloServicios && !n.sinCama) out.push(t('Niños de 0 a {e} años: gratis en servicios por persona', { e: n.gratisHasta }))
  else if (n.gratisHasta != null) out.push(n.gratisHasta === 0 ? t('Bebés menores de 1 año: gratis') : t('Niños de 0 a {e} años: gratis', { e: n.gratisHasta }))
  if (n.descHasta != null && n.descPct) {
    if (soloServicios) out.push(t('Niños hasta {e} años: −{pct}% en servicios por persona', { e: n.descHasta, pct: n.descPct }))
    else out.push(n.descPct >= 100 ? t('Niños hasta {e} años: gratis', { e: n.descHasta }) : t('Niños hasta {e} años: −{pct}%', { e: n.descHasta, pct: n.descPct }))
  }
  if (n.sinCama && n.gratisHasta != null) out.push(t('Los que no pagan comparten cama con sus padres'))
  return out
}

// ─── Temporadas ────────────────────────────────────────────────────────────────
const temporadaDe = (d: string, o?: Ofertas | null) => (o?.temporadas ?? []).find(x => d >= x.desde && d <= x.hasta)
// Si alguna noche cae en una temporada con mínimo de noches mayor que la estadía, devuelve cuál.
export function minNochesFalla(checkIn: string, noches: number, o?: Ofertas | null): { nombre: string; min: number } | null {
  if (!o?.temporadas?.length || !DATE.test(checkIn) || noches < 1) return null
  for (let i = 0; i < noches; i++) {
    const tp = temporadaDe(addDay(checkIn, i), o)
    if (tp?.minNoches && noches < tp.minNoches) return { nombre: tp.nombre, min: tp.minNoches }
  }
  return null
}
const fmtDM = (d: string) => { const [, m, dd] = d.split('-').map(Number); return `${dd}/${m}` }
export function temporadasTexto(o: Ofertas | null | undefined, t: T): string[] {
  const hoy = new Date(Date.now() - 4 * 3600_000).toISOString().slice(0, 10)
  return (o?.temporadas ?? []).filter(x => x.hasta >= hoy).map(x => {
    const parts = [`${x.nombre} (${fmtDM(x.desde)}–${fmtDM(x.hasta)})`]
    if (x.pct) parts.push(`${x.pct > 0 ? '+' : '−'}${Math.abs(x.pct)}%`)
    if (x.minNoches) parts.push(t('mínimo {n} noches', { n: x.minNoches }))
    return parts.join(' · ')
  })
}

export const hasOfertas = (o?: Ofertas | null) => !!(o && (o.finde || o.semana || o.larga?.length))
const hasTemporadas = (o?: Ofertas | null) => !!o?.temporadas?.some(x => x.pct)

// Día de la semana de una fecha "YYYY-MM-DD" (0 = domingo … 6 = sábado), sin zonas horarias.
const dow = (d: string) => { const [y, m, dd] = d.split('-').map(Number); return new Date(Date.UTC(y, m - 1, dd)).getUTCDay() }
const addDay = (d: string, n = 1) => { const [y, m, dd] = d.split('-').map(Number); return new Date(Date.UTC(y, m - 1, dd + n)).toISOString().slice(0, 10) }

// Precio de las noches de una estadía. `porNoche`: lo que cuestan las habitaciones elegidas cada noche.
// Primero la temporada de cada noche (recargo o descuento), luego las ofertas sobre ese precio.
export function precioEstadia(porNoche: number, checkIn: string, noches: number, ofertas?: Ofertas | null): Desglose {
  const base = r2(porNoche * noches)
  if (!ofertas || (!hasOfertas(ofertas) && !hasTemporadas(ofertas)) || noches < 1 || !DATE.test(checkIn)) return { base, temporadas: [], descuentos: [], total: base }
  const dias = Array.from({ length: noches }, (_, i) => addDay(checkIn, i))
  // Precio de cada noche con su temporada.
  const temporadas: TemporadaAplicada[] = []
  const p = dias.map(d => {
    const tp = temporadaDe(d, ofertas)
    if (!tp || !tp.pct) return porNoche
    const precio = porNoche * (1 + tp.pct / 100)
    const a = temporadas.find(x => x.nombre === tp.nombre && x.pct === tp.pct)
    if (a) { a.noches++; a.monto += precio - porNoche } else temporadas.push({ nombre: tp.nombre, pct: tp.pct, noches: 1, monto: precio - porNoche })
    return precio
  })
  temporadas.forEach(x => { x.monto = r2(x.monto) })
  const descuentos: Descuento[] = []
  let total = base + temporadas.reduce((n, x) => n + x.monto, 0)

  // Fines de semana: cada viernes seguido de su sábado dentro de la estadía.
  if (ofertas.finde) {
    let normal = 0, con = 0, pares = 0
    for (let i = 0; i < dias.length - 1; i++) if (dow(dias[i]) === 5 && dow(dias[i + 1]) === 6) {
      const par = p[i] + p[i + 1]
      normal += par
      // Precio fijo de la casa: sube o baja igual que la temporada de esas noches.
      con += ofertas.finde.precio != null ? ofertas.finde.precio * (par / (2 * porNoche || 1)) : par * (1 - (ofertas.finde.pct ?? 0) / 100)
      pares++; i++
    }
    const ahorro = r2(normal - con)
    if (pares && ahorro > 0) { descuentos.push({ tipo: 'finde', monto: ahorro, pares }); total -= ahorro }
  }
  // Entre semana: noches de domingo a jueves.
  if (ofertas.semana) {
    const ahorro = r2(dias.reduce((n, d, i) => n + (dow(d) <= 4 ? p[i] : 0), 0) * ofertas.semana.pct / 100)
    if (ahorro > 0) { descuentos.push({ tipo: 'semana', monto: ahorro, pct: ofertas.semana.pct }); total -= ahorro }
  }
  // Estadía larga: el mejor tramo que alcance.
  const tramo = (ofertas.larga ?? []).filter(t => noches >= t.noches).sort((a, b) => b.pct - a.pct)[0]
  if (tramo) {
    const ahorro = r2(total * tramo.pct / 100)
    if (ahorro > 0) { descuentos.push({ tipo: 'larga', monto: ahorro, pct: tramo.pct, noches: tramo.noches }); total -= ahorro }
  }
  return { base, temporadas, descuentos, total: r2(Math.max(0, total)) }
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
