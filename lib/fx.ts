import https from 'node:https'
import { desc, lte } from 'drizzle-orm'
import { getDb } from './db'
import { exchangeRates } from './db/schema'

// ─── Tasa oficial del BCV ─────────────────────────────────────────────────────
// Fuente principal: www.bcv.org.ve (publica la tasa con su "fecha valor", a veces la del
// próximo día hábil). Respaldo: ve.dolarapi.com (devuelve la vigente). Se guarda por
// fecha valor y la "vigente" es la última con fecha valor <= hoy en Caracas.

export type Rate = { fechaValor: string; usd: number; eur: number | null; source: string }

const MESES: Record<string, string> = { enero: '01', febrero: '02', marzo: '03', abril: '04', mayo: '05', junio: '06', julio: '07', agosto: '08', septiembre: '09', octubre: '10', noviembre: '11', diciembre: '12' }

export function todayCaracas(): string {
  return new Date(Date.now() - 4 * 3600_000).toISOString().slice(0, 10)
}

const num = (s: string) => Number(s.trim().replace(/\./g, '').replace(',', '.'))

// El certificado del BCV suele venir incompleto: solo para este dominio se acepta, y el
// valor se contrasta con la otra fuente antes de usarlo.
function getBcvHtml(): Promise<string> {
  return new Promise((resolve, reject) => {
    const req = https.get('https://www.bcv.org.ve/', { rejectUnauthorized: false, timeout: 12_000, headers: { 'User-Agent': 'Mozilla/5.0 RESER-VE' } }, res => {
      if (res.statusCode !== 200) { res.resume(); reject(new Error(`BCV ${res.statusCode}`)); return }
      let data = ''
      res.setEncoding('utf8')
      res.on('data', c => { data += c; if (data.length > 2_000_000) req.destroy() })
      res.on('end', () => resolve(data))
    })
    req.on('timeout', () => req.destroy(new Error('BCV timeout')))
    req.on('error', reject)
  })
}

export function parseBcv(html: string): Rate | null {
  const pick = (id: string) => {
    const i = html.indexOf(`id="${id}"`)
    if (i < 0) return null
    const m = html.slice(i, i + 1500).match(/<strong[^>]*>\s*([\d.,]+)\s*<\/strong>/)
    return m ? num(m[1]) : null
  }
  const usd = pick('dolar'), eur = pick('euro')
  const f = html.match(/Fecha Valor:[\s\S]{0,200}?(\d{1,2})\s+([A-Za-záéíóú]+)\s+(\d{4})/)
  if (!usd || !f) return null
  const mes = MESES[f[2].toLowerCase()]
  if (!mes) return null
  return { fechaValor: `${f[3]}-${mes}-${f[1].padStart(2, '0')}`, usd, eur, source: 'bcv' }
}

async function fromBcv(): Promise<Rate | null> {
  try { return parseBcv(await getBcvHtml()) } catch (e) { console.error('[fx] bcv', (e as Error).message); return null }
}

async function fromDolarApi(): Promise<Rate | null> {
  try {
    const [u, e] = await Promise.all(['dolares', 'euros'].map(k =>
      fetch(`https://ve.dolarapi.com/v1/${k}/oficial`, { signal: AbortSignal.timeout(10_000), cache: 'no-store' }).then(r => r.ok ? r.json() : null)))
    if (!u?.promedio) return null
    return { fechaValor: String(u.fechaActualizacion).slice(0, 10), usd: Number(u.promedio), eur: e?.promedio ? Number(e.promedio) : null, source: 'dolarapi' }
  } catch (err) { console.error('[fx] dolarapi', (err as Error).message); return null }
}

// Consulta ambas fuentes y guarda lo nuevo. Si discrepan más de un 5% en la misma
// fecha, se descarta la del BCV (posible respuesta manipulada o mal leída).
export async function refreshRates(): Promise<Rate[]> {
  const [bcv, api] = await Promise.all([fromBcv(), fromDolarApi()])
  const found: Rate[] = []
  if (api) found.push(api)
  if (bcv && bcv.usd > 0) {
    const ref = api && api.fechaValor === bcv.fechaValor ? api.usd : null
    if (!ref || Math.abs(bcv.usd - ref) / ref < 0.05) found.push(bcv)
  }
  if (!process.env.DATABASE_URL) return found
  const db = getDb()
  for (const r of found) {
    await db.insert(exchangeRates).values(r)
      .onConflictDoUpdate({ target: exchangeRates.fechaValor, set: { usd: r.usd, eur: r.eur, source: r.source, fetchedAt: new Date() } })
  }
  return found
}

let cache: { at: number; rate: Rate } | null = null

// Tasa vigente hoy. Usa la guardada y, si tiene más de 3 horas, vuelve a consultar.
export async function currentRate(): Promise<Rate | null> {
  if (cache && Date.now() - cache.at < 10 * 60_000) return cache.rate
  if (!process.env.DATABASE_URL) {
    const fresh = await fromDolarApi()
    if (fresh) cache = { at: Date.now(), rate: fresh }
    return fresh
  }
  const db = getDb()
  const today = todayCaracas()
  const read = async () => (await db.select().from(exchangeRates).where(lte(exchangeRates.fechaValor, today)).orderBy(desc(exchangeRates.fechaValor)).limit(1))[0]
  let row = await read()
  if (!row || Date.now() - row.fetchedAt.getTime() > 3 * 3600_000 || row.fechaValor < today) {
    const latest = (await db.select().from(exchangeRates).orderBy(desc(exchangeRates.fetchedAt)).limit(1))[0]
    if (!latest || Date.now() - latest.fetchedAt.getTime() > 3 * 3600_000) {
      await refreshRates()
      row = await read()
    }
  }
  if (!row) return null
  const rate = { fechaValor: row.fechaValor, usd: row.usd, eur: row.eur, source: row.source }
  cache = { at: Date.now(), rate }
  return rate
}

export const toBs = (usd: number, rate: number) => Math.round(usd * rate * 100) / 100
export const fmtBs = (n: number) => 'Bs ' + n.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
