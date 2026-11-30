'use client'

import { useCallback, useEffect, useState } from 'react'
import DashboardNav from '@/components/DashboardNav'
import { METHODS } from '@/lib/payments-client'

type Acc = { metodo: string; datos: Record<string, string> }
type Row = {
  id: number; code: string; posada: string; guest: string; checkIn: string; checkOut: string; status: string; paymentStatus: string
  total: number; commission: number; payoutUsd: number; payoutStatus: string; payableFrom: string
  payout: { method: string; reference: string | null; amountUsd: number; createdAt: string } | null
}
type Data = { posadas: { id: number; slug: string; nombre: string; datosPago: Acc[]; pagoModalidad: string; anticipoPct: number }[]; rows: Row[]; porRecibir: number; recibido: number }

const PAYOUT = METHODS.filter(m => ['zelle', 'binance', 'zinli', 'paypal', 'transferencia_usd'].includes(m.key)) // a las posadas se les paga en dólares
const money = (n: number) => '$' + n.toLocaleString('en-US', { maximumFractionDigits: 2 })

function estado(r: Row): { l: string; c: string } {
  if (r.status === 'cancelled' && r.paymentStatus !== 'reembolsado') return { l: 'Cancelada', c: 'gray' }
  if (r.paymentStatus === 'reembolsado' && r.payoutStatus === 'no_aplica') return { l: 'Reembolsada al huésped', c: 'gray' }
  if (r.payoutStatus === 'pagado') return { l: 'Te pagamos', c: 'green' }
  if (r.payoutStatus === 'pendiente') return { l: `Te pagamos el ${r.payableFrom}`, c: 'orange' }
  if (r.paymentStatus === 'reportado') return { l: 'Huésped pagó: verificando', c: 'orange' }
  return { l: 'Esperando el pago del huésped', c: 'gray' }
}

