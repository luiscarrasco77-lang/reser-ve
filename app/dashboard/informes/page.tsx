'use client'

import { Suspense, useEffect, useState } from 'react'
import DashboardNav from '@/components/DashboardNav'
import { channel } from '@/lib/channels'
import { METHODS } from '@/lib/payments-client'
import { MONTHS, PmsStyles, PosadaPicker, usd, usePms } from '@/components/pms/shared'

type Report = {
  month: string; days: number; rooms: number; available: number; sold: number; closed: number; occupancy: number
  revenue: number; adr: number; revpar: number; stays: number; guests: number
  byChannel: { source: string; nights: number; stays: number; revenue: number }[]
  byRoom: { id: number; name: string; nights: number; occupancy: number }[]
  received: number; byMethod: { method: string; amountUsd: number }[]; unassigned: number
}

function shift(m: string, n: number) { const [y, mo] = m.split('-').map(Number); return new Date(Date.UTC(y, mo - 1 + n, 1)).toISOString().slice(0, 7) }

function InformesInner() {
  const { data, setPosada, slug } = usePms()
  const [month, setMonth] = useState(() => new Date(Date.now() - 4 * 3600_000).toISOString().slice(0, 7))
  const [rep, setRep] = useState<Report | null>(null)
  const [prev, setPrev] = useState<Report | null>(null)
  useEffect(() => {
    if (!data?.posada) return
    const get = (m: string) => fetch(`/api/host/reports?posada=${data.posada!.slug}&month=${m}`).then(r => r.ok ? r.json() : null)
    Promise.all([get(month), get(shift(month, -1))]).then(([a, b]) => { setRep(a); setPrev(b) })
  }, [data?.posada, month, slug])

  const [y, m] = month.split('-').map(Number)
  const delta = (a: number, b?: number) => b == null || b === 0 ? null : Math.round(((a - b) / b) * 100)
  const Kpi = ({ label, value, sub, d }: { label: string; value: string; sub?: string; d?: number | null }) => (
    <div className="pms-kpi"><span>{label}</span><b>{value}</b>{sub && <small>{sub}</small>}{d != null && <small style={{ display: 'block', color: d >= 0 ? '#0E9F6E' : '#B42318', fontWeight: 700 }}>{d >= 0 ? '▲' : '▼'} {Math.abs(d)}% vs. mes anterior</small>}</div>
  )
  const maxCh = Math.max(1, ...(rep?.byChannel.map(c => c.nights) ?? [1]))

  function exportCsv() {
    if (!rep) return
    const rows: string[][] = [['Informe', `${MONTHS[m - 1]} ${y}`], [], ['Ocupación %', String(rep.occupancy)], ['Noches vendidas', String(rep.sold)], ['Noches disponibles', String(rep.available)], ['Ingresos USDT', String(rep.revenue)], ['Tarifa promedio USDT', String(rep.adr)], ['RevPAR USDT', String(rep.revpar)], ['Llegadas', String(rep.stays)], ['Cobrado USDT', String(rep.received)], [], ['Canal', 'Noches', 'Llegadas', 'Ingresos USDT'], ...rep.byChannel.map(c => [channel(c.source).label, String(c.nights), String(c.stays), String(c.revenue)]), [], ['Habitación', 'Noches', 'Ocupación %'], ...rep.byRoom.map(r => [r.name, String(r.nights), String(r.occupancy)])]
    const csv = '﻿' + rows.map(r => r.map(c => `"${c}"`).join(';')).join('\n')
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); a.download = `informe-${data?.posada?.slug}-${month}.csv`; a.click()
  }

  return (
    <>
      <DashboardNav />
      <PmsStyles />
      <style>{`.inf-bar{height:10px;border-radius:99px;background:#F0ECE6;overflow:hidden;margin-top:.3rem}.inf-bar div{height:100%;border-radius:99px}
        .inf-grid{display:grid;grid-template-columns:1fr 1fr;gap:.9rem}@media(max-width:860px){.inf-grid{grid-template-columns:1fr}}
        .inf-line{padding:.55rem 0;border-bottom:1px solid rgba(26,43,76,.06);font-size:.88rem}`}</style>
      <div className="pms">
        <div className="pms-head">
          <div><h1>Cuánto voy</h1><p className="pms-sub">Cómo le va a tu posada: ocupación, ingresos y de dónde vienen tus huéspedes.</p></div>
          <div style={{ display: 'flex', gap: '.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
            {data?.posada && <PosadaPicker data={data} onChange={setPosada} />}
            <button className="pms-chip" onClick={() => setMonth(shift(month, -1))}>‹</button>
            <b style={{ textTransform: 'capitalize', minWidth: 120, textAlign: 'center' }}>{MONTHS[m - 1]} {y}</b>
            <button className="pms-chip" onClick={() => setMonth(shift(month, 1))}>›</button>
            <button className="pms-btn ghost" onClick={exportCsv} disabled={!rep}>Exportar a Excel</button>
          </div>
        </div>
        {!rep ? <div className="pms-card pms-muted">Cargando…</div> : (
          <>
            <div className="pms-kpis">
              <Kpi label="Qué tan llena" value={`${rep.occupancy}%`} sub={`${rep.sold} de ${rep.available} noches ocupadas`} d={delta(rep.occupancy, prev?.occupancy)} />
              <Kpi label="Lo que ganaste" value={usd(rep.revenue)} sub="lo que recibes tú" d={delta(rep.revenue, prev?.revenue)} />
              <Kpi label="Precio promedio" value={usd(rep.adr)} sub="por habitación y noche" />
              <Kpi label="Lo que deja cada habitación" value={usd(rep.revpar)} sub="por noche, ocupada o no" />
              <Kpi label="Huéspedes que llegaron" value={String(rep.stays)} sub={`${rep.guests} personas`} d={delta(rep.stays, prev?.stays)} />
              <Kpi label="Dinero que entró" value={usd(rep.received)} sub="tus cobros + pagos de RESER-VE" />
            </div>
            {rep.unassigned > 0 && <div className="pms-err" style={{ background: 'rgba(245,158,11,.1)', color: '#B54708' }}>{rep.unassigned} reservas sin habitación asignada: no cuentan en la ocupación por habitación. <a href="/dashboard/planning" style={{ color: 'inherit', fontWeight: 700 }}>Asignarlas →</a></div>}
            <div className="inf-grid">
              <div className="pms-card">
                <div className="pms-sec" style={{ marginTop: 0 }}>De dónde vienen tus reservas</div>
                {rep.byChannel.length === 0 ? <div className="pms-muted pms-small">Sin reservas este mes.</div> : rep.byChannel.map(c => (
                  <div className="inf-line" key={c.source}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}><span><span className="pms-dot" style={{ background: channel(c.source).color }} />{channel(c.source).label}</span><span className="pms-muted">{c.nights} {c.nights === 1 ? "noche" : "noches"} · {usd(c.revenue)}</span></div>
                    <div className="inf-bar"><div style={{ width: `${(c.nights / maxCh) * 100}%`, background: channel(c.source).color }} /></div>
                  </div>
                ))}
              </div>
              <div className="pms-card">
                <div className="pms-sec" style={{ marginTop: 0 }}>Qué tan llena estuvo cada habitación</div>
                {rep.byRoom.map(r => (
                  <div className="inf-line" key={r.id}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>{r.name}</span><span className="pms-muted">{r.nights} {r.nights === 1 ? "noche" : "noches"} · {r.occupancy}%</span></div>
                    <div className="inf-bar"><div style={{ width: `${Math.min(100, r.occupancy)}%`, background: '#0E9F6E' }} /></div>
                  </div>
                ))}
              </div>
              <div className="pms-card">
                <div className="pms-sec" style={{ marginTop: 0 }}>Cobros del mes por método</div>
                {rep.byMethod.length === 0 ? <div className="pms-muted pms-small">No anotaste cobros este mes.</div> : rep.byMethod.map(x => (
                  <div className="inf-line" key={x.method} style={{ display: 'flex', justifyContent: 'space-between' }}><span>{x.method === 'reserve' ? 'Pagos de RESER-VE' : METHODS.find(mm => mm.key === x.method)?.label ?? x.method}</span><b>{usd(x.amountUsd)}</b></div>
                ))}
              </div>
              <div className="pms-card pms-small" style={{ lineHeight: 1.6 }}>
                <div className="pms-sec" style={{ marginTop: 0 }}>Cómo leer estos números</div>
                <b>Qué tan llena:</b> de todas las noches que podías vender, cuántas vendiste (sin contar los días que cerraste).<br />
                <b>Precio promedio:</b> lo que cobras en promedio por habitación y noche.<br />
                <b>Lo que deja cada habitación:</b> lo que ganas por habitación y noche, contando también las noches vacías. Si sube, a tu posada le va mejor.<br />
                Las reservas de RESER-VE cuentan por lo que recibes tú (después de la comisión).
              </div>
            </div>
          </>
        )}
      </div>
    </>
  )
}

export default function InformesPage() { return <Suspense><InformesInner /></Suspense> }
