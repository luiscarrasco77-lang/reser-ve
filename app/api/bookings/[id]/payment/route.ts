import { adminRecipients } from '@/lib/admin-recipients'
import { NextRequest, NextResponse, after } from 'next/server'
import { and, desc, eq, sql } from 'drizzle-orm'
import { Conflict, guarded } from '@/lib/db/guard'
import { auth } from '@/auth'
import { getDb } from '@/lib/db'
import { bookings, payments, posadas, users } from '@/lib/db/schema'
import { parseId, rateLimit, readJson } from '@/lib/http'
import { SEPA_FEE_DEFAULT, currentRate, eurQuote, toBs } from '@/lib/fx'
import { GUEST_METHODS, HOST_WINDOW_HOURS, dueOnline, expireUnpaid, getSetting, hasPaid, method as methodInfo, recalcBooking, refundPct, reserveAccounts, round2 } from '@/lib/payments'
import { emailAdminPaymentReported, emailHostNewBooking } from '@/lib/email'
import { refKey, refSql } from '@/lib/payments'

const MAX_PROOF = 1_500_000 // ~1,1 MB de imagen en base64

async function load(id: string) {
  const session = await auth()
  if (!session?.user) return { error: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) }
  const bookingId = parseId(id)
  if (!bookingId) return { error: NextResponse.json({ error: 'Not found' }, { status: 404 }) }
  const db = getDb()
  const [antes] = await db.select({ posadaId: bookings.posadaId }).from(bookings).where(eq(bookings.id, bookingId))
  if (!antes) return { error: NextResponse.json({ error: 'Not found' }, { status: 404 }) }
  await expireUnpaid(antes.posadaId).catch(() => 0)
  const [b] = await db.select().from(bookings).where(eq(bookings.id, bookingId))
  const [p] = await db.select({ nombre: posadas.nombre, slug: posadas.slug, hostId: posadas.hostId, imgs: posadas.imgs, politicas: posadas.politicas }).from(posadas).where(eq(posadas.id, b.posadaId))
  const userId = parseInt((session.user as any).id)
  const role = (session.user as any).role
  const isGuest = b.guestId === userId
  if (!isGuest && role !== 'admin' && p?.hostId !== userId) return { error: NextResponse.json({ error: 'Not found' }, { status: 404 }) }
  return { b, p, userId, role, isGuest, session }
}

// Datos para pagar una reserva: montos (USD y Bs a la tasa Binance del día), cuentas de RESER-VE y pagos hechos.
export async function GET(_: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const r = await load((await params).id)
  if ('error' in r) return r.error
  const { b, p, isGuest, role } = r
  const rows = await getDb().select({
    id: payments.id, method: payments.method, amountUsd: payments.amountUsd, amountBs: payments.amountBs, rate: payments.rate,
    reference: payments.reference, status: payments.status, note: payments.note, createdAt: payments.createdAt, hasProof: payments.proofMime,
  }).from(payments).where(and(eq(payments.bookingId, b.id), eq(payments.kind, 'cobro'))).orderBy(desc(payments.createdAt))
  const paid = round2(rows.filter(x => x.status === 'confirmado').reduce((s, x) => s + x.amountUsd, 0))
  const due = dueOnline(b)
  const pending = round2(Math.max(0, due - paid))
  const canPay = ['pending', 'confirmed'].includes(b.status) && ['pendiente', 'reportado', 'parcial'].includes(b.paymentStatus) && (isGuest || role === 'admin')
  // Bolívares: tasa Binance del momento. Euros: precio EUR/USDT + recargo por comisiones (las asume el viajero).
  const [rate, eur] = await Promise.all([currentRate(), getSetting<number>('sepa_recargo_pct', SEPA_FEE_DEFAULT).then(f => eurQuote(Number(f) || 0)).catch(() => null)])
  return NextResponse.json({
    booking: {
      id: b.id, code: b.bookingCode, status: b.status, paymentStatus: b.paymentStatus, payDueAt: b.payDueAt,
      checkIn: b.checkIn, checkOut: b.checkOut, nights: b.nights, guests: b.guestCount, total: b.totalPrice,
      deposit: b.depositUsd ?? null, discount: b.discountUsd ?? 0, due, balanceAtPosada: b.depositUsd != null ? round2(b.totalPrice - b.depositUsd) : 0, balanceStatus: b.balanceStatus,
      hostDueAt: b.hostDueAt, cancelledBy: b.cancelledBy,
      refundPct: b.status === 'cancelled' && hasPaid(b.paymentStatus) ? refundPct(b, p?.politicas as string[] | undefined, b.cancelledAt ?? b.updatedAt).pct : null,
      posada: p?.nombre ?? '', posadaSlug: p?.slug ?? '', img: ((p?.imgs as string[]) ?? [])[0] ?? '',
    },
    paid, pending,
    rate: rate ? { usd: rate.usd, fechaValor: rate.fechaValor, at: rate.at ?? null } : null,
    eur,
    accounts: canPay ? await reserveAccounts() : [],
    payments: rows.map(x => ({ ...x, hasProof: !!x.hasProof })),
    canPay,
  })
}

