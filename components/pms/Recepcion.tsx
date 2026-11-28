'use client'

import { Suspense, useMemo, useState } from 'react'
import Link from 'next/link'
import { channel } from '@/lib/channels'
import { DOW, MONTHS, NewReservationModal, PmsStyles, PosadaPicker, ReservationDrawer, addDays, fmtDay, todayVE, usd, usePms, type Res } from './shared'

// "Hoy": lo que el posadero necesita ver cada mañana.
function RecepcionInner() {
  const today = todayVE()
  const { data, reload, setPosada } = usePms({ from: addDays(today, -60), to: addDays(today, 31) })
  const [open, setOpen] = useState<Res | null>(null)
  const [create, setCreate] = useState(false)

  const v = useMemo(() => {
    if (!data) return null
    const live = data.reservations.filter(r => r.status !== 'cancelada' && r.kind !== 'cierre')
    const llegadas = live.filter(r => r.start === today && r.status !== 'en_casa' && r.status !== 'salio')
    const salidas = live.filter(r => r.end === today && r.status !== 'salio')
    const enCasa = live.filter(r => r.status === 'en_casa' && r.end > today)
    const proximas = live.filter(r => r.start > today && r.start <= addDays(today, 7) && r.status !== 'solicitud')
    const solicitudes = live.filter(r => r.status === 'solicitud')
    const ocupadas = data.reservations.filter(r => r.status !== 'cancelada' && r.start <= today && today < r.end && r.status !== 'solicitud').reduce((s, r) => s + r.rooms, 0)
    const porCobrar = live.filter(r => r.kind === 'manual' && r.balanceUsd > 0 && r.end >= addDays(today, -30))
    const deuda = porCobrar.reduce((s, r) => s + r.balanceUsd, 0)
    const sinAsignar = live.filter(r => r.roomIds.length === 0 && r.end > today && r.status !== 'solicitud')
    return { llegadas, salidas, enCasa, proximas, solicitudes, ocupadas, porCobrar, deuda, sinAsignar }
  }, [data, today])

  if (!data?.posada || !v) return null
  const total = data.rooms.length
  const pct = total ? Math.round((Math.min(v.ocupadas, total) / total) * 100) : 0
  const d = new Date(today + 'T12:00:00Z')
  const roomName = (r: Res) => r.roomIds.map(id => data.rooms.find(x => x.id === id)?.name).filter(Boolean).join(', ') || 'Sin asignar'

  const Item = ({ r, action }: { r: Res; action?: string }) => (
    <button className="rc-item" onClick={() => setOpen(r)}>
      <span className="pms-dot" style={{ background: channel(r.source).color }} />
      <span style={{ flex: 1, minWidth: 0 }}>
        <b>{r.guestName}</b>
        <span className="pms-muted pms-small" style={{ display: 'block' }}>{roomName(r)} · {fmtDay(r.start)} → {fmtDay(r.end)}{r.guests ? ` · ${r.guests} pers.` : ''}</span>
      </span>
      {r.kind === 'manual' && r.balanceUsd > 0 && <span className="pms-tag" style={{ background: 'rgba(245,158,11,.12)', color: '#B54708' }}>debe {usd(r.balanceUsd)}</span>}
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
        .rc-col h3{font-size:.78rem;font-weight:800;letter-spacing:.06em;text-transform:uppercase;margin:0 0 .6rem;display:flex;justify-content:space-between}
        .rc-item{display:flex;align-items:center;gap:.6rem;width:100%;text-align:left;background:#FDFBF7;border:1px solid rgba(26,43,76,.07);border-radius:12px !important;padding:.6rem .7rem;margin-bottom:.45rem;cursor:pointer;font-family:inherit;color:#1A2B4C}
        .rc-item:hover{border-color:rgba(230,126,34,.4)}
        .rc-go{font-size:.75rem;font-weight:800;color:#E67E22;white-space:nowrap}
        .rc-empty{color:#7A8699;font-size:.84rem;padding:.4rem 0}
        .rc-bar{height:8px;border-radius:99px;background:#F0ECE6;overflow:hidden;margin-top:.4rem}.rc-bar div{height:100%;background:#0E9F6E;border-radius:99px}
        .rc-alert{display:flex;justify-content:space-between;align-items:center;gap:.8rem;border-radius:12px;padding:.7rem .9rem;margin-bottom:.6rem;font-size:.88rem;text-decoration:none;color:inherit}
      `}</style>
      <div className="rc-top">
        <div>
          <div className="pms-muted pms-small" style={{ fontWeight: 800, letterSpacing: '.08em', textTransform: 'uppercase' }}>Hoy</div>
          <div className="rc-date">{DOW[d.getUTCDay()].charAt(0).toUpperCase() + DOW[d.getUTCDay()].slice(1)} {d.getUTCDate()} de {MONTHS[d.getUTCMonth()]}</div>
        </div>
        <div style={{ display: 'flex', gap: '.5rem', flexWrap: 'wrap' }}>
          <PosadaPicker data={data} onChange={setPosada} />
          <Link href="/dashboard/planning" className="pms-btn ghost" style={{ textDecoration: 'none' }}>Ver plano</Link>
          <button className="pms-btn" onClick={() => setCreate(true)}>+ Nueva reserva</button>
        </div>
      </div>

      {v.solicitudes.length > 0 && <Link href="/dashboard/solicitudes" className="rc-alert" style={{ background: 'rgba(245,158,11,.1)' }}><span>📩 <b>{v.solicitudes.length} {v.solicitudes.length === 1 ? 'solicitud' : 'solicitudes'} de RESER-VE</b> esperando tu respuesta (24 h).</span><span className="rc-go">Responder →</span></Link>}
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
      <div className="rc-grid rc-two">
        <div className="pms-card rc-col"><h3><span>📅 Próximos 7 días</span><Link href="/dashboard/reservas" className="rc-go" style={{ textDecoration: 'none' }}>Todas →</Link></h3>
          {v.proximas.length ? v.proximas.map(r => <Item key={r.key} r={r} />) : <div className="rc-empty">No hay llegadas en la próxima semana.</div>}</div>
        <div className="pms-card rc-col"><h3><span>💵 Saldos por cobrar</span></h3>
          {v.porCobrar.length ? v.porCobrar.slice(0, 6).map(r => <Item key={r.key} r={r} />) : <div className="rc-empty">Todo cobrado. 👌</div>}
          {data.rate && <div className="pms-muted pms-small" style={{ marginTop: '.5rem' }}>Tasa BCV: Bs {data.rate.usd.toLocaleString('es-VE', { maximumFractionDigits: 2 })} por USD ({data.rate.fechaValor})</div>}</div>
      </div>
      {open && <ReservationDrawer data={data} res={open} onClose={() => setOpen(null)} onChanged={async () => { await reload(); setOpen(null) }} />}
      {create && <NewReservationModal data={data} onClose={() => setCreate(false)} onDone={reload} />}
    </>
  )
}

export default function Recepcion() { return <Suspense><RecepcionInner /></Suspense> }
