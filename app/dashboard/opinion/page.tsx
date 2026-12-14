import { auth } from '@/auth'
import { redirect } from 'next/navigation'
import { and, eq } from 'drizzle-orm'
import DashboardNav from '@/components/DashboardNav'
import { getDb } from '@/lib/db'
import { feedback, posadas } from '@/lib/db/schema'
import OpinionForm from './OpinionForm'

export const metadata = { title: 'Tu opinión · RESER-VE' }

// Al enviar su posada a revisión, el posadero llega aquí: le contamos qué pasa ahora y le pedimos
// su opinión sobre el registro (estamos en beta). También se llega desde el correo que le enviamos.
export default async function OpinionPage({ searchParams }: { searchParams: Promise<{ posada?: string; enviada?: string }> }) {
  const session = await auth()
  const sp = await searchParams
  if (!session?.user) redirect(`/login?callbackUrl=${encodeURIComponent(`/dashboard/opinion${sp.posada ? `?posada=${sp.posada}` : ''}`)}`)
  const userId = parseInt((session.user as any).id)
  const db = getDb()
  const [p] = sp.posada ? await db.select({ id: posadas.id, nombre: posadas.nombre, slug: posadas.slug, status: posadas.status }).from(posadas).where(and(eq(posadas.slug, sp.posada), eq(posadas.hostId, userId))) : []
  const prev = await db.select({ id: feedback.id }).from(feedback).where(and(eq(feedback.userId, userId), eq(feedback.kind, 'registro_posada'))).limit(1)
  return (
    <>
      <DashboardNav />
      <OpinionForm posada={p ? { nombre: p.nombre, slug: p.slug, status: p.status } : null} justSent={sp.enviada === '1'} already={prev.length > 0} firstName={(session.user.name ?? '').split(' ')[0]} />
    </>
  )
}
