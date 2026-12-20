import { Resend } from 'resend'
import { WELCOME_PCT, promoActive } from './promo'
import { BOOKINGS_OPEN, SITE_URL, hostNet } from './constants'

// Only initialize if API key is present — avoids build-time crash
function getResend() {
  if (!process.env.RESEND_API_KEY) return null
  return new Resend(process.env.RESEND_API_KEY)
}

// Use RESEND_FROM env var to override, or fall back to verified domain address
const FROM = process.env.RESEND_FROM ?? 'RESER-VE <reservas@reser-ve.com>'

type Payload = Parameters<Resend['emails']['send']>[0]

// Correos a buzones de prueba (QA automático) no se envían: no gastan cuota.
const isTestRecipient = (to: unknown) =>
  (Array.isArray(to) ? to : [to]).every(t => /@resend\.dev$|@reserve\.test$/i.test(String(t)))

// Respaldo: Brevo (300 correos/día gratis). Se usa si Resend falla (p. ej. cuota agotada)
// o si no hay RESEND_API_KEY. Requiere BREVO_API_KEY y el dominio verificado en Brevo.
async function sendViaBrevo(p: Payload): Promise<boolean> {
  const key = process.env.BREVO_API_KEY
  if (!key) return false
  const m = String(p.from).match(/^(.*)<(.+)>$/)
  const toList = (Array.isArray(p.to) ? p.to : [p.to]).map(email => ({ email: String(email) }))
  const replyTo = Array.isArray(p.replyTo) ? p.replyTo[0] : p.replyTo
  try {
    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': key, 'Content-Type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        sender: m ? { name: m[1].trim(), email: m[2].trim() } : { email: String(p.from) },
        to: toList,
        subject: p.subject,
        htmlContent: (p as any).html,
        ...(replyTo ? { replyTo: { email: String(replyTo) } } : {}),
      }),
    })
    if (!res.ok) { console.error('[email] Brevo fallo:', p.subject, res.status, await res.text()); return false }
    return true
  } catch (e) {
    console.error('[email] Brevo excepción:', p.subject, e)
    return false
  }
}

// Envía y devuelve true/false. Registra el error en los logs de Vercel en vez de tragarlo.
// Versión en texto plano del HTML (mejora la entrega en Outlook/Hotmail y Gmail).
function htmlToText(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<a [^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, '$2 ($1)')
    .replace(/<(br|\/div|\/p|\/li|\/h\d)[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n\n').trim()
}

async function deliver(resend: Resend | null, payload: Payload): Promise<boolean> {
  if (isTestRecipient(payload.to)) { console.log('[email] prueba, no enviado:', payload.subject); return true }
  const html = (payload as any).html as string | undefined
  payload = {
    ...payload,
    ...(html && !(payload as any).text ? { text: htmlToText(html) } : {}),
    replyTo: payload.replyTo ?? 'hola@reser-ve.com',
  } as Payload
  if (resend) {
    try {
      const { error } = await resend.emails.send(payload)
      if (!error) return true
      console.error('[email] Resend fallo:', payload.subject, error)
    } catch (e) {
      console.error('[email] Resend excepción:', payload.subject, e)
    }
  }
  return sendViaBrevo(payload)
}

// Escapa texto del usuario antes de insertarlo en el HTML de un correo (evita phishing/HTML inyectado).
function esc(v: unknown): string {
  return String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!))
}

// ─── Templates ────────────────────────────────────────────────────────────────

