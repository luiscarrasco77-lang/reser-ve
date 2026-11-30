'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useSession } from 'next-auth/react'
import { useEffect } from 'react'
import { useT } from './LangProvider'

// Barra inferior en el teléfono (como Airbnb): Explorar, Favoritos, Viajes, Mensajes y Perfil.
// No se muestra en pantallas con su propia barra de acción (posada, reserva, pago, chat) ni en los paneles.
const HIDE = [/^\/posadas\/[^/]+/, /^\/reservar\//, /^\/reserva\//, /^\/dashboard/, /^\/admin/, /^\/login/, /^\/register/, /^\/recuperar/, /^\/restablecer/, /^\/mensajes\/.+/]

const I = {
  search: <path d="M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zm9 16-4.35-4.35" />,
  heart: <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78L12 21.23l8.84-8.84a5.5 5.5 0 0 0 0-7.78z" />,
  trips: <><path d="M3 9l9-6 9 6v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z" /><path d="M9 21V12h6v9" /></>,
  msg: <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />,
  user: <><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4 3.6-7 8-7s8 3 8 7" /></>,
  panel: <><rect x="3" y="3" width="7" height="7" /><rect x="14" y="3" width="7" height="7" /><rect x="3" y="14" width="7" height="7" /><rect x="14" y="14" width="7" height="7" /></>,
}

export default function MobileTabBar() {
  const path = usePathname() ?? '/'
  const { data: session, status } = useSession()
  const t = useT()
  const hidden = HIDE.some(r => r.test(path))
  useEffect(() => {
    document.documentElement.classList.toggle('has-mtb', !hidden)
    return () => document.documentElement.classList.remove('has-mtb')
  }, [hidden])
  if (hidden) return null
  const role = (session?.user as { role?: string } | undefined)?.role
  const logged = status === 'authenticated'
  const tabs = [
    { href: '/buscar', l: t('Explorar'), i: I.search, on: path === '/' || path.startsWith('/buscar') || path.startsWith('/destinos') },
    { href: '/favoritos', l: t('Favoritos'), i: I.heart, on: path.startsWith('/favoritos') },
    ...(logged ? [
      role === 'host' || role === 'admin'
        ? { href: '/dashboard', l: t('Mi posada'), i: I.panel, on: false }
        : { href: '/mis-reservas', l: t('Viajes'), i: I.trips, on: path.startsWith('/mis-reservas') },
      { href: '/mensajes', l: t('Mensajes'), i: I.msg, on: path.startsWith('/mensajes') },
      { href: '/cuenta', l: t('Perfil'), i: I.user, on: path.startsWith('/cuenta') },
    ] : [
      { href: `/login?callbackUrl=${encodeURIComponent(path)}`, l: t('Entrar'), i: I.user, on: false },
    ]),
  ]
  return (
    <>
      <style>{`
        .mtb{display:none}
        @media(max-width:767px){
          .mtb{display:flex;position:fixed;left:0;right:0;bottom:0;z-index:880;background:#fff;border-top:1px solid #E6E6E6;padding:6px 4px calc(6px + env(safe-area-inset-bottom));justify-content:space-around;font-family:var(--font-jakarta),'Plus Jakarta Sans',system-ui,sans-serif}
          .mtb a{flex:1;display:flex;flex-direction:column;align-items:center;gap:3px;text-decoration:none;color:#717171;font-size:10.5px;font-weight:600;padding:4px 0;-webkit-tap-highlight-color:transparent}
          .mtb a.on{color:#E67E22}
          .mtb svg{width:24px;height:24px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
          .mtb-spacer{height:calc(64px + env(safe-area-inset-bottom));flex:none}
        }
      `}</style>
      <div className="mtb-spacer" aria-hidden />
      <nav className="mtb" aria-label={t('Navegación')}>
        {tabs.map(x => (
          <Link key={x.l} href={x.href} className={x.on ? 'on' : ''} aria-current={x.on ? 'page' : undefined}>
            <svg viewBox="0 0 24 24" aria-hidden>{x.i}</svg>
            <span>{x.l}</span>
          </Link>
        ))}
      </nav>
    </>
  )
}