export default function PagosPosadero() {
  const [data, setData] = useState<Data | null>(null)
  const [edit, setEdit] = useState<Record<string, Acc[]>>({})
  const [saving, setSaving] = useState('')
  const [msg, setMsg] = useState<Record<string, string>>({})

  const load = useCallback(async () => {
    const r = await fetch('/api/host/payouts')
    if (!r.ok) return
    const d: Data = await r.json()
    setData(d)
    setEdit(Object.fromEntries(d.posadas.map(p => [p.slug, p.datosPago.length ? p.datosPago : [{ metodo: 'zelle', datos: {} }]])))
  }, [])
  useEffect(() => { load() }, [load])

  const [modo, setModo] = useState<Record<string, { m: string; pct: number }>>({})
  useEffect(() => { if (data) setModo(Object.fromEntries(data.posadas.map(p => [p.slug, { m: p.pagoModalidad, pct: p.anticipoPct }]))) }, [data])
  async function saveModo(slug: string, v: { m: string; pct: number }) {
    setModo(x => ({ ...x, [slug]: v }))
    const r = await fetch(`/api/posadas/${slug}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pagoModalidad: v.m, anticipoPct: v.pct }) })
    setMsg(m => ({ ...m, ['modo-' + slug]: r.ok ? '✓ Guardado' : 'No se pudo guardar' }))
    setTimeout(() => setMsg(m => ({ ...m, ['modo-' + slug]: '' })), 2500)
  }

  async function save(slug: string) {
    setSaving(slug)
    const r = await fetch(`/api/posadas/${slug}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ datosPago: edit[slug].filter(a => Object.values(a.datos).some(v => v.trim())) }) })
    setSaving('')
    setMsg(m => ({ ...m, [slug]: r.ok ? '✓ Guardado' : 'No se pudo guardar' }))
    setTimeout(() => setMsg(m => ({ ...m, [slug]: '' })), 2500)
  }

  const upd = (slug: string, i: number, v: Partial<Acc>) => setEdit(e => ({ ...e, [slug]: e[slug].map((a, j) => j === i ? { ...a, ...v } : a) }))

  return (
    <>
      <DashboardNav />
      <style>{`
        body{background:#FDFBF7;font-family:var(--font-jakarta),'Plus Jakarta Sans',system-ui,sans-serif;color:#1A2B4C;margin:0}
        .w{max-width:1050px;width:100%;box-sizing:border-box;margin:0 auto;padding:2rem 1.25rem 4rem}
        h1{font-family:'Playfair Display',Georgia,serif;font-size:1.9rem;margin:0 0 .3rem}
        .muted{color:#7A8699}.small{font-size:.8rem}
        .how{display:grid;grid-template-columns:repeat(4,1fr);gap:.6rem;margin:1.2rem 0}@media(max-width:760px){.how{grid-template-columns:1fr 1fr}}
        .how div{background:white;border:1.5px solid rgba(26,43,76,.08);border-radius:10px;padding:.8rem .9rem;font-size:.82rem;line-height:1.45}.how b{display:block;color:#E67E22;font-size:0.74rem;letter-spacing:0;margin-bottom:.2rem}
        .kpis{display:grid;grid-template-columns:1fr 1fr;gap:.8rem;margin-bottom:1.2rem}
        .kpi{background:white;border:1.5px solid rgba(26,43,76,.08);border-radius:10px;padding:1rem 1.1rem}.kpi span{font-size:0.74rem;font-weight:700;letter-spacing:0;color:#7A8699}.kpi b{display:block;font-size:1.6rem;margin-top:.2rem}
        .card{background:white;border:1.5px solid rgba(26,43,76,.08);border-radius:10px;padding:1.2rem;margin-bottom:1rem}
        .acc{display:flex;flex-wrap:wrap;gap:.5rem;align-items:center;padding:.5rem 0;border-bottom:1px dashed rgba(26,43,76,.08)}
        .acc select,.acc input{padding:.6rem .75rem;border:1.5px solid rgba(26,43,76,.12);border-radius:10px;font-family:inherit;font-size:.86rem}
        .acc input{flex:1;min-width:150px}
        .btn{background:#E67E22;color:white;border:none;padding:.65rem 1.1rem;border-radius:10px !important;font-weight:700;font-family:inherit;cursor:pointer}
        .lnk{background:none;border:none;color:#E67E22;font-weight:700;cursor:pointer;font-family:inherit;padding:0}
        .x{background:none;border:none;color:#B42318;cursor:pointer;font-size:1rem}
        table{width:100%;border-collapse:collapse;font-size:.85rem}th,td{text-align:left;padding:.6rem .5rem;border-bottom:1px solid rgba(26,43,76,.06);vertical-align:top}th{color:#7A8699;font-size:0.74rem;letter-spacing:0}
        .tag{font-size:.72rem;font-weight:700;padding:.2rem .55rem;border-radius:999px;white-space:nowrap}
        .tag.green{background:rgba(14,159,110,.1);color:#067647}.tag.orange{background:rgba(230,126,34,.12);color:#C96510}.tag.gray{background:#F0ECE6;color:#7A8699}
        .tablewrap{overflow-x:auto}
        .modes{display:grid;grid-template-columns:1fr 1fr;gap:.7rem}@media(max-width:700px){.modes{grid-template-columns:1fr}}
        .modes button{text-align:left;background:#FDFBF7;border:1.5px solid rgba(26,43,76,.1);border-radius:10px !important;padding:.9rem 1rem;font-family:inherit;color:#1A2B4C;cursor:pointer}
        .modes button.on{border-color:#E67E22;background:rgba(230,126,34,.06);box-shadow:0 0 0 3px rgba(230,126,34,.12)}
        .modes b{display:block;margin-bottom:.25rem}.modes span{font-size:.8rem;color:#5B6B82;line-height:1.45}.modes em{color:#0E9F6E;font-style:normal;font-weight:700}
        .pct{background:white;border:1.5px solid rgba(26,43,76,.12);padding:.4rem .9rem;font-weight:700;font-family:inherit;cursor:pointer;color:#1A2B4C}.pct.on{background:#1A2B4C;color:white;border-color:#1A2B4C}
      `}</style>
      <div className="w">
        <h1>Cobros</h1>
        <p className="muted" style={{ margin: 0 }}>El huésped le paga la reserva a RESER-VE y nosotros te pagamos a ti, sin que tengas que perseguir a nadie.</p>
        <div className="how">
          <div><b>1 · Confirmas</b>Aceptas la solicitud desde Reservas.</div>
          <div><b>2 · El huésped paga</b>A RESER-VE, en 24 h. Si no paga, la reserva se libera sola.</div>
          <div><b>3 · Llega tu huésped</b>La reserva ya está pagada y asegurada.</div>
          <div><b>4 · Te pagamos</b>Al recibir el dinero (o al vencer el plazo de cancelación): lo cobrado − 10% del total.</div>
        </div>
        {!data ? <p className="muted">Cargando…</p> : (
          <>
            <div className="kpis">
              <div className="kpi"><span>Por recibir</span><b style={{ color: '#C96510' }}>{money(data.porRecibir)}</b></div>
              <div className="kpi"><span>Recibido</span><b style={{ color: '#0E9F6E' }}>{money(data.recibido)}</b></div>
            </div>

            {data.posadas.map(p => { const v = modo[p.slug] ?? { m: p.pagoModalidad, pct: p.anticipoPct }; return (
              <div className="card" key={'modo' + p.slug}>
                <div style={{ fontWeight: 800 }}>¿Cómo te paga el huésped? · {p.nombre}</div>
                <p className="muted small" style={{ margin: '.3rem 0 .7rem' }}>Se aplica a las reservas que confirmes desde ahora.</p>
                <div className="modes">
                  <button className={v.m === 'completo' ? 'on' : ''} onClick={() => saveModo(p.slug, { ...v, m: 'completo' })}>
                    <b>Todo por RESER-VE</b><span>El huésped paga el 100% al reservar. Te transferimos todo (− 10%) al recibirlo, o al vencer el plazo para cancelar. <em>Recomendado.</em></span>
                  </button>
                  <button className={v.m === 'anticipo' ? 'on' : ''} onClick={() => saveModo(p.slug, { ...v, m: 'anticipo' })}>
                    <b>Anticipo + resto en la posada</b><span>El huésped paga un anticipo a RESER-VE y el resto te lo paga a ti al llegar (en USD o Bs, como acuerden). La comisión sale del anticipo.</span>
                  </button>
                </div>
                {v.m === 'anticipo' && (
                  <div style={{ display: 'flex', gap: '.5rem', alignItems: 'center', marginTop: '.7rem', flexWrap: 'wrap' }}>
                    <span className="small">Anticipo:</span>
                    {[30, 50].map(n => <button key={n} className={`pct${v.pct === n ? ' on' : ''}`} onClick={() => saveModo(p.slug, { ...v, pct: n })}>{n}%</button>)}
                    <span className="muted small">Al llegar, marca en la ficha de la reserva si te pagó el resto, si no pagó o si no se presentó.</span>
                  </div>
                )}
                {msg['modo-' + p.slug] && <div className="small" style={{ marginTop: '.5rem' }}>{msg['modo-' + p.slug]}</div>}
              </div>
            ) })}

            {data.posadas.map(p => (
              <div className="card" key={p.slug}>
                <div style={{ fontWeight: 800 }}>¿Dónde quieres recibir tus pagos? · {p.nombre}</div><div className="muted small">Te pagamos en dólares. Elige cómo prefieres recibirlo: Zelle, Binance (USDT), Zinli, PayPal o transferencia a una cuenta en dólares.</div>
                <p className="muted small" style={{ margin: '.3rem 0 .6rem' }}>Solo lo vemos nosotros. Puedes poner varias opciones; usamos la primera.</p>
                {(edit[p.slug] ?? []).map((a, i) => {
                  const m = PAYOUT.find(x => x.key === a.metodo) ?? PAYOUT[0]
                  return (
                    <div className="acc" key={i}>
                      <select value={a.metodo} onChange={e => upd(p.slug, i, { metodo: e.target.value, datos: {} })}>{PAYOUT.map(x => <option key={x.key} value={x.key}>{x.label}</option>)}</select>
                      {m.fields.map(f => <input key={f.key} placeholder={f.label} value={a.datos[f.key] ?? ''} onChange={e => upd(p.slug, i, { datos: { ...a.datos, [f.key]: e.target.value } })} />)}
                      {(edit[p.slug]?.length ?? 0) > 1 && <button className="x" title="Quitar" onClick={() => setEdit(e => ({ ...e, [p.slug]: e[p.slug].filter((_, j) => j !== i) }))}>✕</button>}
                    </div>
                  )
                })}
                <div style={{ display: 'flex', gap: '1rem', alignItems: 'center', marginTop: '.8rem' }}>
                  <button className="btn" disabled={saving === p.slug} onClick={() => save(p.slug)}>{saving === p.slug ? 'Guardando…' : 'Guardar'}</button>
                  {(edit[p.slug]?.length ?? 0) < 4 && <button className="lnk" onClick={() => setEdit(e => ({ ...e, [p.slug]: [...(e[p.slug] ?? []), { metodo: 'binance', datos: {} }] }))}>+ Agregar otra opción</button>}
                  {msg[p.slug] && <span className="small">{msg[p.slug]}</span>}
                </div>
              </div>
            ))}

            <div className="card">
              <div style={{ fontWeight: 800, marginBottom: '.6rem' }}>Reservas cobradas por RESER-VE</div>
              {data.rows.length === 0 ? <p className="muted small">Aquí verás cada reserva pagada, cuánto recibes y cuándo te lo pagamos.</p> : (
                <div className="tablewrap"><table><thead><tr><th>Reserva</th><th>Huésped</th><th>Llegada</th><th>Total</th><th>Comisión</th><th>Recibes</th><th>Estado</th></tr></thead><tbody>
                  {data.rows.map(r => { const e = estado(r); return (
                    <tr key={r.id}><td><b>{r.code}</b><div className="muted small">{r.posada}</div></td><td>{r.guest}</td><td>{r.checkIn}</td><td>{money(r.total)}</td><td className="muted">−{money(r.commission)}</td><td><b>{money(r.payoutUsd)}</b></td>
                      <td><span className={`tag ${e.c}`}>{e.l}</span>{r.payout && <div className="muted small">{METHODS.find(m => m.key === r.payout!.method)?.label} · ref. {r.payout.reference ?? '—'}</div>}</td></tr>
                  ) })}
                </tbody></table></div>
              )}
            </div>
          </>
        )}
      </div>
    </>
  )
}
