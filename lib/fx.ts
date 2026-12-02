import https from 'node:https'
import { desc, eq, lte } from 'drizzle-orm'
import { getDb } from './db'
import { appSettings, exchangeRates } from './db/schema'

// ─── Tasa oficial del BCV ─────────────────────────────────────────────────────
// Fuente principal: www.bcv.org.ve (publica la tasa con su "fecha valor", a veces la del
// próximo día hábil). Respaldo: ve.dolarapi.com (devuelve la vigente). Se guarda por
// fecha valor y la "vigente" es la última con fecha valor <= hoy en Caracas.

export type Rate = { fechaValor: string; usd: number; eur: number | null; source: string; at?: string }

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

// ─── Tasa Binance (la que usa RESER-VE para cobrar en bolívares) ───────────────
// RESER-VE convierte a USDT lo que recibe en Bs, así que cobra a la tasa a la que puede
// comprar USDT: mediana de los 10 mejores anuncios de venta de USDT por Pago Móvil en
// Binance P2P (para montos de ~20.000 Bs). Se actualiza cada hora y se muestra con su hora:
// el monto en Bs es el del momento en que se paga. Respaldo: promedio "paralelo" de DolarAPI.

async function fromBinanceP2P(): Promise<number | null> {
  try {
    const r = await fetch('https://p2p.binance.com/bapi/c2c/v2/friendly/c2c/adv/search', {
      method: 'POST', cache: 'no-store', signal: AbortSignal.timeout(10_000),
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fiat: 'VES', asset: 'USDT', tradeType: 'BUY', page: 1, rows: 10, payTypes: ['PagoMovil'], publisherType: null, transAmount: '20000' }),
    })
    if (!r.ok) return null
    const d = await r.json()
    const prices = (d?.data ?? []).map((x: any) => Number(x?.adv?.price)).filter((n: number) => n > 0).sort((a: number, b: number) => a - b)
    if (prices.length < 3) return null
    const m = prices.length >> 1
    return prices.length % 2 ? prices[m] : (prices[m - 1] + prices[m]) / 2
  } catch (e) { console.error('[fx] binance', (e as Error).message); return null }
}

async function fromParalelo(): Promise<number | null> {
  try {
    const r = await fetch('https://ve.dolarapi.com/v1/dolares/paralelo', { signal: AbortSignal.timeout(10_000), cache: 'no-store' })
    const d = r.ok ? await r.json() : null
    return d?.promedio ? Number(d.promedio) : null
  } catch { return null }
}

type Stored = { fecha: string; usd: number; source: string; at: string }

async function readBinance(): Promise<Stored | null> {
  const [row] = await getDb().select().from(appSettings).where(eq(appSettings.key, 'tasa_binance'))
  return (row?.value as Stored) ?? null
}

export const RATE_MAX_AGE_MIN = 60
const fresh = (s: Stored | null) => !!s?.at && Date.now() - Date.parse(s.at) < RATE_MAX_AGE_MIN * 60_000

// Actualiza la tasa (si la guardada tiene menos de una hora, la deja salvo `force`).
export async function refreshBinance(force = false): Promise<Rate | null> {
  const today = todayCaracas()
  if (process.env.DATABASE_URL && !force) {
    const cur = await readBinance()
    if (cur && fresh(cur)) return { fechaValor: cur.fecha, usd: cur.usd, eur: null, source: cur.source, at: cur.at }
  }
  let usd = await fromBinanceP2P(), source = 'binance'
  if (!usd) { usd = await fromParalelo(); source = 'paralelo' }
  if (!usd) return null
  usd = Math.round(usd * 100) / 100
  if (process.env.DATABASE_URL) {
    const value: Stored = { fecha: today, usd, source, at: new Date().toISOString() }
    await getDb().insert(appSettings).values({ key: 'tasa_binance', value, updatedAt: new Date() })
      .onConflictDoUpdate({ target: appSettings.key, set: { value, updatedAt: new Date() } })
  }
  return { fechaValor: today, usd, eur: null, source, at: new Date().toISOString() }
}

