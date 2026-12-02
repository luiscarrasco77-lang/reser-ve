// Política de cancelación por tramos (como en Airbnb y Booking, pero con hasta 5 plazos):
//   «Cancelación: 100% de reembolso hasta 28 días antes; 75% hasta 21 días antes; 50% hasta 7 días antes;
//    después no hay reembolso»
// Cada tramo dice cuánto se devuelve si el huésped cancela al menos N días antes de la llegada.
// Cuanto más cerca de la llegada, MENOR el porcentaje (si no, no tendría sentido).
// Se guarda como una frase normal en `politicas` (string[]); también se entienden las frases antiguas
// («Cancelación gratis hasta 48 h antes de la llegada; después se cobra el 50%», etc.).

export type Tier = { days: number; pct: number }

export const MAX_TIERS = 5
export const DAY_OPTIONS = [90, 60, 45, 30, 28, 21, 14, 10, 7, 5, 4, 3, 2, 1, 0]
export const PCT_OPTIONS = [100, 90, 80, 75, 70, 60, 50, 40, 30, 25, 20, 10]
export const NO_REEMBOLSABLE = 'No reembolsable'

export const dayLabel = (d: number) => d === 0 ? 'el día de llegada' : d === 1 ? '1 día (24 h) antes' : `${d} días antes`
const dayLabelEn = (d: number) => d === 0 ? 'the arrival day' : d === 1 ? '1 day (24 h) before' : `${d} days before`

// Frase que se guarda.
export function buildTiers(tiers: Tier[]): string {
  const ts = [...tiers].sort((a, b) => b.days - a.days)
  const parts = ts.map((t, i) => `${t.pct}%${i === 0 ? ' de reembolso' : ''} hasta ${dayLabel(t.days)}`)
  const last = ts[ts.length - 1]
  return `Cancelación: ${parts.join('; ')}${last && last.days > 0 ? '; después no hay reembolso' : ''}`
}

// Reglas: 1 a 5 tramos, plazos distintos, y a menos días, menor porcentaje.
export function tiersError(tiers: Tier[]): string | null {
  if (!tiers.length) return 'Añade al menos un plazo de cancelación'
  if (tiers.length > MAX_TIERS) return `Puedes poner hasta ${MAX_TIERS} plazos de cancelación`
  const ts = [...tiers].sort((a, b) => b.days - a.days)
  for (const t of ts) {
    if (!Number.isInteger(t.days) || t.days < 0 || t.days > 365) return 'Revisa los días de cada plazo de cancelación'
    if (!Number.isInteger(t.pct) || t.pct < 1 || t.pct > 100) return 'El porcentaje de devolución debe estar entre 1% y 100%'
  }
  for (let i = 1; i < ts.length; i++) {
    if (ts[i].days === ts[i - 1].days) return 'Cada plazo de cancelación debe tener un número de días distinto'
    if (ts[i].pct >= ts[i - 1].pct) return `Con menos días antes de la llegada, la devolución tiene que ser menor: ${ts[i].pct}% (hasta ${dayLabel(ts[i].days)}) no puede ser igual o mayor que ${ts[i - 1].pct}% (hasta ${dayLabel(ts[i - 1].days)}).`
  }
  return null
}

const hoursToDays = (n: number, unit: string) => unit.toLowerCase().startsWith('d') ? n : Math.round(n / 24)

// Lee cualquier política guardada → 'none' (no reembolsable), tramos, o null si no hay/no se entiende.
export function parseTiers(p: string | null | undefined): Tier[] | 'none' | null {
  if (!p) return null
  if (/^no reembolsable/i.test(p)) return 'none'
  // Formato nuevo
  if (/^Cancelación:/i.test(p)) {
    const out: Tier[] = []
    for (const m of p.matchAll(/(\d+)%(?: de reembolso)? hasta (?:(\d+) días? (?:\(24 h\) )?antes|el día de llegada)/gi)) {
      out.push({ pct: Number(m[1]), days: m[2] ? Number(m[2]) : 0 })
    }
    return out.length ? out.sort((a, b) => b.days - a.days) : null
  }
  // Formatos antiguos
  let m = /^Cancelación (?:gratis|gratuita) hasta (\d+)\s*(h|días?) antes; entre \d+ y (\d+)\s*(h|días?) se cobra el 50%/i.exec(p)
  if (m) return [{ days: hoursToDays(+m[1], m[2]), pct: 100 }, { days: hoursToDays(+m[3], m[4]), pct: 50 }]
  m = /^Cancelación (?:gratis|gratuita)(?: hasta)? (\d+)\s*(h|días?)/i.exec(p)
  if (m) {
    const first = { days: hoursToDays(+m[1], m[2]), pct: 100 }
    return /50%/.test(p) ? [first, { days: 0, pct: 50 }] : [first]
  }
  m = /^Reembolso del (\d+)% si cancelas hasta (\d+)\s*(h|días?)/i.exec(p)
  if (m) return [{ days: hoursToDays(+m[2], m[3]), pct: +m[1] }]
  return null
}

