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
  porOcupacion?: PorOcupacion | null // precio si la ocupan menos personas (solo cobro por habitación)
}

// ─── Precio según cuántas personas ocupan la habitación ───────────────────────
// Ej.: una cuádruple a $100 que con 2 personas cuesta $60 y con 3, $80 → { "2": 60, "3": 80 }.
// La clave es el máximo de personas de ese precio: "2" vale para 1 o 2 personas. Llena = precio base.
export type PorOcupacion = Record<string, number>

// Limpia lo que manda el posadero: solo claves 1..capacidad-1 con precio entre 1 y el precio base.
export function parsePorOcupacion(v: unknown, capacity: number, precio: number): PorOcupacion | null {
  if (!v || typeof v !== 'object' || capacity < 2) return null
  const out: PorOcupacion = {}
  for (const [k, raw] of Object.entries(v as Record<string, unknown>)) {
    const n = parseInt(k), x = Math.round(Number(raw))
    if (n >= 1 && n < capacity && x >= 1 && x < precio) out[String(n)] = x
  }
  return Object.keys(out).length ? out : null
}

// Precio por noche de una habitación ocupada por `n` personas.
export function precioOcupada(precio: number, capacity: number, map: PorOcupacion | null | undefined, n: number): number {
  if (!map || n >= capacity) return precio
  const ks = Object.keys(map).map(Number).filter(k => k >= n).sort((a, b) => a - b)
  return ks.length ? map[String(ks[0])] : precio
}

// Para mostrar: [{ hasta, desdeN, precio }] de menos a más personas, terminando en la capacidad.
export function tramosOcupacion(precio: number, capacity: number, map: PorOcupacion | null | undefined) {
  const ks = Object.keys(map ?? {}).map(Number).filter(k => k >= 1 && k < capacity).sort((a, b) => a - b)
  if (!ks.length) return []
  const out: { desde: number; hasta: number; precio: number }[] = []
  let from = 1
  for (const k of ks) { out.push({ desde: from, hasta: k, precio: map![String(k)] }); from = k + 1 }
  out.push({ desde: from, hasta: capacity, precio })
  return out
}
export const tramoLabel = (x: { desde: number; hasta: number }) => x.desde === x.hasta ? `${x.hasta} ${x.hasta === 1 ? 'persona' : 'personas'}` : `${x.desde}–${x.hasta} personas`
// Precio más bajo posible de una habitación (para el "desde").
export const precioMinimo = (o: { precio: number; porOcupacion?: PorOcupacion | null }) => Math.min(o.precio, ...Object.values(o.porOcupacion ?? {}))

const ocupKey = (m?: PorOcupacion | null) => m ? Object.keys(m).map(Number).sort((a, b) => a - b).map(k => `${k}:${m[String(k)]}`).join(',') : ''
export const offerKey = (tipo: string, capacity: number, precio: number, porOcupacion?: PorOcupacion | null) => {
  const o = ocupKey(porOcupacion)
  return `${tipo}|${capacity}|${precio}${o ? `|${o}` : ''}`
}

// "Posada entera": una opción especial que reserva todas las habitaciones a un precio fijo por noche.
// No se mezcla con habitaciones sueltas y no entra en la sugerencia automática.
export const ENTERA = 'entera'
export const isEntera = (o: { tipo?: string; key?: string }) => o.tipo === ENTERA || o.key === ENTERA

// Combinación más barata que aloja a `guests` personas (a igual precio, la de menos habitaciones).
// Devuelve { key: cantidad } o null si no cabe nadie.
export function bestCombo(offers: (Pick<RoomOffer, 'key' | 'capacity' | 'precio' | 'libres'> & { porOcupacion?: PorOcupacion | null })[], guests: number, maxRooms?: number): Record<string, number> | null {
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
        // Con precio por ocupación, la habitación puede ir con menos personas y costar menos.
        for (let n = o.porOcupacion ? 1 : o.capacity; n <= o.capacity; n++) {
          const to = Math.min(G, c + n)
          const cand: S = { cost: cur.cost + precioOcupada(o.precio, o.capacity, o.porOcupacion, n), rooms: cur.rooms + 1, pick: { ...cur.pick, [o.key]: (cur.pick[o.key] ?? 0) + 1 } }
          if (better(cand, next[to])) next[to] = cand
        }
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
export type Chosen = { key: string; precio: number; capacity: number; qty: number; porOcupacion?: PorOcupacion | null }

// ¿El precio depende de cuántas personas van? (cobro por habitación con precios por ocupación)
export const usaOcupacion = (chosen: Chosen[], modo: PrecioModo) => modo === 'habitacion' && chosen.some(c => c.qty > 0 && c.key !== ENTERA && c.porOcupacion && Object.keys(c.porOcupacion).length)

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

// `guests`: personas que ocupan plaza. `pago` (opcional): personas que pagan, con los niños con
// descuento contados en fracción (ver pesoPago en ofertas). Solo cambia el precio por persona.
export function nightlyPrice(chosen: Chosen[], guests: number, modo: PrecioModo, suplemento = 0, pago?: number): number {
  // La posada entera tiene un precio fijo por noche, sea cual sea el modo.
  const entera = chosen.find(c => c.key === ENTERA && c.qty > 0)
  if (entera) return entera.precio
  if (modo !== 'persona') {
    if (!usaOcupacion(chosen, modo)) return chosen.reduce((n, c) => n + c.qty * c.precio, 0)
    return repartoOcupacion(chosen, guests).cost
  }
  const units = fillUnits(chosen, guests)
  const sup = Math.max(0, suplemento) * soloRooms(chosen, guests, modo)
  const occ = units.reduce((n, u) => n + u.occ, 0)
  const alojamiento = units.reduce((n, u) => n + u.occ * u.precio, 0)
  // Niños gratis o con descuento: pagan su parte proporcional del precio por persona.
  const factor = pago != null && occ > 0 ? Math.min(1, Math.max(0, pago) / occ) : 1
  return Math.round((alojamiento * factor + sup) * 100) / 100
}

// Reparto más barato de los huéspedes entre las habitaciones elegidas (cada una con al menos 1
// persona), cuando el precio depende de cuántas la ocupan. Programación dinámica: pocas habitaciones.
export function repartoOcupacion(chosen: Chosen[], guests: number) {
  const units = chosen.flatMap(c => Array.from({ length: c.qty }, () => c))
  const G = Math.max(guests, units.length)
  let dp: (number | null)[] = Array.from({ length: G + 1 }, (_, g) => g === 0 ? 0 : null)
  for (const u of units) {
    const next: (number | null)[] = Array(G + 1).fill(null)
    for (let g = 0; g <= G; g++) {
      if (dp[g] == null) continue
      for (let n = 1; n <= u.capacity && g + n <= G; n++) {
        const c = dp[g]! + precioOcupada(u.precio, u.capacity, u.porOcupacion, n)
        if (next[g + n] == null || c < next[g + n]!) next[g + n] = c
      }
    }
    dp = next
  }
  // Si sobran plazas (más huéspedes que capacidad), cada habitación va llena.
  const full = units.reduce((n, u) => n + u.precio, 0)
  return { cost: dp[G] ?? full }
}

// Combinación sugerida según el modo (en "persona" se compara el costo de llenar cada habitación).
export function suggest(offers: RoomOffer[], guests: number, modo: PrecioModo) {
  const rooms = offers.filter(o => !isEntera(o))
  const adj = modo === 'persona' ? rooms.map(o => ({ ...o, precio: o.precio * o.capacity, porOcupacion: null })) : rooms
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
