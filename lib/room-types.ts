// Tipos de habitación (sin base de datos: se usa también en el navegador).
// Cada habitación de la posada tiene un tipo, una capacidad y un precio por noche. Al huésped
// se le muestran agrupadas por tipo, con cuántas quedan libres, como en Booking.

export const ROOM_TIPOS: { key: string; label: string; cap: number; camas: string }[] = [
  { key: 'individual', label: 'Individual', cap: 1, camas: '1 cama individual' },
  { key: 'matrimonial', label: 'Matrimonial', cap: 2, camas: '1 cama matrimonial' },
  { key: 'doble', label: 'Doble', cap: 2, camas: '2 camas individuales' },
  { key: 'triple', label: 'Triple', cap: 3, camas: '3 camas, o 1 matrimonial + 1 individual' },
  { key: 'cuadruple', label: 'Cuádruple', cap: 4, camas: '2 matrimoniales, o 1 matrimonial + 2 individuales' },
  { key: 'familiar', label: 'Familiar', cap: 5, camas: 'Varias camas para la familia' },
  { key: 'suite', label: 'Suite', cap: 2, camas: 'Cama matrimonial grande y espacio extra' },
  { key: 'cabana', label: 'Cabaña', cap: 4, camas: 'Cabaña independiente' },
  { key: 'estandar', label: 'Habitación', cap: 2, camas: '' },
]
export const roomTipo = (k?: string | null) => ROOM_TIPOS.find(t => t.key === (k || 'estandar')) ?? ROOM_TIPOS[ROOM_TIPOS.length - 1]

export type RoomOffer = {
  key: string        // tipo|capacidad|precio
  tipo: string
  label: string
  camas: string
  capacity: number   // personas por habitación
  precio: number     // USD por noche
  total: number      // habitaciones de este tipo
  libres: number     // libres en las fechas pedidas
}

export const offerKey = (tipo: string, capacity: number, precio: number) => `${tipo}|${capacity}|${precio}`

// Combinación más barata que aloja a `guests` personas (a igual precio, la de menos habitaciones).
// Devuelve { key: cantidad } o null si no cabe nadie.
export function bestCombo(offers: Pick<RoomOffer, 'key' | 'capacity' | 'precio' | 'libres'>[], guests: number, maxRooms?: number): Record<string, number> | null {
  const G = Math.max(1, guests)
  type S = { cost: number; rooms: number; pick: Record<string, number> } | null
  let dp: S[] = Array.from({ length: G + 1 }, (_, c) => c === 0 ? { cost: 0, rooms: 0, pick: {} } : null)
  const better = (a: S, b: S) => !b || (a && (a.cost < b.cost || (a.cost === b.cost && a.rooms < b.rooms)))
  for (const o of offers) {
    for (let k = 0; k < o.libres; k++) {
      // Una unidad más de este tipo (knapsack acotado, unidad por unidad).
      const next = dp.slice()
      for (let c = 0; c <= G; c++) {
        const cur = dp[c]
        if (!cur || (maxRooms && cur.rooms >= maxRooms)) continue
        const to = Math.min(G, c + o.capacity)
        const cand: S = { cost: cur.cost + o.precio, rooms: cur.rooms + 1, pick: { ...cur.pick, [o.key]: (cur.pick[o.key] ?? 0) + 1 } }
        if (better(cand, next[to])) next[to] = cand
      }
      dp = next
    }
  }
  return dp[G]?.pick ?? null
}
