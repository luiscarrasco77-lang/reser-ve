// Cancelación gratis "al estilo Airbnb": el posadero dice hasta cuándo se puede cancelar gratis
// y qué pasa después; el huésped ve la fecha exacta según su llegada.
// Se guarda como una frase normal en `politicas` (la entiende también lib/payout.ts).

export const CANCEL_WINDOWS = [
  { k: '24 h', h: 24 }, { k: '48 h', h: 48 }, { k: '72 h', h: 72 },
  { k: '5 días', h: 120 }, { k: '7 días', h: 168 }, { k: '14 días', h: 336 }, { k: '30 días', h: 720 },
]
export const CANCEL_AFTER = [
  { key: 'nada', label: 'No se le devuelve nada', suffix: 'después no hay reembolso' },
  { key: '50', label: 'Se le devuelve el 50%', suffix: 'después se cobra el 50%' },
]
export const NO_REEMBOLSABLE = 'No reembolsable'

export const buildCancel = (win: string, after: string) =>
  `Cancelación gratis hasta ${win} antes de la llegada; ${CANCEL_AFTER.find(a => a.key === after)?.suffix ?? CANCEL_AFTER[0].suffix}`

// Todas las frases que puede generar el formulario (para traducirlas y reconocerlas).
export const CANCEL_PHRASES = CANCEL_WINDOWS.flatMap(w => CANCEL_AFTER.map(a => buildCancel(w.k, a.key)))

const RE = /^Cancelación (?:gratis|gratuita)(?: hasta)? (\d+)\s*(h|días?)/i

// Lee una política guardada: gratis (con plazo y qué pasa después), no reembolsable u otra (antigua).
export function parseCancel(p: string | null | undefined): { mode: '' | 'free' | 'none' | 'other'; win?: string; after?: string } {
  if (!p) return { mode: '' }
  if (/^no reembolsable/i.test(p)) return { mode: 'none' }
  const m = RE.exec(p)
  if (!m) return { mode: 'other' }
  const win = `${m[1]} ${m[2].toLowerCase().startsWith('d') ? 'días' : 'h'}`
  return { mode: 'free', win: CANCEL_WINDOWS.some(w => w.k === win) ? win : undefined, after: /50%/.test(p) ? '50' : 'nada' }
}

// Horas antes de la llegada en que termina la cancelación gratis (null si no hay cancelación gratis).
export function freeCancelHours(p: string | null | undefined): number | null {
  const m = RE.exec(p ?? '')
  return m ? Number(m[1]) * (m[2].toLowerCase().startsWith('d') ? 24 : 1) : null
}

type T = (s: string, v?: Record<string, string | number>) => string
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept', 'oct', 'nov', 'dic']
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

// Resumen para el huésped según su llegada (AAAA-MM-DD). Ej.: «Cancelación gratis hasta el 9 dic.
// Después, se cobra el 50%.» Devuelve null si la posada no indicó política de cancelación.
export function cancelSummary(policies: string[] | null | undefined, checkIn: string, t: T, lang: 'es' | 'en' = 'es', today = new Date(Date.now() - 4 * 3600_000).toISOString().slice(0, 10)): string | null {
  const p = (policies ?? []).find(x => /^(Cancelación|Reembolso|No reembolsable)/i.test(x))
  if (!p) return null
  if (/^no reembolsable/i.test(p)) return t('Esta reserva no es reembolsable: si cancelas, no se devuelve el dinero.')
  const h = freeCancelHours(p)
  if (h == null || !/^\d{4}-\d{2}-\d{2}$/.test(checkIn)) return t(p)
  // La llegada es a las 00:00 (hora de Venezuela); el plazo vence `h` horas antes.
  const until = new Date(Date.parse(checkIn + 'T00:00:00Z') - h * 3600_000)
  const d = until.toISOString().slice(0, 10)
  const fecha = lang === 'en' ? `${MONTHS[until.getUTCMonth()]} ${until.getUTCDate()}` : `${until.getUTCDate()} ${MESES[until.getUTCMonth()]}`
  const despues = /50%/.test(p) ? t('Después, se te devuelve el 50%.') : t('Después, no hay reembolso.')
  if (d < today) return t('Para estas fechas ya pasó el plazo de cancelación gratis.') + ' ' + (/50%/.test(p) ? t('Si cancelas, se te devuelve el 50%.') : t('Si cancelas, no hay reembolso.'))
  return t('Cancelación gratis hasta el {d}.', { d: fecha }) + ' ' + despues
}
