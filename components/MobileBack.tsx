'use client'

import { useEffect, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'

// Botón «atrás» para el teléfono (como el de Airbnb), en todas las páginas menos la portada.
// Si llegaste desde otra página de RESER-VE, vuelve a ella; si entraste directo (un enlace de
// correo, por ejemplo), va a la pantalla "madre". Nunca saca de la web ni de la sesión.
const KEY = 'rv-nav-stack'

function parentOf(path: string): string {
  if (path.startsWith('/admin/')) return '/admin'
  if (path.startsWith('/dashboard/posada/')) return '/dashboard/posadas'
  if (path.startsWith('/dashboard/')) return '/dashboard'
  if (path.startsWith('/mensajes/')) return '/mensajes'
  if (path.startsWith('/posadas/')) return '/buscar'
  if (path.startsWith('/reservar/')) return '/posadas/' + path.split('/')[2]
  if (path.startsWith('/reserva/')) return '/mis-reservas'
  if (path.startsWith('/destinos/')) return '/destinos'
  return '/'
}

export default function MobileBack() {
  const path = usePathname()
  const router = useRouter()
  const [canBack, setCanBack] = useState(false)

  // Pila de páginas visitadas dentro de la web (en esta pestaña).
  useEffect(() => {
    let stack: string[] = []
    try { stack = JSON.parse(sessionStorage.getItem(KEY) ?? '[]') } catch { /* sin almacenamiento */ }
    if (stack[stack.length - 2] === path) stack.pop()          // fue un "atrás"
    else if (stack[stack.length - 1] !== path) stack.push(path) // página nueva
    stack = stack.slice(-30)
    try { sessionStorage.setItem(KEY, JSON.stringify(stack)) } catch { /* sin almacenamiento */ }
    setCanBack(stack.length > 1)
  }, [path])

  if (path === '/' || path === '/login' || path === '/register') return null

  const back = () => {
    let prev: string | undefined
    try { const s: string[] = JSON.parse(sessionStorage.getItem(KEY) ?? '[]'); prev = s[s.length - 2] } catch { /* nada */ }
    // No volver al login: si lo anterior es el login, ir a la pantalla madre.
    if (canBack && prev && !prev.startsWith('/login') && !prev.startsWith('/register')) router.back()
    else router.push(parentOf(path))
  }

  // Altura según lo que haya abajo en cada página (barra de pestañas, barra de reservar, chat).
  const raised = path.startsWith('/posadas/') ? 'mb-high' : path.startsWith('/mensajes/') ? 'mb-chat' : path === '/aurora' ? 'mb-aurora' : ''

  return (
    <>
      <style>{`
        .mb-back{display:none}
        @media(max-width:768px){
          .mb-back{display:flex;position:fixed;left:14px;bottom:calc(env(safe-area-inset-bottom,0px) + 22px);z-index:899;width:46px;height:46px;border-radius:50% !important;border:none;background:rgba(255,255,255,.96);color:#1A2B4C;align-items:center;justify-content:center;box-shadow:0 4px 16px rgba(15,27,48,.22),0 0 0 1px rgba(26,43,76,.08);cursor:pointer;-webkit-tap-highlight-color:transparent;transition:transform .15s ease}
          .mb-back:active{transform:scale(.94)}
          html.has-mtb .mb-back{bottom:calc(env(safe-area-inset-bottom,0px) + 84px)}
          html .mb-back.mb-high{bottom:calc(env(safe-area-inset-bottom,0px) + 96px)}
          html .mb-back.mb-chat{bottom:calc(env(safe-area-inset-bottom,0px) + 92px)}
          html.has-mtb .mb-back.mb-aurora,html .mb-back.mb-aurora{bottom:calc(env(safe-area-inset-bottom,0px) + 150px)}
        }
        @media print{.mb-back{display:none!important}}
      `}</style>
      <button className={`mb-back ${raised}`} onClick={back} aria-label="Volver atrás">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M19 12H5M12 19l-7-7 7-7" /></svg>
      </button>
    </>
  )
}
