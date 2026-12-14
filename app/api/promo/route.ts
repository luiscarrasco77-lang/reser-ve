import { NextResponse } from 'next/server'
import { auth } from '@/auth'
import { welcomeEligible } from '@/lib/payments'
import { WELCOME_PCT, promoActive } from '@/lib/promo'

// ¿El viajero con sesión tiene el 5% de bienvenida en su próxima reserva?
export async function GET() {
  const session = await auth()
  if (!session?.user || !process.env.DATABASE_URL) return NextResponse.json({ eligible: false, pct: WELCOME_PCT, active: promoActive(), loggedIn: !!session?.user })
  const eligible = await welcomeEligible(parseInt((session.user as any).id)).catch(() => false)
  return NextResponse.json({ eligible, pct: WELCOME_PCT, active: promoActive(), loggedIn: true })
}