function baseHtml(content: string) {
  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1.0"/>
<style>
  body{margin:0;padding:0;background:#FDFBF7;font-family:'Inter','Helvetica Neue',Arial,sans-serif;color:#1A2B4C;}
  .wrap{max-width:560px;margin:0 auto;padding:2.5rem 1.5rem;}
  .logo{font-size:1.5rem;font-weight:800;letter-spacing:-0.04em;color:#1A2B4C;margin-bottom:2rem;}
  .logo span{color:#E67E22;}
  .card{background:white;border:1px solid rgba(26,43,76,0.08);border-radius:16px;padding:1.75rem 2rem;margin-bottom:1.25rem;}
  .title{font-size:1.4rem;font-weight:800;letter-spacing:-0.03em;margin-bottom:0.5rem;}
  .sub{font-size:0.9rem;color:#7A8699;line-height:1.65;margin-bottom:1.25rem;}
  .code-box{background:rgba(230,126,34,0.06);border:2px dashed rgba(230,126,34,0.3);border-radius:12px;padding:1.1rem 1.5rem;text-align:center;margin:1.25rem 0;}
  .code{font-size:1.6rem;font-weight:800;letter-spacing:0.1em;color:#E67E22;}
  .row{display:flex;justify-content:space-between;font-size:0.85rem;color:#7A8699;margin-bottom:0.35rem;}
  .row strong{color:#1A2B4C;}
  .divider{height:1px;background:rgba(26,43,76,0.08);margin:1rem 0;}
  .total{display:flex;justify-content:space-between;font-size:1rem;font-weight:800;color:#1A2B4C;}
  .btn{display:inline-block;padding:0.85rem 1.75rem;background:#E67E22;color:white;text-decoration:none;border-radius:999px;font-weight:700;font-size:0.9rem;margin-top:1.25rem;}
  .info-box{background:rgba(245,158,11,0.08);border-left:3px solid #E67E22;border-radius:0 8px 8px 0;padding:0.85rem 1rem;font-size:0.85rem;color:#92400e;line-height:1.55;margin-top:1rem;}
  .footer{font-size:0.78rem;color:#7A8699;text-align:center;margin-top:2rem;line-height:1.6;}
</style>
</head>
<body>
<div class="wrap">
  <div class="logo">RESER<span>-VE</span></div>
  ${content}
  <div class="footer">RESER-VE · La plataforma de posadas auténticas de Venezuela<br/>Este es un correo automático, no respondas a este mensaje.</div>
</div>
</body>
</html>`
}

// ─── Email: new booking (to host) ─────────────────────────────────────────────
export async function emailHostNewBooking(opts: {
  hostEmail: string; hostName: string;
  guestName: string;
  posadaNombre: string; bookingCode: string;
  checkIn: string; checkOut: string; nights: number;
  totalPrice: number; guestCount: number;
  notes?: string | null;
}) {
  const resend = getResend()
  if (!resend && !process.env.BREVO_API_KEY) return false

  const html = baseHtml(`
    <div class="card">
      <div class="title">Nueva solicitud de reserva</div>
      <div class="sub">Acéptala o recházala en menos de 24 horas: si no respondes, se cancela sola y las fechas se liberan.</div>
      <div class="code-box"><div class="code">${esc(opts.bookingCode)}</div></div>
      <div class="row"><span>Posada</span><strong>${esc(opts.posadaNombre)}</strong></div>
      <div class="row"><span>Viajero</span><strong>${esc(opts.guestName)}</strong></div>
      <div class="row"><span>Check-in</span><strong>${esc(opts.checkIn)}</strong></div>
      <div class="row"><span>Check-out</span><strong>${esc(opts.checkOut)}</strong></div>
      <div class="row"><span>Noches</span><strong>${opts.nights}</strong></div>
      <div class="row"><span>Huéspedes</span><strong>${opts.guestCount}</strong></div>
      <div class="divider"></div>
      <div class="row"><span>Precio que paga el huésped</span><strong>$${opts.totalPrice}</strong></div>
      <div class="total"><span>Tu ingreso</span><span>$${hostNet(opts.totalPrice)}</span></div>
      ${opts.notes ? `<div class="info-box"><strong>Nota del viajero:</strong> ${esc(opts.notes)}</div>` : ''}
      <div class="info-box"><strong>Próximos pasos:</strong> revisa que tengas la habitación libre esas fechas y acéptala o recházala desde tu panel. Cuando la aceptes, el huésped tiene hasta 12 horas para pagarle a RESER-VE. Te avisamos en cuanto el pago esté verificado; hasta entonces no prepares nada. Tú recibes tu dinero 24 horas después de la llegada.</div>
      <a href="${SITE_URL}/dashboard/solicitudes" class="btn">Responder la solicitud →</a>
    </div>
  `)

  return deliver(resend, {
    from: FROM,
    to: opts.hostEmail,
    subject: `Nueva solicitud: ${opts.bookingCode} · ${opts.posadaNombre}`,
    html,
  })
}

// ─── Email: booking received (to guest) ───────────────────────────────────────
export async function emailGuestBookingReceived(opts: {
  guestEmail: string; guestName: string;
  posadaNombre: string; bookingCode: string;
  checkIn: string; checkOut: string; nights: number;
  totalPrice: number;
}) {
  const resend = getResend()
  if (!resend && !process.env.BREVO_API_KEY) return false

  const html = baseHtml(`
    <div class="card">
      <div class="title">Enviamos tu solicitud</div>
      <div class="sub">Hola ${esc(opts.guestName)}, tu solicitud ya le llegó a la posada y tus fechas están apartadas. Tiene 24 horas para aceptarla. <strong>Todavía no tienes que pagar nada.</strong></div>
      <div class="code-box">
        <div style="font-size:0.72rem;font-weight:700;text-transform:uppercase;letter-spacing:0.12em;color:#7A8699;margin-bottom:0.4rem;">Código de reserva</div>
        <div class="code">${esc(opts.bookingCode)}</div>
      </div>
      <div class="row"><span>Posada</span><strong>${esc(opts.posadaNombre)}</strong></div>
      <div class="row"><span>Check-in</span><strong>${esc(opts.checkIn)}</strong></div>
      <div class="row"><span>Check-out</span><strong>${esc(opts.checkOut)}</strong></div>
      <div class="row"><span>Noches</span><strong>${opts.nights}</strong></div>
      <div class="divider"></div>
      <div class="total"><span>Total</span><span>$${opts.totalPrice}</span></div>
      <div class="info-box"><strong>Qué sigue:</strong> cuando la posada acepte te escribimos, y tendrás hasta 12 horas para pagar a RESER-VE. Ten a mano tu método de pago y revisa tu correo. Nunca le pagues a nadie por fuera de RESER-VE.</div>
      <a href="${SITE_URL}/mis-reservas" class="btn">Ver mi solicitud →</a>
    </div>
  `)

  return deliver(resend, {
    from: FROM,
    to: opts.guestEmail,
    subject: `Solicitud enviada: ${opts.bookingCode} · ${opts.posadaNombre}`,
    html,
  })
}

// ─── Email: booking confirmed (to guest) ──────────────────────────────────────
export async function emailGuestBookingConfirmed(opts: {
  guestEmail: string; guestName: string;
  posadaNombre: string; bookingCode: string;
  checkIn: string; checkOut: string; nights: number;
  totalPrice: number; paymentMethod: string | null;
  hostNotes?: string | null; bookingId?: number; payHours?: number; depositUsd?: number | null;
}) {
  const resend = getResend()
  if (!resend && !process.env.BREVO_API_KEY) return false
  const dep = opts.depositUsd != null && opts.depositUsd < opts.totalPrice ? opts.depositUsd : null

  const payUrl = opts.bookingId ? `${SITE_URL}/reserva/${opts.bookingId}/pagar` : `${SITE_URL}/mis-reservas`
  const instruccion = `Paga tu reserva <strong>a RESER-VE</strong> en las próximas ${opts.payHours ?? 24} horas: Zelle, Pago Móvil, Binance o tarjeta internacional (según disponibilidad), con el monto en dólares o en bolívares a la tasa Binance del día. ${dep != null ? `Ahora solo pagas el <strong>anticipo de $${dep}</strong>; el resto ($${Math.round((opts.totalPrice - dep) * 100) / 100}) lo pagas en la posada al llegar, en dólares o en bolívares. ` : ''}Si cancelas dentro del plazo que fija la posada, te devolvemos tu dinero según su política. Nunca le pagues a nadie por fuera de RESER-VE.`

  const html = baseHtml(`
    <div class="card">
      <div class="title">${opts.payHours ? 'La posada aceptó: paga para asegurarla' : '✓ Reserva confirmada'}</div>
      <div class="sub">Hola ${esc(opts.guestName)}, el posadero aceptó tu reserva. ${opts.payHours ? `Tienes <strong>${opts.payHours} horas</strong> para pagar. Si no, las fechas se liberan.` : '¡Todo listo! Ya está pagada a RESER-VE.'}</div>
      <div class="code-box">
        <div style="font-size:0.72rem;font-weight:700;text-transform:uppercase;letter-spacing:0.12em;color:#7A8699;margin-bottom:0.4rem;">Código de reserva</div>
        <div class="code">${esc(opts.bookingCode)}</div>
      </div>
      <div class="row"><span>Posada</span><strong>${esc(opts.posadaNombre)}</strong></div>
      <div class="row"><span>Check-in</span><strong>${esc(opts.checkIn)}</strong></div>
      <div class="row"><span>Check-out</span><strong>${esc(opts.checkOut)}</strong></div>
      <div class="row"><span>Noches</span><strong>${opts.nights}</strong></div>
      <div class="divider"></div>
      <div class="total"><span>${dep != null ? (opts.payHours ? 'Anticipo a pagar ahora' : 'Anticipo') : (opts.payHours ? 'Total a pagar' : 'Total')}</span><span>$${dep ?? opts.totalPrice}</span></div>${dep != null ? `<div class="row"><span>Total de la estadía</span><strong>$${opts.totalPrice}</strong></div>` : ''}
      ${opts.payHours ? `<div class="info-box"><strong>Cómo pagar:</strong><br/>${instruccion}</div>
      <a class="btn" href="${payUrl}">Pagar mi reserva</a>` : `${dep != null ? `<div class="info-box">El resto ($${Math.round((opts.totalPrice - dep) * 100) / 100}) lo pagas en la posada al llegar.</div>` : ''}<a class="btn" href="${SITE_URL}/mis-reservas">Ver mi reserva</a>`}
      ${opts.hostNotes ? `<div class="info-box" style="margin-top:0.75rem"><strong>Mensaje del posadero:</strong><br/>${esc(opts.hostNotes).replace(/\n/g, '<br/>')}</div>` : ''}
    </div>
  `)

  return deliver(resend, {
    from: FROM,
    to: opts.guestEmail,
    subject: `${opts.payHours ? `Aceptada, paga en ${opts.payHours} h` : 'Reserva confirmada'}: ${opts.bookingCode} · ${opts.posadaNombre}`,
    html,
  })
}

// ─── Email: booking cancelled ─────────────────────────────────────────────────
export async function emailGuestBookingCancelled(opts: {
  guestEmail: string; guestName: string;
  posadaNombre: string; bookingCode: string;
  reason?: string | null;
  wasConfirmed?: boolean;
  refund?: boolean;
}) {
  const resend = getResend()
  if (!resend && !process.env.BREVO_API_KEY) return false

  const html = baseHtml(`
    <div class="card">
      <div class="title">${opts.wasConfirmed ? 'Reserva cancelada' : 'Reserva no confirmada'}</div>
      <div class="sub">Hola ${esc(opts.guestName)}, ${opts.wasConfirmed ? 'el posadero canceló tu reserva en' : 'lamentablemente el posadero no pudo confirmar tu solicitud para'} <strong>${esc(opts.posadaNombre)}</strong>.${opts.refund ? ' <strong>Te devolvemos el 100% de lo que pagaste</strong> por el mismo medio (en bolívares, el mismo monto en Bs). Te avisamos cuando lo enviemos.' : ''}</div>
      <div class="code-box"><div class="code">${esc(opts.bookingCode)}</div></div>
      ${opts.reason ? `<div class="info-box"><strong>Motivo:</strong> ${esc(opts.reason)}</div>` : ''}
      ${opts.wasConfirmed || opts.refund ? '' : '<div style="margin-top:1rem;font-size:0.85rem;color:#7A8699;">No se realizó ningún cobro. Te invitamos a explorar otras posadas disponibles.</div>'}
      <a href="${SITE_URL}/buscar" class="btn">Explorar otras posadas →</a>
    </div>
  `)

  return deliver(resend, {
    from: FROM,
    to: opts.guestEmail,
    subject: `Reserva ${opts.bookingCode} — ${opts.wasConfirmed ? 'Cancelada' : 'No confirmada'}`,
    html,
  })
}

// ─── Email: el viajero canceló una reserva que ya había pagado ─────────────────
export async function emailGuestSelfCancelled(opts: { guestEmail: string; guestName: string; posadaNombre: string; bookingCode: string; pct: number }) {
  const resend = getResend()
  if (!resend && !process.env.BREVO_API_KEY) return false
  const html = baseHtml(`
    <div class="card">
      <div class="title">Cancelaste tu reserva</div>
      <div class="sub">Hola ${esc(opts.guestName)}, cancelamos tu reserva <strong>${esc(opts.bookingCode)}</strong> en ${esc(opts.posadaNombre)}.</div>
      <div class="info-box">${opts.pct > 0 ? `Según la política de la posada, te devolvemos el <strong>${opts.pct}%</strong> de lo que pagaste, por el mismo medio, en un plazo de hasta 10 días hábiles.` : 'Según la política de la posada, a esta fecha ya no corresponde devolución.'}</div>
      <a class="btn" href="${SITE_URL}/mis-reservas">Ver mis reservas</a>
    </div>`)
  return deliver(resend, { from: FROM, to: opts.guestEmail, subject: `Reserva cancelada: ${opts.bookingCode}`, html })
}

// ─── Email: posada recibida y en revisión (al posadero) ─────────────────────
export async function emailHostPosadaReceived(opts: { hostEmail: string; hostName: string; posadaNombre: string }) {
  const resend = getResend()
  if (!resend && !process.env.BREVO_API_KEY) return false
  const html = baseHtml(`
    <div class="card">
      <div class="title">Recibimos tu posada</div>
      <div class="sub">Hola ${esc(opts.hostName)}, <strong>${esc(opts.posadaNombre)}</strong> está en revisión. Nuestro equipo la revisará en 24–72 horas y te avisaremos por correo en cuanto esté publicada. Si falta algo, te diremos exactamente qué ajustar.</div>
      <div class="info-box">RESER-VE está en fase privada: tu posada se verá en la web y estará lista desde el primer día cuando abramos las reservas al público.</div>
      <a href="${SITE_URL}/dashboard" class="btn">Ir a mi panel →</a>
    </div>
  `)
  return deliver(resend, { from: FROM, to: opts.hostEmail, subject: `Recibimos ${opts.posadaNombre} · en revisión`, html })
}

// ─── Email: el viajero canceló (al posadero) ─────────────────────────────────
export async function emailHostGuestCancelled(opts: { hostEmail: string; hostName: string; guestName: string; posadaNombre: string; bookingCode: string; checkIn: string; checkOut: string }) {
  const resend = getResend()
  if (!resend && !process.env.BREVO_API_KEY) return false
  const html = baseHtml(`
    <div class="card">
      <div class="title">Reserva cancelada por el viajero</div>
      <div class="sub">Hola ${esc(opts.hostName)}, ${esc(opts.guestName)} canceló su reserva en <strong>${esc(opts.posadaNombre)}</strong> (${esc(opts.checkIn)} → ${esc(opts.checkOut)}). Esas fechas vuelven a estar disponibles.</div>
      <div class="code-box"><div class="code">${esc(opts.bookingCode)}</div></div>
      <a href="${SITE_URL}/dashboard/reservas" class="btn">Ver mis reservas →</a>
    </div>
  `)
  return deliver(resend, { from: FROM, to: opts.hostEmail, subject: `Cancelada por el viajero: ${opts.bookingCode} · ${opts.posadaNombre}`, html })
}

// ─── Email: posada approved (to host) ─────────────────────────────────────────
export async function emailHostPosadaApproved(opts: {
  hostEmail: string; hostName: string; posadaNombre: string; slug: string;
}) {
  const resend = getResend()
  if (!resend && !process.env.BREVO_API_KEY) return false

  const html = baseHtml(`
    <div class="card">
      <div class="title">✓ Tu posada está publicada</div>
      <div class="sub">Hola ${esc(opts.hostName)}, revisamos y aprobamos <strong>${esc(opts.posadaNombre)}</strong>. Ya está visible para los viajeros.</div>
      <a href="${SITE_URL}/posadas/${opts.slug}" class="btn">Ver mi posada →</a>
    </div>
  `)

  return deliver(resend, {
    from: FROM,
    to: opts.hostEmail,
    subject: `${opts.posadaNombre} ya está publicada en RESER-VE`,
    html,
  })
}

// ─── Email: welcome (to new user) ─────────────────────────────────────────────
export async function emailWelcome(opts: {
  email: string; name: string; role: 'traveler' | 'host' | 'admin';
}) {
  const resend = getResend()
  if (!resend && !process.env.BREVO_API_KEY) return false

  const isHost = opts.role === 'host'
  const html = baseHtml(`
    <div class="card">
      <div class="title">Bienvenido/a a RESER-VE</div>
      <div class="sub">Hola ${esc(opts.name)}, tu cuenta ha sido creada. ${isHost
        ? 'Ya puedes publicar tu posada desde tu panel: fotos, habitaciones, precio y métodos de pago. Nuestro equipo la revisa en 24–72 horas y te avisamos por correo cuando esté publicada.'
        : `Ya puedes explorar las posadas más auténticas de Venezuela y guardar tus favoritas.${BOOKINGS_OPEN ? '' : ' Estamos en fase privada: te avisaremos por correo cuando se abran las reservas.'}`}</div>
      ${!isHost && promoActive() ? `<div class="info-box" style="margin-top:1rem;background:#ECFDF3;border-color:#ABEFC6;color:#067647"><strong>🎁 Regalo de bienvenida: ${WELCOME_PCT}% de descuento en tu primera reserva.</strong><br/>Por sumarte en diciembre, tu primera reserva en RESER-VE tiene un ${WELCOME_PCT}% menos. No necesitas código: se descuenta solo al reservar, y en el buscador ya verás los precios con el descuento.</div>` : ''}
      ${isHost
        ? `<a href="${SITE_URL}/dashboard/posada/nueva" class="btn">Publicar mi posada →</a>`
        : `<a href="${SITE_URL}/buscar" class="btn">Explorar posadas →</a>`
      }
      ${isHost ? `<div class="info-box" style="margin-top:1.25rem"><strong>Condiciones:</strong> publicar es gratis y sin mensualidad; solo pagas un 12% sobre las reservas confirmadas. El precio publicado debe ser el mismo que en tus otros canales. <a href="${SITE_URL}/docs/Guia-Posaderos-RESER-VE.pdf">Descarga la guía para posaderos</a>.</div>` : ''}
      <div class="info-box" style="margin-top:1rem">¿Dudas? Escríbenos a hola@reser-ve.com o usa el asistente de ayuda (botón naranja) en la web.</div>
    </div>
  `)

  return deliver(resend, {
    from: FROM,
    to: opts.email,
    subject: !isHost && promoActive() ? `Bienvenido/a a RESER-VE, ${opts.name}: tu primera reserva con ${WELCOME_PCT}% menos 🎁` : `Bienvenido/a a RESER-VE, ${opts.name}`,
    html,
  })
}

// ─── Email: nueva solicitud de registro de posada (al equipo) ─────────────────
export async function emailPosadaLead(opts: {
  nombrePosada: string; destino: string; tipo: string; descripcion: string;
  habitaciones: string; capacidad: string; precio: string; servicios: string[];
  nombrePosadero: string; emailPosadero: string; telefono?: string; whatsapp?: string;
  metodoCobro: string[];
  to?: string[];
}) {
  const resend = getResend()
  if (!resend && !process.env.BREVO_API_KEY) return false

  const to = opts.to?.length ? opts.to : (process.env.TEAM_EMAIL || 'hola@reser-ve.com')
  const html = baseHtml(`
    <div class="card">
      <div class="title">Nueva solicitud de posada</div>
      <div class="sub">Un posadero quiere unirse a RESER-VE. Contáctalo para verificar y activar el perfil.</div>
      <div class="row"><span>Posada</span><strong>${esc(opts.nombrePosada)}</strong></div>
      <div class="row"><span>Destino</span><strong>${esc(opts.destino)}</strong></div>
      <div class="row"><span>Tipo</span><strong>${esc(opts.tipo)}</strong></div>
      <div class="row"><span>Habitaciones</span><strong>${esc(opts.habitaciones)} · ${esc(opts.capacidad)} personas</strong></div>
      <div class="row"><span>Precio base</span><strong>$${esc(opts.precio)}/noche</strong></div>
      <div class="row"><span>Servicios</span><strong>${esc(opts.servicios.join(', ')) || '—'}</strong></div>
      <div class="divider"></div>
      <div class="row"><span>Posadero/a</span><strong>${esc(opts.nombrePosadero)}</strong></div>
      <div class="row"><span>Email</span><strong>${esc(opts.emailPosadero)}</strong></div>
      <div class="row"><span>Teléfono</span><strong>${esc(opts.telefono || '—')}</strong></div>
      <div class="row"><span>WhatsApp</span><strong>${esc(opts.whatsapp || '—')}</strong></div>
      <div class="row"><span>Métodos de cobro</span><strong>${esc(opts.metodoCobro.join(', ')) || '—'}</strong></div>
      <div class="info-box" style="margin-top:1rem"><strong>Descripción:</strong><br/>${esc(opts.descripcion)}</div>
    </div>
  `)

  return deliver(resend, {
    from: FROM,
    to,
    replyTo: opts.emailPosadero,
    subject: `Nueva posada: ${opts.nombrePosada} (${opts.destino})`,
    html,
  })
}

// ─── Email: posada enviada a revisión (a los admins) ─────────────────────────
export async function emailAdminPosadaPending(opts: {
  to: string[]; nombre: string; destino: string; precio: number;
  hostName: string; hostEmail: string;
}) {
  const resend = getResend()
  if ((!resend && !process.env.BREVO_API_KEY) || opts.to.length === 0) return false
  const html = baseHtml(`
    <div class="card">
      <div class="title">Posada pendiente de revisión</div>
      <div class="sub">Un posadero acaba de enviar su posada. Revísala y apruébala para que aparezca en el buscador.</div>
      <div class="row"><span>Posada</span><strong>${esc(opts.nombre)}</strong></div>
      <div class="row"><span>Destino</span><strong>${esc(opts.destino)}</strong></div>
      <div class="row"><span>Precio</span><strong>$${esc(opts.precio)}/noche</strong></div>
      <div class="row"><span>Posadero/a</span><strong>${esc(opts.hostName)} · ${esc(opts.hostEmail)}</strong></div>
      <a href="${SITE_URL}/admin" class="btn">Revisar en el panel →</a>
    </div>
  `)
  return deliver(resend, {
    from: FROM, to: opts.to, replyTo: opts.hostEmail,
    subject: `Revisar posada: ${opts.nombre} (${opts.destino})`, html,
  })
}

// ─── Email: posada publicada editada (a los admins) ──────────────────────────
const FIELD_LABELS: Record<string, string> = {
  nombre: 'Nombre', descripcion: 'Descripción', precio: 'Precio', imgs: 'Fotos', destino: 'Destino', destinoSlug: 'Destino',
  lat: 'Ubicación', lng: 'Ubicación', habitaciones: 'Habitaciones', capacidad: 'Capacidad', tipo: 'Tipo',
  tags: 'Etiquetas', servicios: 'Servicios', politicas: 'Políticas', metodoPago: 'Métodos de pago',
}
export async function emailAdminPosadaEdited(opts: {
  to: string[]; nombre: string; destino: string; precio: number; slug: string; changed: string[];
  hostName: string; hostEmail: string;
}) {
  const resend = getResend()
  if ((!resend && !process.env.BREVO_API_KEY) || opts.to.length === 0) return false
  const campos = [...new Set(opts.changed.map(k => FIELD_LABELS[k] ?? k))].join(', ')
  const html = baseHtml(`
    <div class="card">
      <div class="title">Posada publicada editada</div>
      <div class="sub">${esc(opts.hostName)} modificó <strong>${esc(opts.nombre)}</strong> (${esc(opts.destino)}). Los cambios ya están visibles: revísalos.</div>
      <div class="row"><span>Cambios</span><strong>${esc(campos)}</strong></div>
      <div class="row"><span>Precio actual</span><strong>$${opts.precio}/noche</strong></div>
      <a href="${SITE_URL}/posadas/${opts.slug}" class="btn">Ver la posada →</a>
    </div>
  `)
  return deliver(resend, { from: FROM, to: opts.to, replyTo: opts.hostEmail || undefined, subject: `Posada editada: ${opts.nombre}`, html })
}

// ─── Email: alerta de moderación (a los admins) ───────────────────────────────
const KIND_LABEL: Record<string, string> = {
  fuera_de_plataforma: 'Intento de reservar o pagar fuera de RESER-VE', precio: 'Oferta de precio distinta al publicado',
  conducta: 'Conducta inapropiada', reporte_precio: 'Reporte de precio más bajo en otro canal',
}
export async function emailAdminModeration(opts: { to: string[]; kind: string; severity: string; reason: string; excerpt: string; who: string; conversationId: number | null }) {
  const resend = getResend()
  if ((!resend && !process.env.BREVO_API_KEY) || opts.to.length === 0) return false
  const html = baseHtml(`
    <div class="card">
      <div class="title">Alerta: ${esc(KIND_LABEL[opts.kind] ?? opts.kind)}</div>
      <div class="sub">Prioridad ${esc(opts.severity)} · ${esc(opts.who)}</div>
      <div class="info-box"><strong>Motivo:</strong> ${esc(opts.reason)}</div>
      ${opts.excerpt ? `<div class="info-box" style="margin-top:.75rem"><strong>Texto:</strong> ${esc(opts.excerpt.slice(0, 600))}</div>` : ''}
      <a href="${SITE_URL}/admin?tab=alertas" class="btn">Revisar en el panel →</a>
    </div>
  `)
  return deliver(resend, { from: FROM, to: opts.to, subject: `Alerta de moderación: ${KIND_LABEL[opts.kind] ?? opts.kind}`, html })
}

// ─── Email: restablecer contraseña ─────────────────────────────────────────────
export async function emailPasswordReset(opts: { email: string; name: string; resetUrl: string }) {
  const resend = getResend()
  if (!resend && !process.env.BREVO_API_KEY) return false

  const html = baseHtml(`
    <div class="card">
      <div class="title">Restablece tu contraseña</div>
      <div class="sub">Hola ${esc(opts.name)}, recibimos una solicitud para restablecer tu contraseña en RESER-VE. Pulsa el botón para crear una nueva. El enlace vence en 1 hora.</div>
      <a href="${opts.resetUrl}" class="btn">Crear nueva contraseña →</a>
      <div class="info-box" style="margin-top:1.25rem">Si no solicitaste esto, ignora este correo — tu contraseña seguirá igual.</div>
    </div>
  `)

  return deliver(resend, {
    from: FROM,
    to: opts.email,
    subject: 'Restablece tu contraseña · RESER-VE',
    html,
  })
}

// ─── Email: new message notification ──────────────────────────────────────────
export async function emailNewMessage(opts: {
  recipientEmail: string; recipientName: string;
  senderName: string; subject: string; body: string; conversationId: number;
}) {
  const resend = getResend()
  if (!resend && !process.env.BREVO_API_KEY) return false

  const first = (opts.recipientName || '').split(' ')[0]
  const preview = opts.body.length > 600 ? opts.body.slice(0, 600) + '…' : opts.body
  const html = baseHtml(`
    <div class="card">
      <div class="title">${first ? `${esc(first)}, tienes` : 'Tienes'} un mensaje nuevo</div>
      <div class="sub"><strong>${esc(opts.senderName)}</strong> te escribió sobre «${esc(opts.subject)}»:</div>
      <div style="background:rgba(26,43,76,0.04);border-left:3px solid #E67E22;border-radius:10px;padding:1rem 1.2rem;margin:1rem 0;font-size:0.92rem;line-height:1.6;color:#1A2B4C;white-space:pre-wrap;">${esc(preview)}</div>
      <a href="${SITE_URL}/mensajes/${opts.conversationId}" class="btn">Leer y responder →</a>
      <div style="margin-top:1rem;font-size:0.78rem;color:#7A8699;">Responde siempre desde RESER-VE: así la conversación queda guardada y protegida. No respondas a este correo.</div>
    </div>
  `)

  return deliver(resend, {
    from: FROM,
    to: opts.recipientEmail,
    subject: `💬 ${opts.senderName} te escribió: ${opts.subject}`.slice(0, 140),
    html,
  })
}

// ─── Email: posada rejected (to host) ─────────────────────────────────────────
export async function emailHostPosadaRejected(opts: {
  hostEmail: string; hostName: string; posadaNombre: string; notes: string;
}) {
  const resend = getResend()
  if (!resend && !process.env.BREVO_API_KEY) return false

  const html = baseHtml(`
    <div class="card">
      <div class="title">Tu posada necesita cambios antes de ser publicada</div>
      <div class="sub">Hola ${esc(opts.hostName)}, revisamos <strong>${esc(opts.posadaNombre)}</strong> y ya casi está. Antes de publicarla, necesita algunos cambios. No te preocupes: con esto queda lista.</div>
      <div class="info-box"><strong>Qué cambiar:</strong><br/>${esc(opts.notes).replace(/\n/g, '<br/>')}</div>
      <div style="margin-top:1rem;font-size:0.88rem;color:#1A2B4C;line-height:1.7;"><strong>Cómo seguir:</strong><br/>1. Entra a <strong>Mi posada</strong>.<br/>2. Toca <strong>Editar</strong> y haz los cambios.<br/>3. Toca <strong>Guardar y enviar a revisión</strong>. La revisamos de nuevo en 24 a 72 horas.</div>
      <div style="margin-top:.8rem;font-size:0.85rem;color:#7A8699;">También te dejamos este mensaje en tu bandeja de Mensajes: si tienes dudas, respóndenos ahí.</div>
      <a href="${SITE_URL}/dashboard/posadas" class="btn">Hacer los cambios →</a>
    </div>
  `)

  return deliver(resend, {
    from: FROM,
    to: opts.hostEmail,
    subject: `Tu posada ${opts.posadaNombre} necesita cambios antes de ser publicada`,
    html,
  })
}

// ─── Opiniones de posaderos (beta) ───────────────────────────────────────────
export async function emailAdminFeedback(opts: { to: string[]; hostName: string; posadaNombre: string; summary: string }) {
  const resend = getResend()
  if ((!resend && !process.env.BREVO_API_KEY) || !opts.to.length) return false
  const html = baseHtml(`
    <div class="card">
      <div class="title">Nueva opinión de un posadero</div>
      <div class="sub"><strong>${esc(opts.hostName)}</strong>${opts.posadaNombre ? ` (${esc(opts.posadaNombre)})` : ''} nos contó cómo le fue al registrar su posada.</div>
      <div class="info-box">${esc(opts.summary).replace(/\n/g, '<br/>')}</div>
      <a href="${SITE_URL}/admin?tab=opiniones" class="btn">Ver todas las opiniones →</a>
    </div>
  `)
  return deliver(resend, { from: FROM, to: opts.to, subject: `Opinión de ${opts.hostName}${opts.posadaNombre ? ` · ${opts.posadaNombre}` : ''}`, html })
}

// Pedimos su opinión a los posaderos que ya enviaron su posada antes de existir la encuesta.
export async function emailHostFeedbackRequest(opts: { hostEmail: string; hostName: string; posadaNombre: string; slug: string }) {
  const resend = getResend()
  if (!resend && !process.env.BREVO_API_KEY) return false
  const html = baseHtml(`
    <div class="card">
      <div class="title">¿Nos ayudas a mejorar? (2 minutos)</div>
      <div class="sub">Hola ${esc(opts.hostName.split(' ')[0])}, gracias por sumar <strong>${esc(opts.posadaNombre)}</strong> a RESER-VE. 🙌</div>
      <div style="font-size:0.9rem;color:#1A2B4C;line-height:1.7;">Todavía estamos en fase beta y queremos que RESER-VE sea la herramienta que de verdad te hace la vida más fácil. Nadie nos puede decir mejor que tú qué fue fácil, qué te costó y qué te gustaría que tuviéramos.<br/><br/>Son 5 preguntas cortas, casi todas de tocar una opción.</div>
      <a href="${SITE_URL}/dashboard/opinion?posada=${encodeURIComponent(opts.slug)}" class="btn">Dar mi opinión →</a>
      <div style="margin-top:.9rem;font-size:0.82rem;color:#7A8699;">Lo leemos todo, una por una. ¡Gracias por confiar en nosotros desde el principio!</div>
    </div>
  `)
  return deliver(resend, { from: FROM, to: opts.hostEmail, subject: '¿Cómo te fue registrando tu posada? Cuéntanos (2 min)', html })
}

// ─── Cobro centralizado ───────────────────────────────────────────────────────
const usd = (n: number) => `$${n.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`

export async function emailAdminPaymentReported(opts: { to: string[]; bookingCode: string; posadaNombre: string; guestName: string; method: string; amountUsd: number; amountBs?: number | null; reference?: string | null }) {
  const resend = getResend()
  if ((!resend && !process.env.BREVO_API_KEY) || !opts.to.length) return false
  const html = baseHtml(`
    <div class="card">
      <div class="title">Pago por verificar</div>
      <div class="sub">${esc(opts.guestName)} reportó un pago de la reserva <strong>${esc(opts.bookingCode)}</strong> (${esc(opts.posadaNombre)}).</div>
      <div class="row"><span>Método</span><strong>${esc(opts.method)}</strong></div>
      <div class="row"><span>Monto</span><strong>${usd(opts.amountUsd)}${opts.amountBs ? ` · Bs ${opts.amountBs.toLocaleString('es-VE')}` : ''}</strong></div>
      <div class="row"><span>Referencia</span><strong>${esc(opts.reference ?? '—')}</strong></div>
      <a class="btn" href="${SITE_URL}/admin/pagos">Verificar el pago</a>
    </div>`)
  return deliver(resend, { from: FROM, to: opts.to, subject: `Pago por verificar: ${opts.bookingCode} · ${usd(opts.amountUsd)}`, html })
}

export async function emailGuestPaymentConfirmed(opts: { guestEmail: string; guestName: string; bookingCode: string; posadaNombre: string; checkIn: string; amountUsd: number; fullyPaid: boolean; awaitingHost?: boolean; hostNotes?: string | null }) {
  const resend = getResend()
  if (!resend && !process.env.BREVO_API_KEY) return false
  const html = baseHtml(`
    <div class="card">
      <div class="title">${opts.fullyPaid && !opts.awaitingHost ? '✓ Pago recibido: tu reserva está asegurada' : 'Recibimos tu pago'}</div>
      <div class="sub">Hola ${esc(opts.guestName)}, verificamos tu pago de <strong>${usd(opts.amountUsd)}</strong> de la reserva <strong>${esc(opts.bookingCode)}</strong> en ${esc(opts.posadaNombre)}.${opts.awaitingHost ? ' Ahora esperamos que la posada acepte tu solicitud (tiene 24 h). Si no la acepta, te devolvemos el 100%.' : opts.fullyPaid ? ` Ya no tienes que pagar nada más por el alojamiento. ¡Te esperan el ${esc(opts.checkIn)}!` : ' Aún queda un saldo pendiente: lo ves en Mis reservas.'}</div>
      ${opts.hostNotes ? `<div class="info-box"><strong>Mensaje del posadero:</strong><br/>${esc(opts.hostNotes).replace(/\n/g, '<br/>')}</div>` : ''}
      <a class="btn" href="${SITE_URL}/mis-reservas">Ver mi reserva</a>
    </div>`)
  return deliver(resend, { from: FROM, to: opts.guestEmail, subject: `${opts.fullyPaid ? 'Reserva pagada' : 'Pago recibido'}: ${opts.bookingCode}`, html })
}

export async function emailGuestPaymentRejected(opts: { guestEmail: string; guestName: string; bookingCode: string; reason: string; bookingId: number }) {
  const resend = getResend()
  if (!resend && !process.env.BREVO_API_KEY) return false
  const html = baseHtml(`
    <div class="card">
      <div class="title">No pudimos verificar tu pago</div>
      <div class="sub">Hola ${esc(opts.guestName)}, revisamos el pago que reportaste para la reserva <strong>${esc(opts.bookingCode)}</strong> y no lo encontramos.</div>
      <div class="info-box"><strong>Motivo:</strong> ${esc(opts.reason)}</div>
      <a class="btn" href="${SITE_URL}/reserva/${opts.bookingId}/pagar">Revisar y volver a reportar</a>
    </div>`)
  return deliver(resend, { from: FROM, to: opts.guestEmail, subject: `Revisa tu pago: ${opts.bookingCode}`, html })
}

export async function emailHostBookingPaid(opts: { hostEmail: string; hostName: string; bookingCode: string; posadaNombre: string; guestName: string; checkIn: string; payoutUsd: number }) {
  const resend = getResend()
  if (!resend && !process.env.BREVO_API_KEY) return false
  const html = baseHtml(`
    <div class="card">
      <div class="title">✓ Reserva pagada</div>
      <div class="sub">Hola ${esc(opts.hostName)}, ${esc(opts.guestName)} pagó completa la reserva <strong>${esc(opts.bookingCode)}</strong> en ${esc(opts.posadaNombre)}. La reserva está asegurada.</div>
      <div class="row"><span>Llegada</span><strong>${esc(opts.checkIn)}</strong></div>
      <div class="row"><span>Recibirás</span><strong>${usd(opts.payoutUsd)}</strong></div>
      <div class="info-box">Te transferimos tu pago 24 horas después de la llegada del huésped, a la cuenta que indicaste en <strong>Panel → Pagos</strong>.</div>
      <a class="btn" href="${SITE_URL}/dashboard/pagos">Ver mis pagos</a>
    </div>`)
  return deliver(resend, { from: FROM, to: opts.hostEmail, subject: `Reserva pagada: ${opts.bookingCode} · ${opts.guestName}`, html })
}

export async function emailHostPayoutSent(opts: { hostEmail: string; hostName: string; bookingCode: string; amountUsd: number; method: string; reference?: string | null }) {
  const resend = getResend()
  if (!resend && !process.env.BREVO_API_KEY) return false
  const html = baseHtml(`
    <div class="card">
      <div class="title">Te enviamos tu pago</div>
      <div class="sub">Hola ${esc(opts.hostName)}, te transferimos <strong>${usd(opts.amountUsd)}</strong> por la reserva <strong>${esc(opts.bookingCode)}</strong>.</div>
      <div class="row"><span>Método</span><strong>${esc(opts.method)}</strong></div>
      <div class="row"><span>Referencia</span><strong>${esc(opts.reference ?? '—')}</strong></div>
      <a class="btn" href="${SITE_URL}/dashboard/pagos">Ver mis pagos</a>
    </div>`)
  return deliver(resend, { from: FROM, to: opts.hostEmail, subject: `Pago enviado: ${usd(opts.amountUsd)} · ${opts.bookingCode}`, html })
}

export async function emailPaymentExpired(opts: { to: string; name: string; bookingCode: string; posadaNombre: string; forHost: boolean }) {
  const resend = getResend()
  if (!resend && !process.env.BREVO_API_KEY) return false
  const html = baseHtml(`
    <div class="card">
      <div class="title">Reserva cancelada por falta de pago</div>
      <div class="sub">Hola ${esc(opts.name)}, la reserva <strong>${esc(opts.bookingCode)}</strong> en ${esc(opts.posadaNombre)} se canceló porque no se recibió el pago a tiempo.${opts.forHost ? ' Las fechas quedaron libres de nuevo en tu calendario.' : ' Si aún quieres viajar, puedes volver a solicitarla.'}</div>
    </div>`)
  return deliver(resend, { from: FROM, to: opts.to, subject: `Reserva cancelada por falta de pago: ${opts.bookingCode}`, html })
}

// ─── Equipo (solo admins): mensaje interno o tarea asignada ───────────────────
export async function emailTeamNotice(opts: { to: string[]; fromName: string; kind: 'mensaje' | 'tarea'; body: string; forAll: boolean }) {
  const resend = getResend()
  if ((!resend && !process.env.BREVO_API_KEY) || opts.to.length === 0) return false
  const title = opts.kind === 'tarea' ? `${esc(opts.fromName)} te asignó una tarea` : `Mensaje interno de ${esc(opts.fromName)}`
  const html = baseHtml(`
    <div class="card">
      <div class="title">${title}</div>
      <div class="sub">${opts.kind === 'mensaje' ? (opts.forAll ? 'Para todo el equipo de admins.' : 'Solo para ti.') : 'En la lista de tareas del equipo.'}</div>
      <div style="background:rgba(26,43,76,0.04);border-left:3px solid #E67E22;border-radius:10px;padding:1rem 1.2rem;margin:1rem 0;font-size:0.92rem;line-height:1.6;color:#1A2B4C;white-space:pre-wrap;">${esc(opts.body)}</div>
      <a href="${SITE_URL}/admin?tab=equipo" class="btn">Abrir Equipo →</a>
    </div>`)
  return deliver(resend, { from: FROM, to: opts.to, subject: opts.kind === 'tarea' ? `Nueva tarea: ${opts.body.slice(0, 80)}` : `[Equipo] ${opts.fromName}: ${opts.body.slice(0, 70)}`, html })
}

// ─── Verificar el correo al crear la cuenta ───────────────────────────────────
export async function emailVerifyAccount(opts: { email: string; name: string; verifyUrl: string }) {
  const resend = getResend()
  if (!resend && !process.env.BREVO_API_KEY) return false
  const html = baseHtml(`
    <div class="card">
      <div class="title">Confirma tu correo</div>
      <div class="sub">Hola ${esc(opts.name)}, gracias por unirte a RESER-VE. Toca el botón para confirmar que este correo es tuyo y empezar a usar tu cuenta. El enlace vence en 48 horas.</div>
      <a href="${opts.verifyUrl}" class="btn">Confirmar mi correo →</a>
      <div class="info-box" style="margin-top:1.25rem">Si no creaste una cuenta en RESER-VE, ignora este correo.</div>
    </div>
  `)
  return deliver(resend, { from: FROM, to: opts.email, subject: 'Confirma tu correo · RESER-VE', html })
}

// ─── Email: confirmación del 5% de bienvenida (a viajeros ya registrados en diciembre) ──
export function promoConfirmHtml(name: string) {
  const first = (name || '').split(' ')[0]
  return baseHtml(`
    <div class="card">
      <div class="title">${first ? `${esc(first)}, tu` : 'Tu'} ${WELCOME_PCT}% de descuento está confirmado</div>
      <div class="sub">Gracias por sumarte a RESER-VE en diciembre. Como regalo de bienvenida, tu <strong>primera reserva tiene un ${WELCOME_PCT}% de descuento</strong>.</div>
      <div class="info-box" style="margin-top:1rem;background:#ECFDF3;border-color:#ABEFC6;color:#067647"><strong>🎁 ${WELCOME_PCT}% menos en tu primera reserva.</strong><br/>No necesitas código: el descuento se aplica solo al reservar, y en el buscador ya verás los precios con el descuento.</div>
      <div class="sub" style="margin-top:1rem">Las reservas todavía no están abiertas, pero muy pronto lo estarán. Cuando abran, podrás usar tu descuento en tu primera reserva.</div>
      <div class="info-box" style="margin-top:1.25rem">¿Dudas? Escríbenos a hola@reser-ve.com o usa el asistente de ayuda (botón naranja) en la web.</div>
    </div>
  `)
}

export async function emailPromoConfirm(opts: { email: string; name: string }) {
  const resend = getResend()
  if (!resend && !process.env.BREVO_API_KEY) return false
  return deliver(resend, {
    from: FROM,
    to: opts.email,
    subject: `Tu ${WELCOME_PCT}% de descuento en tu primera reserva · RESER-VE`,
    html: promoConfirmHtml(opts.name),
  })
}
