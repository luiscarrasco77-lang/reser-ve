'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'
import { useSession } from 'next-auth/react'

// Menú del admin plegable: en cualquier pantalla a la que se llega desde el panel (pagos, CRM,
// mensajes, calendarios, perfiles…) queda una pestaña con flecha en el borde izquierdo para
// abrirlo, en vez de tener que volver siempre al panel. En /admin no se muestra (ya está la barra).
const LINKS: { href: string; label: string; tab?: string; accent?: boolean; sep?: boolean }[] = [
  { href: '/admin', label: 'Resumen', tab: 'overview' },
  { href: '/admin?tab=review', label: 'Revisión', tab: 'review' },
  { href: '/admin?tab=posadas', label: 'Posadas', tab: 'posadas' },
  { href: '/admin?tab=bookings', label: 'Reservas', tab: 'bookings' },
  { href: '/admin?tab=users', label: 'Usuarios', tab: 'users' },
  { href: '/admin?tab=alertas', label: 'Alertas', tab: 'alertas' },
  { href: '/admin?tab=equipo', label: 'Equipo · mensajes y tareas', tab: 'equipo' },
  { href: '/mensajes', label: 'Mensajes (todos)', sep: true },
  { href: '/dashboard/calendario', label: 'Calendarios' },
  { href: '/admin/crm', label: 'CRM · usuarios', accent: true },
  { href: '/admin/pagos', label: 'Cobros y pagos', accent: true },
  { href: '/admin/correo', label: 'Correo hola@' },
]

export default function AdminRail() {
  const { data: session } = useSession()
  const path = usePathname()
  const sp = useSearchParams()
  const [open, setOpen] = useState(false)
  const [pending, setPending] = useState(0)
  const isAdmin = (session?.user as { role?: string } | undefined)?.role === 'admin'
  const hidden = !isAdmin || path === '/admin' || path === '/login'

  useEffect(() => { setOpen(false) }, [path])
  useEffect(() => {
    if (hidden) return
    fetch('/api/admin/stats').then(r => r.ok ? r.json() : null).then(d => setPending(d?.pendingReview ?? 0)).catch(() => {})
  }, [hidden])
  useEffect(() => {
    if (!open) return
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [open])
  if (hidden) return null

  const active = (l: typeof LINKS[number]) => l.href.startsWith('/admin?') || l.href === '/admin'
    ? path === '/admin' && (sp.get('tab') ?? 'overview') === l.tab
    : path === l.href || path.startsWith(l.href + '/')

  return (
    <>
      <style>{`
        .ar-tab{position:fixed;left:0;top:50%;transform:translateY(-50%);z-index:950;background:#1A2B4C;color:#fff;border:none;border-radius:0 10px 10px 0 !important;padding:.8rem .35rem .8rem .3rem;cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:.4rem;box-shadow:2px 4px 14px rgba(15,27,48,.25);font-family:var(--font-jakarta),system-ui,sans-serif}
        .ar-tab:hover{background:#24395f}
        .ar-tab b{writing-mode:vertical-rl;transform:rotate(180deg);font-size:.68rem;letter-spacing:.08em;font-weight:800}
        .ar-dot{min-width:16px;height:16px;border-radius:99px;background:#E67E22;font-size:.62rem;font-weight:800;display:flex;align-items:center;justify-content:center}
        .ar-ov{position:fixed;inset:0;z-index:960;background:rgba(15,27,48,.3)}
        .ar-panel{position:fixed;left:0;top:0;bottom:0;z-index:961;width:250px;max-width:85vw;background:#1A2B4C;color:#fff;padding:1.2rem 0;overflow-y:auto;box-shadow:8px 0 30px rgba(15,27,48,.3);font-family:var(--font-jakarta),system-ui,sans-serif;animation:arIn .2s cubic-bezier(.16,1,.3,1)}
        @keyframes arIn{from{transform:translateX(-100%)}to{transform:none}}
        @media(prefers-reduced-motion:reduce){.ar-panel{animation:none}}
        .ar-head{display:flex;align-items:center;justify-content:space-between;padding:0 1.1rem 1rem;border-bottom:1px solid rgba(255,255,255,.1);margin-bottom:.6rem}
        .ar-logo{font-weight:800;font-size:1.1rem;letter-spacing:-.03em}.ar-logo span{color:#E67E22}
        .ar-badge{font-size:.6rem;font-weight:800;background:#E67E22;color:#1A2B4C;padding:.1rem .4rem;border-radius:4px;margin-left:.35rem;vertical-align:middle}
        .ar-panel .ar-x{background:rgba(255,255,255,.1);border:none;color:#fff;width:32px;height:32px;border-radius:50% !important;cursor:pointer;font-size:1rem}
        .ar-a{display:flex;justify-content:space-between;align-items:center;padding:.62rem 1.1rem;color:rgba(255,255,255,.82);text-decoration:none;font-size:.9rem;font-weight:600}
        .ar-a:hover{background:rgba(255,255,255,.06);color:#fff}
        .ar-a.on{background:rgba(255,255,255,.12);color:#fff}
        .ar-a.acc{color:#F5A55A}
        .ar-sep{height:1px;background:rgba(255,255,255,.1);margin:.5rem 1.1rem}
        .ar-foot{padding:1rem 1.1rem 0;font-size:.8rem}.ar-foot a{color:rgba(255,255,255,.6);text-decoration:none;display:block;margin:.3rem 0}
        @media print{.ar-tab{display:none}}
      `}</style>
      {!open && (
        <button className="ar-tab" onClick={() => setOpen(true)} aria-label="Abrir el menú de admin" aria-expanded={false}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg>
          <b>ADMIN</b>
          {pending > 0 && <span className="ar-dot" aria-label={`${pending} posadas por revisar`}>{pending}</span>}
        </button>
      )}
      {open && (
        <>
          <div className="ar-ov" onClick={() => setOpen(false)} />
          <nav className="ar-panel" aria-label="Menú de admin">
            <div className="ar-head">
              <div className="ar-logo">RESER<span>-VE</span><span className="ar-badge">ADMIN</span></div>
              <button className="ar-x" onClick={() => setOpen(false)} aria-label="Cerrar el menú">‹</button>
            </div>
            {LINKS.map(l => (
              <div key={l.href}>
                {l.sep && <div className="ar-sep" />}
                <Link href={l.href} className={`ar-a${active(l) ? ' on' : ''}${l.accent ? ' acc' : ''}`} onClick={() => setOpen(false)}>
                  {l.label}
                  {l.tab === 'review' && pending > 0 && <span className="ar-dot">{pending}</span>}
                </Link>
              </div>
            ))}
            <div className="ar-foot">
              <Link href="/">← Volver al sitio</Link>
            </div>
          </nav>
        </>
      )}
    </>
  )
}
