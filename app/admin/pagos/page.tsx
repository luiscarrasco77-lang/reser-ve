'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { METHODS } from '@/lib/payments-client'

type BookingCard = {
  id: number; code: string; status: string; paymentStatus: string; payoutStatus: string; total: number; deposit: number | null; payoutUsd: number | null; commission: number
  checkIn: string; checkOut: string; payDueAt: string | null; cancelledBy: string | null; posada: string; guest: string; guestEmail: string; host: string; hostEmail: string
  hostAccounts: { metodo: string; datos: Record<string, string> }[]
}
type Data = {
  porVerificar: { repetida: string[]; id: number; method: string; amountUsd: number; amountBs: number | null; rate: number | null; reference: string | null; hasProof: boolean; createdAt: string; booking: BookingCard | null }[]
  porLiquidar: (BookingCard & { payableFrom: string; due: boolean })[]
  reembolsos: (BookingCard & { paid: number; paidMethod: string | null; policy: string | null; refundPct: number; suggestedRefund: number; paidBs: boolean })[]
  esperandoPago: BookingCard[]
  historial: { id: number; kind: string; method: string; amountUsd: number; status: string; reference: string | null; code: string; createdAt: string }[]
  cuentas: { metodo: string; datos: Record<string, string>; activo: boolean }[]
  sepaRecargo?: number
  methods: { key: string; label: string; bs: boolean; fields: { key: string; label: string }[] }[]
  ganadoMes: number
}
type Tab = 'verificar' | 'liquidar' | 'esperando' | 'reembolsos' | 'historial' | 'cuentas'
const money = (n: number) => '$' + n.toLocaleString('en-US', { maximumFractionDigits: 2 })
const label = (k: string) => METHODS.find(m => m.key === k)?.label ?? k

