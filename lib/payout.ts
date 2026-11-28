// Cuándo le pagamos a la posada una reserva ya cobrada (sin base de datos; vale en el navegador).
//
// Regla: se le paga en cuanto recibimos el dinero, salvo que la política de la posada todavía
// permita al huésped cancelar con reembolso. En ese caso RESER-VE retiene el dinero hasta que
// vence el plazo de cancelación (para poder devolverlo si cancela) y paga ese mismo día.
//  · "No reembolsable"                          → al recibir el pago.
//  · "Cancelación gratis hasta 48 h antes"       → 48 h antes de la llegada.
//  · "… entre 72 y 24 h 50%; con menos de 24 h…" → 24 h antes (último tramo con reembolso).
//  · "… después se cobra el 50%"                 → el día de llegada (hasta entonces se devuelve la mitad).
//  · Sin política indicada                       → el día de llegada (por prudencia).

export function cancellationPolicy(politicas: string[] | null | undefined): string | null {
  return (politicas ?? []).find(p => /^(Cancelación|Reembolso|No reembolsable)/i.test(p)) ?? null
}

// Horas antes de la llegada a partir de las cuales ya no hay reembolso (0 = hasta la llegada; null = nunca hubo).
export function refundCutoffHours(policy: string | null): number | null {
  if (!policy) return 0
  if (/no reembolsable/i.test(policy)) return null
  if (/después se cobra el 50%/i.test(policy)) return 0
  const hours = [...policy.matchAll(/(\d+)\s*(h|días?)/gi)].map(m => Number(m[1]) * (m[2].toLowerCase().startsWith('d') ? 24 : 1))
  return hours.length ? Math.min(...hours) : 0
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
