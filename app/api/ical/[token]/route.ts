import { NextRequest } from 'next/server'
import { icalForToken } from '@/lib/canales'

// Enlace iCal de exportación (para Booking, Airbnb, Expedia o Google Calendar). Puede ser de una
// conexión (canal + habitaciones), de una habitación o de la posada completa. El token es secreto
// y solo expone noches ocupadas, sin datos de huéspedes.
export async function GET(_: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const token = (await params).token.replace(/\.ics$/, '')
  if (!/^[a-f0-9]{36}$/.test(token)) return new Response('Not found', { status: 404 })
  const body = await icalForToken(token)
  if (body == null) return new Response('Not found', { status: 404 })
  return new Response(body, {
    headers: { 'Content-Type': 'text/calendar; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Disposition': 'inline; filename="reser-ve.ics"' },
  })
}
