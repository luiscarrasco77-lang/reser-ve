'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import DateInput from '@/components/DateInput'
import { useRouter, useSearchParams } from 'next/navigation'
import { CHANNELS, channel } from '@/lib/channels'
import { METHODS } from '@/lib/payments-client'

// ─── Tipos (espejo de lib/pms.ts) ─────────────────────────────────────────────
export type Room = { id: number; name: string; capacity: number; sort: number; housekeeping: string; tipo?: string | null; precio?: number | null }
export type Res = {
  key: string; kind: 'reserve' | 'manual' | 'ical' | 'cierre'; id: number; code: string | null
  start: string; end: string; nights: number; rooms: number; roomIds: number[]
  guestName: string; guestPhone: string | null; guestEmail: string | null; guestDoc: string | null; guests: number | null
  source: string; status: 'solicitud' | 'confirmada' | 'en_casa' | 'salio' | 'cancelada'
  totalUsd: number | null; incomeUsd: number | null; paidUsd: number; balanceUsd: number; paymentStatus: string
  notes: string | null; createdAt: string
  feedId: number | null; depositUsd: number | null; balanceStatus: string
}
export type PmsData = {
  posadas: { slug: string; nombre: string; status: string; isDemo?: boolean }[]
  posada: { slug: string; nombre: string; habitaciones: number; capacidad: number; precio: number; precioModo?: string; alojamiento?: string; extras?: { id: string; nombre: string; precio: number; unidad: string; desc?: string }[] } | null
  isAdmin?: boolean
  rooms: Room[]; reservations: Res[]
  rate: { usd: number; eur: number | null; fechaValor: string } | null
}

// ─── Utilidades ───────────────────────────────────────────────────────────────
export const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
export const DOW = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb']
export const todayVE = () => new Date(Date.now() - 4 * 3600_000).toISOString().slice(0, 10)
export function addDays(d: string, n: number) { const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10) }
export function fmtDay(d: string, withYear = false) { const [y, m, day] = d.split('-').map(Number); return `${day} ${MONTHS[m - 1].slice(0, 3)}${withYear ? ` ${y}` : ''}` }
export const usd = (n: number | null | undefined) => n == null ? '—' : '$' + n.toLocaleString('en-US', { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 })
export const bs = (n: number) => 'Bs ' + n.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
export const SOURCES = CHANNELS.filter(c => !['reserve', 'google', 'cerrado'].includes(c.key))
export const STATUS: Record<Res['status'], { l: string; c: string; bg: string }> = {
  solicitud: { l: 'Solicitud', c: '#B54708', bg: 'rgba(245,158,11,.12)' },
  confirmada: { l: 'Confirmada', c: '#1A2B4C', bg: 'rgba(26,43,76,.07)' },
  en_casa: { l: 'En casa', c: '#067647', bg: 'rgba(14,159,110,.12)' },
  salio: { l: 'Salió', c: '#7A8699', bg: '#F0ECE6' },
  cancelada: { l: 'Cancelada', c: '#B42318', bg: 'rgba(180,35,24,.08)' },
}
// Motivos rápidos para bloquear habitaciones.
export const BLOCK_REASONS = ['Limpieza', 'Mantenimiento', 'Reparación', 'Uso personal', 'Vacaciones']
export const resColor = (r: Res) => r.kind === 'cierre' ? '#1A2B4C' : channel(r.source).color

// Datos de recepción para una posada y un rango (o todo, sin rango).
export function usePms(range?: { from: string; to: string }) {
  const sp = useSearchParams()
  const router = useRouter()
  const slug = sp.get('posada') ?? ''
  const [data, setData] = useState<PmsData | null>(null)
  const [loading, setLoading] = useState(true)
  const from = range?.from, to = range?.to
  const load = useCallback(async () => {
    setLoading(true)
    const q = new URLSearchParams({ ...(slug ? { posada: slug } : {}), ...(from && to ? { from, to } : {}) })
    const r = await fetch(`/api/host/pms?${q}`).catch(() => null)
    if (r?.status === 401) { location.href = `/login?callbackUrl=${encodeURIComponent(location.pathname)}`; return }
    setData(r?.ok ? await r.json() : null)
    setLoading(false)
  }, [slug, from, to])
  useEffect(() => { load() }, [load])
  const setPosada = (s: string) => { const q = new URLSearchParams(sp.toString()); q.set('posada', s); router.push(`?${q}`) }
  return { data, loading, reload: load, slug: data?.posada?.slug ?? slug, setPosada }
}

