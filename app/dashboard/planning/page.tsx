'use client'

import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import ImportarIA from '@/components/pms/ImportarIA'
import DashboardNav from '@/components/DashboardNav'
import { channel } from '@/lib/channels'
import {
  DOW, MONTHS, NewReservationModal, PmsStyles, PosadaPicker, ReservationDrawer, addDays, resColor, todayVE, usePms, type Res,
} from '@/components/pms/shared'

const SPANS = [{ d: 7, l: '1 semana' }, { d: 14, l: '2 semanas' }, { d: 31, l: '1 mes' }]

function diff(a: string, b: string) { return Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000) }

// Reparte las reservas de una fila en carriles para que no se monten.
function lanes(list: Res[]) {
  const ends: string[] = []
  const out = list.map(r => {
    let lane = ends.findIndex(e => e <= r.start)
    if (lane < 0) { lane = ends.length; ends.push(r.end) } else ends[lane] = r.end
    return { r, lane }
  })
  return { items: out, count: Math.max(1, ends.length) }
}

function PlanningInner() {
  const [from, setFrom] = useState(() => addDays(todayVE(), -1))
  const [span, setSpan] = useState(14)
  const to = addDays(from, span)
  const { data, loading, reload, setPosada } = usePms({ from, to })
  const [open, setOpen] = useState<Res | null>(null)
  const [create, setCreate] = useState<{ start: string; roomIds: number[]; kind?: 'reserva' | 'cierre' } | null>(null)
  const today = todayVE()
  // Arrastrar y soltar: mover una reserva de habitación o de fechas.
  const [drag, setDrag] = useState<{ r: Res; rowId: number; x: number; y: number; dx: number; dy: number; moved: boolean } | null>(null)
  const [toast, setToast] = useState('')
  const dragRef = useRef(drag)
  useEffect(() => { dragRef.current = drag })
  const days = useMemo(() => Array.from({ length: span }, (_, i) => addDays(from, i)), [from, span])

  const rows = useMemo(() => {
    if (!data) return []
    const live = data.reservations.filter(r => r.status !== 'cancelada')
    const byRoom = data.rooms.map(room => {
      const list = live.filter(r => r.roomIds.includes(room.id)).sort((a, b) => a.start.localeCompare(b.start))
      // Conflicto: dos reservas en la misma habitación la misma noche.
      const conflicts = new Set<string>()
      for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) if (list[j].start < list[i].end && list[i].start < list[j].end) { conflicts.add(list[i].key); conflicts.add(list[j].key) }
      return { id: room.id, name: room.name, sub: `${room.capacity} personas`, ...lanes(list), conflicts }
    })
    const unassigned = live.filter(r => r.roomIds.length === 0).sort((a, b) => a.start.localeCompare(b.start))
    return unassigned.length ? [...byRoom, { id: 0, name: 'Sin asignar', sub: 'Asígnales habitación', ...lanes(unassigned), conflicts: new Set<string>() }] : byRoom
  }, [data])

  // Habitaciones libres por noche (para la fila de totales).
  const free = useMemo(() => {
    if (!data) return []
    return days.map(d => {
      const used = data.reservations.filter(r => r.status !== 'cancelada' && r.start <= d && d < r.end).reduce((s, r) => s + r.rooms, 0)
      return data.rooms.length - used
    })
  }, [data, days])

  const colW = span > 14 ? 40 : span > 7 ? 64 : 110
  function flash(m: string) { setToast(m); setTimeout(() => setToast(''), 3500) }
  useEffect(() => {
    if (!drag) return
    const move = (e: PointerEvent) => setDrag(d => d && ({ ...d, dx: e.clientX - d.x, dy: e.clientY - d.y, moved: d.moved || Math.abs(e.clientX - d.x) + Math.abs(e.clientY - d.y) > 6 }))
    const up = async (e: PointerEvent) => {
      const d = dragRef.current
      setDrag(null)
      if (!d) return
      if (!d.moved) { setOpen(d.r); return }
      const target = document.elementsFromPoint(e.clientX, e.clientY).map(el => (el as HTMLElement).dataset?.room).find(Boolean)
      const toRoom = target ? parseInt(target) : d.rowId
      const shift = Math.round(d.dx / colW)
      const datesLocked = d.r.kind === 'reserve' || d.r.kind === 'ical'
      if (toRoom === d.rowId && (shift === 0 || datesLocked)) { if (shift && datesLocked) flash(d.r.kind === 'reserve' ? 'Las fechas de una reserva de RESER-VE no se cambian (puedes moverla de habitación).' : 'Las fechas de una reserva importada se cambian en su canal.'); return }
      if (!toRoom) return
      const roomIds = d.rowId && d.r.roomIds.includes(d.rowId) ? d.r.roomIds.map(id => id === d.rowId ? toRoom : id) : [toRoom]
      const body: Record<string, unknown> = { posada: data!.posada!.slug, key: d.r.key, roomIds: [...new Set(roomIds)] }
      if (!datesLocked && shift) { body.start = addDays(d.r.start, shift); body.end = addDays(d.r.end, shift) }
      const send = async (force: boolean) => {
        const res = await fetch('/api/host/reservations', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...body, force }) })
        const j = await res.json().catch(() => ({}))
        if (res.status === 409 && j.conflict && !force) { if (confirm(`${j.error}\n\n¿Moverla de todos modos?`)) return send(true); return }
        if (!res.ok) { flash(j.error ?? 'No se pudo mover'); return }
        const room = data!.rooms.find(x => x.id === toRoom)?.name
        flash(`✓ ${d.r.guestName} → ${room ?? ''}${body.start ? ` · ${body.start}` : ''}`)
        reload()
      }
      await send(false)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up, { once: true })
    return () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up) }
  }, [drag !== null]) // eslint-disable-line react-hooks/exhaustive-deps

  const monthLabel = (() => { const [y, m] = from.split('-').map(Number); const [y2, m2] = addDays(to, -1).split('-').map(Number); return m === m2 ? `${MONTHS[m - 1]} ${y}` : `${MONTHS[m - 1].slice(0, 3)} – ${MONTHS[m2 - 1].slice(0, 3)} ${y2}` })()
  const hk = (id: number) => { const h = data?.rooms.find(r => r.id === id)?.housekeeping; return h === 'sucia' ? <span title="Por limpiar"> 🧹</span> : h === 'fuera_servicio' ? <span title="Fuera de servicio"> ⛔</span> : h === 'revisar' ? <span title="Por revisar"> 👀</span> : null }

  return (
    <>
      <DashboardNav />
      <PmsStyles />
      <style>{`
        .pl-tools{display:flex;gap:.5rem;align-items:center;flex-wrap:wrap}
        .pl-nav{display:flex;align-items:center;gap:.3rem}
        .pl-nav button{width:36px;height:36px;border:1.5px solid rgba(26,43,76,.12);background:white;border-radius:10px !important;cursor:pointer;font-size:1rem;color:#1A2B4C}
        .pl-wrap *:not(.pl-bar){border-radius:0}
        .pl-wrap{background:white;border:1.5px solid rgba(26,43,76,.08);border-radius:10px;overflow-x:auto}
        .pl{display:grid;min-width:max-content}
        .pl-cell{border-right:1px solid rgba(26,43,76,.06);border-bottom:1px solid rgba(26,43,76,.07);box-sizing:border-box}
        .pl-room{position:sticky;left:0;z-index:3;background:white;padding:.55rem .8rem;border-right:1.5px solid rgba(26,43,76,.1);border-bottom:1px solid rgba(26,43,76,.07);min-width:170px}
        .pl-room b{display:block;font-size:.86rem}.pl-room small{color:#5E6A7D;font-size:.72rem}
        .pl-day{text-align:center;padding:.45rem 0;font-size:.72rem;color:#5E6A7D;border-bottom:1.5px solid rgba(26,43,76,.1)}
        .pl-day b{display:block;font-size:.95rem;color:#1A2B4C}
        .pl-day.today{background:rgba(230,126,34,.1)}.pl-day.today b{color:#C96510}
        .pl-day.we{background:#FBF8F3}
        .pl-track{position:relative;border-bottom:1px solid rgba(26,43,76,.07)}
        .pl-bg{position:absolute;inset:0;display:grid}
        .pl-bg div{border-right:1px solid rgba(26,43,76,.05);cursor:pointer}
        .pl-bg div:hover{background:rgba(230,126,34,.07)}
        .pl-bg div.today{background:rgba(230,126,34,.05)}
        .pl-bar{position:absolute;height:28px;border-radius:8px;color:white;font-size:.75rem;font-weight:700;padding:0 .5rem;display:flex;align-items:center;gap:.3rem;overflow:hidden;white-space:nowrap;cursor:pointer;box-sizing:border-box;box-shadow:0 1px 2px rgba(0,0,0,.12)}
        .pl-bar:hover{filter:brightness(1.08)}
        .pl-bar.pend{background-image:repeating-linear-gradient(45deg,rgba(255,255,255,.22) 0 6px,transparent 6px 12px)}
        .pl-bar.cierre{background:repeating-linear-gradient(45deg,#1A2B4C 0 6px,#2C4166 6px 12px)}
        .pl-bar.conf{outline:2.5px solid #B42318;outline-offset:1px}
        .pl-bar.out{opacity:.55}
        .pl-free{position:sticky;left:0;background:#FBF8F3;padding:.5rem .8rem;font-size:.75rem;font-weight:800;color:#5E6A7D;border-right:1.5px solid rgba(26,43,76,.1);z-index:3}
        .pl-freec{text-align:center;font-size:.78rem;font-weight:800;padding:.5rem 0;background:#FBF8F3}
        .pl-bar{touch-action:none;user-select:none;cursor:grab}
        .pl-track.dropzone:hover{background:rgba(230,126,34,.08)}
        .pl-toast{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);background:#1A2B4C;color:white;padding:.75rem 1.1rem;border-radius:12px;font-size:.86rem;font-weight:600;z-index:1000;box-shadow:0 10px 30px rgba(15,27,48,.3);max-width:calc(100vw - 32px)}
        .pl-legend{display:flex;gap:1rem;flex-wrap:wrap;margin-top:.8rem;font-size:.76rem;color:#5E6A7D}
      `}</style>
      <div className="pms">
        <div className="pms-head">
          <div>
            <h1>Reservas por habitación</h1>
            <p className="pms-sub">Toca un espacio vacío para crear una reserva, o una barra para verla, cobrarla o hacer check-in.</p>
          </div>
          <div className="pl-tools">
            {data?.posada && <PosadaPicker data={data} onChange={setPosada} />}
            <a href="/dashboard/habitaciones" className="pms-btn ghost" style={{ textDecoration: 'none' }}>Mis habitaciones y precios</a>
            {data?.posada && <button className="pms-btn ghost" onClick={() => setCreate({ start: today, roomIds: [], kind: 'cierre' })}>🧹 Bloquear habitación</button>}
            {data?.posada && <button className="pms-btn" onClick={() => setCreate({ start: today, roomIds: [] })}>+ Nueva reserva</button>}
          </div>
        </div>
        {data?.posada && <ImportarIA key={data.posada.slug} posada={data.posada.slug} onSaved={reload} />}
        <div className="pms-head" style={{ marginBottom: '.7rem' }}>
          <div className="pl-nav">
            <button onClick={() => setFrom(addDays(from, -Math.max(7, Math.floor(span / 2))))} aria-label="Anterior">‹</button>
            <button onClick={() => setFrom(addDays(todayVE(), -1))} style={{ width: 'auto', padding: '0 .8rem', fontSize: '.82rem', fontWeight: 700 }}>Hoy</button>
            <button onClick={() => setFrom(addDays(from, Math.max(7, Math.floor(span / 2))))} aria-label="Siguiente">›</button>
            <b style={{ marginLeft: '.6rem', textTransform: 'capitalize' }}>{monthLabel}</b>
          </div>
          <div className="pms-chips">{SPANS.map(s => <button key={s.d} className={`pms-chip${span === s.d ? ' on' : ''}`} onClick={() => setSpan(s.d)}>{s.l}</button>)}</div>
        </div>

        {!data ? <div className="pms-card pms-muted">{loading ? 'Cargando…' : 'No tienes posadas todavía.'}</div> : !data.posada ? <div className="pms-card pms-muted">Publica una posada para usar el plano.</div> : (
          <>
            <div className="pl-wrap">
              <div className="pl" style={{ gridTemplateColumns: `170px repeat(${span}, ${colW}px)` }}>
                <div className="pl-room" style={{ borderBottom: '1.5px solid rgba(26,43,76,.1)' }}><small>{data.rooms.length} habitaciones</small></div>
                {days.map(d => {
                  const dow = new Date(d + 'T12:00:00Z').getUTCDay()
                  return <div key={d} className={`pl-day${d === today ? ' today' : dow === 0 || dow === 6 ? ' we' : ''}`}>{DOW[dow]}<b>{+d.slice(8)}</b></div>
                })}
                {rows.map(row => (
                  <div key={row.id} style={{ display: 'contents' }}>
                    <div className="pl-room" style={{ height: row.count * 34 + 10 }}><b style={{ color: row.id === 0 ? '#B54708' : undefined }}>{row.name}{hk(row.id)}</b><small>{row.sub}</small></div>
                    <div className={`pl-track${drag?.moved ? ' dropzone' : ''}`} data-room={row.id || undefined} style={{ gridColumn: `2 / span ${span}`, height: row.count * 34 + 10 }}>
                      <div className="pl-bg" style={{ gridTemplateColumns: `repeat(${span}, ${colW}px)` }}>
                        {days.map(d => <div key={d} className={d === today ? 'today' : ''} title={`Nueva reserva el ${d}`} onClick={() => row.id && setCreate({ start: d, roomIds: [row.id] })} />)}
                      </div>
                      {row.items.map(({ r, lane }) => {
                        const s = Math.max(0, diff(from, r.start)), e = Math.min(span, diff(from, r.end))
                        if (e <= 0 || s >= span) return null
                        const clipL = diff(from, r.start) < 0, clipR = diff(from, r.end) > span
                        return (
                          <div key={r.key}
                            onPointerDown={e => { if (e.button !== 0) return; e.preventDefault(); setDrag({ r, rowId: row.id, x: e.clientX, y: e.clientY, dx: 0, dy: 0, moved: false }) }}
                            title={`${r.guestName} · ${r.start} → ${r.end} · ${channel(r.source).label}`}
                            className={`pl-bar${r.kind === 'cierre' ? ' cierre' : ''}${r.status === 'solicitud' ? ' pend' : ''}${row.conflicts.has(r.key) ? ' conf' : ''}${r.status === 'salio' ? ' out' : ''}`}
                            style={{
                              left: s * colW + (clipL ? 0 : colW * 0.35), width: (e - s) * colW - (clipL ? 0 : colW * 0.35) + (clipR ? 0 : colW * 0.3) - 3,
                              top: 5 + lane * 34, backgroundColor: r.kind === 'cierre' ? undefined : resColor(r),
                              borderTopLeftRadius: clipL ? 0 : 8, borderBottomLeftRadius: clipL ? 0 : 8,
                              ...(drag?.r.key === r.key && drag.moved ? { transform: `translate(${(r.kind === 'reserve' || r.kind === 'ical') ? 0 : Math.round(drag.dx / colW) * colW}px, ${drag.dy}px)`, zIndex: 20, opacity: .9, boxShadow: '0 10px 24px rgba(15,27,48,.3)', cursor: 'grabbing', pointerEvents: 'none' } : {}),
                            }}>
                            {r.status === 'en_casa' && '● '}{r.guestName}
                            {r.kind === 'manual' && r.balanceUsd > 0 && span <= 14 && <span style={{ opacity: .85, fontWeight: 600 }}>· debe {r.balanceUsd} USDT</span>}
                          </div>
                        )
                      })}
                    </div>
                  </div>
                ))}
                <div className="pl-free">Libres</div>
                {free.map((n, i) => <div key={i} className="pl-freec" style={{ color: n <= 0 ? '#B42318' : n === data.rooms.length ? '#0E9F6E' : '#1A2B4C' }}>{n}</div>)}
              </div>
            </div>
            <div className="pl-legend">
              <span><span className="pms-dot" style={{ background: '#E67E22' }} />RESER-VE</span>
              <span><span className="pms-dot" style={{ background: '#25A35A' }} />WhatsApp</span>
              <span><span className="pms-dot" style={{ background: '#003580' }} />Booking</span>
              <span><span className="pms-dot" style={{ background: '#FF385C' }} />Airbnb</span>
              <span>▨ Solicitud sin confirmar</span><span>● En casa</span>
              <span style={{ color: '#B42318' }}>▢ Borde rojo: dos reservas en la misma habitación</span>
              <span>✋ Arrastra una barra para cambiarla de habitación o de fechas</span>
            </div>
          </>
        )}
      </div>
      {toast && <div className="pl-toast">{toast}</div>}
      {open && data && <ReservationDrawer data={data} res={open} onClose={() => setOpen(null)} onChanged={async () => { await reload(); setOpen(null) }} />}
      {create && data && <NewReservationModal data={data} initial={{ start: create.start, end: addDays(create.start, 1), roomIds: create.roomIds, ...(create.kind ? { kind: create.kind } : {}) }} onClose={() => setCreate(null)} onDone={reload} />}
    </>
  )
}

export default function PlanningPage() {
  return <Suspense><PlanningInner /></Suspense>
}
