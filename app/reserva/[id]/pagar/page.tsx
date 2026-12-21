'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import NavUser from '@/components/NavUser'
import { useLang } from '@/components/LangProvider'
import { METHODS, type Account } from '@/lib/payments-client'
import { Icono, ViajeStyles, rango, type IconoNombre } from '@/components/viaje/ui'
import FotoPosada from '@/components/FotoPosada'

type Data = {
  booking: { id: number; code: string; status: string; paymentStatus: string; payDueAt: string | null; checkIn: string; checkOut: string; nights: number; guests: number; total: number; deposit: number | null; discount: number; due: number; balanceAtPosada: number; balanceStatus: string; cancelledBy: string | null; refundPct: number | null; posada: string; posadaSlug: string; img: string }
  paid: number; pending: number
  rate: { usd: number; fechaValor: string; at: string | null } | null
  eur: { eurPerUsdt: number; marketEurPerUsdt: number; feePct: number; source: string; at: string } | null
  accounts: Account[]
  payments: { id: number; method: string; amountUsd: number; amountBs: number | null; reference: string | null; status: string; note: string | null; createdAt: string; hasProof: boolean }[]
  canPay: boolean
}

const ICONO: Record<string, IconoNombre> = { zelle: 'banco', pago_movil: 'movil', transferencia: 'banco', binance: 'moneda', sepa: 'banco', tarjeta: 'tarjeta' }
const money = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 })
const bs = (n: number) => n.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const eur = (n: number) => n.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
// Hora (de Caracas) en que se actualizó la tasa.
const hora = (iso: string | null, fecha: string) => {
  if (!iso) return fecha
  const d = new Date(iso)
  return d.toLocaleString('es-VE', { timeZone: 'America/Caracas', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
}

// Reduce la foto del comprobante antes de subirla (JPEG, máx. 1400 px).
async function compress(file: File): Promise<string> {
  const img = await createImageBitmap(file)
  const scale = Math.min(1, 1400 / Math.max(img.width, img.height))
  const c = document.createElement('canvas')
  c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale)
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
  return c.toDataURL('image/jpeg', 0.8)
}

function useCountdown(until: string | null) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30_000); return () => clearInterval(t) }, [])
  if (!until) return null
  const ms = Date.parse(until) - now
  if (ms <= 0) return { h: 0, m: 0, over: true }
  return { h: Math.floor(ms / 3600_000), m: Math.floor((ms % 3600_000) / 60_000), over: false }
}

