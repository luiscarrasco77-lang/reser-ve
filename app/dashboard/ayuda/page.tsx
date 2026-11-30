'use client'

import { useState } from 'react'
import Link from 'next/link'
import DashboardNav from '@/components/DashboardNav'
import { PmsStyles } from '@/components/pms/shared'
import AyudaChat from '@/components/pms/AyudaChat'
import { HOST_GUIDE as SECCIONES } from '@/lib/host-guide'

function md(s: string) {
  return s.split(/(\*\*[^*]+\*\*)/g).map((p, i) => p.startsWith('**') ? <b key={i}>{p.slice(2, -2)}</b> : p)
}

export default function AyudaPage() {
  const [open, setOpen] = useState<string>('')
  return (
    <>
      <DashboardNav />
      <PmsStyles />
      <style>{`
        .ay-hero{background:linear-gradient(135deg,#1A2B4C,#24406E);color:white;border-radius:12px;padding:1.6rem 1.8rem;margin-bottom:1.2rem}
        .ay-hero h1{font-family:'Playfair Display',Georgia,serif;font-size:1.9rem;margin:0 0 .4rem}
        .ay-hero p{margin:0;color:rgba(255,255,255,.85);line-height:1.55;max-width:720px}
        .ay-h2{font-family:'Playfair Display',Georgia,serif;font-size:1.35rem;color:#1A2B4C;margin:0 0 .7rem}
        .ay-sec{background:white;border:1.5px solid rgba(26,43,76,.08);border-radius:10px;margin-bottom:.7rem;overflow:hidden}
        .ay-q{width:100%;display:flex;align-items:center;gap:.8rem;background:none;border:none;padding:1.05rem 1.2rem;min-height:56px;font-family:inherit;font-size:1.05rem;font-weight:700;color:#1A2B4C;cursor:pointer;text-align:left}
        .ay-q span.i{font-size:1.4rem}.ay-q span.c{margin-left:auto;color:#7A8699;transition:transform .2s}
        .ay-body{padding:0 1.2rem 1.2rem 3.4rem}
        .ay-body ol{margin:.6rem 0 0;padding-left:1.1rem}.ay-body li{margin:.5rem 0;line-height:1.6;font-size:1rem}
        .ay-tip{background:#F6F2EC;border-radius:10px;padding:.65rem .85rem;font-size:.85rem;margin-top:.8rem}
        @media(max-width:600px){.ay-body{padding-left:1.2rem}}
      `}</style>
      <div className="pms" style={{ maxWidth: 900 }}>
        <div className="ay-hero">
          <h1>Ayuda</h1>
          <p>Pregúntale a Chigüi lo que quieras con tus palabras, o abre una de las guías de abajo. Todo explicado paso a paso.</p>
        </div>
        <AyudaChat />
        <h2 className="ay-h2">Guías paso a paso</h2>
        {SECCIONES.map((s, i) => (
          <div className="ay-sec" key={s.id}>
            <button className="ay-q" onClick={() => setOpen(open === s.id ? '' : s.id)} aria-expanded={open === s.id}>
              <span className="i">{s.icon}</span><span>{i + 1}. {s.t}</span><span className="c" style={{ transform: open === s.id ? 'rotate(180deg)' : 'none' }}>▾</span>
            </button>
            {open === s.id && (
              <div className="ay-body">
                <div className="pms-muted" style={{ fontSize: '.9rem' }}>{md(s.intro)}</div>
                <ol>{s.pasos.map((p, j) => <li key={j}>{md(p)}</li>)}</ol>
                {s.tip && <div className="ay-tip">💡 {md(s.tip)}</div>}
                {s.link && <Link href={s.link.href} className="pms-btn" style={{ display: 'inline-block', marginTop: '.9rem', textDecoration: 'none' }}>{s.link.l} →</Link>}
              </div>
            )}
          </div>
        ))}
        <div className="pms-card" style={{ marginTop: '1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
          <div><b>¿Prefieres que te ayude una persona?</b> <span className="pms-muted">Escríbenos a hola@reser-ve.com o pídeselo a Chigüi arriba. Si quieres, lo configuramos contigo.</span></div>
          <a href="/docs/Manual-Posaderos-RESER-VE.pdf" target="_blank" rel="noopener noreferrer" className="pms-btn ghost" style={{ textDecoration: 'none' }}>Manual en PDF</a>
        </div>
      </div>
    </>
  )
}
