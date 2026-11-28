import { NextRequest, NextResponse } from 'next/server'
import { getDb } from '@/lib/db'
import { bookings, posadas, users } from '@/lib/db/schema'
import { emailGuestBookingCancelled } from '@/lib/email'
import { syncAllFeeds } from '@/lib/availability'
import { expireUnpaid } from '@/lib/payments'
import { eq } from 'drizzle-orm'

// Cron de ciclo de vida de reservas (configurado en vercel.json):
//  1. Cancela solicitudes "pendientes" sin respuesta en >24h.
//  2. Marca como "completadas" las confirmadas cuyo check-out ya pasó.
// Protegido con CRON_SECRET (Vercel envía Authorization: Bearer <CRON_SECRET>).
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET
  // Falla cerrado: sin CRON_SECRET configurado nadie puede ejecutarlo.
  if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  if (!process.env.DATABASE_URL) return NextResponse.json({ ok: true, skipped: 'no-db' })

  const db = getDb()
  const now = Date.now()
  const today = new Date().toISOString().slice(0, 10) // YYYY-MM-DD

  const all = await db.select().from(bookings)

  let expired = 0
  let completed = 0

  for (const b of all) {
    // 1. Pendiente por más de 24h → cancelada
    if (b.status === 'pending' && now - new Date(b.createdAt).getTime() > 24 * 60 * 60 * 1000) {
      await db.update(bookings)
        .set({ status: 'cancelled', hostNotes: 'Cancelada automáticamente: el posadero no respondió en 24h.', updatedAt: new Date() })
        .where(eq(bookings.id, b.id))
      expired++
      // Avisa al viajero.
      const [guest] = await db.select({ email: users.email, name: users.name }).from(users).where(eq(users.id, b.guestId))
      const [p] = await db.select({ nombre: posadas.nombre }).from(posadas).where(eq(posadas.id, b.posadaId))
      if (guest && p) await emailGuestBookingCancelled({
        guestEmail: guest.email, guestName: guest.name, posadaNombre: p.nombre, bookingCode: b.bookingCode,
        reason: 'El posadero no respondió a tiempo (24 h). No se realizó ningún cobro.',
      })
      continue
    }
    // 2. Confirmada y ya pasó el check-out → completada
    if (b.status === 'confirmed' && b.checkOut < today) {
      await db.update(bookings)
        .set({ status: 'completed', updatedAt: new Date() })
        .where(eq(bookings.id, b.id))
      completed++
    }
  }

  // 3. Confirmadas sin pago dentro del plazo → canceladas (libera las fechas).
  const unpaid = await expireUnpaid().catch(() => 0)

  // Sincroniza los calendarios externos (Booking, Airbnb…) de todas las posadas.
  const feeds = await syncAllFeeds().catch(() => ({ total: 0, ok: 0 }))

  return NextResponse.json({ ok: true, expired, completed, unpaid, feeds })
}
