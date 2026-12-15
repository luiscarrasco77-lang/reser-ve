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
  // Casa completa: una sola unidad que se alquila entera.
  { key: 'casa', label: 'Casa completa', cap: 6, camas: '' },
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

// "Posada entera": una opción especial que reserva todas las habitaciones a un precio fijo por noche.
// No se mezcla con habitaciones sueltas y no entra en la sugerencia automática.
export const ENTERA = 'entera'
export const isEntera = (o: { tipo?: string; key?: string }) => o.tipo === ENTERA || o.key === ENTERA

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

// ─── Precio de la estancia ────────────────────────────────────────────────────
// Modo "habitacion": cada habitación cuesta su precio por noche.
// Modo "persona": el precio de cada habitación es por persona y noche; cada habitación
// reservada cuenta al menos 1 persona y el resto de huéspedes llena primero las más baratas.
export type PrecioModo = 'habitacion' | 'persona'
export type Chosen = { key: string; precio: number; capacity: number; qty: number }

// Reparto de huéspedes: cada habitación reservada cuenta al menos 1 persona y el resto llena
// primero las más baratas.
function fillUnits(chosen: Chosen[], guests: number) {
  const units = chosen.flatMap(c => Array.from({ length: c.qty }, () => ({ precio: c.precio, cap: c.capacity, occ: 1 }))).sort((a, b) => a.precio - b.precio)
  let left = Math.max(0, guests - units.length)
  for (const u of units) { const add = Math.min(left, u.cap - 1); u.occ += add; left -= add }
  return units
}

// Suplemento individual (solo en modo "persona"): habitaciones para 2 o más que ocupa 1 sola persona.
// Así la posada no pierde dinero cuando alguien viaja solo en una habitación doble.
export function soloRooms(chosen: Chosen[], guests: number, modo: PrecioModo): number {
  if (modo !== 'persona' || chosen.some(c => c.key === ENTERA && c.qty > 0)) return 0
  return fillUnits(chosen, guests).filter(u => u.occ === 1 && u.cap >= 2).length
}

export function nightlyPrice(chosen: Chosen[], guests: number, modo: PrecioModo, suplemento = 0): number {
  // La posada entera tiene un precio fijo por noche, sea cual sea el modo.
  const entera = chosen.find(c => c.key === ENTERA && c.qty > 0)
  if (entera) return entera.precio
  if (modo !== 'persona') return chosen.reduce((n, c) => n + c.qty * c.precio, 0)
  const units = fillUnits(chosen, guests)
  const sup = Math.max(0, suplemento) * soloRooms(chosen, guests, modo)
  return units.reduce((n, u) => n + u.occ * u.precio, 0) + sup
}

// Combinación sugerida según el modo (en "persona" se compara el costo de llenar cada habitación).
export function suggest(offers: RoomOffer[], guests: number, modo: PrecioModo) {
  const rooms = offers.filter(o => !isEntera(o))
  const adj = modo === 'persona' ? rooms.map(o => ({ ...o, precio: o.precio * o.capacity })) : rooms
  return bestCombo(adj, guests)
}

// ─── Servicios adicionales ────────────────────────────────────────────────────
export type Extra = { id: string; nombre: string; precio: number; unidad: string; desc?: string }
export const EXTRA_UNIDADES: { key: string; label: string; short: string }[] = [
  { key: 'persona_noche', label: 'por persona y noche', short: '/persona/noche' },
  { key: 'persona', label: 'por persona (una vez)', short: '/persona' },
  { key: 'noche', label: 'por noche', short: '/noche' },
  { key: 'estancia', label: 'por estancia (una vez)', short: '/estancia' },
  { key: 'unidad', label: 'por unidad (el huésped elige cuántas)', short: 'c/u' },
]
export const extraUnidad = (k: string) => EXTRA_UNIDADES.find(u => u.key === k) ?? EXTRA_UNIDADES[3]

// Total de un servicio para la estancia. `qty` solo cuenta en "unidad".
export function extraTotal(e: Pick<Extra, 'precio' | 'unidad'>, guests: number, nights: number, qty = 1): number {
  switch (e.unidad) {
    case 'persona_noche': return e.precio * guests * nights
    case 'persona': return e.precio * guests
    case 'noche': return e.precio * nights
    case 'unidad': return e.precio * Math.max(0, qty)
    default: return e.precio
  }
}