export const isCancelPolicy = (p: string) => /^(Cancelación|Reembolso|No reembolsable)/i.test(p)
export const cancellationPolicy = (politicas: string[] | null | undefined) => (politicas ?? []).find(isCancelPolicy) ?? null

// % que se devuelve si el huésped cancela `hoursBefore` horas antes de la llegada.
export function refundPctAt(policy: string | null | undefined, hoursBefore: number): number {
  const t = parseTiers(policy)
  if (!t || t === 'none') return 0
  for (const tier of t) if (hoursBefore >= tier.days * 24) return tier.pct
  return 0
}

// La frase en inglés (para la ficha en inglés).
export function translateCancel(p: string): string | null {
  const t = parseTiers(p)
  if (t === 'none') return 'Non-refundable'
  if (!t || !/^Cancelación:/i.test(p)) return null
  const parts = t.map((x, i) => `${x.pct}%${i === 0 ? ' refund' : ''} up to ${dayLabelEn(x.days)}`)
  const last = t[t.length - 1]
  return `Cancellation: ${parts.join('; ')}${last.days > 0 ? '; no refund after that' : ''}`
}

type T = (s: string, v?: Record<string, string | number>) => string
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept', 'oct', 'nov', 'dic']
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

// Resumen para el huésped según su llegada (AAAA-MM-DD), con fechas exactas.
// Ej.: «Si cancelas hasta el 22 nov., se te devuelve el 100%; hasta el 29 nov., el 75%. Después, no hay reembolso.»
export function cancelSummary(policies: string[] | null | undefined, checkIn: string, t: T, lang: 'es' | 'en' = 'es', today = new Date(Date.now() - 4 * 3600_000).toISOString().slice(0, 10)): string | null {
  const p = cancellationPolicy(policies)
  if (!p) return null
  const tiers = parseTiers(p)
  if (tiers === 'none') return t('Esta reserva no es reembolsable: si cancelas, no se devuelve el dinero.')
  if (!tiers || !/^\d{4}-\d{2}-\d{2}$/.test(checkIn)) return t(p)
  const fecha = (days: number) => {
    const d = new Date(Date.parse(checkIn + 'T00:00:00Z') - days * 86400_000)
    return { iso: d.toISOString().slice(0, 10), txt: lang === 'en' ? `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}` : `${d.getUTCDate()} ${MESES[d.getUTCMonth()]}` }
  }
  const vigentes = tiers.filter(x => fecha(x.days).iso >= today)
  if (!vigentes.length) return t('Para estas fechas ya no hay reembolso si cancelas.')
  const partes = vigentes.map((x, i) => i === 0
    ? t('Si cancelas hasta el {d}, se te devuelve el {p}%', { d: fecha(x.days).txt, p: x.pct })
    : t('hasta el {d}, el {p}%', { d: fecha(x.days).txt, p: x.pct }))
  const last = tiers[tiers.length - 1]
  return partes.join('; ') + '.' + (last.days > 0 ? ' ' + t('Después, no hay reembolso.') : '')
}

// ─── Compatibilidad: frases antiguas que se siguen reconociendo y traduciendo ───
export const CANCEL_WINDOWS = [
  { k: '24 h', h: 24 }, { k: '48 h', h: 48 }, { k: '72 h', h: 72 },
  { k: '5 días', h: 120 }, { k: '7 días', h: 168 }, { k: '14 días', h: 336 }, { k: '30 días', h: 720 },
]
export const CANCEL_AFTER = [
  { key: 'nada', label: 'No se le devuelve nada', suffix: 'después no hay reembolso' },
  { key: '50', label: 'Se le devuelve el 50%', suffix: 'después se cobra el 50%' },
]
export const buildCancel = (win: string, after: string) =>
  `Cancelación gratis hasta ${win} antes de la llegada; ${CANCEL_AFTER.find(a => a.key === after)?.suffix ?? CANCEL_AFTER[0].suffix}`
export const CANCEL_PHRASES = CANCEL_WINDOWS.flatMap(w => CANCEL_AFTER.map(a => buildCancel(w.k, a.key)))
