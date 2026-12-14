'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { CARITAS, FACILIDAD, RECOMIENDA } from '@/lib/feedback'

type Row = {
  id: number; rating: number | null; facilidad: string | null; comentario: string | null; createdAt: string
  data: { dificultades?: string[]; recomienda?: string; falta?: string; contactar?: boolean }
  userId: number; userName: string | null; userEmail: string | null; posadaNombre: string | null; posadaSlug: string | null
}

// Opiniones de los posaderos sobre el registro de su posada (beta), con un pequeño resumen arriba.
export default function Opiniones() {
  const [rows, setRows] = useState<Row[] | null>(null)
  useEffect(() => { fetch('/api/admin/feedback').then(r => r.ok ? r.json() : []).then(setRows).catch(() => setRows([])) }, [])
  if (!rows) return <div style={{ color: 'var(--muted)', fontSize: '.88rem' }}>Cargando…</div>
  const n = rows.length
  const media = n ? rows.reduce((s, r) => s + (r.rating ?? 0), 0) / n : 0
  const dif: Record<string, number> = {}
  rows.forEach(r => (r.data?.dificultades ?? []).forEach(d => { dif[d] = (dif[d] ?? 0) + 1 }))
  const top = Object.entries(dif).sort((a, b) => b[1] - a[1]).slice(0, 4)
  const recSi = rows.filter(r => r.data?.recomienda === 'si').length
  const label = (list: readonly { id: string; label: string }[], id?: string | null) => list.find(x => x.id === id)?.label ?? '—'
  return (
    <div>
      <style>{`
        .op-sum{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:.8rem;margin-bottom:1.2rem}
        .op-k{background:white;border-radius:12px;padding:1rem 1.1rem;box-shadow:0 2px 8px rgba(26,43,76,.06)}
        .op-k b{display:block;font-size:1.4rem;color:var(--indigo)} .op-k span{font-size:.75rem;color:var(--muted)}
        .op-row{background:white;border-radius:12px;padding:1rem 1.1rem;box-shadow:0 2px 8px rgba(26,43,76,.06);margin-bottom:.7rem}
        .op-top{display:flex;gap:.6rem;align-items:center;flex-wrap:wrap;font-size:.84rem}
        .op-tag{font-size:.72rem;font-weight:700;background:rgba(26,43,76,.06);padding:.18rem .55rem;border-radius:99px}
        .op-txt{font-size:.86rem;line-height:1.55;margin:.45rem 0 0;white-space:pre-wrap}
      `}</style>
      {n === 0 ? (
        <div style={{ background: 'white', borderRadius: 14, padding: '3rem', textAlign: 'center', color: 'var(--muted)', fontSize: '.9rem' }}>Todavía no hay opiniones.</div>
      ) : (
        <>
          <div className="op-sum">
            <div className="op-k"><b>{n}</b><span>opiniones</span></div>
            <div className="op-k"><b>{CARITAS[Math.max(0, Math.round(media) - 1)]} {media.toFixed(1)}/5</b><span>valoración media</span></div>
            <div className="op-k"><b>{Math.round((recSi / n) * 100)}%</b><span>nos recomendaría</span></div>
            <div className="op-k"><b style={{ fontSize: '.9rem', lineHeight: 1.4 }}>{top.map(([d, c]) => `${d} (${c})`).join(' · ') || '—'}</b><span>lo que más cuesta</span></div>
          </div>
          {rows.map(r => (
            <div key={r.id} className="op-row">
              <div className="op-top">
                <span style={{ fontSize: '1.3rem' }}>{r.rating ? CARITAS[r.rating - 1] : '—'}</span>
                <Link href={`/admin/usuarios/${r.userId}`} style={{ fontWeight: 800, color: 'var(--indigo)' }}>{r.userName ?? r.userEmail}</Link>
                {r.posadaNombre && <span style={{ color: 'var(--muted)' }}>{r.posadaNombre}</span>}
                <span className="op-tag">Registro: {label(FACILIDAD, r.facilidad)}</span>
                <span className="op-tag">Recomienda: {label(RECOMIENDA, r.data?.recomienda)}</span>
                {r.data?.contactar && <span className="op-tag" style={{ background: 'rgba(6,118,71,.08)', color: '#067647' }}>Acepta que le escribamos</span>}
                <span style={{ marginLeft: 'auto', color: 'var(--muted)', fontSize: '.75rem' }}>{new Date(r.createdAt).toLocaleDateString('es-VE', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
              </div>
              {(r.data?.dificultades ?? []).length > 0 && <p className="op-txt"><b>Le costó:</b> {r.data.dificultades!.join(', ')}</p>}
              {r.data?.falta && <p className="op-txt"><b>Qué le falta a RESER-VE:</b> {r.data.falta}</p>}
              {r.comentario && <p className="op-txt"><b>Comentario:</b> {r.comentario}</p>}
            </div>
          ))}
        </>
      )}
    </div>
  )
}
