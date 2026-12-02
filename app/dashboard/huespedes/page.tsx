'use client'

import { Suspense, useEffect, useMemo, useState } from 'react'
import DashboardNav from '@/components/DashboardNav'
import { channel } from '@/lib/channels'
import { PmsStyles, PosadaPicker, fmtDay, usd, usePms } from '@/components/pms/shared'

type Guest = { name: string; phone: string | null; email: string | null; doc: string | null; stays: number; nights: number; totalUsd: number; last: string; first: string; sources: string[] }

function HuespedesInner() {
  const { data, setPosada } = usePms()
  const [guests, setGuests] = useState<Guest[] | null>(null)
  const [q, setQ] = useState('')
  useEffect(() => {
    if (!data?.posada) return
    fetch(`/api/host/guests?posada=${data.posada.slug}`).then(r => r.ok ? r.json() : { guests: [] }).then(d => setGuests(d.guests))
  }, [data?.posada])
  const list = useMemo(() => {
    const qq = q.trim().toLowerCase()
    return (guests ?? []).filter(g => !qq || [g.name, g.phone, g.email, g.doc].some(v => v?.toLowerCase().includes(qq)))
  }, [guests, q])
  const wa = (p: string) => { const d = p.replace(/\D/g, ''); return `https://wa.me/${d.startsWith('0') ? '58' + d.slice(1) : d}` }

  function exportCsv() {
    const rows = [['Nombre', 'Teléfono', 'Correo', 'Documento', 'Estadías', 'Noches', 'Total USDT', 'Primera', 'Última', 'Canales'], ...list.map(g => [g.name, g.phone ?? '', g.email ?? '', g.doc ?? '', String(g.stays), String(g.nights), String(g.totalUsd), g.first, g.last, g.sources.map(s => channel(s).label).join(', ')])]
    const csv = '﻿' + rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(';')).join('\n')
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); a.download = `huespedes-${data?.posada?.slug}.csv`; a.click()
  }

  return (
    <>
      <DashboardNav />
      <PmsStyles />
      <div className="pms">
        <div className="pms-head">
          <div><h1>Huéspedes</h1><p className="pms-sub">Tu libreta de huéspedes, armada sola con tus reservas. Ideal para avisarles de ofertas o saludarlos en temporada.</p></div>
          <div style={{ display: 'flex', gap: '.5rem', flexWrap: 'wrap' }}>
            {data?.posada && <PosadaPicker data={data} onChange={setPosada} />}
            <button className="pms-btn ghost" onClick={exportCsv} disabled={!list.length}>Exportar a Excel</button>
          </div>
        </div>
        <input className="pms-in" style={{ width: '100%', marginBottom: '1rem' }} placeholder="Buscar por nombre, teléfono, correo o documento…" value={q} onChange={e => setQ(e.target.value)} />
        {!guests ? <div className="pms-card pms-muted">Cargando…</div> : list.length === 0 ? <div className="pms-card pms-muted">Aquí aparecerán tus huéspedes a medida que anotes reservas.</div> : (
          <div className="pms-card" style={{ padding: 0, overflowX: 'auto' }}>
            <table className="pms-t">
              <thead><tr><th>Huésped</th><th>Contacto</th><th>Estadías</th><th>Última visita</th><th>Canales</th><th style={{ textAlign: 'right' }}>Total</th></tr></thead>
              <tbody>{list.map((g, i) => (
                <tr key={i}>
                  <td><b>{g.name}</b>{g.stays > 1 && <span className="pms-tag" style={{ marginLeft: 6, background: 'rgba(14,159,110,.1)', color: '#067647' }}>Repite</span>}{g.doc && <div className="pms-muted pms-small">{g.doc}</div>}</td>
                  <td className="pms-small">{g.phone && <a href={wa(g.phone)} target="_blank" rel="noopener noreferrer" style={{ color: '#25A35A', fontWeight: 700, textDecoration: 'none' }}>{g.phone}</a>}{g.email && <div className="pms-muted">{g.email}</div>}{!g.phone && !g.email && <span className="pms-muted">Por el chat de RESER-VE</span>}</td>
                  <td>{g.stays} · {g.nights} noches</td>
                  <td>{fmtDay(g.last, true)}</td>
                  <td>{g.sources.map(s => <span key={s} title={channel(s).label}><span className="pms-dot" style={{ background: channel(s).color }} /></span>)}</td>
                  <td style={{ textAlign: 'right' }}>{usd(g.totalUsd)}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )}
      </div>
    </>
  )
}

export default function HuespedesPage() { return <Suspense><HuespedesInner /></Suspense> }
