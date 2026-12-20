import { NextRequest, NextResponse, after } from 'next/server'
import { isRangeAvailable, roomsForGuests, syncStaleFeeds } from '@/lib/availability'
import { cancellationPolicy } from '@/lib/cancellation'
import { hasContactInfo } from '@/lib/posada-input'
import { parseId, readJson } from '@/lib/http'
import { getDb } from '@/lib/db'
import { bookings, posadas, users } from '@/lib/db/schema'
import { postHostConfirmation } from '@/lib/booking-chat'
import { depositFor, expireUnpaid, hasPaid, payDueFrom, refundPct } from '@/lib/payments'
import { autoAssign } from '@/lib/canales'
import { and, eq } from 'drizzle-orm'
import { auth } from '@/auth'
import { emailGuestBookingConfirmed, emailGuestBookingCancelled, emailGuestSelfCancelled, emailHostGuestCancelled } from '@/lib/email'

export async function GET(_: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth()
  if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const bookingId = parseId(id)
  if (!bookingId) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  const db = getDb()
  const [booking] = await db.select().from(bookings).where(eq(bookings.id, bookingId))
  if (!booking) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  // Only the guest, the posada's host, or an admin may view a booking.
  const userId = parseInt((session.user as any).id)
  const role = (session.user as any).role
  const [posada] = await db.select({ hostId: posadas.hostId, nombre: posadas.nombre, slug: posadas.slug, imgs: posadas.imgs, precio: posadas.precio, destino: posadas.destino })
    .from(posadas).where(eq(posadas.id, booking.posadaId))
  if (role !== 'admin' && booking.guestId !== userId) {
    if (!posada || posada.hostId !== userId) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 })
    }
  }
  // Enriquecido para la página de confirmación (evita pasar datos por la URL).
  const asegurada = booking.status === 'completed' || (booking.status === 'confirmed' && ['pagado', 'no_aplica'].includes(booking.paymentStatus))
  return NextResponse.json({
    ...booking,
    hostNotes: (booking.status === 'cancelled' ? !!booking.cancelledBy && booking.cancelledBy !== 'guest' : asegurada) || role === 'admin' || posada?.hostId === userId ? booking.hostNotes : null,
    posadaNombre: posada?.nombre ?? '',
    posadaSlug: posada?.slug ?? '',
    posadaImg: ((posada?.imgs as string[]) ?? [])[0] ?? '',
    posadaDestino: posada?.destino ?? '',
    precioNoche: posada?.precio ?? 0,
  })
}