export default function AdminPagos() {
  const [data, setData] = useState<Data | null>(null)
  const [tab, setTab] = useState<Tab>('verificar')
  const [busy, setBusy] = useState<string>('')
  const [proof, setProof] = useState<number | null>(null)
  const [form, setForm] = useState<Record<string, { method: string; reference: string; amount?: string; payHost?: boolean }>>({})
  const [cuentas, setCuentas] = useState<Data['cuentas']>([])
  const [saved, setSaved] = useState(false)

  const load = useCallback(async () => {
    const r = await fetch('/api/admin/payments')
    if (r.status === 403) { location.href = '/login?callbackUrl=/admin/pagos'; return }
    const d: Data = await r.json()
    setData(d)
    setCuentas(d.methods.map(m => d.cuentas.find(c => c.metodo === m.key) ?? { metodo: m.key, datos: {}, activo: false }))
  }, [])
  useEffect(() => { load() }, [load])

  async function act(body: Record<string, unknown>, key: string): Promise<boolean> {
    setBusy(key)
    const r = await fetch('/api/admin/payments', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    const d = await r.json().catch(() => ({}))
    setBusy('')
    if (!r.ok && d.duplicada && confirm(`${d.error} Comprueba en la cuenta que llegaron DOS pagos distintos.\n\n¿Confirmarlo de todas formas?`)) return act({ ...body, force: true }, key)
    if (!r.ok) { if (!d.duplicada) alert(d.error ?? 'No se pudo completar'); return false }
    await load()
    return true
  }

  if (!data) return <Page><p style={{ color: '#5E6A7D' }}>Cargando…</p></Page>
  const tabs: { k: Tab; l: string; n?: number }[] = [
    { k: 'verificar', l: 'Por verificar', n: data.porVerificar.length },
    { k: 'liquidar', l: 'Pagar a posaderos', n: data.porLiquidar.filter(x => x.due).length },
    { k: 'esperando', l: 'Esperando pago', n: data.esperandoPago.length },
    { k: 'reembolsos', l: 'Reembolsos', n: data.reembolsos.length },
    { k: 'historial', l: 'Historial' },
    { k: 'cuentas', l: 'Cuentas de cobro' },
  ]
  const f = (k: string) => form[k] ?? { method: '', reference: '' }
  const setF = (k: string, v: Partial<{ method: string; reference: string; amount: string; payHost: boolean }>) => setForm(prev => ({ ...prev, [k]: { ...f(k), ...v } }))

  return (
    <Page>
      <div className="kpis">
        <div className="kpi"><span>Por verificar</span><b>{data.porVerificar.length}</b></div>
        <div className="kpi"><span>A pagar a posaderos (vencidos)</span><b>{money(data.porLiquidar.filter(x => x.due).reduce((s, x) => s + (x.payoutUsd ?? 0), 0))}</b></div>
        <div className="kpi"><span>Comisión del mes (llegadas pagadas)</span><b style={{ color: '#0E9F6E' }}>{money(data.ganadoMes)}</b></div>
      </div>
      {data.cuentas.filter(c => c.activo).length === 0 && <div className="warn">⚠️ Todavía no hay cuentas de cobro activas: los huéspedes no pueden pagar. Configúralas en <b>Cuentas de cobro</b>.</div>}
      <div className="tabs">{tabs.map(t => <button key={t.k} className={tab === t.k ? 'on' : ''} onClick={() => setTab(t.k)}>{t.l}{t.n ? <span>{t.n}</span> : null}</button>)}</div>

      {tab === 'verificar' && (data.porVerificar.length === 0 ? <Empty>No hay pagos por verificar.</Empty> : data.porVerificar.map(p => (
        <div className="card" key={p.id}>
          <div className="head"><div><b>{money(p.amountUsd)}</b>{p.amountBs ? <span className="muted"> · Bs {p.amountBs.toLocaleString('es-VE')} (tasa {p.rate})</span> : null}<div className="muted small">{p.method} · Ref. <b>{p.reference}</b> · {new Date(p.createdAt).toLocaleString('es-VE')}</div></div>
            {p.hasProof && <button className="ghost" onClick={() => setProof(proof === p.id ? null : p.id)}>{proof === p.id ? 'Ocultar comprobante' : 'Ver comprobante'}</button>}</div>
          {p.booking && <div className="muted small">{p.booking.code} · {p.booking.posada} · {p.booking.guest} ({p.booking.guestEmail}) · Total {money(p.booking.total)}{p.booking.deposit != null && <> · <b>anticipo {money(p.booking.deposit)}</b> (resto en la posada)</>}</div>}
          {proof === p.id && <img src={`/api/payments/${p.id}/proof`} alt="Comprobante" className="proof" />}
          {p.repetida.length > 0 && <div className="warn small">⚠️ Esta referencia también aparece en <b>{p.repetida.join(', ')}</b>. Puede ser el mismo comprobante usado dos veces.</div>}
          <div className="note small">Revisa que el pago esté en la cuenta (monto y referencia) antes de confirmarlo.</div>
          <div className="actions">
            <button className="ok" disabled={!!busy} onClick={() => act({ action: 'confirm', paymentId: p.id }, `c${p.id}`)}>{busy === `c${p.id}` ? 'Confirmando…' : '✓ Confirmar pago recibido'}</button>
            <button className="no" disabled={!!busy} onClick={() => { const reason = prompt('¿Por qué no se pudo verificar? (se le enviará al huésped)'); if (reason) act({ action: 'reject', paymentId: p.id, reason }, `r${p.id}`) }}>No lo encuentro</button>
          </div>
        </div>
      )))}

      {tab === 'liquidar' && (data.porLiquidar.length === 0 ? <Empty>No hay pagos pendientes a posaderos.</Empty> : data.porLiquidar.map(b => (
        <div className={`card${b.due ? '' : ' later'}`} key={b.id}>
          <div className="head"><div><b>{money(b.payoutUsd ?? 0)}</b> para <b>{b.host}</b> <span className="muted">({b.hostEmail})</span><div className="muted small">{b.code} · {b.posada} · llegada {b.checkIn} · {b.deposit != null ? <>anticipo {money(b.deposit)} de {money(b.total)}</> : <>total {money(b.total)}</>} − comisión {money(b.commission)}</div></div>
            <span className={`pill ${b.due ? 'due' : ''}`}>{b.due ? 'Pagar ya' : `Desde el ${b.payableFrom}`}</span></div>
          {b.hostAccounts.length === 0 ? <div className="warn small">El posadero no ha indicado dónde recibir sus pagos (Panel → Pagos). Escríbele.</div> : (
            <div className="accts">{b.hostAccounts.map((a, i) => <div key={i}><b>{label(a.metodo)}</b>{Object.entries(a.datos).filter(([, v]) => v).map(([k, v]) => <div key={k} className="small"><span className="muted">{k}:</span> {v}</div>)}</div>)}</div>
          )}
          <div className="actions">
            <select value={f(`l${b.id}`).method} onChange={e => setF(`l${b.id}`, { method: e.target.value })}><option value="">Método usado…</option>{['zelle', 'binance', 'pago_movil', 'transferencia'].map(k => <option key={k} value={k}>{label(k)}</option>)}</select>
            <input placeholder="Referencia" value={f(`l${b.id}`).reference} onChange={e => setF(`l${b.id}`, { reference: e.target.value })} />
            <button className="ok" disabled={!!busy || !b.due || !f(`l${b.id}`).method} title={b.due ? undefined : `Se paga 24 h después de la llegada: desde el ${b.payableFrom}`} onClick={() => act({ action: 'payout', bookingId: b.id, method: f(`l${b.id}`).method, reference: f(`l${b.id}`).reference }, `l${b.id}`)}>Marcar como pagado</button>
          </div>
        </div>
      )))}

      {tab === 'esperando' && (data.esperandoPago.length === 0 ? <Empty>No hay reservas esperando pago.</Empty> : data.esperandoPago.map(b => (
        <div className="card" key={b.id}><b>{b.code}</b> · {b.posada} · {b.guest} ({b.guestEmail}) · {money(b.deposit ?? b.total)}{b.deposit != null && <span className="muted"> (anticipo)</span>}<div className="muted small">Vence: {b.payDueAt ? new Date(b.payDueAt).toLocaleString('es-VE') : '—'} · si no paga, se cancela sola.</div></div>
      )))}

      {tab === 'reembolsos' && (data.reembolsos.length === 0 ? <Empty>No hay reembolsos pendientes.</Empty> : data.reembolsos.map(b => (
        <div className="card" key={b.id}>
          <div className="head">
            <div><div className="tit">Devolver {money(b.suggestedRefund)} a {b.guest}</div><div className="muted small">{b.posada} · {b.code} · {b.guestEmail}</div></div>
            <span className="pill">{b.refundPct}% de {money(b.paid)}</span>
          </div>
          <div className="small" style={{ lineHeight: 1.55 }}>
            <b>Canceló {b.cancelledBy === 'guest' ? 'el viajero' : b.cancelledBy === 'host' ? 'la posada' : b.cancelledBy === 'admin' ? 'el equipo de RESER-VE' : 'el sistema (la posada no respondió)'}.</b>{' '}
            {b.cancelledBy === 'guest' ? <>Política: {(b.policy ?? 'sin política').replace(/^Cancelación:\s*/, '')}.</> : 'Se devuelve todo.'}
            {b.paidMethod && <> Devuelve por {label(b.paidMethod)}{b.paidBs ? ', en bolívares por el mismo monto en Bs' : ''}, igual que pagó.</>}
            {b.paidMethod === 'tarjeta' && ' La comisión del procesador no se recupera y se le descuenta a la posada.'}
          </div>
          <div className="actions">
            <input type="number" placeholder="Monto a devolver (USD)" value={f(`r${b.id}`).amount ?? String(b.suggestedRefund)} onChange={e => setF(`r${b.id}`, { amount: e.target.value })} />
            <select value={f(`r${b.id}`).method || b.paidMethod || ''} onChange={e => setF(`r${b.id}`, { method: e.target.value })}><option value="">Método…</option>{['zelle', 'pago_movil', 'transferencia', 'binance', 'tarjeta', 'sepa'].map(k => <option key={k} value={k}>{label(k)}</option>)}</select>
            <input placeholder="Referencia" value={f(`r${b.id}`).reference} onChange={e => setF(`r${b.id}`, { reference: e.target.value })} />
            {b.cancelledBy === 'guest' && b.refundPct < 100 && <label className="small"><input type="checkbox" checked={f(`r${b.id}`).payHost ?? true} onChange={e => setF(`r${b.id}`, { payHost: e.target.checked })} /> La posada cobra la penalidad (lo no devuelto, menos comisión)</label>}
            <button className="ok" disabled={!!busy || !(f(`r${b.id}`).method || b.paidMethod) || (f(`r${b.id}`).amount ?? String(b.suggestedRefund)) === ''} onClick={() => act({ action: 'refund', bookingId: b.id, amountUsd: Number(f(`r${b.id}`).amount ?? b.suggestedRefund), method: f(`r${b.id}`).method || b.paidMethod, reference: f(`r${b.id}`).reference, payHost: b.cancelledBy === 'guest' && b.refundPct < 100 && (f(`r${b.id}`).payHost ?? true) }, `rf${b.id}`)}>{Number(f(`r${b.id}`).amount ?? b.suggestedRefund) === 0 ? 'Cerrar sin devolución' : 'Registrar reembolso'}</button>
          </div>
        </div>
      )))}

      {tab === 'historial' && (
        <div className="card"><table><thead><tr><th>Fecha</th><th>Tipo</th><th>Reserva</th><th>Método</th><th>Monto</th><th>Ref.</th><th>Estado</th></tr></thead><tbody>
          {data.historial.map(h => <tr key={h.id}><td>{new Date(h.createdAt).toLocaleDateString('es-VE')}</td><td>{h.kind === 'cobro' ? 'Cobro' : h.kind === 'liquidacion' ? 'Pago a posada' : 'Reembolso'}</td><td>{h.code}</td><td>{h.method}</td><td>{money(h.amountUsd)}</td><td>{h.reference ?? '—'}</td><td>{h.status}</td></tr>)}
        </tbody></table></div>
      )}

      {tab === 'cuentas' && (
        <div className="card">
          <p className="muted small" style={{ marginTop: 0 }}>Estas son las cuentas donde los huéspedes le pagan a RESER-VE. Solo se muestran las activas. Usa cuentas a nombre de la empresa en cuanto existan.</p>
          <div className="note small" style={{ marginBottom: '1rem' }}>
            <b>Transferencia en Europa (SEPA):</b> el viajero paga en euros al cambio EUR/USDT de Binance del momento más este recargo, que cubre las comisiones del banco y de la conversión a USD (RESER-VE no asume ninguna).
            <div style={{ display: 'flex', gap: '.5rem', alignItems: 'center', marginTop: '.5rem' }}>
              <input type="number" step="0.1" min="0" max="15" defaultValue={data.sepaRecargo ?? 3} id="sepa-recargo" style={{ width: 90 }} /> %
              <button className="ok" disabled={!!busy} onClick={() => act({ action: 'sepa_recargo', value: Number((document.getElementById('sepa-recargo') as HTMLInputElement).value) }, 'sepa')}>Guardar recargo</button>
            </div>
          </div>
          {cuentas.map((c, i) => {
            const m = data.methods.find(x => x.key === c.metodo)!
            return (
              <div key={c.metodo} className="acct">
                <label className="tog"><input type="checkbox" checked={c.activo} onChange={e => setCuentas(cs => cs.map((x, j) => j === i ? { ...x, activo: e.target.checked } : x))} /> <b>{m.label}</b> {m.bs ? <span className="muted small">(cobro en bolívares a tasa Binance del día)</span> : <span className="muted small">(cobro en USD)</span>}</label>
                <div className="fields">{m.fields.map(fl => <input key={fl.key} placeholder={fl.label} value={c.datos[fl.key] ?? ''} onChange={e => setCuentas(cs => cs.map((x, j) => j === i ? { ...x, datos: { ...x.datos, [fl.key]: e.target.value } } : x))} />)}</div>
              </div>
            )
          })}
          <button className="ok" onClick={async () => { if (await act({ action: 'accounts', accounts: cuentas }, 'acc')) { setSaved(true); setTimeout(() => setSaved(false), 2000) } }}>{saved ? '✓ Guardado' : 'Guardar cuentas'}</button>
        </div>
      )}
    </Page>
  )
}

function Empty({ children }: { children: React.ReactNode }) { return <div className="card muted">{children}</div> }

function Page({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ minHeight: '100vh', background: '#fff', fontFamily: "var(--font-jakarta),'Plus Jakarta Sans',system-ui,sans-serif", color: '#1A2B4C' }}>
      <style>{`
        .wrapA{max-width:1100px;width:100%;box-sizing:border-box;margin:0 auto;padding:2rem 1.25rem 4rem}
        .muted{color:#5E6A7D}.small{font-size:.8rem}
        .kpis{display:grid;grid-template-columns:repeat(3,1fr);gap:.8rem;margin:1rem 0}@media(max-width:700px){.kpis{grid-template-columns:1fr}}
        .kpi{background:white;border:1.5px solid rgba(26,43,76,.08);border-radius:10px;padding:1rem}.kpi span{display:block;font-size:0.74rem;font-weight:700;letter-spacing:0;color:#5E6A7D}.kpi b{font-size:1.5rem}
        .tabs{display:flex;gap:.4rem;flex-wrap:wrap;margin:1rem 0}
        .tabs button{border:1.5px solid rgba(26,43,76,.12);background:white;padding:.5rem .9rem;border-radius:999px !important;font-weight:700;font-size:.84rem;cursor:pointer;font-family:inherit;color:#1A2B4C;display:flex;gap:.4rem;align-items:center}
        .tabs button.on{background:#1A2B4C;color:white;border-color:#1A2B4C}
        .tabs button span{background:#E67E22;color:white;border-radius:999px;font-size:.7rem;padding:.05rem .45rem}
        .card{background:white;border:1.5px solid rgba(26,43,76,.08);border-radius:10px;padding:1rem 1.1rem;margin-bottom:.8rem}
        .card.later{opacity:.7}
        .head{display:flex;justify-content:space-between;gap:1rem;align-items:flex-start;margin-bottom:.4rem}
        .actions{display:flex;flex-wrap:wrap;gap:.5rem;margin-top:.8rem;align-items:center}
        .actions input,.actions select,.fields input{padding:.55rem .7rem;border:1.5px solid rgba(26,43,76,.12);border-radius:10px;font-family:inherit;font-size:.85rem}
        button.ok{background:#0E9F6E;color:white;border:none;padding:.6rem 1rem;border-radius:10px !important;font-weight:700;cursor:pointer;font-family:inherit}
        button.no{background:white;color:#B42318;border:1.5px solid rgba(180,35,24,.3);padding:.55rem .9rem;border-radius:10px !important;font-weight:700;cursor:pointer;font-family:inherit}
        button.ghost{background:none;border:1.5px solid rgba(26,43,76,.12);padding:.4rem .7rem;border-radius:8px !important;font-size:.78rem;font-weight:700;cursor:pointer;font-family:inherit}
        button:disabled{opacity:.5;cursor:not-allowed}
        .proof{max-width:420px;width:100%;border-radius:10px;border:1px solid rgba(26,43,76,.1);margin:.6rem 0}
        .note{background:#F6F2EC;border-radius:10px;padding:.5rem .7rem;margin-top:.5rem}
        .warn{background:rgba(180,35,24,.06);color:#B42318;border-radius:10px;padding:.7rem .9rem;margin:.6rem 0;font-size:.88rem}
        .pill{font-size:.72rem;font-weight:800;padding:.25rem .6rem;border-radius:999px;background:#F6F2EC;color:#5E6A7D;white-space:nowrap}.pill.due{background:rgba(230,126,34,.12);color:#C96510}
        .accts{display:flex;gap:1.2rem;flex-wrap:wrap;background:#FFFCF8;border:1px dashed rgba(230,126,34,.4);border-radius:10px;padding:.6rem .8rem;margin-top:.5rem;font-size:.85rem}
        .acct{border-bottom:1px solid rgba(26,43,76,.06);padding:.8rem 0}
        .tog{display:flex;gap:.5rem;align-items:center;margin-bottom:.5rem}
        .fields{display:flex;flex-wrap:wrap;gap:.5rem}.fields input{flex:1;min-width:180px}
        table{width:100%;border-collapse:collapse;font-size:.84rem}th,td{text-align:left;padding:.5rem;border-bottom:1px solid rgba(26,43,76,.06)}th{color:#5E6A7D;font-size:.72rem;text-transform:uppercase}

        .wrapA{max-width:1080px;padding-top:2.5rem}
        .small{font-size:.9rem}
        .kpis{gap:0;border:1px solid #E7E5E0;border-radius:16px;margin:1.75rem 0}
        .kpi{border:none;border-radius:0;background:none;padding:1.3rem 1.5rem}.kpi+.kpi{border-left:1px solid #E7E5E0}
        .kpi span{font-size:.9rem;font-weight:500}.kpi b{font-size:1.7rem;letter-spacing:-.02em}
        .tabs{gap:1.6rem;border-bottom:1px solid #E7E5E0;margin:0 0 1.5rem;flex-wrap:nowrap;overflow-x:auto}
        .tabs button{border:none;background:none;border-radius:0 !important;padding:.9rem 0;font-size:.95rem;font-weight:600;color:#5E6A7D;white-space:nowrap;border-bottom:2px solid transparent}
        .tabs button.on{background:none;color:#1A2B4C;border-bottom-color:#1A2B4C}
        .card{border:1px solid #E7E5E0;border-radius:16px;padding:1.4rem 1.5rem;margin-bottom:1rem}
        .tit{font-size:1.15rem;font-weight:700;letter-spacing:-.01em;margin-bottom:.15rem}
        .note{background:#F7F5F1;padding:.8rem 1rem}
        .actions{margin-top:1.1rem;gap:.7rem}
        .actions input:not([type=checkbox]),.actions select,.fields input{border:1px solid #B9BFCA;padding:.75rem .9rem;font-size:.95rem;min-height:46px;background:#fff;color:#1A2B4C}
        .actions label{display:flex;align-items:center;gap:.5rem;width:100%}.actions input[type=checkbox]{width:18px;height:18px;accent-color:#1A2B4C}
        button.ok{background:#1A2B4C;min-height:46px;padding:.7rem 1.3rem;font-size:.95rem}
        button.no{border:none;background:none;text-decoration:underline;text-underline-offset:3px}
        .pill{font-size:.85rem;font-weight:600;padding:.35rem .75rem}
        @media(max-width:700px){.kpi+.kpi{border-left:none;border-top:1px solid #E7E5E0}.actions>*{width:100%}}
      `}</style>
      <div className="wrapA">
        <Link href="/admin" style={{ color: '#5E6A7D', textDecoration: 'none', fontSize: '.85rem' }}>← Volver al panel</Link>
        <h1 style={{ fontSize: '2rem', letterSpacing: '-.03em', margin: '1rem 0 .4rem' }}>Cobros y pagos</h1>
        <p className="muted" style={{ margin: 0, fontSize: '.88rem' }}>El huésped paga a RESER-VE; tú verificas el pago y le pagas a la posada su parte (total − comisión) 24 horas después de la llegada.</p>
        {children}
      </div>
    </div>
  )
}
