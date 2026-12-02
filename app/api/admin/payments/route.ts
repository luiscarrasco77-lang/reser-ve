import { NextRequest, NextResponse, after } from 'next/server'
import { payoutFrom } from '@/lib/payout'
import { cancellationPolicy, refundPctAt } from '@/lib/cancellation'
import { and, desc, eq, inArray } from 'drizzle-orm'
import { auth } from '@/auth'
import { getDb } from '@/lib/db'
import { bookings, payments, posadas, users } from '@/lib/db/schema'
import { parseId, readJson } from '@/lib/http'
import { todayCaracas } from '@/lib/fx'
import { METHODS, expireUnpaid, getSetting, method as methodInfo, recalcBooking, round2, setSetting, type Account } from '@/lib/payments'
import { emailGuestPaymentConfirmed, emailGuestPaymentRejected, emailHostBookingPaid, emailHostPayoutSent } from '@/lib/email'

async function requireAdmin() {
  const session = await auth()
  if (!session?.user || (session.user as any).role !== 'admin') return null
  return parseInt((session.user as any).id)
}

// Panel de cobros: pagos por verificar, liquidaciones a posaderos, reembolsos y cuentas.
export async function GET() {
  if (!(await requireAdmin())) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  await expireUnpaid().catch(() => 0)
  const db = getDb()
  const today = todayCaracas()

  const reported = await db.select().from(payments).where(and(eq(payments.kind, 'cobro'), eq(payments.status, 'reportado'))).orderBy(payments.createdAt)
  const paidBookings = await db.select().from(bookings).where(inArray(bookings.paymentStatus, ['pagado', 'parcial', 'reportado', 'pendiente']))
  const ids = [...new Set([...reported.map(r => r.bookingId!).filter(Boolean), ...paidBookings.map(b => b.id)])]
  const bk = ids.length ? await db.select().from(bookings).where(inArray(bookings.id, ids)) : []
  const bMap = new Map(bk.map(b => [b.id, b]))
  const pIds = [...new Set(bk.map(b => b.posadaId))]
  const ps = pIds.length ? await db.select({ id: posadas.id, nombre: posadas.nombre, hostId: posadas.hostId, datosPago: posadas.datosPago, politicas: posadas.politicas }).from(posadas).where(inArray(posadas.id, pIds)) : []
  const pMap = new Map(ps.map(p => [p.id, p]))
  const uIds = [...new Set([...bk.map(b => b.guestId), ...ps.map(p => p.hostId!).filter(Boolean)])]
  const us = uIds.length ? await db.select({ id: users.id, name: users.name, email: users.email }).from(users).where(inArray(users.id, uIds)) : []
  const uMap = new Map(us.map(u => [u.id, u]))

  const card = (b: typeof bk[number]) => {
    const p = pMap.get(b.posadaId)
    return {
      id: b.id, code: b.bookingCode, status: b.status, paymentStatus: b.paymentStatus, payoutStatus: b.payoutStatus,
      total: b.totalPrice, deposit: b.depositUsd ?? null, payoutUsd: b.payoutUsd, commission: round2(b.totalPrice * b.commissionRate),
      checkIn: b.checkIn, checkOut: b.checkOut, payDueAt: b.payDueAt,
      posada: p?.nombre ?? '', guest: uMap.get(b.guestId)?.name ?? '', guestEmail: uMap.get(b.guestId)?.email ?? '',
      host: p?.hostId ? uMap.get(p.hostId)?.name ?? '' : '', hostEmail: p?.hostId ? uMap.get(p.hostId)?.email ?? '' : '',
      hostAccounts: p?.datosPago ?? [],
    }
  }

  const porVerificar = reported.map(r => ({
    id: r.id, method: methodInfo(r.method).label, amountUsd: r.amountUsd, amountBs: r.amountBs, rate: r.rate,
    reference: r.reference, hasProof: !!r.proofMime, createdAt: r.createdAt, booking: r.bookingId && bMap.get(r.bookingId) ? card(bMap.get(r.bookingId)!) : null,
  }))
  // Se liquida al recibir el pago, salvo que el huésped aún pueda cancelar con reembolso:
  // entonces al vencer el plazo de cancelación de la posada (lib/payout).
  const porLiquidar = bk.filter(b => b.paymentStatus === 'pagado' && b.payoutStatus === 'pendiente' && (b.status === 'confirmed' || b.status === 'completed'))
    .map(b => { const from = payoutFrom(b.checkIn, pMap.get(b.posadaId)?.politicas as string[] | undefined, today); return { ...card(b), payableFrom: from, due: from <= today } })
    .sort((a, b) => a.payableFrom.localeCompare(b.payableFrom))
  // Reembolso sugerido según la política de la posada y cuándo se canceló; se devuelve por el mismo método con que pagó.
  const cancelled = bk.filter(b => b.status === 'cancelled' && ['pagado', 'parcial'].includes(b.paymentStatus))
  const cobros = cancelled.length ? await db.select().from(payments).where(and(inArray(payments.bookingId, cancelled.map(b => b.id)), eq(payments.kind, 'cobro'), eq(payments.status, 'confirmado'))) : []
  const reembolsos = cancelled.map(b => {
    const mine = cobros.filter(c => c.bookingId === b.id)
    const paid = round2(mine.reduce((s, c) => s + c.amountUsd, 0))
    const policy = cancellationPolicy(pMap.get(b.posadaId)?.politicas as string[] | undefined)
    const hoursBefore = (Date.parse(b.checkIn + 'T04:00:00Z') - +b.updatedAt) / 3600_000
    const pct = refundPctAt(policy, hoursBefore)
    return { ...card(b), paid, paidMethod: mine[0]?.method ?? null, policy, refundPct: pct, suggestedRefund: round2(paid * pct / 100), paidBs: mine.some(c => c.amountBs != null) }
  })
  const esperandoPago = bk.filter(b => b.status === 'confirmed' && b.paymentStatus === 'pendiente').map(card)

  const recent = await db.select({ id: payments.id, kind: payments.kind, method: payments.method, amountUsd: payments.amountUsd, status: payments.status, reference: payments.reference, bookingId: payments.bookingId, createdAt: payments.createdAt })
    .from(payments).where(inArray(payments.kind, ['cobro', 'liquidacion', 'reembolso'])).orderBy(desc(payments.createdAt)).limit(40)

  // Comisión ganada este mes: reservas pagadas con llegada este mes.
  const month = today.slice(0, 7)
  const ganado = round2(bk.filter(b => b.paymentStatus === 'pagado' && b.checkIn.startsWith(month)).reduce((s, b) => s + b.totalPrice * b.commissionRate, 0))

  return NextResponse.json({
    porVerificar, porLiquidar, reembolsos, esperandoPago,
    historial: recent.map(r => ({ ...r, method: methodInfo(r.method).label, code: r.bookingId ? bMap.get(r.bookingId)?.bookingCode ?? `#${r.bookingId}` : '' })),
    cuentas: await getSetting<Account[]>('cuentas_cobro', []),
    sepaRecargo: await getSetting<number>('sepa_recargo_pct', 3),
    methods: METHODS.filter(m => ['zelle', 'pago_movil', 'binance', 'sepa', 'tarjeta'].includes(m.key)),
    ganadoMes: ganado,
  })
}