// Transiciones permitidas por rol. El posadero confirma/rechaza solicitudes y puede cancelar una
// confirmada; el viajero cancela su solicitud, o su reserva hasta el día antes de la llegada (se le
// devuelve según la política); "completed" lo pone el cron.
const HOST_TRANSITIONS: Record<string, string[]> = { pending: ['confirmed', 'cancelled'], confirmed: ['cancelled'] }
// El admin además puede marcar como completada una confirmada. Nunca se reactiva una cancelada.
const ADMIN_TRANSITIONS: Record<string, string[]> = { pending: ['confirmed', 'cancelled'], confirmed: ['cancelled', 'completed'] }

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth()
  if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  const bookingId = parseId(id)
  if (!bookingId) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  const body = await readJson(req)
  if (Object.keys(body).length === 0) return NextResponse.json({ error: 'Datos inválidos' }, { status: 400 })
  const status = String(body.status ?? '')
  const hostNotes = typeof body.hostNotes === 'string' ? body.hostNotes.trim().slice(0, 2000) || null : null
  // El alojamiento lo cobra RESER-VE: el mensaje del posadero no puede llevar datos de pago ni contacto.
  if (hostNotes && hasContactInfo(hostNotes)) {
    return NextResponse.json({ error: 'No incluyas teléfonos, cuentas, correos ni enlaces: el huésped le paga la reserva a RESER-VE y nosotros te pagamos a ti.' }, { status: 400 })
  }
  const userId = parseInt((session.user as any).id)
  const role = (session.user as any).role

  const db = getDb()
  const [antes] = await db.select({ posadaId: bookings.posadaId }).from(bookings).where(eq(bookings.id, bookingId))
  if (!antes) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  // Si el plazo ya venció, la reserva se cancela antes de decidir nada.
  await expireUnpaid(antes.posadaId).catch(() => 0)
  const [booking] = await db.select().from(bookings).where(eq(bookings.id, bookingId))
  const [posada] = await db.select({ hostId: posadas.hostId, nombre: posadas.nombre, politicas: posadas.politicas, pagoModalidad: posadas.pagoModalidad, anticipoPct: posadas.anticipoPct }).from(posadas).where(eq(posadas.id, booking.posadaId))

  const isHost = !!posada && posada.hostId === userId
  const isGuest = booking.guestId === userId
  let allowed = false
  let actor: 'host' | 'guest' | 'admin' = 'admin'
  if (role === 'admin') {
    allowed = (ADMIN_TRANSITIONS[booking.status] ?? []).includes(status)
      && !(status === 'completed' && booking.checkOut > new Date().toISOString().slice(0, 10))
  } else if (isHost) {
    actor = 'host'
    allowed = (HOST_TRANSITIONS[booking.status] ?? []).includes(status)
  } else if (isGuest) {
    actor = 'guest'
    const hoy = new Date(Date.now() - 4 * 3600_000).toISOString().slice(0, 10)
    allowed = status === 'cancelled' && (booking.status === 'pending' || (booking.status === 'confirmed' && booking.checkIn > hoy))
  } else {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }
  if (!allowed && booking.status === 'cancelled') {
    return NextResponse.json({ error: 'Esta reserva ya está cancelada. Recarga la página.' }, { status: 409 })
  }
  if (!allowed) {
    return NextResponse.json({ error: `No se puede pasar una reserva de "${booking.status}" a "${status}"` }, { status: 400 })
  }

  // Solicitudes antiguas (se pagaban antes de aceptar): el posadero solo acepta las ya pagadas.
  if (status === 'confirmed' && actor === 'host' && booking.paymentStatus === 'pendiente') {
    return NextResponse.json({ error: 'El huésped todavía no ha pagado esta solicitud.' }, { status: 400 })
  }

  // Al confirmar, comprueba que sigan quedando habitaciones (p. ej. si entró una reserva por WhatsApp o Booking).
  if (status === 'confirmed') {
    const [p] = await db.select({ id: posadas.id, habitaciones: posadas.habitaciones, capacidad: posadas.capacidad }).from(posadas).where(eq(posadas.id, booking.posadaId))
    if (p) await syncStaleFeeds(p.id).catch(() => {})
    if (p && !(await isRangeAvailable(p, booking.checkIn, booking.checkOut, roomsForGuests(p, booking.guestCount), booking.id))) {
      return NextResponse.json({ error: 'No quedan habitaciones libres en esas fechas según tu calendario. Revisa tu calendario antes de confirmar.' }, { status: 409 })
    }
  }

  // Si la reserva no tiene habitación, se le asigna una libre al confirmarla.
  let roomsToAssign: number[] = []
  if (status === 'confirmed' && ((booking.roomIds as number[]) ?? []).length === 0) {
    const [p] = await db.select({ id: posadas.id, habitaciones: posadas.habitaciones, capacidad: posadas.capacidad }).from(posadas).where(eq(posadas.id, booking.posadaId))
    if (p) roomsToAssign = await autoAssign(p, booking.checkIn, booking.checkOut, roomsForGuests(p, booking.guestCount), `b-${booking.id}`).catch(() => [])
  }

  // Al aceptar empieza el plazo del huésped para pagar.
  const payDue = status === 'confirmed' && booking.status === 'pending' && booking.paymentStatus === 'no_aplica' ? payDueFrom(booking.checkIn) : null
  const paid = hasPaid(booking.paymentStatus)
  const cancela = status === 'cancelled'
  const [updated] = await db.update(bookings)
    .set({
      status: status as any, hostNotes: actor === 'guest' ? booking.hostNotes : (hostNotes ?? (status === 'cancelled' ? null : booking.hostNotes)), updatedAt: new Date(), hostDueAt: null,
      ...(cancela ? { cancelledBy: actor, cancelledAt: new Date(), ...(booking.paymentStatus === 'pendiente' ? { paymentStatus: 'no_aplica' } : {}) } : {}),
      ...(payDue ? { paymentStatus: 'pendiente', payDueAt: payDue, depositUsd: depositFor(booking.totalPrice, posada?.pagoModalidad ?? 'completo', posada?.anticipoPct ?? 50), cancelPolicy: booking.cancelPolicy ?? cancellationPolicy(posada?.politicas as string[] | undefined) } : {}),
      ...(payDue && ((booking.roomIds as number[]) ?? []).length === 0 && roomsToAssign.length ? { roomIds: roomsToAssign } : {}),
    })
    // Solo si nadie la cambió mientras tanto (doble clic, o acepta y cancela a la vez).
    .where(and(eq(bookings.id, bookingId), eq(bookings.status, booking.status), eq(bookings.paymentStatus, booking.paymentStatus)))
    .returning()
  if (!updated) return NextResponse.json({ error: 'La reserva acaba de cambiar. Recarga la página.' }, { status: 409 })

  // El mensaje del posadero (con la dirección) va al chat cuando el pago está verificado:
  // ver /api/admin/payments. Aquí solo si ya estaba pagada (solicitudes antiguas).
  if (status === 'confirmed' && updated.paymentStatus === 'pagado') await postHostConfirmation(updated)

  // Correos tras responder.
  after(async () => {
    if (!posada) return
    const [guest] = await db.select({ email: users.email, name: users.name }).from(users).where(eq(users.id, booking.guestId))
    if (!guest) return
    if (status === 'confirmed') {
      await emailGuestBookingConfirmed({
        guestEmail: guest.email, guestName: guest.name,
        posadaNombre: posada.nombre, bookingCode: booking.bookingCode,
        checkIn: booking.checkIn, checkOut: booking.checkOut,
        nights: booking.nights, totalPrice: booking.totalPrice,
        paymentMethod: booking.paymentMethod, hostNotes: updated.paymentStatus === 'pagado' ? hostNotes : null, bookingId: booking.id,
        payHours: payDue ? Math.round((payDue.getTime() - Date.now()) / 3600_000) : undefined,
        depositUsd: updated.depositUsd ?? null,
      })
    } else if (status === 'cancelled' && actor === 'guest') {
      if (paid) await emailGuestSelfCancelled({ guestEmail: guest.email, guestName: guest.name, posadaNombre: posada.nombre, bookingCode: booking.bookingCode, pct: refundPct(updated, posada.politicas as string[], updated.cancelledAt ?? new Date()).pct })
      if (!posada.hostId) return
      const [host] = await db.select({ email: users.email, name: users.name }).from(users).where(eq(users.id, posada.hostId))
      if (host) await emailHostGuestCancelled({
        hostEmail: host.email, hostName: host.name, guestName: guest.name,
        posadaNombre: posada.nombre, bookingCode: booking.bookingCode,
        checkIn: booking.checkIn, checkOut: booking.checkOut,
      })
    } else if (status === 'cancelled') {
      await emailGuestBookingCancelled({
        guestEmail: guest.email, guestName: guest.name,
        posadaNombre: posada.nombre, bookingCode: booking.bookingCode,
        reason: hostNotes, wasConfirmed: booking.status === 'confirmed', refund: paid,
      })
    }
  })

  return NextResponse.json(updated)
}
