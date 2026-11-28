import { NextRequest, NextResponse } from 'next/server'
import { eq } from 'drizzle-orm'
import { auth } from '@/auth'
import { getDb } from '@/lib/db'
import { bookings, payments, posadas } from '@/lib/db/schema'
import { parseId } from '@/lib/http'

// Comprobante de un pago: solo lo ven quien lo subió, el huésped de la reserva, el dueño de la posada y los admins.
export async function GET(_: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth()
  if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const id = parseId((await params).id)
  if (!id) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  const db = getDb()
  const [pay] = await db.select().from(payments).where(eq(payments.id, id))
  if (!pay?.proofData || !pay.proofMime) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  const userId = parseInt((session.user as any).id)
  const role = (session.user as any).role
  let allowed = role === 'admin' || pay.createdBy === userId
  if (!allowed && pay.bookingId) {
    const [b] = await db.select({ guestId: bookings.guestId }).from(bookings).where(eq(bookings.id, pay.bookingId))
    allowed = b?.guestId === userId
  }
  if (!allowed) {
    const [p] = await db.select({ hostId: posadas.hostId }).from(posadas).where(eq(posadas.id, pay.posadaId))
    allowed = p?.hostId === userId && pay.kind !== 'cobro'
  }
  if (!allowed) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  return new NextResponse(Buffer.from(pay.proofData, 'base64'), {
    headers: { 'Content-Type': pay.proofMime, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' },
  })
}
