'use client'

import { useEffect, useMemo, useRef, useState } from 'react'

type Opt = { slug: string; nombre: string; isDemo?: boolean; status?: string; destino?: string }

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
const STATUS: Record<string, string> = { pending_review: 'en revisión', rejected: 'necesita cambios', suspended: 'pausada', draft: 'borrador' }

// Selector de posada con buscador (lupa): útil para el admin, que ve todas las posadas.
// Escribe parte del nombre o del destino; flechas ↑↓ y Enter para elegir, Esc para cerrar.
export default function PosadaSearch({ posadas, value, onChange }: { posadas: Opt[]; value?: string; onChange: (slug: string) => void }) {
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const [hi, setHi] = useState(0)
  const box = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const current = posadas.find(p => p.slug === value)

  const list = useMemo(() => {
    const n = norm(q.trim())
    const l = n ? posadas.filter(p => norm(`${p.nombre} ${p.destino ?? ''}`).includes(n)) : posadas
    // Primero las reales, luego las de ejemplo; por nombre.
    return [...l].sort((a, b) => Number(!!a.isDemo) - Number(!!b.isDemo) || a.nombre.localeCompare(b.nombre, 'es'))
  }, [posadas, q])

  useEffect(() => { setHi(0) }, [q, open])
  useEffect(() => { if (open) setTimeout(() => input.current?.focus(), 0) }, [open])
  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [open])

  const pick = (slug: string) => { setOpen(false); setQ(''); if (slug !== value) onChange(slug) }
  const label = (p: Opt) => `${p.nombre}${p.isDemo ? ' · ejemplo' : ''}${p.status && STATUS[p.status] ? ` · ${STATUS[p.status]}` : ''}`

  return (
    <div className="ps" ref={box}>
      <style>{`
        .ps{position:relative;min-width:240px;max-width:100%;font-family:inherit}
        .ps .ps-btn{display:flex;align-items:center;gap:.5rem;width:100%;border:1.5px solid rgba(26,43,76,.14);background:#fff;color:#1A2B4C;font:inherit;font-size:.88rem;font-weight:600;padding:.55rem .8rem;cursor:pointer;border-radius:10px !important;text-align:left}
        .ps .ps-btn:hover{border-color:#E67E22}
        .ps-btn span{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
        .ps-pop{transform-origin:top left;animation:psIn 160ms var(--ease-out);position:absolute;z-index:400;top:calc(100% + 6px);left:0;width:max(100%,320px);max-width:min(420px,calc(100vw - 2rem));background:#fff;border:1px solid rgba(26,43,76,.12);border-radius:12px;box-shadow:0 16px 40px rgba(26,43,76,.16);overflow:hidden}
        .ps-q{display:flex;align-items:center;gap:.5rem;padding:.6rem .8rem;border-bottom:1px solid rgba(26,43,76,.08)}
        .ps-q input{flex:1;border:none;outline:none;font:inherit;font-size:.9rem;color:#1A2B4C;background:transparent;padding:0;margin:0;min-width:0}
        .ps-list{max-height:320px;overflow-y:auto;padding:.3rem}
        .ps .ps-opt{display:block;width:100%;text-align:left;border:none;background:none;font:inherit;font-size:.86rem;color:#1A2B4C;padding:.5rem .6rem;cursor:pointer;border-radius:8px !important}
        .ps .ps-opt.hi{background:rgba(230,126,34,.09)}
        .ps .ps-opt.on{font-weight:800;color:#B85A0D}
        .ps-opt small{display:block;color:#5E6A7D;font-size:.74rem;font-weight:500}
        .ps-none{padding:.8rem;color:#5E6A7D;font-size:.85rem}
        @keyframes psIn{from{opacity:0;transform:translateY(-4px) scale(.98)}}
        @media(prefers-reduced-motion:reduce){.ps-pop{animation:psFade 120ms ease}@keyframes psFade{from{opacity:0}}}
        .ps-n{padding:.35rem .8rem;font-size:.72rem;color:#5E6A7D;border-top:1px solid rgba(26,43,76,.06)}
      `}</style>
      <button type="button" className="ps-btn" aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen(o => !o)}>
        <Lupa /><span>{current ? label(current) : 'Elige una posada'}</span><span aria-hidden="true" style={{ flex: 'none', color: '#5E6A7D' }}>▾</span>
      </button>
      {open && (
        <div className="ps-pop">
          <div className="ps-q">
            <Lupa />
            <input ref={input} value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar posada o destino…" aria-label="Buscar posada"
              onKeyDown={e => {
                if (e.key === 'ArrowDown') { e.preventDefault(); setHi(h => Math.min(list.length - 1, h + 1)) }
                else if (e.key === 'ArrowUp') { e.preventDefault(); setHi(h => Math.max(0, h - 1)) }
                else if (e.key === 'Enter' && list[hi]) { e.preventDefault(); pick(list[hi].slug) }
                else if (e.key === 'Escape') setOpen(false)
              }} />
          </div>
          <div className="ps-list" role="listbox">
            {list.length === 0 ? <div className="ps-none">Ninguna posada coincide con «{q}».</div> : list.map((p, i) => (
              <button type="button" role="option" aria-selected={p.slug === value} key={p.slug} className={`ps-opt${i === hi ? ' hi' : ''}${p.slug === value ? ' on' : ''}`}
                onMouseEnter={() => setHi(i)} onClick={() => pick(p.slug)}>
                {p.nombre}
                {(p.destino || p.isDemo || (p.status && STATUS[p.status])) && <small>{[p.destino, p.isDemo ? 'ejemplo' : '', p.status ? STATUS[p.status] ?? '' : ''].filter(Boolean).join(' · ')}</small>}
              </button>
            ))}
          </div>
          <div className="ps-n">{list.length} de {posadas.length} posadas</div>
        </div>
      )}
    </div>
  )
}

function Lupa() {
  return <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#5E6A7D" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true" style={{ flex: 'none' }}><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
}
