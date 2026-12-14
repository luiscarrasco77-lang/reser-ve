'use client'

import { useState } from 'react'
import { useLang } from '@/components/LangProvider'
import { POLICY_EXTRAS, POLICY_FIELDS } from '@/lib/policies'
import { isCancelPolicy, translateCancel } from '@/lib/cancellation'

// Políticas de la ficha: lo esencial (horarios, cancelación, mascotas…) en tarjetas, y el resto
// (servicios, seguridad, normas) agrupado en etiquetas que se despliegan con un botón.
export default function PoliticasFicha({ politicas }: { politicas: string[] }) {
  const { t, lang } = useLang()
  const [open, setOpen] = useState(false)
  const tr = (p: string) => lang === 'en' ? (translateCancel(p) ?? t(p)) : t(p)

  const main: { label: string; text: string }[] = []
  const groups = new Map<string, string[]>()
  for (const p of politicas) {
    const f = isCancelPolicy(p) ? POLICY_FIELDS.find(x => x.key === 'cancelacion') : POLICY_FIELDS.find(x => x.options.includes(p))
    if (f) { main.push({ label: f.label, text: p }); continue }
    const g = POLICY_EXTRAS.find(x => x.items.some(([es]) => es === p))?.group ?? 'Otras políticas'
    groups.set(g, [...(groups.get(g) ?? []), p])
  }
  const order = [...POLICY_EXTRAS.map(g => g.group), 'Otras políticas'].filter(g => groups.has(g))
  const total = order.reduce((n, g) => n + groups.get(g)!.length, 0)
  if (!main.length && !total) return null

  return (
    <div className="pf-pol">
      <style>{`
        .pf-pol{margin-bottom:1.5rem}
        .pol-main{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:.6rem;margin-bottom:1rem}
        .pol-card{background:white;border:1px solid var(--line);border-radius:12px;padding:.75rem .9rem}
        .pol-k{font-size:.7rem;font-weight:800;letter-spacing:.03em;color:#B85A0D;margin-bottom:.2rem}
        .pol-v{font-size:.85rem;color:var(--text);line-height:1.45}
        .pol-btn{display:inline-flex;align-items:center;gap:.4rem;font:inherit;font-size:.84rem;font-weight:700;color:var(--indigo);background:white;border:1.5px solid rgba(26,43,76,.15);border-radius:999px;padding:.55rem 1rem;cursor:pointer}
        .pol-btn svg{transition:transform .2s ease}
        .pol-g{margin-top:1rem}
        .pol-gt{font-size:.78rem;font-weight:800;color:var(--indigo);margin-bottom:.45rem}
        .pol-chips{display:flex;flex-wrap:wrap;gap:.4rem}
        .pol-chip{font-size:.8rem;color:var(--text);background:rgba(26,43,76,.04);border:1px solid var(--line);border-radius:999px;padding:.4rem .8rem}
      `}</style>
      {main.length > 0 && (
        <div className="pol-main">
          {main.map(m => <div className="pol-card" key={m.text}><div className="pol-k">{t(m.label)}</div><div className="pol-v">{tr(m.text)}</div></div>)}
        </div>
      )}
      {total > 0 && (
        <>
          <button type="button" className="pol-btn" aria-expanded={open} onClick={() => setOpen(o => !o)}>
            {open ? t('Ocultar') : t('Ver servicios y normas ({n})', { n: total })}
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ transform: open ? 'rotate(180deg)' : undefined }}><polyline points="6 9 12 15 18 9" /></svg>
          </button>
          {open && order.map(g => (
            <div className="pol-g" key={g}>
              <div className="pol-gt">{t(g)}</div>
              <div className="pol-chips">{groups.get(g)!.map(p => <span className="pol-chip" key={p}>{tr(p)}</span>)}</div>
            </div>
          ))}
        </>
      )}
    </div>
  )
}