export async function PATCH(req: NextRequest) {
  const adminId = await requireAdmin()
  if (!adminId) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  const body = await readJson(req)
  const db = getDb()

  if (body.action === 'accounts') {
    const list = (Array.isArray(body.accounts) ? body.accounts : []).slice(0, 10)
      .filter((a: any) => METHODS.some(m => m.key === a?.metodo))
      .map((a: any) => ({ metodo: a.metodo, activo: !!a.activo, datos: Object.fromEntries(Object.entries(a.datos ?? {}).slice(0, 8).map(([k, v]) => [String(k).slice(0, 30), String(v ?? '').trim().slice(0, 160)])) }))
    await setSetting('cuentas_cobro', list)
    return NextResponse.json({ ok: true })
  }

  if (body.action === 'sepa_recargo') {
    const v = Number(body.value)
    if (!(v >= 0 && v <= 15)) return NextResponse.json({ error: 'El recargo debe estar entre 0% y 15%' }, { status: 400 })
    await setSetting('sepa_recargo_pct', Math.round(v * 10) / 10)
    return NextResponse.json({ ok: true })
  }

  if (body.action === 'confirm' || body.action === 'reject') {
    const id = parseId(body.paymentId)
    if (!id) return NextResponse.json({ error: 'Not found' }, { status: 404 })
    const [pay] = await db.select().from(payments).where(eq(payments.id, id))
    if (!pay || pay.kind !== 'cobro' || pay.status !== 'reportado' || !pay.bookingId) return NextResponse.json({ error: 'Este pago ya fue revisado' }, { status: 400 })
    const reason = String(body.reason ?? '').trim().slice(0, 300)
    if (body.action === 'reject' && !reason) return NextResponse.json({ error: 'Indica el motivo para avisarle al huésped' }, { status: 400 })
    await db.update(payments).set({ status: body.action === 'confirm' ? 'confirmado' : 'rechazado', confirmedAt: new Date(), note: reason || null }).where(eq(payments.id, id))
    const res = await recalcBooking(pay.bookingId)
    const b = res?.booking
    after(async () => {
      if (!b) return
      const [guest] = await db.select({ email: users.email, name: users.name }).from(users).where(eq(users.id, b.guestId))
      const [p] = await db.select({ nombre: posadas.nombre, hostId: posadas.hostId }).from(posadas).where(eq(posadas.id, b.posadaId))
      if (body.action === 'reject') {
        if (guest) await emailGuestPaymentRejected({ guestEmail: guest.email, guestName: guest.name, bookingCode: b.bookingCode, reason, bookingId: b.id })
        return
      }
      const fully = b.paymentStatus === 'pagado'
      if (b.status === 'cancelled') return // se gestiona como devolución
      if (guest) await emailGuestPaymentConfirmed({ guestEmail: guest.email, guestName: guest.name, bookingCode: b.bookingCode, posadaNombre: p?.nombre ?? '', checkIn: b.checkIn, amountUsd: pay.amountUsd, fullyPaid: fully, awaitingHost: b.status === 'pending' })
      if (fully && p?.hostId && b.status !== 'pending') {
        const [host] = await db.select({ email: users.email, name: users.name }).from(users).where(eq(users.id, p.hostId))
        if (host) await emailHostBookingPaid({ hostEmail: host.email, hostName: host.name, bookingCode: b.bookingCode, posadaNombre: p.nombre, guestName: guest?.name ?? 'El huésped', checkIn: b.checkIn, payoutUsd: b.payoutUsd ?? 0 })
      }
    })
    return NextResponse.json({ ok: true, paymentStatus: b?.paymentStatus })
  }

  if (body.action === 'payout' || body.action === 'refund') {
    const bookingId = parseId(body.bookingId)
    if (!bookingId) return NextResponse.json({ error: 'Not found' }, { status: 404 })
    const [b] = await db.select().from(bookings).where(eq(bookings.id, bookingId))
    if (!b) return NextResponse.json({ error: 'Not found' }, { status: 404 })
    const m = String(body.method ?? '')
    if (!METHODS.some(x => x.key === m)) return NextResponse.json({ error: 'Elige el método' }, { status: 400 })
    const reference = String(body.reference ?? '').trim().slice(0, 80) || null
    if (body.action === 'payout') {
      if (b.paymentStatus !== 'pagado' || b.payoutStatus !== 'pendiente' || !['confirmed', 'completed'].includes(b.status)) return NextResponse.json({ error: 'Esta reserva no tiene un pago pendiente a la posada (la posada debe haberla aceptado)' }, { status: 400 })
      const amount = round2(Number(body.amountUsd ?? b.payoutUsd ?? 0))
      if (!(amount > 0)) return NextResponse.json({ error: 'Monto inválido' }, { status: 400 })
      await db.insert(payments).values({ posadaId: b.posadaId, bookingId: b.id, kind: 'liquidacion', method: m, amountUsd: amount, reference, status: 'confirmado', createdBy: adminId, confirmedAt: new Date() })
      await db.update(bookings).set({ payoutStatus: 'pagado', payoutAt: new Date(), payoutUsd: amount, updatedAt: new Date() }).where(eq(bookings.id, b.id))
      after(async () => {
        const [p] = await db.select({ hostId: posadas.hostId }).from(posadas).where(eq(posadas.id, b.posadaId))
        const [host] = p?.hostId ? await db.select({ email: users.email, name: users.name }).from(users).where(eq(users.id, p.hostId)) : []
        if (host) await emailHostPayoutSent({ hostEmail: host.email, hostName: host.name, bookingCode: b.bookingCode, amountUsd: amount, method: methodInfo(m).label, reference })
      })
      return NextResponse.json({ ok: true })
    }
    const amount = round2(Number(body.amountUsd ?? 0))
    if (!(amount > 0)) return NextResponse.json({ error: 'Monto inválido' }, { status: 400 })
    await db.insert(payments).values({ posadaId: b.posadaId, bookingId: b.id, kind: 'reembolso', method: m, amountUsd: amount, reference, status: 'confirmado', createdBy: adminId, confirmedAt: new Date(), note: String(body.note ?? '').slice(0, 300) || null })
    // Si se reembolsa todo, no hay nada que liquidar a la posada; si es parcial, la posada recibe el resto menos la comisión.
    // Lo que retiene la posada, proporcional a lo no devuelto (si hubo descuento, lo asume RESER-VE).
    const paidRows = await db.select({ a: payments.amountUsd }).from(payments).where(and(eq(payments.bookingId, b.id), eq(payments.kind, 'cobro'), eq(payments.status, 'confirmado')))
    const paidTotal = round2(paidRows.reduce((s, r) => s + r.a, 0)) || b.totalPrice
    if (amount > paidTotal + 0.01) return NextResponse.json({ error: `No puedes devolver más de lo que pagó (${paidTotal} USDT)` }, { status: 400 })
    const kept = round2(b.totalPrice * (1 - amount / paidTotal))
    await db.update(bookings).set({
      paymentStatus: 'reembolsado', updatedAt: new Date(),
      payoutStatus: kept > 0 && body.payHost ? 'pendiente' : 'no_aplica', payoutUsd: kept > 0 && body.payHost ? round2(kept * (1 - b.commissionRate)) : null,
    }).where(eq(bookings.id, b.id))
    return NextResponse.json({ ok: true })
  }

  return NextResponse.json({ error: 'Acción inválida' }, { status: 400 })
}
