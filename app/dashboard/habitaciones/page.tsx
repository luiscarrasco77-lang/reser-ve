'use client'

import { Suspense, useEffect, useMemo, useState } from 'react'
import DashboardNav from '@/components/DashboardNav'
import { PmsStyles, PosadaPicker, usePms } from '@/components/pms/shared'
import { ROOM_TIPOS, roomTipo } from '@/lib/room-types'

type Row = { id?: number; name: string; capacity: number; tipo: string; precio: number }

function HabitacionesInner() {
  const { data, setPosada, reload } = usePms()
  const [rows, setRows] = useState<Row[]>([])
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [add, setAdd] = useState({ tipo: 'matrimonial', qty: 1, capacity: 2, precio: 0 })
  const base = data?.posada?.precio ?? 0
  useEffect(() => {
    if (!data) return
    setRows(data.rooms.map(r => ({ id: r.id, name: r.name, capacity: r.capacity, tipo: r.tipo || 'estandar', precio: r.precio ?? data.posada?.precio ?? 0 })))
    setAdd(a => ({ ...a, precio: a.precio || data.posada?.precio || 0 }))
  }, [data])

  // Resumen por tipo, como lo verá el huésped.
  const resumen = useMemo(() => {
    const m = new Map<string, { label: string; capacity: number; precio: number; n: number }>()
    for (const r of rows) {
      const k = `${r.tipo}|${r.capacity}|${r.precio}`
      const x = m.get(k) ?? { label: roomTipo(r.tipo).label, capacity: r.capacity, precio: r.precio, n: 0 }
      x.n++; m.set(k, x)
    }
    return [...m.values()].sort((a, b) => a.precio - b.precio)
  }, [rows])

  async function save() {
    setBusy(true); setMsg('')
    const r = await fetch('/api/host/rooms', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ posada: data!.posada!.slug, rooms: rows }) })
    const d = await r.json().catch(() => ({}))
    setBusy(false)
    setMsg(r.ok ? `✓ Guardado: ${d.habitaciones} habitaciones para ${d.capacidad} personas, desde $${d.precio} la noche.` : d.error ?? 'No se pudo guardar')
    if (r.ok) reload()
  }
  const set = (i: number, v: Partial<Row>) => setRows(rs => rs.map((x, j) => j === i ? { ...x, ...v } : x))
  const move = (i: number, d: number) => setRows(rs => { const c = [...rs]; const [x] = c.splice(i, 1); c.splice(i + d, 0, x); return c })
  function addRooms() {
    const t = roomTipo(add.tipo)
    setRows(rs => {
      const same = rs.filter(r => r.tipo === add.tipo).length
      return [...rs, ...Array.from({ length: Math.max(1, Math.min(50, add.qty)) }, (_, k) => ({
        name: `${t.label} ${same + k + 1}`, tipo: add.tipo, capacity: Math.max(1, add.capacity), precio: Math.max(1, add.precio || base),
      }))]
    })
  }

  return (
    <>
      <DashboardNav />
      <PmsStyles />
      <style>{`
        .hb-row{display:grid;grid-template-columns:22px minmax(0,1.4fr) minmax(0,1fr) 70px 86px auto;gap:.5rem;align-items:center;padding:.45rem 0;border-bottom:1px solid rgba(26,43,76,.06)}
        .hb-head{font-size:.68rem;text-transform:uppercase;letter-spacing:.08em;color:#7A8699;font-weight:700;border-bottom:1px solid rgba(26,43,76,.12)}
        .hb-btns{display:flex;gap:.25rem}
        .hb-add{display:flex;flex-wrap:wrap;gap:.6rem;align-items:flex-end;background:#FBF6EE;border-radius:14px;padding:.9rem;margin-bottom:1rem}
        .hb-add label{display:flex;flex-direction:column;gap:.25rem;font-size:.72rem;font-weight:700;color:#1A2B4C}
        .hb-sum{display:flex;flex-wrap:wrap;gap:.5rem;margin:.25rem 0 1rem}
        .hb-pill{background:white;border:1px solid rgba(26,43,76,.1);border-radius:12px;padding:.5rem .75rem;font-size:.8rem}
        @media(max-width:640px){
          .hb-row{grid-template-columns:minmax(0,1fr) minmax(0,1fr);}
          .hb-row>.hb-n{display:none}
          .hb-row .hb-name{grid-column:1/-1}
          .hb-head{display:none}
        }
      `}</style>
      <div className="pms" style={{ maxWidth: 860 }}>
        <div className="pms-head">
          <div><h1>Habitaciones</h1><p className="pms-sub">Di qué habitaciones tienes, de qué tipo, para cuántas personas y a qué precio. El huésped verá los tipos disponibles en sus fechas y elegirá la combinación que le sirva, como en Booking.</p></div>
          {data?.posada && <PosadaPicker data={data} onChange={setPosada} />}
        </div>
        {!data?.posada ? <div className="pms-card pms-muted">Cargando…</div> : (
          <div className="pms-card">
            <div className="hb-add">
              <label>Agregar
                <input className="pms-in" style={{ width: 64 }} type="number" min={1} max={50} value={add.qty} onChange={e => setAdd(a => ({ ...a, qty: parseInt(e.target.value) || 1 }))} />
              </label>
              <label>Tipo
                <select className="pms-select" value={add.tipo} onChange={e => { const t = roomTipo(e.target.value); setAdd(a => ({ ...a, tipo: t.key, capacity: t.cap })) }}>
                  {ROOM_TIPOS.map(t => <option key={t.key} value={t.key}>{t.label}</option>)}
                </select>
              </label>
              <label>Personas c/u
                <input className="pms-in" style={{ width: 70 }} type="number" min={1} max={50} value={add.capacity} onChange={e => setAdd(a => ({ ...a, capacity: parseInt(e.target.value) || 1 }))} />
              </label>
              <label>Precio/noche (USD)
                <input className="pms-in" style={{ width: 90 }} type="number" min={1} value={add.precio} onChange={e => setAdd(a => ({ ...a, precio: parseInt(e.target.value) || 0 }))} />
              </label>
              <button className="pms-btn ghost" onClick={addRooms}>+ Agregar</button>
            </div>

            {resumen.length > 0 && (
              <div className="hb-sum">
                {resumen.map((x, i) => <span key={i} className="hb-pill"><b>{x.n} × {x.label}</b> · {x.capacity} pers. · ${x.precio}/noche</span>)}
              </div>
            )}

            <div className="hb-row hb-head"><span className="hb-n" /><span>Nombre</span><span>Tipo</span><span>Personas</span><span>USD/noche</span><span /></div>
            {rows.map((r, i) => (
              <div key={r.id ?? `n${i}`} className="hb-row">
                <span className="hb-n pms-muted pms-small">{i + 1}</span>
                <input className="pms-in hb-name" style={{ minWidth: 0 }} value={r.name} maxLength={40} onChange={e => set(i, { name: e.target.value })} placeholder="Ej: Cabaña Azul, Hab. 3 vista al mar" />
                <select className="pms-select" style={{ minWidth: 0 }} value={r.tipo} onChange={e => set(i, { tipo: e.target.value, capacity: roomTipo(e.target.value).cap })} title="Tipo de habitación">
                  {ROOM_TIPOS.map(t => <option key={t.key} value={t.key}>{t.label}</option>)}
                </select>
                <input className="pms-in" style={{ minWidth: 0 }} type="number" min={1} max={50} value={r.capacity} onChange={e => set(i, { capacity: parseInt(e.target.value) || 1 })} title="Personas" />
                <input className="pms-in" style={{ minWidth: 0 }} type="number" min={1} value={r.precio} onChange={e => set(i, { precio: parseInt(e.target.value) || 0 })} title="Precio por noche (USD)" />
                <span className="hb-btns">
                  <button className="pms-chip" disabled={i === 0} onClick={() => move(i, -1)} title="Subir">↑</button>
                  <button className="pms-chip" disabled={i === rows.length - 1} onClick={() => move(i, 1)} title="Bajar">↓</button>
                  <button className="pms-chip" disabled={rows.length <= 1} onClick={() => setRows(rs => rs.filter((_, j) => j !== i))} title="Quitar" style={{ color: '#B42318' }}>✕</button>
                </span>
              </div>
            ))}
            <div className="pms-actions">
              <button className="pms-btn" disabled={busy || rows.some(r => r.precio < 1)} onClick={save}>{busy ? 'Guardando…' : 'Guardar'}</button>
            </div>
            {msg && <div className={msg.startsWith('✓') ? 'pms-ok' : 'pms-err'}>{msg}</div>}
            <p className="pms-muted pms-small" style={{ marginTop: '1rem' }}>Las habitaciones del mismo tipo, capacidad y precio se muestran juntas al huésped (“3 Matrimoniales disponibles”). El número de habitaciones, la capacidad total y el precio “desde” de tu posada se ajustan solos. Si quitas una habitación, sus reservas quedan en “Sin asignar” en el plano.</p>
          </div>
        )}
      </div>
    </>
  )
}

export default function HabitacionesPage() { return <Suspense><HabitacionesInner /></Suspense> }