let cache: { at: number; rate: Rate } | null = null

// Tasa del momento con la que RESER-VE cobra y registra pagos en bolívares (Binance, como mucho de hace una hora).
export async function currentRate(): Promise<Rate | null> {
  if (cache && Date.now() - cache.at < 5 * 60_000) return cache.rate
  let rate: Rate | null = null
  if (process.env.DATABASE_URL) {
    const cur = await readBinance()
    if (fresh(cur)) rate = { fechaValor: cur!.fecha, usd: cur!.usd, eur: null, source: cur!.source, at: cur!.at }
  }
  if (!rate) rate = await refreshBinance(true)
  if (!rate && process.env.DATABASE_URL) {
    // Sin conexión con Binance ni DolarAPI: la última conocida.
    const cur = await readBinance()
    if (cur) rate = { fechaValor: cur.fecha, usd: cur.usd, eur: null, source: cur.source, at: cur.at }
  }
  if (rate) cache = { at: Date.now(), rate }
  return rate
}

let bcvCache: { at: number; rate: Rate } | null = null

// Tasa oficial BCV (referencia). Usa la guardada y, si tiene más de 3 horas, vuelve a consultar.
export async function bcvRate(): Promise<Rate | null> {
  const cache = bcvCache
  if (cache && Date.now() - cache.at < 10 * 60_000) return cache.rate
  if (!process.env.DATABASE_URL) {
    const fresh = await fromDolarApi()
    if (fresh) bcvCache = { at: Date.now(), rate: fresh }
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
  bcvCache = { at: Date.now(), rate }
  return rate
}

export const toBs = (usd: number, rate: number) => Math.round(usd * rate * 100) / 100
export const fmtBs = (n: number) => 'Bs ' + n.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

// ─── Euros (transferencia SEPA) ───────────────────────────────────────────────
// RESER-VE convierte a USDT lo que recibe en euros, así que usa el precio EUR/USDT de Binance
// (respaldo: cruce de la tasa oficial) y le suma un recargo que cubre las comisiones del banco
// y de la conversión: RESER-VE no asume ninguna. El recargo se ajusta en Admin › Pagos.
export const SEPA_FEE_DEFAULT = 3

let eurCache: { at: number; usdtPerEur: number; source: string } | null = null
async function usdtPerEur(): Promise<{ usdtPerEur: number; source: string } | null> {
  if (eurCache && Date.now() - eurCache.at < 10 * 60_000) return eurCache
  try {
    const r = await fetch('https://api.binance.com/api/v3/ticker/price?symbol=EURUSDT', { cache: 'no-store', signal: AbortSignal.timeout(8000) })
    const d = r.ok ? await r.json() : null
    const p = Number(d?.price)
    if (p > 0.5 && p < 2) { eurCache = { at: Date.now(), usdtPerEur: p, source: 'binance' }; return eurCache }
  } catch (e) { console.error('[fx] eur binance', (e as Error).message) }
  const bcv = await bcvRate().catch(() => null)
  if (bcv?.usd && bcv?.eur) { eurCache = { at: Date.now(), usdtPerEur: bcv.eur / bcv.usd, source: 'bcv' }; return eurCache }
  return null
}

// Euros que hay que transferir por cada USDT, con el recargo incluido.
export async function eurQuote(feePct: number): Promise<{ eurPerUsdt: number; marketEurPerUsdt: number; feePct: number; source: string; at: string } | null> {
  const q = await usdtPerEur()
  if (!q) return null
  const market = 1 / q.usdtPerEur
  return { eurPerUsdt: Math.round(market * (1 + feePct / 100) * 10000) / 10000, marketEurPerUsdt: Math.round(market * 10000) / 10000, feePct, source: q.source, at: new Date().toISOString() }
}
