'use client'

import { Suspense, useMemo, useState } from 'react'
import DashboardNav from '@/components/DashboardNav'
import { channel } from '@/lib/channels'
import {
  NewReservationModal, PmsStyles, PosadaPicker, ReservationDrawer, STATUS, fmtDay, todayVE, usd, usePms, type Res,
} from '@/components/pms/shared'

type Filter = 'proximas' | 'en_casa' | 'solicitudes' | 'deben' | 'pasadas' | 'canceladas' | 'todas'

function ReservasInner() {
  const { data, loading, reload, setPosada } = usePms()
  const [filter, setFilter] = useState<Filter>('proximas')
  const [q, setQ] = useState('')
  const [src, setSrc] = useState('')
  const [open, setOpen] = useState<Res | null>(null)
  const [create, setCreate] = useState(false)
  const today = todayVE()

  const all = useMemo(() => (data?.reservations ?? []).filter(r => r.kind !== 'cierre'), [data])
  const counts = useMemo(() => ({
    proximas: all.filter(r => r.end > today && ['confirmada', 'en_casa'].includes(r.status)).length,
    en_casa: all.filter(r => r.status === 'en_casa').length,
    solicitudes: all.filter(r => r.status === 'solicitud').length,
    deben: all.filter(r => r.kind === 'manual' && r.status !== 'cancelada' && r.balanceUsd > 0).length,
  }), [all, today])

  const list = useMemo(() => {
    const qq = q.trim().toLowerCase()
    let l = all.filter(r => {
      if (filter === 'proximas') return r.end > today && ['confirmada', 'en_casa'].includes(r.status)
      if (filter === 'en_casa') return r.status === 'en_casa'
      if (filter === 'solicitudes') return r.status === 'solicitud'
      if (filter === 'deben') return r.kind === 'manual' && r.status !== 'cancelada' && r.balanceUsd > 0
      if (filter === 'pasadas') return r.end <= today && r.status !== 'cancelada'
      if (filter === 'canceladas') return r.status === 'cancelada'
      return true
    })
    if (src) l = l.filter(r => r.source === src)
    if (qq) l = l.filter(r => [r.guestName, r.guestPhone, r.guestEmail, r.code, r.notes].some(v => v?.toLowerCase().includes(qq)))
    return filter === 'pasadas' || filter === 'canceladas' || filter === 'todas' ? [...l].sort((a, b) => b.start.localeCompare(a.start)) : l
  }, [all, filter, q, src, today])

  const roomName = (r: Res) => r.roomIds.map(id => data?.rooms.find(x => x.id === id)?.name).filter(Boolean).join(', ') || `${r.rooms} sin asignar`

  function exportCsv() {
    const rows = [['Huésped', 'Teléfono', 'Correo', 'Documento', 'Llegada', 'Salida', 'Noches', 'Habitaciones', 'Personas', 'Canal', 'Estado', 'Total USD', 'Cobrado USDT', 'Saldo USDT', 'Código', 'Notas']]
    for (const r of list) rows.push([r.guestName, r.guestPhone ?? '', r.guestEmail ?? '', r.guestDoc ?? '', r.start, r.end, String(r.nights), roomName(r), String(r.guests ?? ''), channel(r.source).label, STATUS[r.status].l, String(r.totalUsd ?? ''), String(r.paidUsd), String(r.balanceUsd), r.code ?? '', (r.notes ?? '').replace(/\n/g, ' ')])
    const csv = '﻿' + rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(';')).join('\n')
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); a.download = `reservas-${data?.posada?.slug}-${today}.csv`; a.click()
  }

  const tabs: { k: Filter; l: string; n?: number }[] = [
    { k: 'proximas', l: 'Próximas', n: counts.proximas }, { k: 'en_casa', l: 'En casa', n: counts.en_casa },
    { k: 'solicitudes', l: 'Solicitudes RESER-VE', n: counts.solicitudes }, { k: 'deben', l: 'Con saldo pendiente', n: counts.deben },
    { k: 'pasadas', l: 'Pasadas' }, { k: 'canceladas', l: 'Canceladas' }, { k: 'todas', l: 'Todas' },
  ]

  return (
    <>
      <DashboardNav />
      <PmsStyles />
      <div className="pms">
        <div className="pms-head">
          <div><h1>Reservas</h1><p className="pms-sub">Todas tus reservas en un solo lugar: RESER-VE, WhatsApp, teléfono, Booking, Airbnb…</p></div>
          <div style={{ display: 'flex', gap: '.5rem', flexWrap: 'wrap' }}>
            {data?.posada && <PosadaPicker data={data} onChange={setPosada} />}
            {data?.posada && <button className="pms-btn ghost" onClick={exportCsv}>Exportar a Excel</button>}
            {data?.posada && <button className="pms-btn" onClick={() => setCreate(true)}>+ Nueva reserva</button>}
          </div>
        </div>
        {counts.solicitudes > 0 && (
          <a href="/dashboard/solicitudes" className="pms-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', textDecoration: 'none', color: 'inherit', background: 'rgba(245,158,11,.08)', borderColor: 'rgba(245,158,11,.3)', marginBottom: '1rem' }}>
            <span><b>Tienes {counts.solicitudes} {counts.solicitudes === 1 ? 'solicitud' : 'solicitudes'} de RESER-VE por responder.</b> <span className="pms-muted">Respóndelas en menos de 24 h o se cancelan solas.</span></span>
            <span className="pms-btn">Responder →</span>
          </a>
        )}
        <div className="pms-chips" style={{ marginBottom: '.8rem' }}>
          {tabs.map(t => <button key={t.k} className={`pms-chip${filter === t.k ? ' on' : ''}`} onClick={() => setFilter(t.k)}>{t.l}{t.n ? ` (${t.n})` : ''}</button>)}
        </div>
        <div style={{ display: 'flex', gap: '.5rem', marginBottom: '1rem', flexWrap: 'wrap' }}>
          <input className="pms-in" style={{ flex: 1, minWidth: 220 }} placeholder="Buscar por nombre, teléfono, correo o código…" value={q} onChange={e => setQ(e.target.value)} />
          <select className="pms-select" value={src} onChange={e => setSrc(e.target.value)}>
            <option value="">Todos los canales</option>
            {[...new Set(all.map(r => r.source))].map(s => <option key={s} value={s}>{channel(s).label}</option>)}
          </select>
        </div>
        {!data ? <div className="pms-card pms-muted">{loading ? 'Cargando…' : 'No tienes posadas todavía.'}</div> : list.length === 0 ? (
          <div className="pms-card pms-muted" style={{ textAlign: 'center', padding: '2.5rem' }}>
            No hay reservas aquí.{filter === 'proximas' && <><br /><button className="pms-btn" style={{ marginTop: '1rem' }} onClick={() => setCreate(true)}>+ Anotar mi primera reserva</button></>}
          </div>
        ) : (
          <div className="pms-card" style={{ padding: 0, overflowX: 'auto' }}>
            <table className="pms-t">
              <thead><tr><th>Huésped</th><th>Fechas</th><th>Habitación</th><th>Canal</th><th>Estado</th><th style={{ textAlign: 'right' }}>Total</th><th style={{ textAlign: 'right' }}>Saldo</th></tr></thead>
              <tbody>
                {list.map(r => {
                  const st = STATUS[r.status]
                  return (
                    <tr key={r.key} className="click" onClick={() => setOpen(r)}>
                      <td><b>{r.guestName}</b><div className="pms-muted pms-small">{[r.guestPhone ?? r.code, r.guests ? `${r.guests} pers.` : null].filter(Boolean).join(' · ')}</div></td>
                      <td style={{ whiteSpace: 'nowrap' }}>{fmtDay(r.start)} → {fmtDay(r.end)}<div className="pms-muted pms-small">{r.nights} {r.nights === 1 ? 'noche' : 'noches'}</div></td>
                      <td className={r.roomIds.length ? '' : 'pms-muted'}>{roomName(r)}</td>
                      <td style={{ whiteSpace: 'nowrap' }}><span className="pms-dot" style={{ background: channel(r.source).color }} />{channel(r.source).label}</td>
                      <td><span className="pms-tag" style={{ color: st.c, background: st.bg }}>{st.l}</span></td>
                      <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>{usd(r.kind === 'reserve' ? r.incomeUsd : r.totalUsd)}</td>
                      <td style={{ textAlign: 'right', whiteSpace: 'nowrap', fontWeight: 700, color: r.kind === 'manual' && r.balanceUsd > 0 ? '#B54708' : '#0E9F6E' }}>
                        {r.kind === 'reserve' ? (r.paymentStatus === 'pagado' ? 'Pagada' : r.paymentStatus === 'reportado' ? 'Verificando' : r.paymentStatus === 'pendiente' ? 'Por pagar' : '—') : r.totalUsd == null ? '—' : r.balanceUsd > 0 ? usd(r.balanceUsd) : 'Pagada'}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {open && data && <ReservationDrawer data={data} res={open} onClose={() => setOpen(null)} onChanged={async () => { await reload(); setOpen(null) }} />}
      {create && data && <NewReservationModal data={data} onClose={() => setCreate(false)} onDone={reload} />}
    </>
  )
}

export default function ReservasPage() { return <Suspense><ReservasInner /></Suspense> }
