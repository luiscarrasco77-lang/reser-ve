import { auth } from '@/auth'
import { redirect } from 'next/navigation'
import CrmClient from './CrmClient'

export const metadata = { title: 'CRM · RESER-VE' }

export default async function CrmPage() {
  const session = await auth()
  if (!session?.user || (session.user as any).role !== 'admin') redirect('/login?callbackUrl=/admin/crm')
  return <CrmClient />
}
