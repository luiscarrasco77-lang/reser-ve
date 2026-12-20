// Cuándo le pagamos a la posada una reserva ya cobrada (sin base de datos; vale en el navegador).
//
// Regla (como en Airbnb): 24 h después de la llegada. Hasta entonces RESER-VE guarda el dinero, para
// poder devolverlo si el viajero cancela a tiempo o si al llegar la posada no es lo prometido.

// Fecha (YYYY-MM-DD, hora de Venezuela) desde la que se le puede pagar a la posada.
export function payoutFrom(checkIn: string): string {
  return new Date(Date.parse(checkIn + 'T00:00:00Z') + 86_400_000).toISOString().slice(0, 10)
}
