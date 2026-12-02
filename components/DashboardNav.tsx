'use client'

import Link from 'next/link'
import { useEffect } from 'react'
import { usePathname } from 'next/navigation'
import { signOut } from 'next-auth/react'

// Menú del panel en palabras sencillas (muchos posaderos no son expertos en tecnología),
// ordenado por lo que más se usa, con un icono para reconocer cada opción.
const LINKS: { href: string; label: string; icon: string; also?: string[] }[] = [
  { href: '/dashboard', label: 'Hoy', icon: 'M3 12l9-8 9 8M5 10v10h14V10' },
  { href: '/dashboard/planning', label: 'Por habitación', icon: 'M3 5h18v14H3zM3 10h18M9 5v14' },
  { href: '/dashboard/calendario', label: 'Calendario', icon: 'M3 5h18v16H3zM3 10h18M8 3v4M16 3v4' },
  { href: '/dashboard/reservas', label: 'Reservas', icon: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01', also: ['/dashboard/solicitudes'] },
  { href: '/mensajes', label: 'Mensajes', icon: 'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z' },
  { href: '/dashboard/pagos', label: 'Cobros', icon: 'M2 6h20v12H2zM2 10h20M6 15h4' },
  { href: '/dashboard/posadas', label: 'Mi posada', icon: 'M3 21h18M5 21V8l7-5 7 5v13M10 21v-6h4v6', also: ['/dashboard/habitaciones'] },
  { href: '/dashboard/informes', label: 'Cuánto voy', icon: 'M3 3v18h18M7 15l4-4 3 3 5-6' },
  { href: '/dashboard/huespedes', label: 'Huéspedes', icon: 'M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8' },
  { href: '/dashboard/canales', label: 'Booking y Airbnb', icon: 'M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7' },
  { href: '/dashboard/ayuda', label: 'Ayuda', icon: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01' },
]

// Navegación común del panel del posadero (se adapta a móvil con scroll horizontal).
export default function DashboardNav() {
  const path = usePathname()
  // Teléfono: la sección activa siempre a la vista en la fila deslizable del menú.
  useEffect(() => { document.querySelector('.dnav-a.on')?.scrollIntoView({ inline: 'center', block: 'nearest' }) }, [path])
  return (
    <>
      <style>{`
        .dnav{position:sticky;top:var(--pp-h,0px);z-index:100;background:white;border-bottom:1.5px solid rgba(26,43,76,0.08);display:flex;align-items:center;gap:1rem;padding:.45rem 1.5rem;min-height:62px;font-family:var(--font-jakarta),'Plus Jakarta Sans',system-ui,sans-serif}
        .dnav-logo{font-size:1.25rem;font-weight:800;letter-spacing:-0.04em;color:#1A2B4C;text-decoration:none;flex-shrink:0}
        .dnav-logo span{color:#E67E22}
        .dnav-links{display:flex;gap:.25rem;margin-left:auto;overflow-x:auto;scrollbar-width:none;-webkit-overflow-scrolling:touch}
        /* En pantallas grandes, todas las opciones a la vista (en dos líneas si hace falta), sin tener que deslizar. */
        @media(min-width:900px){.dnav-links{flex-wrap:wrap;justify-content:flex-end;overflow:visible}}
        .dnav-links::-webkit-scrollbar{display:none}
        .dnav-a{display:inline-flex;align-items:center;gap:.4rem;white-space:nowrap;padding:.55rem .8rem;border-radius:999px;font-size:.9rem;font-weight:600;color:#4A5568;text-decoration:none;background:none;border:none;cursor:pointer;font-family:inherit}
        .dnav-a:hover{color:#1A2B4C;background:rgba(26,43,76,.05)}
        .dnav-a.on{color:#E67E22;background:rgba(230,126,34,.1)}
        @media(max-width:640px){.dnav{padding:0 .9rem;gap:.5rem}.dnav-logo{font-size:1.05rem}.dnav-a{font-size:.78rem;padding:.45rem .6rem}}
      `}</style>
      <nav className="dnav">
        <Link href="/" className="dnav-logo">RESER<span>-VE</span></Link>
        <div className="dnav-links">
          {LINKS.map(l => (
            <Link key={l.href} href={l.href} aria-current={path === l.href || l.also?.includes(path) ? 'page' : undefined} className={`dnav-a${path === l.href || l.also?.includes(path) ? ' on' : ''}`}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={l.icon} /></svg>
              {l.label}
            </Link>
          ))}
          <button className="dnav-a" onClick={() => signOut({ callbackUrl: '/' })}>Cerrar sesión</button>
        </div>
      </nav>
    </>
  )
}
