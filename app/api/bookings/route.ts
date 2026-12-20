import { minNochesFalla, pesoPago, plazas, precioEstadia, type Ofertas } from '@/lib/ofertas'
import { isEmailVerified } from '@/lib/email-verify'
import { NextRequest, NextResponse, after } from 'next/server'
import { isRangeAvailable, syncStaleFeeds } from '@/lib/availability'
import { roomOffers } from '@/lib/canales'
import { extraTotal, isEntera, nightlyPrice, suggest, type Extra, type PrecioModo } from '@/lib/room-types'
import { parseId, readJson } from '@/lib/http'
import { BOOKINGS_OPEN, PRIVATE_PHASE_MSG } from '@/lib/constants'
import { getDb } from '@/lib/db'
import { bookings, guestReviews, posadas, users } from '@/lib/db/schema'
import { guestRatings } from '@/lib/guest-reviews'
import { and, eq, inArray, or, sql } from 'drizzle-orm'
import { Conflict, guarded } from '@/lib/db/guard'
import { cancellationPolicy } from '@/lib/cancellation'
import { auth } from '@/auth'
import { emailGuestBookingReceived, emailHostNewBooking } from '@/lib/email'
import { COMMISSION_RATE, HOST_WINDOW_HOURS, MAX_UNPAID, depositFor, expireUnpaid, hasPaid, refundPct, welcomeEligible } from '@/lib/payments'
import { welcomeDiscount } from '@/lib/promo'

type BookingRow = typeof bookings.$inferSelect

