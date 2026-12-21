// Resumen de los canales de reserva para el panel del admin: por canal, en qué posadas y qué fechas.
export type CanalFecha = { desde: string; hasta: string; noches: number; habitaciones: number; cerrada: boolean }
export type CanalPosada = { id: number; nombre: string; slug: string; publicada: boolean; noches: number; reservas: number; fechas: CanalFecha[] }
export type CanalDetalle = { source: string; noches: number; reservas: number; posadas: CanalPosada[] }

type Posada = { id: number; nombre: string; slug: string; status: string }
type Entrada = { posadaId: number; source: string; desde: string; hasta: string; habitaciones: number; cerrada: boolean }

// Airbnb envía por iCal tanto las reservas («Reserved») como las noches que el anfitrión cerró
// («Airbnb (Not available)»), que pueden ser años enteros. Esas no son reservas.
export const esCierreIcal = (kind: string, note: string | null) => kind === 'ical' && /not available|unavailable|no disponible/i.test(note ?? '')

const noches = (a: string, b: string) => Math.max(0, Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000))

export function resumirCanales(posadas: Posada[], entradas: Entrada[]): CanalDetalle[] {
  const porId = new Map(posadas.map(p => [p.id, p]))
  const canales = new Map<string, Map<number, CanalPosada>>()
  for (const e of entradas) {
    const p = porId.get(e.posadaId)
    if (!p) continue
    const canal = canales.get(e.source) ?? new Map<number, CanalPosada>()
    canales.set(e.source, canal)
    const fila = canal.get(p.id) ?? { id: p.id, nombre: p.nombre, slug: p.slug, publicada: p.status === 'active', noches: 0, reservas: 0, fechas: [] }
    canal.set(p.id, fila)
    const n = noches(e.desde, e.hasta) * e.habitaciones
    fila.fechas.push({ desde: e.desde, hasta: e.hasta, noches: n, habitaciones: e.habitaciones, cerrada: e.cerrada })
    if (!e.cerrada) { fila.noches += n; fila.reservas++ }
  }
  return [...canales].map(([source, m]) => {
    const filas = [...m.values()].sort((a, b) => b.noches - a.noches || a.nombre.localeCompare(b.nombre, 'es'))
    for (const f of filas) f.fechas.sort((a, b) => a.desde.localeCompare(b.desde))
    return { source, noches: filas.reduce((s, f) => s + f.noches, 0), reservas: filas.reduce((s, f) => s + f.reservas, 0), posadas: filas }
  }).sort((a, b) => b.noches - a.noches)
}
