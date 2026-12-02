// Cuándo le pagamos a la posada una reserva ya cobrada (sin base de datos; vale en el navegador).
//
// Regla: se le paga en cuanto recibimos el dinero, salvo que la política de la posada todavía
// permita al huésped cancelar con reembolso. En ese caso RESER-VE retiene el dinero hasta que
// vence el último plazo con reembolso (para poder devolverlo si cancela) y paga ese mismo día.
//  · "No reembolsable"                                  → al recibir el pago.
//  · "Cancelación: 100% hasta 14 días; 50% hasta 3 días" → 3 días antes de la llegada.
//  · "… 50% hasta el día de llegada"                    → el día de llegada.
//  · Sin política indicada                              → el día de llegada (por prudencia).
import { cancellationPolicy, parseTiers } from './cancellation'
export { cancellationPolicy }

// Horas antes de la llegada a partir de las cuales ya no hay reembolso (0 = hasta la llegada; null = nunca hubo).
export function refundCutoffHours(policy: string | null): number | null {
  if (!policy) return 0
  const t = parseTiers(policy)
  if (t === 'none') return null
  if (!t || !t.length) return 0
  return t[t.length - 1].days * 24
}

const todayVE = () => new Date(Date.now() - 4 * 3600_000).toISOString().slice(0, 10)

// Fecha (YYYY-MM-DD, hora de Venezuela) desde la que se le puede pagar a la posada.
export function payoutFrom(checkIn: string, politicas: string[] | null | undefined, today = todayVE()): string {
  const cut = refundCutoffHours(cancellationPolicy(politicas))
  if (cut == null) return today
  // Llegada a las 00:00 de Venezuela; el plazo vence `cut` horas antes.
  const d = new Date(Date.parse(checkIn + 'T04:00:00Z') - cut * 3600_000 - 4 * 3600_000).toISOString().slice(0, 10)
  return d < today ? today : d
}