// ?as=guest: las reservas que hizo el usuario como viajero (un posadero también puede viajar).
export async function GET(req: NextRequest) {
  const session = await auth()
  if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const userId = parseInt((session.user as any).id)
  const role = (session.user as any).role

  const db = getDb()
  // Vence las solicitudes sin respuesta del posadero y las aceptadas sin pagar antes de listar.
  await expireUnpaid().catch(() => 0)
  let results: BookingRow[]

  let rows: BookingRow[]

  const asGuest = new URL(req.url).searchParams.get('as') === 'guest'
  if (role === 'host' && !asGuest) {
    const hostPosadas = await db.select({ id: posadas.id }).from(posadas).where(eq(posadas.hostId, userId))
    const posadaIds = hostPosadas.map(p => p.id)
    if (posadaIds.length === 0) {
      rows = []
    } else {
      const allBookings = await Promise.all(
        posadaIds.map(pid => db.select().from(bookings).where(eq(bookings.posadaId, pid)))
      )
      rows = allBookings.flat().filter(b => !(b.status === 'pending' && b.paymentStatus === 'pendiente'))
    }
  } else {
    rows = await db.select().from(bookings).where(eq(bookings.guestId, userId))
  }

  // Enrich with posada name + slug
  const posadaIds = [...new Set(rows.map(b => b.posadaId))]
  const posadaInfo = posadaIds.length > 0
    ? await db.select({ id: posadas.id, nombre: posadas.nombre, slug: posadas.slug, imgs: posadas.imgs, mensajeConfirmacion: posadas.mensajeConfirmacion, hostId: posadas.hostId, direccion: posadas.direccion, politicas: posadas.politicas })
        .from(posadas).where(inArray(posadas.id, posadaIds))
    : []
  const posadaMap = Object.fromEntries(posadaInfo.map(p => [p.id, p]))

  // Enrich with guest name + email (for host view)
  const guestIds = [...new Set(rows.map(b => b.guestId))]
  const guestInfo = guestIds.length > 0
    ? await db.select({ id: users.id, name: users.name, email: users.email })
        .from(users).where(inArray(users.id, guestIds))
    : []
  const guestMap = Object.fromEntries(guestInfo.map(u => [u.id, u]))

  // Vista del posadero: valoración del huésped por otros posaderos y si ya valoró esta reserva.
  const hostView = (role === 'host' && !asGuest) || role === 'admin'
  const ratings = hostView ? await guestRatings(guestIds).catch(() => ({} as Awaited<ReturnType<typeof guestRatings>>)) : {}
  const rated = hostView && rows.length
    ? Object.fromEntries((await db.select({ bookingId: guestReviews.bookingId, rating: guestReviews.rating }).from(guestReviews)
        .where(inArray(guestReviews.bookingId, rows.map(b => b.id))).catch(() => [])).map(r => [r.bookingId, r.rating]))
    : {}

  // Una reserva aceptada pero sin pago verificado todavía no revela la dirección ni el mensaje del posadero.
  const asegurada = (b: BookingRow) => b.status === 'completed' || (b.status === 'confirmed' && ['pagado', 'no_aplica'].includes(b.paymentStatus))
  const esDueno = (b: BookingRow) => posadaMap[b.posadaId]?.hostId === userId || role === 'admin'
  const enriched = rows.map(b => ({
    ...b,
    // Cancelada: solo se ve el motivo de quien canceló, nunca el mensaje de bienvenida (puede llevar la dirección).
    hostNotes: (b.status === 'cancelled' ? !!b.cancelledBy && b.cancelledBy !== 'guest' : asegurada(b)) || esDueno(b) ? b.hostNotes : null,
    // Lo que se le devolvería (en %) al huésped si cancela ahora; null = aún no ha pagado nada.
    refundPct: b.guestId === userId && b.status === 'confirmed' && hasPaid(b.paymentStatus)
      ? refundPct({ ...b, cancelledBy: 'guest' }, posadaMap[b.posadaId]?.politicas as string[] | undefined, new Date()).pct : null,
    posadaNombre: posadaMap[b.posadaId]?.nombre ?? `Posada #${b.posadaId}`,
    posadaSlug: posadaMap[b.posadaId]?.slug ?? '',
    posadaImg: ((posadaMap[b.posadaId]?.imgs ?? []) as string[])[0] ?? '',
    // Plantilla del mensaje al confirmar: solo para el dueño de la posada (o un admin).
    confirmTemplate: (posadaMap[b.posadaId]?.hostId === userId || role === 'admin') ? posadaMap[b.posadaId]?.mensajeConfirmacion ?? null : undefined,
    // Dirección exacta: el dueño y los admins siempre; el huésped, cuando su pago está verificado.
    posadaDireccion: esDueno(b) || asegurada(b) ? posadaMap[b.posadaId]?.direccion ?? null : null,
    guestName: guestMap[b.guestId]?.name ?? `Huésped #${b.guestId}`,
    // El email del huésped solo lo ve el propio huésped o un admin (el posadero usa el chat).
    guestEmail: role === 'admin' || b.guestId === userId ? guestMap[b.guestId]?.email ?? '' : '',
    ...(hostView ? { guestRating: ratings[b.guestId] ?? null, myGuestRating: rated[b.id] ?? null } : {}),
  }))

  return NextResponse.json(enriched)
}

