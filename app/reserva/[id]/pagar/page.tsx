'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import NavUser from '@/components/NavUser'
import { useLang } from '@/components/LangProvider'
import { METHODS, type Account } from '@/lib/payments-client'

type Data = {
  booking: { id: number; code: string; status: string; paymentStatus: string; payDueAt: string | null; checkIn: string; checkOut: string; nights: number; guests: number; total: number; deposit: number | null; discount: number; due: number; balanceAtPosada: number; balanceStatus: string; posada: string; posadaSlug: string; img: string }
  paid: number; pending: number
  rate: { usd: number; fechaValor: string; at: string | null } | null
  eur: { eurPerUsdt: number; marketEurPerUsdt: number; feePct: number; source: string; at: string } | null
  accounts: Account[]
  payments: { id: number; method: string; amountUsd: number; amountBs: number | null; reference: string | null; status: string; note: string | null; createdAt: string; hasProof: boolean }[]
  canPay: boolean
}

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
  const { t } = useLang()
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

  if (err) return <Shell><div className="card"><p>{err}</p><Link href="/mis-reservas" className="link">{t('Ver mis reservas →')}</Link></div></Shell>
  if (!data) return <Shell><div className="card muted">{t('Cargando…')}</div></Shell>
  const b = data.booking
  const steps = [
    { k: 'sol', l: t('Solicitada'), done: true },
    { k: 'pag', l: t('Pagada'), done: ['reportado', 'parcial', 'pagado'].includes(b.paymentStatus) },
    { k: 'conf', l: t('Aceptada por la posada'), done: b.status === 'confirmed' || b.status === 'completed' },
    { k: 'via', l: t('¡A viajar!'), done: b.status === 'completed' },
  ]

  return (
    <Shell>
      <div className="grid">
        <div>
          <div className="card">
            <div className="eyebrow">{t('Pagar mi reserva')}</div>
            <h1>{b.posada}</h1>
            <div className="muted">{b.checkIn} → {b.checkOut} · {t(b.nights === 1 ? '{n} noche' : '{n} noches', { n: b.nights })} · {t('Código')} <b>{b.code}</b></div>
            <div className="steps">
              {steps.map((s, i) => <div key={s.k} className={`step${s.done ? ' done' : ''}`}><span>{s.done ? '✓' : i + 1}</span>{s.l}</div>)}
            </div>

            {b.status === 'pending' && b.paymentStatus !== 'pendiente' ? (
              <div className="ok">✓ {t('Pago recibido. Tu solicitud ya está con el posadero: tiene 24 horas para aceptarla. Si no la acepta, te devolvemos el 100%.')}</div>
            ) : b.status === 'cancelled' && ['reportado', 'parcial', 'pagado'].includes(b.paymentStatus) ? (
              <div className="warn">{t('Esta solicitud no se concretó. Te devolvemos el 100% de lo que pagaste, por el mismo medio.')}</div>
            ) : b.paymentStatus === 'pagado' ? (
              <div className="ok">✓ {b.deposit != null && b.balanceAtPosada > 0
                ? t('Tu anticipo está pagado y tu reserva asegurada. El resto ({n} USDT) lo pagas en la posada al llegar, en dólares o en bolívares.', { n: money(b.balanceAtPosada) })
                : t('Tu reserva está pagada y asegurada. No tienes que pagar nada más por el alojamiento.')}</div>
            ) : b.status === 'pending' && b.paymentStatus === 'no_aplica' ? (
              <div className="note">{t('El posadero todavía no confirma tu solicitud. Cuando la confirme, podrás pagar aquí.')}</div>
            ) : b.status === 'cancelled' ? (
              <div className="warn">{t('Esta reserva está cancelada.')}</div>
            ) : !data.canPay ? null : data.accounts.length === 0 ? (
              <div className="note">{t('Estamos activando los métodos de pago. Escríbenos a hola@reser-ve.com y te ayudamos a pagar.')}</div>
            ) : (
              <>
                {cd && !cd.over && b.paymentStatus === 'pendiente' && (
                  <div className="timer">⏳ {t('Tienes {h} h {m} min para pagar; si no, la reserva se libera.', { h: cd.h, m: cd.m })}</div>
                )}
                {b.status === 'pending' && b.paymentStatus === 'pendiente' && (
                  <div className="note">🔒 {t('Pagas ahora y el dinero queda retenido en RESER-VE. La solicitud le llega al posadero en cuanto pagas; tiene 24 horas para aceptarla. Si no la acepta, te devolvemos el 100%.')}</div>
                )}
                {reported.length > 0 && (
                  <div className="note">🔎 {t('Recibimos tu reporte de pago. Lo verificamos en pocas horas y te avisamos por correo.')}</div>
                )}
                {b.discount > 0 && <div className="note">🎁 {t('Incluye tu descuento de bienvenida de {d} USDT.', { d: money(b.discount) })}</div>}
                {b.deposit != null && b.balanceAtPosada > 0 && (
                  <div className="note">💡 {t('Esta posada pide un anticipo: ahora pagas {d} USDT a RESER-VE y el resto ({r} USDT) en la posada al llegar.', { d: money(b.deposit), r: money(b.balanceAtPosada) })}</div>
                )}
                {data.pending > 0 && (
                  <>
                    <h2>{t('1. Elige cómo pagar')}</h2>
                    <div className="methods">
                      {data.accounts.map(a => {
                        const mi = METHODS.find(m => m.key === a.metodo)
                        return <button type="button" key={a.metodo} className={`method${metodo === a.metodo ? ' on' : ''}`} onClick={() => setMetodo(a.metodo)}>{t(mi?.label ?? a.metodo)}{mi?.bs ? <small>Bs</small> : a.metodo === 'sepa' ? <small>EUR</small> : <small>USDT</small>}</button>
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
                                <div className="muted small">= {money(amountNum)} USDT × {t('tasa USDT/Bs')} {bs(data.rate!.usd)}</div>
                                <div className="muted small">{t('Tasa actualizada el {h} (hora de Venezuela).', { h: hora(data.rate!.at, data.rate!.fechaValor) })}</div>
                                <button type="button" className="copy" onClick={() => copy(bs(amountBs), 'monto')}>{copied === 'monto' ? t('¡Copiado!') : t('Copiar monto')}</button>
                              </>
                            ) : (
                              <>
                                {metodo === 'sepa' && data.eur ? (
                                  <>
                                    <div className="big">€ {eur(Math.ceil(amountNum * data.eur.eurPerUsdt * 100) / 100)}</div>
                                    <div className="muted small">= {money(amountNum)} USDT × {eur(data.eur.marketEurPerUsdt)} € {t('(cambio EUR/USDT de este momento)')} + {data.eur.feePct}% {t('de comisiones de transferencia y conversión')}</div>
                                    <div className="muted small">{t('Además, las comisiones de tu banco corren por tu cuenta: tiene que llegarnos este monto completo.')}</div>
                                    <div className="muted small">{t('Cambio calculado a las {h} (hora de Venezuela).', { h: hora(data.eur.at, '') })}</div>
                                  </>
                                ) : <div className="big">{money(amountNum)} USDT</div>}
                                {metodo === 'sepa' && !data.eur && <div className="muted small">{t('Transfiere el equivalente en euros; las comisiones de tu banco corren por tu cuenta.')}</div>}
                                {metodo === 'binance' && <div className="muted small">{t('Envía USDT por la red de Binance Pay (sin comisión).')}</div>}
                              </>
                            )}
                          </div>
                          {info.fields.map(f => acc.datos[f.key] ? (
                            <div className="row" key={f.key}>
                              <span>{t(f.label)}</span>
                              <b>{metodo === 'tarjeta' && f.key === 'enlace' ? <a href={acc.datos[f.key]} target="_blank" rel="noopener noreferrer" className="link">{t('Pagar con tarjeta →')}</a> : acc.datos[f.key]}</b>
                              {!(metodo === 'tarjeta' && f.key === 'enlace') && <button type="button" className="copy" onClick={() => copy(acc.datos[f.key], f.key)}>{copied === f.key ? '✓' : t('Copiar')}</button>}
                            </div>
                          ) : null)}
                          {info.bs && <div className="muted small" style={{ marginTop: '.6rem' }}>{t('La tasa se actualiza cada hora: paga ahora para mantener este monto.')}</div>}
                        </div>

                        <h2>{t('3. Avísanos que pagaste')}</h2>
                        <form onSubmit={submit}>
                          <div className="two">
                            <label>{t('Monto en USDT')}<input type="number" step="0.01" min="1" max={data.pending} value={amount} onChange={e => setAmount(e.target.value)} required /></label>
                            <label>{t('Número de referencia')}<input value={reference} onChange={e => setReference(e.target.value)} placeholder={t('Ej: 004512 o ID de la orden')} required minLength={3} maxLength={80} /></label>
                          </div>
                          <label>{t('Comprobante (captura de pantalla)')}
                            <input type="file" accept="image/*" onChange={async e => { const f = e.target.files?.[0]; if (f) setProof(await compress(f)) }} />
                          </label>
                          {proof && <img src={proof} alt="" className="proof" />}
                          {msg && msg !== 'ok' && <div className="warn ui-appear" role="alert">{msg}</div>}
                          {msg === 'ok' && <div className="ok ui-appear" role="status">✓ {t('¡Listo! Verificaremos tu pago y te avisaremos por correo.')}</div>}
                          <button className="btn" aria-busy={busy} disabled={busy || !reference || amountNum <= 0}>{busy ? <span style={{ display: 'inline-flex', alignItems: 'center', gap: '.55rem' }}><span className="btn-spinner" aria-hidden="true" />{t('Enviando…')}</span> : t('Ya pagué: enviar comprobante')}</button>
                        </form>
                      </>
                    )}
                  </>
                )}
              </>
            )}
          </div>

          {data.payments.length > 0 && (
            <div className="card">
              <h2 style={{ marginTop: 0 }}>{t('Tus pagos')}</h2>
              {data.payments.map(p => (
                <div className="pay" key={p.id}>
                  <div><b>{money(p.amountUsd)} USDT</b>{p.amountBs ? <span className="muted"> · Bs {bs(p.amountBs)}</span> : null}<div className="muted small">{t(METHODS.find(m => m.key === p.method)?.label ?? p.method)} · {t('Ref.')} {p.reference}</div>
                    {p.status === 'rechazado' && p.note && <div className="small" style={{ color: '#B42318' }}>{t('Motivo:')} {p.note}</div>}</div>
                  <span className={`badge ${p.status}`}>{p.status === 'confirmado' ? t('Verificado') : p.status === 'reportado' ? t('En verificación') : t('No verificado')}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <aside className="card side">
          {b.img && <img src={b.img} alt="" />}
          <div className="sum"><span>{t('Total de la reserva')}</span><b>{money(b.total)} USDT</b></div>
          {data.rate && <div className="sum muted small"><span>{t('En bolívares (tasa Binance)')}</span><span>Bs {bs(b.total * data.rate.usd)}</span></div>}
          {b.deposit != null && b.balanceAtPosada > 0 && <>
            <div className="sum"><span>{t('Anticipo (a RESER-VE)')}</span><b>{money(b.deposit)} USDT</b></div>
            <div className="sum muted small"><span>{t('Resto en la posada')}</span><span>{money(b.balanceAtPosada)} USDT</span></div>
          </>}
          <div className="sum"><span>{t('Pagado')}</span><b style={{ color: '#0E9F6E' }}>{money(data.paid)} USDT</b></div>
          <div className="sum total"><span>{t(b.deposit != null ? 'Por pagar ahora' : 'Por pagar')}</span><b>{money(data.pending)} USDT</b></div>
          <div className="shield">🛡️ {t('Pagas a RESER-VE, no a la posada. Si cancelas dentro del plazo que fija la posada, te devolvemos tu dinero según su política.')}</div>
          <Link href="/mis-reservas" className="link small">{t('← Volver a mis reservas')}</Link>
        </aside>
      </div>
    </Shell>
  )
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <>
      <style>{`
        body{background:#FDFBF7;font-family:var(--font-jakarta),'Plus Jakarta Sans',system-ui,sans-serif;color:#1A2B4C;margin:0}
        .nav{display:flex;justify-content:space-between;align-items:center;padding:1rem 1.5rem;background:white;border-bottom:1px solid rgba(26,43,76,.08)}
        .logo{font-weight:800;font-size:1.3rem;letter-spacing:-.04em;color:#1A2B4C;text-decoration:none}.logo span{color:#E67E22}
        .wrap{max-width:1040px;width:100%;box-sizing:border-box;margin:0 auto;padding:2rem 1.25rem 4rem}
        .grid{display:grid;grid-template-columns:1fr 320px;gap:1.25rem;align-items:start}
        @media(max-width:860px){.grid{grid-template-columns:1fr}.side{order:-1}}
        .card{background:white;border:1.5px solid rgba(26,43,76,.08);border-radius:10px;padding:1.4rem;margin-bottom:1rem}
        .eyebrow{font-size:0.74rem;font-weight:800;letter-spacing:0;color:#E67E22}
        h1{font-family:'Playfair Display',Georgia,serif;font-size:1.7rem;margin:.3rem 0 .3rem}
        h2{font-size:1rem;margin:1.5rem 0 .7rem}
        .muted{color:#5E6A7D}.small{font-size:.8rem}
        .steps{display:flex;gap:.4rem;margin:1.1rem 0;flex-wrap:wrap}
        .step{display:flex;align-items:center;gap:.4rem;font-size:.78rem;font-weight:600;color:#5E6A7D;background:#F6F2EC;padding:.35rem .7rem .35rem .35rem;border-radius:999px}
        .step span{width:20px;height:20px;border-radius:50%;background:white;display:flex;align-items:center;justify-content:center;font-size:.7rem}
        .step.done{color:#0E9F6E;background:rgba(14,159,110,.08)}.step.done span{background:#0E9F6E;color:white}
        .timer{background:rgba(230,126,34,.08);color:#92400e;border-radius:12px;padding:.7rem .9rem;font-size:.86rem;font-weight:600}
        .note{background:#F6F2EC;border-radius:12px;padding:.8rem .95rem;font-size:.86rem;margin:.6rem 0;line-height:1.5}
        .ok{background:rgba(14,159,110,.08);color:#067647;border-radius:12px;padding:.8rem .95rem;font-size:.88rem;font-weight:600;margin:.6rem 0}
        .warn{background:rgba(180,35,24,.06);color:#B42318;border-radius:12px;padding:.7rem .9rem;font-size:.86rem;margin:.6rem 0}
        .methods{display:flex;flex-wrap:wrap;gap:.5rem}
        .method{border:1.5px solid rgba(26,43,76,.12);background:white;border-radius:12px !important;padding:.7rem 1rem;font-weight:700;font-family:inherit;font-size:.88rem;cursor:pointer;color:#1A2B4C;display:flex;align-items:center;gap:.5rem}
        .method small{font-size:.65rem;font-weight:800;color:#5E6A7D;background:#F6F2EC;border-radius:6px;padding:.1rem .35rem}
        .method.on{border-color:#E67E22;background:rgba(230,126,34,.07);color:#C96510}
        .acct{border:1.5px dashed rgba(230,126,34,.45);border-radius:10px;padding:1rem 1.1rem;background:#FFFCF8}
        .amount{padding-bottom:.8rem;margin-bottom:.6rem;border-bottom:1px solid rgba(26,43,76,.08)}
        .big{font-family:'Playfair Display',Georgia,serif;font-size:2rem;font-weight:800}
        .row{display:flex;align-items:center;gap:.6rem;padding:.45rem 0;font-size:.9rem}
        .row span{color:#5E6A7D;min-width:150px}.row b{flex:1;word-break:break-all}
        .copy{border:1.5px solid rgba(26,43,76,.12);background:white;border-radius:8px !important;font-size:.74rem;font-weight:700;padding:.3rem .6rem;cursor:pointer;font-family:inherit;color:#1A2B4C}
        form label{display:block;font-size:0.74rem;font-weight:700;letter-spacing:0;color:#5E6A7D;margin-bottom:.8rem}
        form input{display:block;width:100%;margin-top:.35rem;padding:.75rem .9rem;border:1.5px solid rgba(26,43,76,.12);border-radius:10px;font-family:inherit;font-size:.92rem;box-sizing:border-box;text-transform:none;letter-spacing:0;color:#1A2B4C}
        .two{display:grid;grid-template-columns:1fr 1fr;gap:.8rem}@media(max-width:560px){.two{grid-template-columns:1fr}}
        .proof{max-width:180px;border-radius:10px;border:1px solid rgba(26,43,76,.1);margin-bottom:.8rem}
        .btn{width:100%;padding:.95rem;background:#E67E22;color:white;border:none;border-radius:12px !important;font-weight:800;font-size:.95rem;font-family:inherit;cursor:pointer}
        .btn:disabled{opacity:.55;cursor:not-allowed}
        .btn[aria-busy="true"]{opacity:1;cursor:progress}
        @media(hover:hover) and (pointer:fine){ .btn:hover:not(:disabled){background:#D9711A} .method:hover:not(.on),.copy:hover{border-color:rgba(26,43,76,.35)} }
        .method.on{transition:border-color 160ms ease,background-color 160ms ease,color 160ms ease}
        .side img{width:100%;height:150px;object-fit:cover;border-radius:12px;margin-bottom:.8rem}
        .sum{display:flex;justify-content:space-between;padding:.35rem 0;font-size:.9rem}
        .sum.total{border-top:1px solid rgba(26,43,76,.08);margin-top:.3rem;padding-top:.6rem;font-size:1rem}
        .shield{background:rgba(14,159,110,.06);border-radius:12px;padding:.75rem .85rem;font-size:.8rem;line-height:1.5;margin:.8rem 0}
        .link{color:#E67E22;font-weight:700;text-decoration:none}
        .pay{display:flex;justify-content:space-between;align-items:flex-start;gap:.6rem;padding:.65rem 0;border-bottom:1px solid rgba(26,43,76,.06)}
        .badge{font-size:.7rem;font-weight:800;padding:.25rem .55rem;border-radius:999px;white-space:nowrap}
        .badge.confirmado{background:rgba(14,159,110,.1);color:#067647}.badge.reportado{background:rgba(230,126,34,.1);color:#C96510}.badge.rechazado{background:rgba(180,35,24,.08);color:#B42318}
      `}</style>
      <nav className="nav"><Link href="/" className="logo">RESER<span>-VE</span></Link><NavUser /></nav>
      <div className="wrap">{children}</div>
    </>
  )
}
