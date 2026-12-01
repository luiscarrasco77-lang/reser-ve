import { auth } from '@/auth'
import { redirect } from 'next/navigation'
import PerfilAdmin from './PerfilAdmin'

export const metadata = { title: 'Perfil de usuario · RESER-VE' }

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const session = await auth()
  const { id } = await params
  if (!session?.user || (session.user as any).role !== 'admin') redirect(`/login?callbackUrl=/admin/usuarios/${id}`)
  return <PerfilAdmin id={Number(id)} />
}
