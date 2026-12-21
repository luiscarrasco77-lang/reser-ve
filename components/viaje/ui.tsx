'use client'

// Piezas comunes de las pantallas del viajero: mis reservas, pagar y solicitud enviada.
import { useEffect, useRef } from 'react'
import type { Lang } from '@/lib/i18n'

const MESES: Record<Lang, string[]> = {
  es: ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'],
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
}
// «8 – 10 ene 2027», «30 ene – 2 feb 2027», «30 dic 2026 – 2 ene 2027»
export function rango(a: string, b: string, lang: Lang): string {
  if (!a || !b) return ''
  const [y1, m1, d1] = a.split('-').map(Number), [y2, m2, d2] = b.split('-').map(Number)
  const M = MESES[lang] ?? MESES.es
  const una = (d: number, m: number) => lang === 'en' ? `${M[m - 1]} ${d}` : `${d} ${M[m - 1]}`
  if (y1 !== y2) return lang === 'en' ? `${una(d1, m1)}, ${y1} – ${una(d2, m2)}, ${y2}` : `${una(d1, m1)} ${y1} – ${una(d2, m2)} ${y2}`
  if (m1 !== m2) return lang === 'en' ? `${una(d1, m1)} – ${una(d2, m2)}, ${y2}` : `${una(d1, m1)} – ${una(d2, m2)} ${y2}`
  return lang === 'en' ? `${M[m1 - 1]} ${d1} – ${d2}, ${y2}` : `${d1} – ${d2} ${M[m1 - 1]} ${y2}`
}

const PATHS = {
  reloj: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  escudo: <><path d="M12 21s7.5-3.2 7.5-9.3V5.6L12 3 4.5 5.6v6.1C4.5 17.8 12 21 12 21z" /><path d="M9 12l2.2 2.2L15.2 10" /></>,
  pin: <><path d="M12 21s7-6.1 7-11.2A7 7 0 0 0 5 9.8C5 14.9 12 21 12 21z" /><circle cx="12" cy="9.8" r="2.5" /></>,
  chat: <path d="M4 5h16v11H9.5L5 19.5V16H4z" />,
  nota: <><path d="M6 3.5h9l3.5 3.5v13.5H6z" /><path d="M9 11h6M9 15h6" /></>,
  recibo: <><path d="M6 3.5h12v17l-2-1.5-2 1.5-2-1.5-2 1.5-2-1.5-2 1.5z" /><path d="M9 8.5h6M9 12.5h6" /></>,
  casa: <path d="M4 11l8-7 8 7v9h-5.5v-5.5h-5V20H4z" />,
  flecha: <path d="M9 5.5l6.5 6.5L9 18.5" />,
  x: <path d="M6 6l12 12M18 6L6 18" />,
  regalo: <><path d="M4 11h16v9H4zM3 7.5h18V11H3zM12 7.5V20" /><path d="M12 7.5S10.5 3.5 8.3 4c-2 .5-1.5 3.5 3.7 3.5zM12 7.5s1.5-4 3.7-3.5c2 .5 1.5 3.5-3.7 3.5z" /></>,
  tarjeta: <><rect x="3" y="5.5" width="18" height="13" rx="2" /><path d="M3 10h18" /></>,
  movil: <><rect x="7" y="3" width="10" height="18" rx="2" /><path d="M11 18h2" /></>,
  banco: <path d="M3.5 9.5L12 4l8.5 5.5zM5.5 10v7M10 10v7M14 10v7M18.5 10v7M3.5 20h17" />,
  moneda: <><circle cx="12" cy="12" r="9" /><path d="M12 8l4 4-4 4-4-4z" /></>,
  foto: <><rect x="3" y="5" width="18" height="14" rx="2" /><circle cx="9" cy="10" r="1.5" /><path d="M4 17l5-4 3 2.5L16 11l5 5" /></>,
}
export type IconoNombre = keyof typeof PATHS
export function Icono({ n, s = 22 }: { n: IconoNombre; s?: number }) {
  return <svg className="vj-ic" width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{PATHS[n]}</svg>
}