export default function PagarPage() {
  const { t, lang } = useLang()
  const id = useParams<{ id: string }>()?.id
  const [data, setData] = useState<Data | null>(null)
  const [err, setErr] = useState('')
  const [metodo, setMetodo] = useState<string>('')
  const [amount, setAmount] = useState('')
  const [reference, setReference] = useState('')
  const [proof, setProof] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [copied, setCopied] = useState('')

  const load = useCallback(async () => {
    const r = await fetch(`/api/bookings/${id}/payment`).catch(() => null)
    if (r?.status === 401) { location.href = `/login?callbackUrl=/reserva/${id}/pagar`; return }
    if (!r?.ok) { setErr(t('No encontramos esta reserva.')); return }
    const d: Data = await r.json()
    setData(d)
    setAmount(String(d.pending))
    setMetodo(m => m || d.accounts[0]?.metodo || '')
  }, [id, t])
  useEffect(() => { load() }, [load])

  const cd = useCountdown(data?.booking.payDueAt ?? null)
  const acc = data?.accounts.find(a => a.metodo === metodo)
  const info = METHODS.find(m => m.key === metodo)
  const amountNum = Number(amount) || 0
  const amountBs = data?.rate && info?.bs ? Math.round(amountNum * data.rate.usd * 100) / 100 : null
  const reported = useMemo(() => data?.payments.filter(p => p.status === 'reportado') ?? [], [data])

  async function copy(text: string, key: string) {
    try { await navigator.clipboard.writeText(text); setCopied(key); setTimeout(() => setCopied(''), 1500) } catch {}
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true); setMsg('')
    const r = await fetch(`/api/bookings/${id}/payment`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ method: metodo, amountUsd: amountNum, reference, proof: proof || undefined }),
    }).catch(() => null)
    const d = await r?.json().catch(() => ({}))
    setBusy(false)
    if (!r?.ok) { setMsg(t(d?.error ?? 'No se pudo enviar. Intenta de nuevo.')); return }
    setReference(''); setProof('')
    await load()
    setMsg('ok')
  }

  if (err) return <Shell><p style={{ marginBottom: '1rem' }}>{err}</p><Link href="/mis-reservas" className="vj-btn">{t('Ver mis reservas')}</Link></Shell>
  if (!data) return <Shell><p className="vj-mut">{t('Cargando…')}</p></Shell>
  const b = data.booking
  const steps = [
    { k: 'sol', l: t('Solicitada'), done: true },
    { k: 'conf', l: t('Aceptada'), done: b.status === 'confirmed' || b.status === 'completed' },
    { k: 'pag', l: t('Pagada'), done: b.paymentStatus === 'pagado' },
    { k: 'via', l: t('¡A viajar!'), done: b.status === 'completed' },
  ]

  const actual = steps.findIndex(x => !x.done)
  const porPagar = data.canPay && data.pending > 0 && !['pagado', 'reembolsado', 'sin_reembolso'].includes(b.paymentStatus) && b.status === 'confirmed'
  const titulo = b.status === 'cancelled' ? t('Reserva cancelada') : b.paymentStatus === 'pagado' ? t('Tu reserva está pagada') : reported.length > 0 ? t('Verificando tu pago') : porPagar ? t('Paga tu reserva') : t('Tu reserva')

  return (
    <Shell>
      <Link href="/mis-reservas" className="pg-volver"><Icono n="flecha" s={18} />{t('Mis reservas')}</Link>
      <h1>{titulo}</h1>
      {b.status !== 'cancelled' && <ol className="pg-pasos">{steps.map((x, i) => <li key={x.k} className={x.done ? 'hecho' : i === actual ? 'ahora' : ''} aria-current={i === actual ? 'step' : undefined}>{x.l}</li>)}</ol>}
      <div className="pg">
        <div>
          <div>
            {b.status === 'pending' && ['reportado', 'parcial', 'pagado'].includes(b.paymentStatus) ? (
              <div className="ok">{t('Pago recibido. Tu solicitud ya está con el posadero: tiene 24 horas para aceptarla. Si no la acepta, te devolvemos el 100%.')}</div>
            ) : b.status === 'cancelled' && ['reportado', 'parcial', 'pagado'].includes(b.paymentStatus) ? (
              <div className="warn">{b.refundPct ? t('Esta reserva se canceló. Te devolvemos el {p}% de lo que pagaste, por el mismo medio.', { p: b.refundPct }) : t('Cancelaste esta reserva. Según la política de la posada, a esa fecha ya no había devolución.')}</div>
            ) : b.paymentStatus === 'reembolsado' ? (
              <div className="note">{t('Esta reserva se canceló y ya te enviamos tu devolución.')}</div>
            ) : b.paymentStatus === 'sin_reembolso' ? (
              <div className="note">{t('Cancelaste esta reserva. Según la política de la posada, a esa fecha ya no había devolución.')}</div>
            ) : b.paymentStatus === 'pagado' ? (
              <div className="ok">{b.deposit != null && b.balanceAtPosada > 0
                ? t('Tu anticipo está pagado y tu reserva asegurada. El resto (${n}) lo pagas en la posada al llegar, en dólares o en bolívares.', { n: money(b.balanceAtPosada) })
                : t('Tu reserva está pagada y asegurada. No tienes que pagar nada más por el alojamiento.')}</div>
            ) : b.status === 'pending' && b.paymentStatus === 'no_aplica' ? (
              <div className="note">{t('La posada tiene 24 horas para aceptar tu solicitud. Cuando la acepte te avisamos por correo y podrás pagar aquí.')}</div>
            ) : b.status === 'cancelled' ? (
              <div className="warn">{t('Esta reserva está cancelada.')} {b.cancelledBy === 'sistema' && t('Si ya habías enviado el dinero, escríbenos a hola@reser-ve.com con la referencia.')}</div>
            ) : !data.canPay ? null : data.accounts.length === 0 ? (
              <div className="note">{t('Estamos activando los métodos de pago. Escríbenos a hola@reser-ve.com y te ayudamos a pagar.')}</div>
            ) : (
              <>
                {cd && !cd.over && b.paymentStatus === 'pendiente' && (
                  <div className="pg-info"><Icono n="reloj" /><div><b>{t('Te quedan {h} h {m} min para pagar', { h: cd.h, m: cd.m })}</b><p>{t('Si no pagas a tiempo, tus fechas se liberan.')}</p></div></div>
                )}
                {b.paymentStatus === 'pendiente' && (
                  <div className="pg-info"><Icono n="escudo" /><div><b>{t('Tu dinero está protegido')}</b><p>{t('RESER-VE lo guarda y le paga a la posada 24 horas después de tu llegada.')}</p></div></div>
                )}
                {reported.length > 0 && (
                  <div className="note">{t('Recibimos tu reporte de pago. Lo verificamos en pocas horas y te avisamos por correo.')}</div>
                )}
                {b.discount > 0 && <div className="note">{t('Incluye tu descuento de bienvenida de ${d}.', { d: money(b.discount) })}</div>}
                {b.deposit != null && b.balanceAtPosada > 0 && (
                  <div className="note">{t('Esta posada pide un anticipo: ahora pagas ${d} a RESER-VE y el resto (${r}) en la posada al llegar.', { d: money(b.deposit), r: money(b.balanceAtPosada) })}</div>
                )}
                {data.pending > 0 && (
                  <>
                    <h2>{t('1. Elige cómo pagar')}</h2>
                    <div className="pg-metodos" role="radiogroup" aria-label={t('1. Elige cómo pagar')}>
                      {data.accounts.map(a => {
                        const mi = METHODS.find(m => m.key === a.metodo)
                        const on = metodo === a.metodo
                        return <label key={a.metodo} className={on ? 'on' : ''}>
                          <Icono n={ICONO[a.metodo] ?? 'tarjeta'} s={24} />
                          <span><b>{t(mi?.label ?? a.metodo)}</b><small>{mi?.bs ? t('En bolívares, a la tasa del momento') : a.metodo === 'sepa' ? t('En euros') : t('En dólares')}</small></span>
                          <input type="radio" name="metodo" checked={on} onChange={() => setMetodo(a.metodo)} />
                        </label>
                      })}
                    </div>

                    {acc && info && (
                      <>
                        <h2>{t('2. Paga a RESER-VE')}</h2>
                        <div className="acct">
                          <div className="amount">
                            {info.bs && amountBs != null ? (
                              <>
                                <div className="big">Bs {bs(amountBs)}</div>
                                <div className="muted small">= ${money(amountNum)} × {t('tasa USDT/Bs')} {bs(data.rate!.usd)}</div>
                                <div className="muted small">{t('Tasa actualizada el {h} (hora de Venezuela).', { h: hora(data.rate!.at, data.rate!.fechaValor) })}</div>
                                <button type="button" className="copy" onClick={() => copy(bs(amountBs), 'monto')}>{copied === 'monto' ? t('¡Copiado!') : t('Copiar monto')}</button>
                              </>
                            ) : (
                              <>
                                {metodo === 'sepa' && data.eur ? (
                                  <>
                                    <div className="big">€ {eur(Math.ceil(amountNum * data.eur.eurPerUsdt * 100) / 100)}</div>
                                    <div className="muted small">= ${money(amountNum)} × {eur(data.eur.marketEurPerUsdt)} € {t('(cambio EUR/USDT de este momento)')} + {data.eur.feePct}% {t('de comisiones de transferencia y conversión')}</div>
                                    <div className="muted small">{t('Además, las comisiones de tu banco corren por tu cuenta: tiene que llegarnos este monto completo.')}</div>
                                    <div className="muted small">{t('Cambio calculado a las {h} (hora de Venezuela).', { h: hora(data.eur.at, '') })}</div>
                                  </>
                                ) : <div className="big">${money(amountNum)}</div>}
                                {metodo === 'sepa' && !data.eur && <div className="muted small">{t('Transfiere el equivalente en euros; las comisiones de tu banco corren por tu cuenta.')}</div>}
                                {metodo === 'binance' && <div className="muted small">{t('Envía USDT por la red de Binance Pay (sin comisión).')}</div>}
                              </>
                            )}
                          </div>
                          {info.fields.map(f => acc.datos[f.key] ? (
                            <div className="row" key={f.key}>
                              <div><small>{t(f.label)}</small><b>{metodo === 'tarjeta' && f.key === 'enlace' ? <a href={acc.datos[f.key]} target="_blank" rel="noopener noreferrer" className="link">{t('Pagar con tarjeta →')}</a> : acc.datos[f.key]}</b></div>
                              {!(metodo === 'tarjeta' && f.key === 'enlace') && <button type="button" className="copy" onClick={() => copy(acc.datos[f.key], f.key)}>{copied === f.key ? '✓' : t('Copiar')}</button>}
                            </div>
                          ) : null)}
                          {info.bs && <div className="muted small" style={{ paddingTop: '.9rem' }}>{t('La tasa se actualiza cada hora: paga ahora para mantener este monto.')}</div>}
                        </div>

                        <h2>{t('3. Avísanos que pagaste')}</h2>
                        <form onSubmit={submit}>
                          <div className="two">
                            <label>{t('Monto en USD')}<input type="number" step="0.01" min="1" max={data.pending} value={amount} onChange={e => setAmount(e.target.value)} required /></label>
                            <label>{t('Número de referencia')}<input value={reference} onChange={e => setReference(e.target.value)} placeholder={t('Ej: 004512 o ID de la orden')} required minLength={3} maxLength={80} /></label>
                          </div>
                          <label className="pg-foto"><Icono n={proof ? 'check' : 'foto'} /><span>{proof ? t('Comprobante listo. Toca para cambiarlo') : t('Añadir captura del pago (opcional)')}</span>
                            <input type="file" accept="image/*" onChange={async e => { const f = e.target.files?.[0]; if (f) setProof(await compress(f)) }} />
                          </label>
                          {proof && <img src={proof} alt="" className="proof" />}
                          {msg && msg !== 'ok' && <div className="warn ui-appear" role="alert">{msg}</div>}
                          {msg === 'ok' && <div className="ok ui-appear" role="status">{t('¡Listo! Verificaremos tu pago y te avisaremos por correo.')}</div>}
                          <button className="vj-btn full" aria-busy={busy} disabled={busy || !reference || amountNum <= 0}>{busy ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: '.55rem' }}><span className="btn-spinner" aria-hidden="true" />{t('Enviando…')}</span> : t('Ya pagué: enviar comprobante')}</button>
                        </form>
                      </>
                    )}
                  </>
                )}
              </>
            )}
          </div>

          {data.payments.length > 0 && (
            <div>
              <h2>{t('Tus pagos')}</h2>
              {data.payments.map(p => (
                <div className="pay" key={p.id}>
                  <div><b>${money(p.amountUsd)}</b>{p.amountBs ? <span className="muted"> · Bs {bs(p.amountBs)}</span> : null}<div className="muted small">{t(METHODS.find(m => m.key === p.method)?.label ?? p.method)} · {t('Ref.')} {p.reference}</div>
                    {p.status === 'rechazado' && p.note && <div className="small" style={{ color: '#B42318' }}>{t('Motivo:')} {p.note}</div>}</div>
                  <span className={`badge ${p.status}`}>{p.status === 'confirmado' ? t('Verificado') : p.status === 'reportado' ? t('En verificación') : t('No verificado')}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <aside className="pg-lado">
          <div className="pg-casa">
            {b.img && <FotoPosada src={b.img} sizes="160px" alt="" />}
            <div><div className="vj-name">{b.posada}</div><div className="small" style={{ fontWeight: 600, marginTop: '.2rem' }}>{rango(b.checkIn, b.checkOut, lang)}</div><div className="vj-mut small">{t(b.nights === 1 ? '{n} noche' : '{n} noches', { n: b.nights })} · {t(b.guests === 1 ? '{n} huésped' : '{n} huéspedes', { n: b.guests })}</div></div>
          </div>
          <div className="pg-cuentas">
            <div className="sum fuerte"><span>{t('Total')}</span><span>${money(b.total)}</span></div>
            {data.rate && <div className="sum vj-mut small"><span>{t('En bolívares (tasa Binance)')}</span><span>Bs {bs(b.total * data.rate.usd)}</span></div>}
            {b.deposit != null && b.balanceAtPosada > 0 && <>
              <div className="sum"><span>{t('Anticipo (a RESER-VE)')}</span><span>${money(b.deposit)}</span></div>
              <div className="sum vj-mut small"><span>{t('Resto en la posada')}</span><span>${money(b.balanceAtPosada)}</span></div>
            </>}
            {data.paid > 0 && <div className="sum"><span>{t('Pagado')}</span><span>${money(data.paid)}</span></div>}
            {data.paid > 0 && data.pending > 0 && b.status !== 'cancelled' && <div className="sum fuerte"><span>{t('Por pagar')}</span><span>${money(data.pending)}</span></div>}
          </div>
          <div className="pg-cuentas sum small"><span className="vj-mut">{t('Código de reserva')}</span><b>{b.code}</b></div>
        </aside>
      </div>
    </Shell>
  )
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <>
      <ViajeStyles />
      <style>{`
        .pg-wrap{max-width:1080px;margin:0 auto;padding:2.25rem 1.5rem 7rem}
        .pg-volver{display:inline-flex;align-items:center;gap:.35rem;color:var(--ink);font-weight:600;font-size:.95rem;text-decoration:none;margin-bottom:1rem}
        .pg-volver .vj-ic{transform:rotate(180deg)}
        .pg-pasos{list-style:none;display:grid;grid-template-columns:repeat(4,1fr);gap:.5rem;margin-top:1.5rem;max-width:560px}
        .pg-pasos li{border-top:4px solid var(--ln);padding-top:.55rem;font-size:.85rem;color:var(--mut)}
        .pg-pasos li.hecho{border-color:var(--ink);color:var(--ink)}
        .pg-pasos li.ahora{border-color:var(--cacao);color:var(--ink);font-weight:700}
        .pg{display:grid;grid-template-columns:minmax(0,1fr) 380px;gap:5rem;align-items:start;margin-top:2rem}
        .pg h2{margin:2.25rem 0 1rem}
        .vj .muted{color:var(--mut)}.vj .small{font-size:.9rem;line-height:1.5}
        .pg-info{display:flex;gap:1rem;padding:1.15rem 0;border-bottom:1px solid var(--ln)}
        .pg-info .vj-ic{width:26px;height:26px;margin-top:.1rem}
        .pg-info p{color:var(--mut);margin-top:.15rem;line-height:1.5}
        .note,.ok,.warn{background:var(--soft);border-radius:12px;padding:1rem 1.15rem;margin:1rem 0;line-height:1.55}
        .ok{background:#ECF8F2;color:#05603A}
        .warn{background:#FDF1EF;color:#B42318}
        .pg-metodos{border:1px solid #B9BFCA;border-radius:14px;overflow:hidden}
        .pg-metodos label{display:flex;align-items:center;gap:1rem;padding:1.1rem 1.2rem;cursor:pointer}
        .pg-metodos label+label{border-top:1px solid var(--ln)}
        .pg-metodos label.on{background:var(--soft)}
        .pg-metodos label:has(input:focus-visible){outline:2px solid var(--cacao-d);outline-offset:-2px}
        .pg-metodos span{flex:1;min-width:0}.pg-metodos b{display:block;font-weight:600}.pg-metodos small{color:var(--mut);font-size:.88rem}
        .pg-metodos input{width:22px;height:22px;accent-color:var(--ink);flex:none;outline:none}
        .acct{border:1px solid var(--ln);border-radius:14px;padding:1.4rem 1.4rem .6rem}
        .amount{padding-bottom:1.2rem}
        .amount .copy{margin-top:.5rem}
        .big{font-size:2.1rem;font-weight:700;letter-spacing:-.03em;font-variant-numeric:tabular-nums;line-height:1.2}
        .row{display:flex;align-items:center;gap:1rem;padding:.9rem 0;border-top:1px solid var(--ln)}
        .row>div{flex:1;min-width:0}.row small{display:block;color:var(--mut);font-size:.85rem}.row b{font-weight:600;overflow-wrap:anywhere}
        .copy{background:none;border:none;font-family:inherit;font-size:.95rem;font-weight:600;color:var(--ink);text-decoration:underline;text-underline-offset:3px;cursor:pointer;padding:.5rem 0}
        .pg form label:not(.pg-foto){display:block;font-size:.92rem;font-weight:600;margin-bottom:1rem}
        .pg form input:not([type=file]){display:block;width:100%;margin-top:.45rem;padding:.95rem 1rem;border:1px solid #B9BFCA;font-family:inherit;font-size:1rem;color:var(--ink);background:#fff}
        .two{display:grid;grid-template-columns:1fr 1fr;gap:1rem}
        .pg-foto{position:relative;display:flex;align-items:center;gap:.8rem;border:1px dashed #98A2B3;border-radius:12px;padding:1.05rem 1.1rem;margin-bottom:1.2rem;font-weight:600;cursor:pointer}
        .pg-foto input{position:absolute;inset:0;opacity:0;cursor:pointer;width:100%}
        .pg-foto:has(input:focus-visible){outline:2px solid var(--cacao-d);outline-offset:2px}
        .proof{display:block;max-width:160px;border-radius:12px;border:1px solid var(--ln);margin-bottom:1.2rem}
        .pg-lado{position:sticky;top:2rem;border:1px solid var(--ln);border-radius:16px;padding:1.5rem}
        .pg-casa{display:flex;gap:1rem;align-items:center}
        .pg-casa img{width:104px;height:104px;object-fit:cover;border-radius:12px;flex:none}
        .pg-casa .vj-name{font-size:1.2rem}
        .pg-cuentas{border-top:1px solid var(--ln);margin-top:1.25rem;padding-top:1.1rem}
        .sum{display:flex;justify-content:space-between;gap:1rem}.pg-cuentas .sum+.sum{margin-top:.5rem}
        .sum.fuerte{font-weight:700;font-size:1.05rem}
        .link{color:var(--cacao-d);font-weight:700}
        .pay{display:flex;justify-content:space-between;align-items:flex-start;gap:1rem;padding:1rem 0;border-top:1px solid var(--ln)}
        .badge{font-size:.85rem;font-weight:600;white-space:nowrap;color:var(--mut)}
        .badge.confirmado{color:#05603A}.badge.rechazado{color:#B42318}
        @media(max-width:900px){
          .pg-wrap{padding:1.5rem 1.25rem 8rem}
          .pg-volver{display:none}
          .pg{grid-template-columns:1fr;gap:1rem;margin-top:1.5rem}
          .pg-lado{order:-1;position:static;padding:1.1rem}
          .pg-casa img{width:84px;height:84px}
          .pg-cuentas{margin-top:1rem;padding-top:1rem}
        }
        @media(max-width:560px){.two{grid-template-columns:1fr;gap:0}}
      `}</style>
      <nav className="vj-nav"><Link href="/" className="vj-logo">RESER<span>-VE</span></Link><NavUser /></nav>
      <main className="vj pg-wrap">{children}</main>
    </>
  )
}
