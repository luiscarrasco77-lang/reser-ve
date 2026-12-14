'use client'

import { useState } from 'react'
import type { AiReview } from '@/lib/db/schema'

const VER: Record<AiReview['veredicto'], { label: string; color: string; bg: string; icon: string }> = {
  aprobar: { label: 'Recomiendo aprobar', color: '#067647', bg: 'rgba(6,118,71,.08)', icon: '✓' },
  rechazar: { label: 'Recomiendo pedir cambios', color: '#B42318', bg: 'rgba(180,35,24,.07)', icon: '✕' },
  revisar: { label: 'Mírala tú con calma', color: '#92400e', bg: 'rgba(245,158,11,.1)', icon: '?' },
}
const GRAV = { alta: '#B42318', media: '#B85A0D', baja: '#5E6A7D' } as const

export function AiChip({ review }: { review?: AiReview | null }) {
  if (!review) return null
  const v = VER[review.veredicto]
  return <span title={review.resumen} style={{ fontSize: '.7rem', fontWeight: 800, color: v.color, background: v.bg, padding: '.2rem .55rem', borderRadius: 99 }}>IA: {v.icon} {review.puntuacion}/10</span>
}

// Informe de la IA dentro de la tarjeta de revisión: recomendación, problemas y nota sugerida.
export default function AiReviewPanel({ posadaId, review, onChange, onUseNote }: {
  posadaId: number; review?: AiReview | null; onChange: (r: AiReview) => void; onUseNote?: (note: string) => void
}) {
  const [busy, setBusy] = useState<'' | 'analyze' | 'avisar'>('')
  const [msg, setMsg] = useState('')
  async function run(action: 'analyze' | 'avisar') {
    if (action === 'avisar' && !confirm('¿Enviar al posadero la lista de lo que le falta? Le llega a Mensajes y por correo.')) return
    setBusy(action); setMsg('')
    const res = await fetch(`/api/admin/posadas/${posadaId}/ia`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action }) })
    const out = await res.json().catch(() => ({}))
    setBusy('')
    if (!res.ok) { setMsg(out.error ?? 'No se pudo completar'); return }
    if (action === 'analyze') onChange(out.aiReview)
    else { setMsg('✓ Aviso enviado al posadero.'); if (review) onChange({ ...review, avisadoAt: new Date().toISOString() }) }
  }
  const v = review ? VER[review.veredicto] : null
  return (
    <div className="ai-panel">
      <style>{`
        .ai-panel{border:1.5px solid rgba(26,43,76,.1);border-radius:12px;padding:1rem 1.1rem;margin:0 0 1rem;background:#FDFBF7}
        .ai-head{display:flex;align-items:center;gap:.6rem;flex-wrap:wrap;margin-bottom:.55rem}
        .ai-t{font-size:.72rem;font-weight:800;letter-spacing:.04em;color:#5E6A7D}
        .ai-v{font-size:.82rem;font-weight:800;padding:.28rem .7rem;border-radius:99px}
        .ai-s{font-size:.78rem;color:#5E6A7D;margin-left:auto}
        .ai-res{font-size:.86rem;color:#1A2B4C;line-height:1.55;margin:.2rem 0 .7rem}
        .ai-h{font-size:.72rem;font-weight:800;color:#1A2B4C;margin:.6rem 0 .3rem}
        .ai-ul{margin:0;padding-left:1.1rem;font-size:.82rem;line-height:1.55;color:#1A2B4C}
        .ai-note{white-space:pre-wrap;font-size:.82rem;line-height:1.55;background:white;border:1px dashed rgba(26,43,76,.18);border-radius:8px;padding:.7rem .8rem;color:#1A2B4C}
        .ai-btns{display:flex;gap:.45rem;flex-wrap:wrap;margin-top:.75rem}
        .ai-b{font:inherit;font-size:.78rem;font-weight:700;padding:.42rem .8rem;border-radius:8px;border:1.5px solid rgba(26,43,76,.14);background:white;color:#1A2B4C;cursor:pointer}
        .ai-b:disabled{opacity:.6;cursor:default}
        .ai-msg{font-size:.78rem;margin-top:.5rem;color:#5E6A7D}
      `}</style>
      <div className="ai-head">
        <span className="ai-t">ANÁLISIS DE LA IA</span>
        {v && review && <><span className="ai-v" style={{ color: v.color, background: v.bg }}>{v.icon} {v.label}</span><span className="ai-s">Calidad {review.puntuacion}/10 · {new Date(review.at).toLocaleDateString('es-VE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span></>}
      </div>
      {!review && <div className="ai-res">Todavía no la ha analizado. Toca «Analizar con IA» (tarda unos 20 segundos).</div>}
      {review && (
        <>
          <div className="ai-res">{review.resumen}</div>
          {review.problemas.length > 0 && (<><div className="ai-h">Problemas</div><ul className="ai-ul">{review.problemas.map((p, i) => <li key={i}><b style={{ color: GRAV[p.gravedad] }}>{p.gravedad}</b> · {p.texto}</li>)}</ul></>)}
          {review.faltantes.length > 0 && (<><div className="ai-h">Le falta (comprobado) {review.avisadoAt ? <span style={{ fontWeight: 600, color: '#067647' }}>· avisado el {new Date(review.avisadoAt).toLocaleDateString('es-VE', { day: 'numeric', month: 'short' })}</span> : null}</div><ul className="ai-ul">{review.faltantes.map((f, i) => <li key={i}>{f}</li>)}</ul></>)}
          {review.fuertes.length > 0 && (<><div className="ai-h">Lo bueno</div><ul className="ai-ul">{review.fuertes.map((f, i) => <li key={i}>{f}</li>)}</ul></>)}
          {review.notaPosadero.trim() && (<><div className="ai-h">Nota sugerida para el posadero (si pides cambios)</div><div className="ai-note">{review.notaPosadero}</div></>)}
        </>
      )}
      <div className="ai-btns">
        <button className="ai-b" disabled={!!busy} onClick={() => run('analyze')}>{busy === 'analyze' ? 'Analizando…' : review ? '↻ Volver a analizar' : '✨ Analizar con IA'}</button>
        {review?.notaPosadero.trim() && onUseNote && <button className="ai-b" onClick={() => onUseNote(review.notaPosadero)}>Usar la nota sugerida</button>}
        {review && review.faltantes.length > 0 && <button className="ai-b" disabled={!!busy} onClick={() => run('avisar')}>{busy === 'avisar' ? 'Enviando…' : review.avisadoAt ? 'Avisar otra vez de lo que falta' : 'Avisar al posadero de lo que falta'}</button>}
      </div>
      {msg && <div className="ai-msg">{msg}</div>}
    </div>
  )
}
