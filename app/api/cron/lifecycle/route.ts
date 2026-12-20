import { NextRequest, NextResponse } from 'next/server'
import { getDb } from '@/lib/db'
import { bookings } from '@/lib/db/schema'
import { syncAllFeeds } from '@/lib/availability'
import { expireUnpaid } from '@/lib/payments'
import { and, eq, lt } from 'drizzle-orm'

// Cron de ciclo de vida de reservas (configurado en vercel.json):
//  1. Cancela solicitudes sin respuesta de la posada y aceptadas sin pagar (lib/payments).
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
  const today = new Date(Date.now() - 4 * 3600_000).toISOString().slice(0, 10) // YYYY-MM-DD en Venezuela

  // 1. Vencimientos: sin respuesta de la posada, o aceptadas sin pagar (avisa por correo).
  const expired = await expireUnpaid().catch(() => 0)

  // 2. Confirmadas cuyo check-out ya pasó → completadas.
  const done = await db.update(bookings).set({ status: 'completed', updatedAt: new Date() })
    .where(and(eq(bookings.status, 'confirmed'), lt(bookings.checkOut, today))).returning({ id: bookings.id })

  // Sincroniza los calendarios externos (Booking, Airbnb…) de todas las posadas.
  const feeds = await syncAllFeeds().catch(() => ({ total: 0, ok: 0 }))

  return NextResponse.json({ ok: true, expired, completed: done.length, feeds })
}