export function PosadaPicker({ data, onChange }: { data: PmsData; onChange: (s: string) => void }) {
  if (data.posadas.length <= 1) return <div className="pms-posada">{data.posada?.nombre}</div>
  return (
    <select className="pms-select" value={data.posada?.slug} onChange={e => onChange(e.target.value)}>
      {data.posadas.map(p => <option key={p.slug} value={p.slug}>{p.nombre}{p.isDemo ? ' (demo)' : ''}</option>)}
    </select>
  )
}

// ─── Estilos comunes del módulo ───────────────────────────────────────────────
export function PmsStyles() {
  return <style>{`
    body{background:#FDFBF7;font-family:var(--font-jakarta),'Plus Jakarta Sans',system-ui,sans-serif;color:#1A2B4C;margin:0}
    .pms{max-width:1320px;width:100%;box-sizing:border-box;margin:0 auto;padding:1.5rem 1.25rem 4rem;min-width:0}
    .pms-head{display:flex;align-items:center;justify-content:space-between;gap:1rem;flex-wrap:wrap;margin-bottom:1.1rem}
    .pms-head h1{font-family:'Playfair Display',Georgia,serif;font-size:1.8rem;margin:0}
    .pms-sub{color:#7A8699;font-size:.86rem;margin:.2rem 0 0}
    .pms-posada{font-weight:700;color:#7A8699}
    .pms-select,.pms-in{padding:.6rem .75rem;border:1.5px solid rgba(26,43,76,.12);border-radius:10px;font-family:inherit;font-size:.88rem;background:white;color:#1A2B4C;box-sizing:border-box}
    .pms-btn{background:#E67E22;color:white;border:none;padding:.65rem 1.1rem;border-radius:10px !important;font-weight:700;font-family:inherit;font-size:.88rem;cursor:pointer;white-space:nowrap}
    .pms-btn.dark{background:#1A2B4C}.pms-btn.green{background:#0E9F6E}.pms-btn.ghost{background:white;color:#1A2B4C;border:1.5px solid rgba(26,43,76,.14)}
    .pms-btn.red{background:white;color:#B42318;border:1.5px solid rgba(180,35,24,.3)}
    .pms-btn:disabled{opacity:.5;cursor:not-allowed}
    .pms-card{background:white;border:1.5px solid rgba(26,43,76,.08);border-radius:10px;padding:1.1rem 1.2rem}
    .pms-muted{color:#7A8699}.pms-small{font-size:.8rem}
    .pms-tag{display:inline-block;font-size:.7rem;font-weight:800;padding:.2rem .55rem;border-radius:999px;white-space:nowrap}
    .pms-dot{display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:.35rem;vertical-align:middle}
    .pms-overlay{position:fixed;inset:0;background:rgba(15,27,48,.45);z-index:900;display:flex;justify-content:flex-end}
    .pms-drawer{background:white;width:min(560px,100vw);height:100vh;overflow-y:auto;padding:1.4rem 1.4rem 3rem;box-sizing:border-box;box-shadow:-20px 0 60px rgba(15,27,48,.2)}
    .pms-drawer h2{font-family:'Playfair Display',Georgia,serif;font-size:1.45rem;margin:.2rem 0 .2rem}
    .pms-x{background:none;border:none;font-size:1.3rem;cursor:pointer;color:#7A8699;float:right}
    .pms-grid2{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:.7rem}.pms-grid2>*{min-width:0}.pms-grid2 select{width:100%}@media(max-width:560px){.pms-grid2{grid-template-columns:1fr}}
    .pms-field{display:block;font-size:0.74rem;font-weight:800;letter-spacing:0;color:#7A8699;margin-bottom:.75rem}
    .pms-req{color:#B42318;font-weight:800}
    .pms-req-note{font-weight:500;text-transform:none;letter-spacing:0;color:#7A8699;font-size:.78rem}
    .pms-field .pms-in,.pms-field .pms-select{display:block;width:100%;margin-top:.3rem;text-transform:none;letter-spacing:0;font-weight:500}
    .pms-sec{font-size:0.78rem;font-weight:800;letter-spacing:0;color:#E67E22;margin:1.3rem 0 .6rem}
    .pms-row{display:flex;justify-content:space-between;gap:.8rem;padding:.45rem 0;border-bottom:1px solid rgba(26,43,76,.06);font-size:.88rem}
    .pms-row span:first-child{color:#7A8699}
    .pms-chips{display:flex;flex-wrap:wrap;gap:.4rem}
    .pms-chip{border:1.5px solid rgba(26,43,76,.12);background:white;border-radius:999px !important;padding:.4rem .75rem;font-size:.8rem;font-weight:600;cursor:pointer;font-family:inherit;color:#1A2B4C}
    .pms-chip.on{background:#1A2B4C;color:white;border-color:#1A2B4C}
    .pms-err{background:rgba(180,35,24,.07);color:#B42318;border-radius:10px;padding:.65rem .8rem;font-size:.85rem;margin:.6rem 0}
    .pms-ok{background:rgba(14,159,110,.08);color:#067647;border-radius:10px;padding:.65rem .8rem;font-size:.85rem;margin:.6rem 0}
    .pms-actions{display:flex;flex-wrap:wrap;gap:.5rem;margin-top:1rem}
    .pms-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:.7rem;margin-bottom:1rem}
    .pms-kpi{background:white;border:1.5px solid rgba(26,43,76,.08);border-radius:10px;padding:.9rem 1rem}
    .pms-kpi span{display:block;font-size:0.74rem;font-weight:800;letter-spacing:0;color:#7A8699}
    .pms-kpi b{display:block;font-size:1.55rem;margin-top:.15rem}
    .pms-kpi small{color:#7A8699;font-size:.75rem}
    table.pms-t{width:100%;border-collapse:collapse;font-size:.86rem}
    .pms-t *,.pms-row,.pms-row *{border-radius:0}
    .pms-t th{text-align:left;font-size:0.74rem;letter-spacing:0;color:#7A8699;padding:.55rem .6rem;border-bottom:1.5px solid rgba(26,43,76,.08);white-space:nowrap}
    .pms-t td{padding:.65rem .6rem;border-bottom:1px solid rgba(26,43,76,.06);vertical-align:middle}
    .pms-t tr.click{cursor:pointer}.pms-t tr.click:hover td{background:rgba(230,126,34,.04)}
  `}</style>
}

