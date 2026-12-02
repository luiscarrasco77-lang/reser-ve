// Promoción de bienvenida: quien se registre como viajero desde el 2 de diciembre de 2026 hasta
// el 31 de diciembre de 2026 (hora de Venezuela) tiene un 5% de descuento en su primera reserva.
// El descuento lo asume RESER-VE: el viajero paga menos y la posada recibe lo mismo de siempre.
// Sin base de datos: se usa también en el navegador.

export const WELCOME_PCT = 5
export const PROMO_FROM = Date.parse('2026-12-02T00:00:00-04:00')
export const PROMO_UNTIL = Date.parse('2027-01-01T00:00:00-04:00') // exclusivo: hasta el 31/12 a las 23:59
export const promoActive = (now = Date.now()) => now < PROMO_UNTIL
export const registeredInPromo = (createdAt: Date | string | number) => {
  const t = +new Date(createdAt)
  return t >= PROMO_FROM && t < PROMO_UNTIL
}
export const welcomeDiscount = (total: number) => Math.round(total * WELCOME_PCT) / 100
