import { sendAdminMessage } from './admin-message'
import { getVeraUserId } from './vera'
import { WELCOME_PCT, promoActive, registeredInPromo } from './promo'
import { BOOKINGS_OPEN } from './constants'

export const welcomeBody = (name: string) => `¡Hola ${name.split(' ')[0]}, bienvenido/a a RESER-VE! 🌴

Gracias por sumarte en diciembre. Como regalo de bienvenida, tu primera reserva tiene un ${WELCOME_PCT}% de descuento. 🎁

• No necesitas código: se descuenta solo del total cuando reservas.
• En el buscador ya verás los precios con el descuento aplicado.
• El descuento es para tu primera reserva en RESER-VE.${BOOKINGS_OPEN ? '' : '\n• Las reservas abren muy pronto: te avisaremos por correo. Mientras tanto, guarda tus posadas favoritas con el ♡.'}

Si tienes cualquier duda, escríbenos por aquí mismo. ¡Buen viaje!
Equipo RESER-VE`

// Mensaje de bienvenida en la bandeja de Mensajes del viajero que se registra durante la promoción.
// Sin correo: el correo de bienvenida ya lleva el mismo aviso.
export async function sendWelcomePromoMessage(user: { id: number; name: string; role: string; createdAt: Date }, opts: { email?: boolean } = {}) {
  if (user.role !== 'traveler' || !promoActive() || !registeredInPromo(user.createdAt)) return null
  return sendAdminMessage({
    adminId: await getVeraUserId(), userId: user.id,
    subject: `Tu regalo de bienvenida: ${WELCOME_PCT}% en tu primera reserva`, body: welcomeBody(user.name), email: opts.email ?? false,
  })
}