// ─── Formulario de reserva (nueva o editar) ───────────────────────────────────
type FormState = {
  kind: 'reserva' | 'cierre'; start: string; end: string; roomIds: number[]; guestName: string; guestPhone: string; guestEmail: string; guestDoc: string
  guests: string; totalUsd: string; source: string; note: string; payMethod: string; payAmount: string; payRef: string
}

export function ReservationForm({ data, initial, editing, onDone, onCancel }: {
  data: PmsData; initial?: Partial<FormState>; editing?: Res; onDone: () => void; onCancel: () => void
}) {
  const [f, setF] = useState<FormState>({
    kind: 'reserva', start: todayVE(), end: addDays(todayVE(), 1), roomIds: [], guestName: '', guestPhone: '', guestEmail: '', guestDoc: '',
    guests: '2', totalUsd: '', source: 'whatsapp', note: '', payMethod: '', payAmount: '', payRef: '',
    ...(editing ? {
      kind: editing.kind === 'cierre' ? 'cierre' : 'reserva', start: editing.start, end: editing.end, roomIds: editing.roomIds, guestName: editing.kind === 'cierre' ? '' : editing.guestName,
      guestPhone: editing.guestPhone ?? '', guestEmail: editing.guestEmail ?? '', guestDoc: editing.guestDoc ?? '', guests: String(editing.guests ?? ''),
      totalUsd: editing.totalUsd != null ? String(editing.totalUsd) : '', source: editing.source, note: editing.notes ?? '',
    } : {}),
    ...initial,
  })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<{ msg: string; conflict?: boolean } | null>(null)
  const set = (v: Partial<FormState>) => setF(x => ({ ...x, ...v }))
  const nights = Math.max(0, Math.round((Date.parse(f.end) - Date.parse(f.start)) / 86_400_000))
  const suggested = data.posada ? nights * data.posada.precio * Math.max(1, f.roomIds.length) : 0
  // RESER-VE e importadas de un canal: solo se elige la habitación.
  const isRes = editing?.kind === 'reserve' || editing?.kind === 'ical'

  async function save(force = false) {
    setBusy(true); setErr(null)
    const body: Record<string, unknown> = isRes
      ? { posada: data.posada!.slug, key: editing!.key, roomIds: f.roomIds, force }
      : {
        posada: data.posada!.slug, ...(editing ? { key: editing.key } : { kind: f.kind }), start: f.start, end: f.end, roomIds: f.roomIds,
        guestName: f.guestName, guestPhone: f.guestPhone, guestEmail: f.guestEmail, guestDoc: f.guestDoc, guests: f.guests,
        totalUsd: f.totalUsd, source: f.source, note: f.note, force,
        ...(!editing && f.payMethod && Number(f.payAmount) > 0 ? { payment: { method: f.payMethod, amountUsd: Number(f.payAmount), reference: f.payRef } } : {}),
      }
    const r = await fetch('/api/host/reservations', { method: editing ? 'PATCH' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    const d = await r.json().catch(() => ({}))
    setBusy(false)
    if (!r.ok) { setErr({ msg: d.error ?? 'No se pudo guardar', conflict: d.conflict }); return }
    onDone()
  }

  return (
    <div>
      {!editing && (
        <div className="pms-chips" style={{ marginBottom: '1rem' }}>
          <button type="button" className={`pms-chip${f.kind === 'reserva' ? ' on' : ''}`} onClick={() => set({ kind: 'reserva' })}>Reserva</button>
          <button type="button" className={`pms-chip${f.kind === 'cierre' ? ' on' : ''}`} onClick={() => set({ kind: 'cierre', roomIds: [] })}>Bloquear habitaciones</button>
        </div>
      )}
      {!isRes && (
        <div className="pms-grid2">
          <label className="pms-field">Llegada<DateInput className="pms-in" value={f.start} onChange={v => set({ start: v, end: v >= f.end ? addDays(v, 1) : f.end })} /></label>
          <label className="pms-field">Salida<DateInput className="pms-in" value={f.end} min={addDays(f.start, 1)} onChange={v => set({ end: v })} /></label>
        </div>
      )}
      <div className="pms-muted pms-small" style={{ margin: '-.3rem 0 .8rem' }}>{nights} {nights === 1 ? 'noche' : 'noches'}{f.kind === 'cierre' ? ' · si no eliges habitaciones, se bloquea toda la posada' : ''}</div>

      <div className="pms-field">Habitaciones
        <div className="pms-chips" style={{ marginTop: '.4rem' }}>
          {data.rooms.map(r => {
            const on = f.roomIds.includes(r.id)
            return <button type="button" key={r.id} className={`pms-chip${on ? ' on' : ''}`} onClick={() => set({ roomIds: on ? f.roomIds.filter(x => x !== r.id) : [...f.roomIds, r.id] })}>{r.name} <span style={{ opacity: .6 }}>· {r.capacity}p</span></button>
          })}
        </div>
        {!editing && f.kind === 'reserva' && f.roomIds.length === 0 && <div className="pms-muted" style={{ textTransform: 'none', letterSpacing: 0, fontWeight: 500, marginTop: '.4rem' }}>Si no eliges, le asignamos la primera habitación libre.</div>}
      </div>

      {f.kind === 'reserva' && !isRes && (
        <>
          <div className="pms-sec">Huésped <span className="pms-req-note">· solo el nombre es obligatorio <span className="pms-req">*</span></span></div>
          <label className="pms-field">Nombre y apellido <span className="pms-req" aria-hidden="true">*</span><input className="pms-in" value={f.guestName} onChange={e => set({ guestName: e.target.value })} placeholder="Ej: María Pérez" required aria-required="true" /></label>
          <div className="pms-grid2">
            <label className="pms-field">Teléfono / WhatsApp<input className="pms-in" value={f.guestPhone} onChange={e => set({ guestPhone: e.target.value })} placeholder="0414…" /></label>
            <label className="pms-field">Cédula o pasaporte<input className="pms-in" value={f.guestDoc} onChange={e => set({ guestDoc: e.target.value })} /></label>
            <label className="pms-field">Correo<input type="email" className="pms-in" value={f.guestEmail} onChange={e => set({ guestEmail: e.target.value })} /></label>
            <label className="pms-field">Personas<input type="number" min={1} className="pms-in" value={f.guests} onChange={e => set({ guests: e.target.value })} /></label>
          </div>
          <div className="pms-field">¿De dónde viene?
            <div className="pms-chips" style={{ marginTop: '.4rem' }}>
              {SOURCES.map(s => <button type="button" key={s.key} className={`pms-chip${f.source === s.key ? ' on' : ''}`} onClick={() => set({ source: s.key })}><span className="pms-dot" style={{ background: s.color }} />{s.label}</button>)}
            </div>
          </div>
          <div className="pms-sec">Precio</div>
          <div className="pms-grid2">
            <label className="pms-field">Total de la estadía (USD)<input type="number" min={0} step="0.01" className="pms-in" value={f.totalUsd} onChange={e => set({ totalUsd: e.target.value })} placeholder={suggested ? String(suggested) : ''} /></label>
            <div className="pms-field" style={{ alignSelf: 'end' }}>
              {suggested > 0 && !f.totalUsd && <button type="button" className="pms-chip" onClick={() => set({ totalUsd: String(suggested) })}>Usar tarifa: {usd(suggested)}</button>}
              {data.rate && Number(f.totalUsd) > 0 && <div className="pms-muted" style={{ textTransform: 'none', letterSpacing: 0, fontWeight: 500 }}>≈ {bs(Number(f.totalUsd) * data.rate.usd)} (tasa del día)</div>}
            </div>
          </div>
          {!editing && (
            <>
              <div className="pms-sec">¿Ya te pagó algo? (opcional)</div>
              <div className="pms-grid2">
                <label className="pms-field">Cómo<select className="pms-select" value={f.payMethod} onChange={e => set({ payMethod: e.target.value })}><option value="">— No todavía —</option>{METHODS.map(m => <option key={m.key} value={m.key}>{m.label}</option>)}</select></label>
                <label className="pms-field">Monto (USD)<input type="number" min={0} step="0.01" className="pms-in" value={f.payAmount} onChange={e => set({ payAmount: e.target.value })} disabled={!f.payMethod} /></label>
              </div>
              {f.payMethod && <label className="pms-field">Referencia<input className="pms-in" value={f.payRef} onChange={e => set({ payRef: e.target.value })} /></label>}
            </>
          )}
          <label className="pms-field">Notas<textarea className="pms-in" rows={2} value={f.note} onChange={e => set({ note: e.target.value })} placeholder="Hora de llegada, alergias, traslado…" /></label>
        </>
      )}
      {f.kind === 'cierre' && (
        <div className="pms-field">Motivo
          <div className="pms-chips" style={{ margin: '.35rem 0 .45rem' }}>
            {BLOCK_REASONS.map(m => <button key={m} type="button" className={`pms-chip${f.note === m ? ' on' : ''}`} onClick={() => set({ note: m })}>{m}</button>)}
          </div>
          <input className="pms-in" value={f.note} onChange={e => set({ note: e.target.value })} placeholder="U otro motivo (opcional)" />
          <div className="pms-muted pms-small" style={{ marginTop: '.35rem' }}>Nadie podrá reservar esas fechas: ni en RESER-VE ni en Booking o Airbnb si los tienes conectados. Para reabrir, toca el bloqueo y pulsa «Reabrir fechas».</div>
        </div>
      )}

      {err && <div className="pms-err">{err.msg}{err.conflict && <div style={{ marginTop: '.5rem' }}><button className="pms-btn red" disabled={busy} onClick={() => save(true)}>Guardar de todos modos</button></div>}</div>}
      <div className="pms-actions">
        <button className="pms-btn" disabled={busy || (f.kind === 'reserva' && !isRes && !f.guestName.trim()) || nights < 1} onClick={() => save(false)}>{busy ? 'Guardando…' : editing ? 'Guardar cambios' : f.kind === 'cierre' ? 'Bloquear fechas' : 'Crear reserva'}</button>
        <button className="pms-btn ghost" onClick={onCancel}>Cancelar</button>
      </div>
    </div>
  )
}

// ─── Ficha de una reserva ─────────────────────────────────────────────────────
type Pay = { id: number; method: string; amountUsd: number; amountBs: number | null; reference: string | null; createdAt: string }

export function ReservationDrawer({ data, res, onClose, onChanged }: { data: PmsData; res: Res; onClose: () => void; onChanged: () => void }) {
  const [mode, setMode] = useState<'view' | 'edit'>('view')
  const [pays, setPays] = useState<Pay[]>([])
  const [pm, setPm] = useState({ method: 'efectivo_usd', amount: '', currency: 'usd', ref: '' })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const manual = res.kind === 'manual'
  const slug = data.posada!.slug
  const roomNames = useMemo(() => res.roomIds.map(id => data.rooms.find(r => r.id === id)?.name).filter(Boolean).join(', '), [res, data.rooms])
  const loadPays = useCallback(async () => {
    if (!manual) return
    const r = await fetch(`/api/host/reservations/payments?posada=${slug}&key=${res.key}`)
    if (r.ok) setPays((await r.json()).payments)
  }, [manual, slug, res.key])
  useEffect(() => { loadPays() }, [loadPays])

  async function patch(body: Record<string, unknown>) {
    setBusy(true); setErr('')
    const r = await fetch('/api/host/reservations', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ posada: slug, key: res.key, ...body }) })
    const d = await r.json().catch(() => ({}))
    setBusy(false)
    if (!r.ok) { setErr(d.error ?? 'No se pudo'); return }
    onChanged()
  }
  async function addPay() {
    const info = METHODS.find(m => m.key === pm.method)
    const body = { posada: slug, key: res.key, method: pm.method, reference: pm.ref, ...(info?.bs && pm.currency === 'bs' ? { amountBs: Number(pm.amount) } : { amountUsd: Number(pm.amount) }) }
    setBusy(true); setErr('')
    const r = await fetch('/api/host/reservations/payments', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    const d = await r.json().catch(() => ({}))
    setBusy(false)
    if (!r.ok) { setErr(d.error ?? 'No se pudo anotar'); return }
    setPm(x => ({ ...x, amount: '', ref: '' }))
    await loadPays(); onChanged()
  }
  async function delPay(id: number) {
    if (!confirm('¿Borrar este pago?')) return
    await fetch(`/api/host/reservations/payments?posada=${slug}&key=${res.key}&id=${id}`, { method: 'DELETE' })
    await loadPays(); onChanged()
  }

  const st = STATUS[res.status]
  const phone = res.guestPhone?.replace(/\D/g, '')
  const wa = phone ? `https://wa.me/${phone.startsWith('0') ? '58' + phone.slice(1) : phone}` : null
  const today = todayVE()

  return (
    <div className="pms-overlay" onClick={onClose}>
      <div className="pms-drawer" onClick={e => e.stopPropagation()}>
        <button className="pms-x" onClick={onClose} aria-label="Cerrar">✕</button>
        <div className="pms-small" style={{ fontWeight: 800, color: resColor(res), letterSpacing: '.06em', textTransform: 'uppercase' }}>
          {res.kind === 'reserve' ? 'Reserva de RESER-VE' : res.kind === 'ical' ? `Importada · ${channel(res.source).label}` : res.kind === 'cierre' ? 'Bloqueo' : `Reserva · ${channel(res.source).label}`}
        </div>
        <h2>{res.guestName}</h2>
        <div className="pms-muted pms-small">{fmtDay(res.start, true)} → {fmtDay(res.end, true)} · {res.nights} {res.nights === 1 ? 'noche' : 'noches'}{res.code ? ` · ${res.code}` : ''}</div>
        <div style={{ marginTop: '.6rem' }}><span className="pms-tag" style={{ color: st.c, background: st.bg }}>{st.l}</span></div>

        {mode === 'edit' ? (
          <div style={{ marginTop: '1rem' }}><ReservationForm data={data} editing={res} onDone={() => { setMode('view'); onChanged() }} onCancel={() => setMode('view')} /></div>
        ) : (
          <>
            {res.kind !== 'cierre' && res.status !== 'cancelada' && res.status !== 'solicitud' && res.kind !== 'ical' && (
              <div className="pms-actions">
                {res.status === 'confirmada' && res.start <= today && <button className="pms-btn green" disabled={busy} onClick={() => patch({ status: 'en_casa' })}>✓ Hacer check-in</button>}
                {res.status === 'en_casa' && <button className="pms-btn dark" disabled={busy} onClick={() => patch({ status: 'salio' })}>Hacer check-out</button>}
                {res.status === 'en_casa' && <button className="pms-btn ghost" disabled={busy} onClick={() => patch({ status: 'confirmada' })}>Deshacer check-in</button>}
                {res.status === 'salio' && res.end > today && <button className="pms-btn ghost" disabled={busy} onClick={() => patch({ status: 'en_casa' })}>Deshacer check-out</button>}
              </div>
            )}

            <div className="pms-sec">Detalles</div>
            <div className="pms-row"><span>Habitaciones</span><b>{roomNames || <span style={{ color: '#B54708' }}>Sin asignar ({res.rooms})</span>}</b></div>
            {res.guests != null && <div className="pms-row"><span>Personas</span><b>{res.guests}</b></div>}
            {res.guestPhone && <div className="pms-row"><span>Teléfono</span><b>{res.guestPhone} {wa && <a href={wa} target="_blank" rel="noopener noreferrer" style={{ color: '#25A35A', marginLeft: 6 }}>WhatsApp →</a>}</b></div>}
            {res.guestEmail && <div className="pms-row"><span>Correo</span><b>{res.guestEmail}</b></div>}
            {res.guestDoc && <div className="pms-row"><span>Documento</span><b>{res.guestDoc}</b></div>}
            {res.notes && <div className="pms-row"><span>Notas</span><b style={{ textAlign: 'right', whiteSpace: 'pre-line' }}>{res.notes}</b></div>}

            {res.kind === 'reserve' && (
              <>
                <div className="pms-sec">Dinero</div>
                <div className="pms-row"><span>Total de la estadía</span><b>{usd(res.totalUsd)}</b></div>
                {res.depositUsd != null && res.totalUsd != null ? <>
                  <div className="pms-row"><span>Anticipo (lo paga a RESER-VE)</span><b>{usd(res.depositUsd)}</b></div>
                  <div className="pms-row"><span>Resto (te lo paga a ti al llegar)</span><b>{usd(Math.round((res.totalUsd - res.depositUsd) * 100) / 100)}{data.rate ? <span className="pms-muted" style={{ fontWeight: 500 }}> · {bs((res.totalUsd - res.depositUsd) * data.rate.usd)}</span> : null}</b></div>
                  <div className="pms-row"><span>Te transfiere RESER-VE</span><b>{usd(Math.round((res.depositUsd - (res.totalUsd - (res.incomeUsd ?? 0))) * 100) / 100)}</b></div>
                </> : <div className="pms-row"><span>Recibes tú (total − 10%)</span><b>{usd(res.incomeUsd)}</b></div>}
                <div className="pms-row"><span>{res.depositUsd != null ? 'Anticipo' : 'Estado del pago'}</span><b style={{ color: res.paymentStatus === 'pagado' ? '#0E9F6E' : '#B54708' }}>{res.paymentStatus === 'pagado' ? 'Pagado ✓' : res.paymentStatus === 'reportado' ? 'Verificando el pago' : res.status === 'solicitud' ? 'Responde la solicitud' : 'Esperando el pago (24 h)'}</b></div>
                {res.depositUsd != null && res.paymentStatus === 'pagado' && (
                  <div style={{ background: '#FFFCF8', border: '1px dashed rgba(230,126,34,.4)', borderRadius: 12, padding: '.8rem', marginTop: '.7rem' }}>
                    <div className="pms-small" style={{ fontWeight: 800, marginBottom: '.5rem' }}>¿Te pagó el resto al llegar?</div>
                    <div className="pms-chips">
                      {([['pagado', '✓ Me pagó'], ['no_pagado', 'No me pagó'], ['no_show', 'No se presentó']] as const).map(([k, l]) => (
                        <button key={k} className={`pms-chip${res.balanceStatus === k ? ' on' : ''}`} disabled={busy} onClick={() => patch({ balanceStatus: res.balanceStatus === k ? 'pendiente' : k })}>{l}</button>
                      ))}
                    </div>
                    {(res.balanceStatus === 'no_pagado' || res.balanceStatus === 'no_show') && <div className="pms-muted pms-small" style={{ marginTop: '.5rem' }}>Lo vemos nosotros: escríbenos por Ayuda y te acompañamos.</div>}
                  </div>
                )}
                <div className="pms-muted pms-small" style={{ marginTop: '.5rem' }}>Te pagamos al recibir el dinero o al vencer el plazo para cancelar. Detalle en <a href="/dashboard/pagos" style={{ color: '#E67E22' }}>Pagos</a>.</div>
                {res.status === 'solicitud' && <div className="pms-actions"><a className="pms-btn" style={{ textDecoration: 'none' }} href="/dashboard/solicitudes">Responder la solicitud →</a></div>}
              </>
            )}

            {manual && (
              <>
                <div className="pms-sec">Dinero</div>
                <div className="pms-row"><span>Total</span><b>{usd(res.totalUsd)}{data.rate && res.totalUsd ? <span className="pms-muted" style={{ fontWeight: 500 }}> · {bs(res.totalUsd * data.rate.usd)}</span> : null}</b></div>
                <div className="pms-row"><span>Cobrado</span><b style={{ color: '#0E9F6E' }}>{usd(res.paidUsd)}</b></div>
                <div className="pms-row"><span>Saldo pendiente</span><b style={{ color: res.balanceUsd > 0 ? '#B54708' : '#0E9F6E' }}>{usd(res.balanceUsd)}</b></div>
                {pays.map(p => (
                  <div key={p.id} className="pms-row pms-small"><span>{fmtDay(p.createdAt.slice(0, 10))} · {METHODS.find(m => m.key === p.method)?.label}{p.reference ? ` · ${p.reference}` : ''}</span>
                    <span>{usd(p.amountUsd)}{p.amountBs ? ` (${bs(p.amountBs)})` : ''} <button onClick={() => delPay(p.id)} style={{ background: 'none', border: 'none', color: '#B42318', cursor: 'pointer' }} title="Borrar">✕</button></span></div>
                ))}
                {res.status !== 'cancelada' && (
                  <div style={{ background: '#FFFCF8', border: '1px dashed rgba(230,126,34,.4)', borderRadius: 12, padding: '.8rem', marginTop: '.7rem' }}>
                    <div className="pms-small" style={{ fontWeight: 800, marginBottom: '.5rem' }}>Anotar un pago</div>
                    <div className="pms-grid2">
                      <select className="pms-select" value={pm.method} onChange={e => setPm(x => ({ ...x, method: e.target.value, currency: METHODS.find(m => m.key === e.target.value)?.bs ? 'bs' : 'usd' }))}>{METHODS.map(m => <option key={m.key} value={m.key}>{m.label}</option>)}</select>
                      <div style={{ display: 'flex', gap: '.4rem' }}>
                        <input className="pms-in" style={{ flex: 1, minWidth: 0 }} type="number" min={0} step="0.01" placeholder={pm.currency === 'bs' ? 'Monto en Bs' : res.balanceUsd ? `Saldo ${res.balanceUsd}` : 'Monto USD'} value={pm.amount} onChange={e => setPm(x => ({ ...x, amount: e.target.value }))} />
                        {METHODS.find(m => m.key === pm.method)?.bs && <select className="pms-select" value={pm.currency} onChange={e => setPm(x => ({ ...x, currency: e.target.value }))}><option value="bs">Bs</option><option value="usd">USD</option></select>}
                      </div>
                    </div>
                    {pm.currency === 'bs' && data.rate && Number(pm.amount) > 0 && <div className="pms-muted pms-small" style={{ marginTop: '.3rem' }}>= {usd(Math.round(Number(pm.amount) / data.rate.usd * 100) / 100)} a tasa del día {data.rate.usd.toLocaleString('es-VE')}</div>}
                    <div style={{ display: 'flex', gap: '.4rem', marginTop: '.5rem' }}>
                      <input className="pms-in" style={{ flex: 1 }} placeholder="Referencia (opcional)" value={pm.ref} onChange={e => setPm(x => ({ ...x, ref: e.target.value }))} />
                      <button className="pms-btn green" disabled={busy || !(Number(pm.amount) > 0)} onClick={addPay}>Anotar</button>
                    </div>
                    {res.balanceUsd > 0 && <button className="pms-chip" style={{ marginTop: '.5rem' }} onClick={() => setPm(x => ({ ...x, currency: 'usd', amount: String(res.balanceUsd) }))}>Pagó todo el saldo ({usd(res.balanceUsd)})</button>}
                  </div>
                )}
              </>
            )}

            {err && <div className="pms-err">{err}</div>}
            <div className="pms-actions" style={{ marginTop: '1.4rem' }}>
              {(manual || res.kind === 'cierre') && res.status !== 'cancelada' && <button className="pms-btn ghost" onClick={() => setMode('edit')}>Editar</button>}
              {res.kind === 'reserve' && res.status !== 'cancelada' && res.status !== 'solicitud' && <button className="pms-btn ghost" onClick={() => setMode('edit')}>Asignar habitaciones</button>}
              {(manual || res.kind === 'cierre') && res.status !== 'cancelada' && <button className="pms-btn red" disabled={busy} onClick={() => { if (confirm(res.kind === 'cierre' ? '¿Reabrir estas fechas?' : '¿Cancelar esta reserva? Las habitaciones quedan libres.')) patch({ status: 'cancelada' }) }}>{res.kind === 'cierre' ? 'Reabrir fechas' : 'Cancelar reserva'}</button>}
              {manual && res.status === 'cancelada' && <button className="pms-btn ghost" disabled={busy} onClick={() => patch({ status: 'confirmada' })}>Reactivar</button>}
              {res.kind === 'ical' && <button className="pms-btn ghost" onClick={() => setMode('edit')}>Asignar habitación</button>}
              {res.kind === 'ical' && <div className="pms-muted pms-small" style={{ width: '100%' }}>Esta reserva viene de {channel(res.source).label}: fechas y huésped se cambian allá y se actualizan solos.</div>}
              {res.kind === 'reserve' && <a href="/mensajes" className="pms-btn ghost" style={{ textDecoration: 'none' }}>Escribirle por el chat</a>}
            </div>
          </>
        )}
      </div>
    </div>
  )
}

export function NewReservationModal({ data, initial, onClose, onDone }: { data: PmsData; initial?: Partial<FormState>; onClose: () => void; onDone: () => void }) {
  return (
    <div className="pms-overlay" onClick={onClose}>
      <div className="pms-drawer" onClick={e => e.stopPropagation()}>
        <button className="pms-x" onClick={onClose} aria-label="Cerrar">✕</button>
        <h2>{initial?.kind === 'cierre' ? 'Bloquear habitaciones' : 'Nueva reserva'}</h2>
        <p className="pms-muted pms-small" style={{ marginTop: 0 }}>{initial?.kind === 'cierre'
          ? 'Para limpieza, mantenimiento, arreglos o uso personal: elige las fechas y las habitaciones que no quieres vender.'
          : 'Anota aquí las reservas que te llegan por WhatsApp, teléfono, Instagram, Booking o en persona. Así ves todo en un solo lugar y nunca vendes la misma habitación dos veces.'}</p>
        <ReservationForm data={data} initial={initial} onDone={() => { onDone(); onClose() }} onCancel={onClose} />
      </div>
    </div>
  )
}