export async function POST(req: NextRequest) {
  const session = await auth()
  if (!session?.user) return NextResponse.json({ error: 'Inicia sesión para reservar' }, { status: 401 })
  if (!(await isEmailVerified(parseInt((session!.user as any).id)))) return NextResponse.json({ error: 'Confirma tu correo para continuar. Te enviamos un enlace al registrarte.', needVerify: true }, { status: 403 })

  if (!BOOKINGS_OPEN && (session.user as any).role !== 'admin') {
    return NextResponse.json({ error: PRIVATE_PHASE_MSG }, { status: 403 })
  }
  const body = await readJson(req)
  if (Object.keys(body).length === 0) return NextResponse.json({ error: 'Datos inválidos' }, { status: 400 })
  const { checkIn, checkOut, guestCount } = body
  const posadaId = parseId(body.posadaId)
  const paymentMethod = typeof body.paymentMethod === 'string' ? body.paymentMethod.slice(0, 40) : null
  const notes = typeof body.notes === 'string' ? body.notes.trim().slice(0, 1000) || null : null

  // ── Validate dates server-side (never trust the client) ──
  const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
  if (!posadaId || !DATE_RE.test(String(checkIn ?? '')) || !DATE_RE.test(String(checkOut ?? ''))) {
    return NextResponse.json({ error: 'Fechas inválidas' }, { status: 400 })
  }
  const inD = new Date(checkIn + 'T00:00:00')
  const outD = new Date(checkOut + 'T00:00:00')
  const today = new Date(); today.setHours(0, 0, 0, 0)
  if (isNaN(inD.getTime()) || isNaN(outD.getTime())) {
    return NextResponse.json({ error: 'Fechas inválidas' }, { status: 400 })
  }
  if (inD < today) return NextResponse.json({ error: 'La llegada no puede ser en el pasado' }, { status: 400 })
  // La fecha debe existir tal cual (rechaza 2026-11-31) y en un rango razonable.
  const sameDay = (d: Date, s: string) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` === s
  if (!sameDay(inD, String(checkIn)) || !sameDay(outD, String(checkOut))) return NextResponse.json({ error: 'Fechas inválidas' }, { status: 400 })
  const nights = Math.round((outD.getTime() - inD.getTime()) / 86_400_000)
  if (nights < 1) return NextResponse.json({ error: 'La salida debe ser posterior a la llegada' }, { status: 400 })
  if (nights > 30) return NextResponse.json({ error: 'La estadía máxima es de 30 noches' }, { status: 400 })
  if (inD.getTime() - today.getTime() > 548 * 86_400_000) return NextResponse.json({ error: 'Solo se puede reservar hasta 18 meses por adelantado' }, { status: 400 })

  const db = getDb()

  // Verify posada is active + get host info for email
  const [posada] = await db.select().from(posadas).where(eq(posadas.id, posadaId))
  if (!posada || posada.status !== 'active' || (posada.isDemo && (session.user as any).role !== 'admin')) {
    return NextResponse.json({ error: 'Posada no disponible' }, { status: 400 })
  }
  if (posada.hostId === parseInt((session.user as any).id) && (session.user as any).role !== 'admin') {
    return NextResponse.json({ error: 'No puedes reservar tu propia posada' }, { status: 400 })
  }

  // Capacity check
  // guestCount = todas las personas (adultos + niños); `ninos` = edades de los niños.
  const total = Math.max(1, Math.min(100, parseInt(guestCount) || 1))
  const edades: number[] = (Array.isArray(body.ninos) ? body.ninos : []).slice(0, Math.max(0, total - 1)).map((e: unknown) => Math.round(Number(e))).filter((e: number) => e >= 0 && e <= 17)
  const adultos = Math.max(1, total - edades.length)
  const reglas = (posada.ofertas ?? null) as Ofertas | null
  // Plazas: los bebés que duermen con los padres no ocupan cama. Pago: niños con descuento en fracción.
  const guests = plazas(adultos, edades, reglas?.ninos)
  const pago = pesoPago(adultos, edades, reglas?.ninos)
  const falla = minNochesFalla(String(checkIn), nights, reglas)
  if (falla) return NextResponse.json({ error: `En ${falla.nombre} la estadía mínima es de ${falla.min} noches` }, { status: 400 })
  if (guests > posada.capacidad) {
    return NextResponse.json({ error: `Esta posada admite hasta ${posada.capacidad} huéspedes` }, { status: 400 })
  }

  // Las solicitudes apartan fechas sin pagar: un viajero no puede acumularlas.
  const guestId = parseInt((session.user as any).id)
  await expireUnpaid(posada.id).catch(() => 0)
  const abiertas = await db.select({ id: bookings.id }).from(bookings).where(and(eq(bookings.guestId, guestId),
    or(eq(bookings.status, 'pending'), and(eq(bookings.status, 'confirmed'), eq(bookings.paymentStatus, 'pendiente')))))
  if (abiertas.length >= MAX_UNPAID && (session.user as any).role !== 'admin') {
    return NextResponse.json({ error: `Tienes ${abiertas.length} solicitudes sin pagar. Paga o cancela alguna en Mis reservas antes de pedir otra.` }, { status: 429 })
  }

  // Habitaciones: el huésped elige tipos y cantidades (como en Booking). Si no elige, se toma
  // la combinación más barata que aloja a todos. Precio y disponibilidad se calculan aquí.
  await syncStaleFeeds(posada.id).catch(() => {})
  const offers = await roomOffers(posada, String(checkIn), String(checkOut))
  const modo: PrecioModo = posada.precioModo === 'persona' ? 'persona' : 'habitacion'
  let pick: Record<string, number> | null = null
  if (Array.isArray(body.rooms) && body.rooms.length) {
    pick = {}
    for (const r of body.rooms.slice(0, 20)) {
      const qty = Math.max(0, Math.min(50, parseInt(r?.qty) || 0))
      if (qty && typeof r?.key === 'string') pick[r.key] = (pick[r.key] ?? 0) + qty
    }
  } else {
    pick = suggest(offers, guests, modo)
  }
  let chosen = Object.entries(pick ?? {}).map(([key, qty]) => ({ o: offers.find(o => o.key === key), qty }))
  if (!chosen.length || chosen.some(c => !c.o)) {
    return NextResponse.json({ error: offers.length ? 'Esas fechas ya no están disponibles' : 'Esta posada aún no tiene habitaciones' }, { status: 409 })
  }
  // La posada entera va sola (una vez) y no se mezcla con habitaciones sueltas.
  const enteraSel = chosen.find(c => isEntera(c.o!))
  if (enteraSel && (chosen.length > 1 || enteraSel.qty !== 1)) {
    return NextResponse.json({ error: 'La posada entera se reserva sola, sin habitaciones adicionales' }, { status: 400 })
  }
  if (chosen.some(c => c.qty > c.o!.libres)) {
    return NextResponse.json({ error: 'Ya no quedan suficientes habitaciones de ese tipo en esas fechas' }, { status: 409 })
  }
  const roomCount = enteraSel ? enteraSel.o!.freeIds.length : chosen.reduce((n, c) => n + c.qty, 0)
  const cap = chosen.reduce((n, c) => n + c.qty * c.o!.capacity, 0)
  if (guests > cap) {
    return NextResponse.json({ error: `Las habitaciones elegidas son para ${cap} ${cap === 1 ? 'persona' : 'personas'}: agrega otra habitación` }, { status: 400 })
  }
  const available = await isRangeAvailable(posada, String(checkIn), String(checkOut), roomCount)
  if (!available) {
    return NextResponse.json({ error: 'Esas fechas ya no están disponibles' }, { status: 409 })
  }

  // Precio calculado en el servidor: noches × precio de cada habitación elegida.
  // El viajero paga solo eso; la comisión la asume la posada (no se cobra al cliente).
  const perNight = nightlyPrice(chosen.map(c => ({ key: c.o!.key, precio: c.o!.precio, capacity: c.o!.capacity, qty: c.qty, porOcupacion: c.o!.porOcupacion })), guests, modo, posada.suplementoIndividual ?? 0, pago)
  const roomSelection = chosen.map(c => ({ tipo: c.o!.tipo, label: c.o!.label, qty: c.qty, precio: c.o!.precio, capacity: c.o!.capacity }))
  // Servicios adicionales elegidos (desayuno, traslado…), con el precio de la posada.
  const catalog = (posada.extras as Extra[]) ?? []
  const extrasSelection = (Array.isArray(body.extras) ? body.extras.slice(0, 20) : []).flatMap((x: any) => {
    const e = catalog.find(c => c.id === x?.id)
    if (!e) return []
    const qty = e.unidad === 'unidad' ? Math.max(1, Math.min(50, parseInt(x?.qty) || 1)) : 1
    return [{ nombre: e.nombre, precio: e.precio, unidad: e.unidad, qty, total: Math.round(extraTotal(e, pago, nights, qty) * 100) / 100 }]
  })
  // Ofertas de la posada (fin de semana, entre semana, estadía larga) sobre el precio de las noches.
  const estadia = precioEstadia(perNight, checkIn, nights, posada.ofertas)
  const totalPrice = Math.round(estadia.total + extrasSelection.reduce((n: number, e: { total: number }) => n + e.total, 0))

  const year = new Date().getFullYear()
  // Código legible y con margen amplio para evitar colisiones (6 caracteres alfanuméricos).
  const bookingCode = `RV-${year}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`

  // 5% de bienvenida en la primera reserva (lo asume RESER-VE).
  const discountUsd = await welcomeEligible(guestId).catch(() => false) ? welcomeDiscount(totalPrice) : null

  // Habitaciones concretas de los tipos elegidos (el posadero puede moverlas en el plano). Se guardan
  // bajo candado: si otro viajero acaba de tomar la misma, se prueba con otra libre del mismo tipo.
  let booking: BookingRow | undefined
  for (let intento = 0; !booking; intento++) {
    const roomIds = enteraSel ? chosen[0].o!.freeIds : chosen.flatMap(c => c.o!.freeIds.slice(0, c.qty))
    const ids = sql.join(roomIds.map(r => sql`${r}::int`), sql`, `)
    const ocupada = sql`exists (select 1 from bookings b, json_array_elements_text(b.room_ids) x
        where b.posada_id = ${posadaId} and b.status in ('pending','confirmed') and b.check_in < ${checkOut} and b.check_out > ${checkIn} and x::int in (${ids}))
      or exists (select 1 from calendar_blocks k, json_array_elements_text(k.room_ids) x
        where k.posada_id = ${posadaId} and k.status <> 'cancelada' and k.start_date < ${checkOut} and k.end_date > ${checkIn} and x::int in (${ids}))`
    try {
      const [rows] = await guarded<BookingRow[]>(`posada-${posadaId}`, ocupada, [db.insert(bookings).values({
        bookingCode, posadaId, checkIn, checkOut, nights, totalPrice, roomIds, roomSelection, extrasSelection,
        commissionRate: COMMISSION_RATE, discountUsd,
        // Sin pago todavía: se paga cuando la posada acepta (ver /api/bookings/[id]).
        paymentStatus: 'no_aplica', hostDueAt: new Date(Date.now() + HOST_WINDOW_HOURS * 3600_000),
        depositUsd: depositFor(totalPrice, posada.pagoModalidad, posada.anticipoPct),
        cancelPolicy: cancellationPolicy(posada.politicas as string[]),
        paymentMethod, guestCount: adultos + edades.length, ninos: edades.length ? edades : null, notes,
        guestId, status: 'pending',
      }).returning()])
      booking = rows[0]
    } catch (e) {
      if (!(e instanceof Conflict)) throw e
      const ahora = intento < 4 ? await roomOffers(posada, String(checkIn), String(checkOut)) : []
      chosen = chosen.map(c => ({ qty: c.qty, o: ahora.find(o => o.key === c.o!.key) }))
      if (chosen.some(c => !c.o || c.qty > c.o.libres)) {
        return NextResponse.json({ error: 'Esas fechas ya no están disponibles' }, { status: 409 })
      }
    }
  }

  const guestName = session.user.name ?? 'Viajero'
  const guestEmail = session.user.email!
  const code = booking.bookingCode

  // Correos tras responder: after() mantiene viva la función hasta que salen.
  after(async () => {
    await emailGuestBookingReceived({ guestEmail, guestName, posadaNombre: posada.nombre, bookingCode: code, checkIn, checkOut, nights, totalPrice })
    const [host] = posada.hostId ? await db.select({ email: users.email, name: users.name }).from(users).where(eq(users.id, posada.hostId)) : []
    if (host) await emailHostNewBooking({ hostEmail: host.email, hostName: host.name, guestName, posadaNombre: posada.nombre, bookingCode: code, checkIn, checkOut, nights, totalPrice, guestCount: adultos + edades.length, notes })
  })

  return NextResponse.json({ ...booking, posadaNombre: posada.nombre }, { status: 201 })
}
