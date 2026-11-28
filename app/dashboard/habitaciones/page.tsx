'use client'

import { Suspense, useEffect, useState } from 'react'
import DashboardNav from '@/components/DashboardNav'
import { PmsStyles, PosadaPicker, usePms } from '@/components/pms/shared'

type Row = { id?: number; name: string; capacity: number }

function HabitacionesInner() {
  const { data, setPosada, reload } = usePms()
  const [rows, setRows] = useState<Row[]>([])
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  useEffect(() => { if (data) setRows(data.rooms.map(r => ({ id: r.id, name: r.name, capacity: r.capacity }))) }, [data])

  async function save() {
    setBusy(true); setMsg('')
    const r = await fetch('/api/host/rooms', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ posada: data!.posada!.slug, rooms: rows }) })
    const d = await r.json().catch(() => ({}))
    setBusy(false)
    setMsg(r.ok ? `✓ Guardado: ${d.habitaciones} habitaciones, capacidad total ${d.capacidad} personas.` : d.error ?? 'No se pudo guardar')
    if (r.ok) reload()
  }
  const set = (i: number, v: Partial<Row>) => setRows(rs => rs.map((x, j) => j === i ? { ...x, ...v } : x))
  const move = (i: number, d: number) => setRows(rs => { const c = [...rs]; const [x] = c.splice(i, 1); c.splice(i + d, 0, x); return c })

  return (
    <>
      <DashboardNav />
      <PmsStyles />
      <div className="pms" style={{ maxWidth: 760 }}>
        <div className="pms-head">
          <div><h1>Habitaciones</h1><p className="pms-sub">Ponle nombre a cada habitación o cabaña. Así asignas cada reserva a una habitación concreta en el plano.</p></div>
          {data?.posada && <PosadaPicker data={data} onChange={setPosada} />}
        </div>
        {!data?.posada ? <div className="pms-card pms-muted">Cargando…</div> : (
          <div className="pms-card">
            {rows.map((r, i) => (
              <div key={r.id ?? `n${i}`} style={{ display: 'flex', flexWrap: 'wrap', gap: '.5rem', alignItems: 'center', padding: '.45rem 0', borderBottom: '1px solid rgba(26,43,76,.06)' }}>
                <span className="pms-muted pms-small" style={{ width: 22 }}>{i + 1}</span>
                <input className="pms-in" style={{ flex: '1 1 200px', minWidth: 0 }} value={r.name} maxLength={40} onChange={e => set(i, { name: e.target.value })} placeholder="Ej: Cabaña Azul, Hab. 3 vista al mar" />
                <input className="pms-in" style={{ width: 80 }} type="number" min={1} max={50} value={r.capacity} onChange={e => set(i, { capacity: parseInt(e.target.value) || 1 })} title="Capacidad (personas)" />
                <span className="pms-muted pms-small">pers.</span>
                <button className="pms-chip" disabled={i === 0} onClick={() => move(i, -1)} title="Subir">↑</button>
                <button className="pms-chip" disabled={i === rows.length - 1} onClick={() => move(i, 1)} title="Bajar">↓</button>
                <button className="pms-chip" disabled={rows.length <= 1} onClick={() => setRows(rs => rs.filter((_, j) => j !== i))} title="Quitar" style={{ color: '#B42318' }}>✕</button>
              </div>
            ))}
            <div className="pms-actions">
              <button className="pms-btn ghost" onClick={() => setRows(rs => [...rs, { name: `Habitación ${rs.length + 1}`, capacity: 2 }])}>+ Agregar habitación</button>
              <button className="pms-btn" disabled={busy} onClick={save}>{busy ? 'Guardando…' : 'Guardar'}</button>
            </div>
            {msg && <div className={msg.startsWith('✓') ? 'pms-ok' : 'pms-err'}>{msg}</div>}
            <p className="pms-muted pms-small" style={{ marginTop: '1rem' }}>El número de habitaciones y la capacidad de tu posada en RESER-VE se ajustan a esta lista. Si quitas una habitación, sus reservas quedan en “Sin asignar” en el plano.</p>
          </div>
        )}
      </div>
    </>
  )
}

export default function HabitacionesPage() { return <Suspense><HabitacionesInner /></Suspense> }