// Confirmación propia (en vez del aviso gris del navegador). Escape y tocar fuera la cierran.
export function Dialogo({ abierto, onCerrar, titulo, children }: { abierto: boolean; onCerrar: () => void; titulo: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (abierto && !d.open) d.showModal()
    if (!abierto && d.open) d.close()
  }, [abierto])
  return (
    <dialog ref={ref} className="vj vj-dialog" aria-label={titulo} onClose={onCerrar} onClick={e => { if (e.target === ref.current) onCerrar() }}>
      <div className="vj-dialog-in"><h2>{titulo}</h2>{children}</div>
    </dialog>
  )
}

export function ViajeStyles() {
  return <style>{`
    :root{--indigo:#1A2B4C;--cacao:#E67E22;--cacao-dark:#C96510;--sand:#FDFBF7;--muted:#5E6A7D;--line:rgba(26,43,76,.08)}
    :where(.vj) *{border-radius:0}
    body{background:#fff;color:#1A2B4C;font-family:var(--font-jakarta),'Plus Jakarta Sans',system-ui,sans-serif}
    .vj{--ink:#1A2B4C;--mut:#5E6A7D;--ln:#E7E5E0;--soft:#F7F5F1;--cacao:#E67E22;--cacao-d:#B85A0D;color:var(--ink)}
    .vj-nav{display:flex;align-items:center;justify-content:space-between;padding:0 2rem;height:68px;background:#fff;border-bottom:1px solid #E7E5E0}
    .vj-logo{font-size:1.35rem;font-weight:800;letter-spacing:-.04em;color:#1A2B4C;text-decoration:none}.vj-logo span{color:#E67E22}
    @media(max-width:640px){.vj-nav{padding:0 1.25rem}}
    .vj-ic{flex:none;display:block}
    .vj h1{font-size:2rem;font-weight:700;letter-spacing:-.03em;line-height:1.15}
    .vj h2{font-size:1.35rem;font-weight:700;letter-spacing:-.02em;line-height:1.25}
    .vj-name{font-family:var(--font-jakarta),'Plus Jakarta Sans',sans-serif;font-weight:700;letter-spacing:-.02em;line-height:1.25}
    .vj-mut{color:var(--mut)}
    .vj-btn{display:inline-flex;align-items:center;justify-content:center;gap:.5rem;min-height:50px;padding:.8rem 1.5rem;background:var(--cacao);color:#fff;border:none;border-radius:10px !important;font-weight:700;font-size:1rem;line-height:1.2;font-family:inherit;text-decoration:none;cursor:pointer}
    .vj-btn.full{width:100%}
    .vj-btn.sec{background:#fff;color:var(--ink);border:1px solid var(--ink)}
    .vj-btn.dark{background:var(--ink)}
    .vj-btn:disabled{opacity:.4}
    .vj-btn[aria-busy="true"]{opacity:1}
    @media(hover:hover) and (pointer:fine){.vj-btn:hover:not(:disabled){background:#D06E17}.vj-btn.sec:hover{background:var(--soft)}.vj-btn.dark:hover:not(:disabled){background:#0F1C36}}
    .vj-link{background:none;border:none;padding:0;font-weight:600;font-size:.95rem;line-height:1.4;font-family:inherit;color:var(--ink);text-decoration:underline;text-underline-offset:3px;cursor:pointer}
    .vj-dialog{margin:auto;border:none;padding:0;border-radius:20px;max-width:440px;width:calc(100% - 2.5rem);background:#fff;box-shadow:0 20px 60px rgba(26,43,76,.28)}
    .vj-dialog::backdrop{background:rgba(26,43,76,.45)}
    .vj-dialog[open]{animation:vjIn 220ms var(--ease-out)}
    @keyframes vjIn{from{opacity:0;transform:translateY(12px)}}
    .vj-dialog-in{padding:1.75rem}
    .vj-dialog p{margin:.7rem 0 1.5rem;line-height:1.55;color:var(--mut)}
    .vj-dialog .vj-btn+.vj-btn{margin-top:.65rem}
    @media(prefers-reduced-motion:reduce){.vj-dialog[open]{animation:none}}
  `}</style>
}
