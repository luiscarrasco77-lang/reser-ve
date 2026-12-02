'use client'

import { Suspense, useMemo, useState } from 'react'
import ImportarIA from './ImportarIA'
import Link from 'next/link'
import { channel } from '@/lib/channels'
import { DOW, MONTHS, NewReservationModal, PmsStyles, PosadaPicker, ReservationDrawer, addDays, fmtDay, todayVE, usd, usePms, type Res } from './shared'

// "Hoy": lo que el posadero necesita ver cada mañana.
function RecepcionInner() {
  const today = todayVE()
  const { data, reload, setPosada } = usePms({ from: addDays(today, -60), to: addDays(today, 31) })
  const [open, setOpen] = useState<Res | null>(null)
  const [create, setCreate] = useState<false | 'reserva' | 'cierre'>(false)

  const v = useMemo(() => {
    if (!data) return null
    const live = data.reservations.filter(r => r.status !== 'cancelada' && r.kind !== 'cierre')
    const llegadas = live.filter(r => r.start === today && r.status !== 'en_casa' && r.status !== 'salio')
    const salidas = live.filter(r => r.end === today && r.status !== 'salio')
    const enCasa = live.filter(r => r.status === 'en_casa' && r.end > today)
    const proximas = live.filter(r => r.start > today && r.start <= addDays(today, 7) && r.status !== 'solicitud')
    const solicitudes = live.filter(r => r.status === 'solicitud')
    const ocupadas = data.reservations.filter(r => r.status !== 'cancelada' && r.start <= today && today < r.end && r.status !== 'solicitud').reduce((s, r) => s + r.rooms, 0)
    // Por cobrar: saldos de reservas anotadas a mano y el resto de las de RESER-VE con anticipo.
    const porCobrar = live.filter(r => r.end >= addDays(today, -30) && (
      (r.kind === 'manual' && r.balanceUsd > 0) ||
      (r.kind === 'reserve' && r.depositUsd != null && r.paymentStatus === 'pagado' && r.balanceStatus === 'pendiente' && r.start <= addDays(today, 7))))
    const deuda = porCobrar.reduce((s, r) => s + r.balanceUsd, 0)
    const sinAsignar = live.filter(r => r.roomIds.length === 0 && r.end > today && r.status !== 'solicitud')
    // Choques: dos reservas en la misma habitación la misma noche (desde hoy).
    const choques = new Set<string>()
    const fut = live.filter(r => r.end > today && r.kind !== 'cierre')
    for (let i = 0; i < fut.length; i++) for (let j = i + 1; j < fut.length; j++) {
      const a = fut[i], b = fut[j]
      if (a.start < b.end && b.start < a.end && a.roomIds.some(id => b.roomIds.includes(id))) { choques.add(a.key); choques.add(b.key) }
    }
    return { llegadas, salidas, enCasa, proximas, solicitudes, ocupadas, porCobrar, deuda, sinAsignar, choques: choques.size }
  }, [data, today])

  if (!data?.posada || !v) return null
  const total = data.rooms.length
  const pct = total ? Math.round((Math.min(v.ocupadas, total) / total) * 100) : 0
  const d = new Date(today + 'T12:00:00Z')
  const roomName = (r: Res) => r.roomIds.map(id => data.rooms.find(x => x.id === id)?.name).filter(Boolean).join(', ') || 'Sin asignar'

  async function setHk(id: number, housekeeping: string) {
    await fetch('/api/host/rooms', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ posada: data!.posada!.slug, id, housekeeping }) })
    reload()
  }
  const HK: Record<string, { l: string; c: string; bg: string; next: string }> = {
    limpia: { l: 'Lista', c: '#067647', bg: 'rgba(14,159,110,.1)', next: 'sucia' },
    sucia: { l: 'Por limpiar', c: '#B54708', bg: 'rgba(245,158,11,.14)', next: 'limpia' },
    revisar: { l: 'Por revisar', c: '#1A2B4C', bg: 'rgba(26,43,76,.08)', next: 'limpia' },
    fuera_servicio: { l: 'Fuera de servicio', c: '#B42318', bg: 'rgba(180,35,24,.08)', next: 'limpia' },
  }
  const occupiedNow = new Set(data.reservations.filter(r => r.status === 'en_casa' || (r.status === 'confirmada' && r.start <= today && today < r.end)).flatMap(r => r.roomIds))

  const Item = ({ r, action }: { r: Res; action?: string }) => (
    <button className="rc-item" onClick={() => setOpen(r)}>
      <span className="pms-dot" style={{ background: channel(r.source).color }} />
      <span style={{ flex: 1, minWidth: 0 }}>
        <b>{r.guestName}</b>
        <span className="pms-muted pms-small" style={{ display: 'block' }}>{roomName(r)} · {fmtDay(r.start)} → {fmtDay(r.end)}{r.guests ? ` · ${r.guests} pers.` : ''}</span>
      </span>
      {((r.kind === 'manual' && r.balanceUsd > 0) || (r.kind === 'reserve' && r.depositUsd != null && r.paymentStatus === 'pagado' && r.balanceStatus === 'pendiente')) && <span className="pms-tag" style={{ background: 'rgba(245,158,11,.12)', color: '#B54708' }}>{r.kind === 'reserve' ? 'cobrar' : 'debe'} {usd(r.balanceUsd)}</span>}
      {action && <span className="rc-go">{action} →</span>}
    </button>
  )

  return (
    <>
      <PmsStyles />
      <style>{`
        .rc-top{display:flex;justify-content:space-between;align-items:flex-end;gap:1rem;flex-wrap:wrap;margin-bottom:1rem}
        .rc-date{font-family:'Playfair Display',Georgia,serif;font-size:1.6rem;font-weight:800}
        .rc-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:.9rem;margin-bottom:1rem}.rc-grid.rc-two{grid-template-columns:minmax(0,2fr) minmax(0,1fr)}@media(max-width:900px){.rc-grid,.rc-grid.rc-two{grid-template-columns:minmax(0,1fr)}}
        .rc-col h3{font-size:0.78rem;font-weight:800;letter-spacing:0;margin:0 0 .6rem;display:flex;justify-content:space-between}
        .rc-item{display:flex;align-items:center;gap:.6rem;width:100%;text-align:left;background:#FDFBF7;border:1px solid rgba(26,43,76,.07);border-radius:12px !important;padding:.6rem .7rem;margin-bottom:.45rem;cursor:pointer;font-family:inherit;color:#1A2B4C}
        .rc-item:hover{border-color:rgba(230,126,34,.4)}
        .rc-go{font-size:.75rem;font-weight:800;color:#E67E22;white-space:nowrap}
        .rc-empty{color:#5E6A7D;font-size:.84rem;padding:.4rem 0}
        .rc-bar{height:8px;border-radius:99px;background:#F0ECE6;overflow:hidden;margin-top:.4rem}.rc-bar div{height:100%;background:#0E9F6E;border-radius:99px}
        .rc-rooms{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:.5rem}
        .rc-room{display:flex;flex-direction:column;align-items:flex-start;gap:.3rem;text-align:left;background:#FDFBF7;border:1px solid rgba(26,43,76,.07);border-radius:12px !important;padding:.6rem .7rem;cursor:pointer;font-family:inherit;color:#1A2B4C}
        .rc-room:hover{border-color:rgba(230,126,34,.4)}.rc-room small{color:#5E6A7D;font-size:.72rem}
        .rc-alert{display:flex;justify-content:space-between;align-items:center;gap:.8rem;border-radius:12px;padding:.7rem .9rem;margin-bottom:.6rem;font-size:.88rem;text-decoration:none;color:inherit}
      `}</style>
      <div className="rc-top">
        <div>
          <div className="pms-muted pms-small" style={{ fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase' }}>Hoy</div>
          <div className="rc-date">{DOW[d.getUTCDay()].charAt(0).toUpperCase() + DOW[d.getUTCDay()].slice(1)} {d.getUTCDate()} de {MONTHS[d.getUTCMonth()]}</div>
        </div>
        <div style={{ display: 'flex', gap: '.5rem', flexWrap: 'wrap' }}>
          <PosadaPicker data={data} onChange={setPosada} />
          <Link href="/dashboard/planning" className="pms-btn ghost" style={{ textDecoration: 'none' }}>Ver por habitación</Link>
          <button className="pms-btn ghost" onClick={() => setCreate('cierre')}>🧹 Bloquear habitación</button>
          <button className="pms-btn" onClick={() => setCreate('reserva')}>+ Nueva reserva</button>
        </div>
      </div>

      {data.posada && <ImportarIA key={data.posada.slug} posada={data.posada.slug} onSaved={reload} />}
      {v.solicitudes.length > 0 && <Link href="/dashboard/solicitudes" className="rc-alert" style={{ background: 'rgba(245,158,11,.1)' }}><span>📩 <b>{v.solicitudes.length} {v.solicitudes.length === 1 ? 'solicitud' : 'solicitudes'} de RESER-VE</b> esperando tu respuesta (24 h).</span><span className="rc-go">Responder →</span></Link>}
      {v.choques > 0 && <Link href="/dashboard/planning" className="rc-alert" style={{ background: 'rgba(180,35,24,.08)', color: '#B42318' }}><span>⚠️ <b>Posible overbooking:</b> {v.choques} reservas comparten habitación las mismas noches.</span><span className="rc-go">Resolver en el plano →</span></Link>}
      {v.sinAsignar.length > 0 && <Link href="/dashboard/planning" className="rc-alert" style={{ background: 'rgba(26,43,76,.05)' }}><span>🛏️ {v.sinAsignar.length} {v.sinAsignar.length === 1 ? 'reserva sin habitación asignada' : 'reservas sin habitación asignada'}.</span><span className="rc-go">Asignar →</span></Link>}

      <div className="pms-kpis">
        <div className="pms-kpi"><span>Ocupación hoy</span><b>{pct}%</b><small>{Math.min(v.ocupadas, total)} de {total} habitaciones</small><div className="rc-bar"><div style={{ width: `${pct}%` }} /></div></div>
        <div className="pms-kpi"><span>Llegan hoy</span><b>{v.llegadas.length}</b><small>{v.llegadas.reduce((s, r) => s + (r.guests ?? 0), 0)} personas</small></div>
        <div className="pms-kpi"><span>Salen hoy</span><b>{v.salidas.length}</b><small>habitaciones por preparar</small></div>
        <div className="pms-kpi"><span>Por cobrar</span><b style={{ color: v.deuda > 0 ? '#B54708' : '#0E9F6E' }}>{usd(Math.round(v.deuda * 100) / 100)}</b><small>{v.porCobrar.length} reservas con saldo</small></div>
      </div>

      <div className="rc-grid">
        <div className="pms-card rc-col"><h3><span>🛬 Llegadas</span><span className="pms-muted">{v.llegadas.length}</span></h3>
          {v.llegadas.length ? v.llegadas.map(r => <Item key={r.key} r={r} action="Check-in" />) : <div className="rc-empty">Nadie llega hoy.</div>}</div>
        <div className="pms-card rc-col"><h3><span>🧳 Salidas</span><span className="pms-muted">{v.salidas.length}</span></h3>
          {v.salidas.length ? v.salidas.map(r => <Item key={r.key} r={r} action="Check-out" />) : <div className="rc-empty">Nadie sale hoy.</div>}</div>
        <div className="pms-card rc-col"><h3><span>🏡 En casa</span><span className="pms-muted">{v.enCasa.length}</span></h3>
          {v.enCasa.length ? v.enCasa.map(r => <Item key={r.key} r={r} />) : <div className="rc-empty">No hay huéspedes con check-in hecho.</div>}</div>
      </div>
      <div className="pms-card" style={{ marginBottom: '1rem' }}>
        <div className="rc-col"><h3><span>🧹 Habitaciones</span><span className="pms-muted" style={{ textTransform: 'none', letterSpacing: 0, fontWeight: 500 }}>Toca para cambiar el estado</span></h3></div>
        <div className="rc-rooms">
          {data.rooms.map(room => {
            const h = HK[room.housekeeping] ?? HK.limpia
            return (
              <button key={room.id} className="rc-room" onClick={() => setHk(room.id, h.next)} title={`Marcar como ${HK[h.next].l.toLowerCase()}`}>
                <b>{room.name}</b>
                <span className="pms-tag" style={{ color: h.c, background: h.bg }}>{h.l}</span>
                <small>{occupiedNow.has(room.id) ? 'Ocupada' : 'Libre hoy'}</small>
              </button>
            )
          })}
        </div>
      </div>
      <div className="rc-grid rc-two">
        <div className="pms-card rc-col"><h3><span>📅 Próximos 7 días</span><Link href="/dashboard/reservas" className="rc-go" style={{ textDecoration: 'none' }}>Todas →</Link></h3>
          {v.proximas.length ? v.proximas.map(r => <Item key={r.key} r={r} />) : <div className="rc-empty">No hay llegadas en la próxima semana.</div>}</div>
        <div className="pms-card rc-col"><h3><span>💵 Saldos por cobrar</span></h3>
          {v.porCobrar.length ? v.porCobrar.slice(0, 6).map(r => <Item key={r.key} r={r} />) : <div className="rc-empty">Todo cobrado. 👌</div>}
          {data.rate && <div className="pms-muted pms-small" style={{ marginTop: '.5rem' }}>Tasa del día (Binance): Bs {data.rate.usd.toLocaleString('es-VE', { maximumFractionDigits: 2 })} por USDT ({data.rate.fechaValor})</div>}</div>
      </div>
      {open && <ReservationDrawer data={data} res={open} onClose={() => setOpen(null)} onChanged={async () => { await reload(); setOpen(null) }} />}
      {create && <NewReservationModal data={data} initial={{ kind: create }} onClose={() => setCreate(false)} onDone={reload} />}
    </>
  )
}

export default function Recepcion() { return <Suspense><RecepcionInner /></Suspense> }