// El huésped reporta un pago: { method, amountUsd, reference, proof (data URL) }
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const limited = rateLimit(req, 'pay-report', 12, 60 * 60_000)
  if (limited) return limited
  const r = await load((await params).id)
  if ('error' in r) return r.error
  const { b, p, isGuest, role, userId, session } = r
  if (!isGuest && role !== 'admin') return NextResponse.json({ error: 'Solo el huésped puede reportar el pago' }, { status: 403 })
  if (!['pending', 'confirmed'].includes(b.status) || !['pendiente', 'reportado', 'parcial'].includes(b.paymentStatus)) {
    if (b.status === 'pending') return NextResponse.json({ error: 'La posada todavía no acepta tu solicitud. Podrás pagar cuando la acepte.' }, { status: 400 })
    if (b.status === 'cancelled') return NextResponse.json({ error: 'El plazo para pagar venció y la reserva se canceló. Si ya enviaste el dinero, escríbenos a hola@reser-ve.com con la referencia.' }, { status: 400 })
    return NextResponse.json({ error: 'Esta reserva no tiene pagos pendientes' }, { status: 400 })
  }
  const body = await readJson(req)
  const m = String(body.method ?? '')
  const accounts = await reserveAccounts()
  if (!GUEST_METHODS.includes(m as any) || !accounts.some(a => a.metodo === m)) return NextResponse.json({ error: 'Elige un método de pago disponible' }, { status: 400 })
  const reference = String(body.reference ?? '').trim().slice(0, 80)
  if (reference.length < 3) return NextResponse.json({ error: 'Escribe el número de referencia o el ID de la operación' }, { status: 400 })

  const db = getDb()
  const prev = await db.select({ amountUsd: payments.amountUsd, status: payments.status }).from(payments).where(and(eq(payments.bookingId, b.id), eq(payments.kind, 'cobro')))
  const committed = prev.filter(x => x.status !== 'rechazado').reduce((s, x) => s + x.amountUsd, 0)
  const remaining = round2(dueOnline(b) - committed)
  const amountUsd = round2(Number(body.amountUsd ?? remaining))
  if (!(amountUsd > 0) || amountUsd > remaining + 0.01) return NextResponse.json({ error: `El monto debe ser mayor que 0 y como máximo $${remaining}` }, { status: 400 })

  let proofMime: string | null = null, proofData: string | null = null
  if (typeof body.proof === 'string' && body.proof) {
    const mm = body.proof.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/)
    if (!mm) return NextResponse.json({ error: 'El comprobante debe ser una imagen JPG, PNG o WebP' }, { status: 400 })
    if (mm[2].length > MAX_PROOF) return NextResponse.json({ error: 'El comprobante es demasiado grande' }, { status: 400 })
    proofMime = mm[1]; proofData = mm[2]
  }

  const info = methodInfo(m)
  const rate = info.bs ? await currentRate() : null
  if (info.bs && !rate) return NextResponse.json({ error: 'No pudimos obtener la tasa del día. Intenta en unos minutos.' }, { status: 503 })

  // El mismo comprobante no puede sumar dos veces (doble envío o referencia repetida en esta reserva).
  const repetida = sql`exists (select 1 from payments where booking_id = ${b.id} and kind = 'cobro' and status <> 'rechazado' and ${refSql(sql`reference`)} = ${refKey(reference)})`
  let row: { id: number }
  try {
    const [rows] = await guarded<{ id: number }[]>(`dinero-${b.id}`, repetida, [db.insert(payments).values({
    posadaId: b.posadaId, bookingId: b.id, kind: 'cobro', method: m, amountUsd,
    amountBs: rate ? toBs(amountUsd, rate.usd) : null, rate: rate?.usd ?? null,
    reference, proofMime, proofData, status: 'reportado', createdBy: userId,
    }).returning({ id: payments.id })])
    row = rows[0]
  } catch (e) {
    if (e instanceof Conflict) return NextResponse.json({ error: 'Ya reportaste un pago con esa referencia. Lo estamos verificando.' }, { status: 409 })
    throw e
  }
  await recalcBooking(b.id)
  // Solicitudes antiguas (pago antes de aceptar): con el primer pago empieza el plazo del posadero.
  const firstReport = b.status === 'pending' && !b.hostDueAt
  if (firstReport) await db.update(bookings).set({ hostDueAt: new Date(Date.now() + HOST_WINDOW_HOURS * 3600_000) }).where(eq(bookings.id, b.id))

  after(async () => {
    if (firstReport && p?.hostId) {
      const [host] = await db.select({ email: users.email, name: users.name }).from(users).where(eq(users.id, p.hostId))
      const [g] = await db.select({ email: users.email, name: users.name }).from(users).where(eq(users.id, b.guestId))
      if (host) await emailHostNewBooking({ hostEmail: host.email, hostName: host.name, guestName: g?.name ?? 'Huésped', posadaNombre: p.nombre ?? '', bookingCode: b.bookingCode, checkIn: b.checkIn, checkOut: b.checkOut, nights: b.nights, totalPrice: b.totalPrice, guestCount: b.guestCount, notes: b.notes })
    }
    const admins = (await adminRecipients()).map(a => a.email)
    await emailAdminPaymentReported({
      to: admins, bookingCode: b.bookingCode, posadaNombre: p?.nombre ?? '', guestName: session.user?.name ?? 'Huésped',
      method: info.label, amountUsd, amountBs: rate ? toBs(amountUsd, rate.usd) : null, reference,
    })
  })
  return NextResponse.json({ ok: true, id: row.id }, { status: 201 })
}
