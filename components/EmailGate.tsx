'use client'

import { useEffect } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { useSession } from 'next-auth/react'

// Con la sesión iniciada y el correo sin confirmar, las partes de la cuenta (panel, reservar,
// mensajes, favoritos…) llevan a /verificar. Navegar y ver posadas sigue libre, como en Airbnb.
const PRIVATE = ['/dashboard', '/mensajes', '/cuenta', '/favoritos', '/mis-reservas', '/reservar', '/reserva/', '/registro-posada']

export default function EmailGate() {
  const { data: session, status } = useSession()
  const path = usePathname()
  const router = useRouter()
  const u = session?.user as { role?: string; emailVerified?: boolean } | undefined
  const blocked = status === 'authenticated' && u?.emailVerified === false && u.role !== 'admin' && PRIVATE.some(p => path.startsWith(p))
  useEffect(() => { if (blocked) router.replace('/verificar') }, [blocked, router])
  return null
}
