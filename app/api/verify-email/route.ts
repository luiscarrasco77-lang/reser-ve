import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@/auth'
import { rateLimit, readJson } from '@/lib/http'
import { confirmVerification, sendVerification } from '@/lib/email-verify'

// Confirmar: { token } → { result: 'ok' | 'vencido' | 'invalido' }
// Reenviar (con sesión): { resend: true }
export async function POST(req: NextRequest) {
  const body = await readJson(req)
  if (body?.resend) {
    const limited = rateLimit(req, 'verify-resend', 5, 60 * 60_000)
    if (limited) return limited
    const session = await auth()
    if (!session?.user) return NextResponse.json({ error: 'Inicia sesión para reenviar el correo' }, { status: 401 })
    const sent = await sendVerification(parseInt((session.user as any).id))
    return NextResponse.json({ sent })
  }
  const limited = rateLimit(req, 'verify', 30, 60 * 60_000)
  if (limited) return limited
  const result = await confirmVerification(typeof body?.token === 'string' ? body.token : '')
  return NextResponse.json({ result })
}
