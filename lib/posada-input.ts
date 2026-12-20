import { cancelPolicyError, missingInList } from './policies'
import { DESTINOS } from './destinos-form'
import { ordenarNombre } from './nombre-posada'
// Validación y lista blanca de campos de una posada (alta y edición por el posadero).
// Nunca incluye status, hostId, rating, reviews ni slug.

const PAYOUT_METHODS = ['zelle', 'binance', 'pago_movil'] // Zelle y Binance en dólares; Pago Móvil en bolívares a la tasa del día
const arr = (v: unknown) => Array.isArray(v) ? v.map(String).slice(0, 100) : []

// Teléfonos, correos, enlaces o redes: la comunicación con huéspedes va por el chat de la app.
// Un teléfono = una secuencia con 10+ dígitos (ignora fechas, montos o RIF, que tienen menos).
const EMAIL_RE = /[\w.+-]+@[\w-]+\.[a-z]{2,}/i
const URL_RE = /(https?:\/\/|www\.|wa\.me|\b[\w-]+\.(com|net|org|ve|info|co|me|link)\b)/i
const SOCIAL_RE = /\b(whats ?app|wasap|telegram|instagram|facebook|tiktok|arroba)\b|(^|\s)@[a-z0-9_.]{3,}/i
export function hasContactInfo(text: string): boolean {
  return contactMatch(text) !== null
}

// El trozo de texto que parece un dato de contacto (para decirle al posadero qué quitar).
export function contactMatch(text: string): string | null {
  for (const re of [EMAIL_RE, URL_RE, SOCIAL_RE]) {
    const m = text.match(re)
    if (m) return m[0].trim()
  }
  for (const m of text.match(/[+\d][\d\s().-]{7,}\d/g) ?? []) {
    if (m.replace(/\D/g, '').length >= 10) return m.trim()
  }
  return null
}

const CONTACT_TAIL = 'Quítalo: toda la comunicación con huéspedes va por el chat de RESER-VE.'

type Result = { ok: true; data: Record<string, unknown> } | { ok: false; error: string }

// partial = edición: solo valida los campos presentes.
export function parsePosadaInput(body: any, partial = false): Result {
  if (!body || typeof body !== 'object') return { ok: false, error: 'Datos inválidos' }
  const d: Record<string, unknown> = {}
  const has = (k: string) => body[k] !== undefined

  if (!partial || has('nombre')) {
    const v = ordenarNombre(String(body.nombre ?? ''))
    if (!v) return { ok: false, error: 'El nombre es obligatorio' }
    d.nombre = v.slice(0, 120)
  }
  if (!partial || has('descripcion')) {
    const v = String(body.descripcion ?? '').trim()
    if (!v) return { ok: false, error: 'La descripción es obligatoria' }
    d.descripcion = v.slice(0, 5000)
  }
  if (!partial || has('destino') || has('destinoSlug')) {
    if (!body.destino || !body.destinoSlug) return { ok: false, error: 'Elige un destino' }
    d.destino = String(body.destino).slice(0, 80)
    d.destinoSlug = String(body.destinoSlug).slice(0, 80)
  }
  if (!partial || has('precio')) {
    const v = Number(body.precio)
    if (!Number.isInteger(v) || v < 1 || v > 10000) return { ok: false, error: 'El precio por noche debe ser un número entre 1 y 10.000 USD' }
    d.precio = v
  }
  // Dirección exacta y cómo llegar: obligatoria al registrar.
  if (!partial || has('direccion')) {
    const v = String(body.direccion ?? '').trim()
    if (v.length < 10) return { ok: false, error: 'Escribe la dirección exacta de tu posada y cómo llegar (calle, sector, referencias).' }
    const cm = contactMatch(v)
    if (cm) return { ok: false, error: `La dirección incluye «${cm}», que parece un teléfono, correo o enlace. Quítalo: si el huésped necesita algo, te escribe por el chat de RESER-VE.` }
    d.direccion = v.slice(0, 1500)
  }
  // Coordenadas opcionales: si no se ponen, se usan las del destino (o el centro de Venezuela).
  if (!partial || has('lat') || has('lng')) {
    const num = (x: unknown) => x === null || x === undefined || x === '' ? NaN : Number(x)
    const lat = num(body.lat), lng = num(body.lng)
    if (lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) { d.lat = lat; d.lng = lng }
    else {
      const dest = DESTINOS.find(x => x.slug === body.destinoSlug)
      if (dest) { d.lat = dest.lat; d.lng = dest.lng }
      else if (!partial) { d.lat = 8.0; d.lng = -66.0 }
    }
  }
  for (const k of ['habitaciones', 'capacidad'] as const) {
    if (!partial || has(k)) {
      const v = Number(body[k] ?? (k === 'capacidad' ? 2 : 1))
      if (!Number.isInteger(v) || v < 1 || v > 500) return { ok: false, error: k === 'capacidad' ? 'La capacidad debe estar entre 1 y 500 personas' : 'Las habitaciones deben estar entre 1 y 500' }
      d[k] = v
    }
  }
  if (!partial || has('tipo')) d.tipo = String(body.tipo || 'Posada').slice(0, 60)
  // Posada (habitaciones) o casa completa (una sola unidad, se alquila entera).
  if (!partial || has('alojamiento')) {
    d.alojamiento = body.alojamiento === 'casa' ? 'casa' : 'posada'
    if (d.alojamiento === 'casa') d.habitaciones = 1
  }
  for (const k of ['dormitorios', 'banos'] as const) {
    if (has(k)) {
      const raw = body[k]
      const v = raw === null || raw === '' ? null : Number(raw)
      if (v !== null && (!Number.isInteger(v) || v < 0 || v > 50)) return { ok: false, error: k === 'banos' ? 'Revisa el número de baños' : 'Revisa el número de dormitorios' }
      d[k] = v
    }
  }
  // Mensaje privado al huésped al confirmar (puede llevar datos de pago: no se valida como texto público).
  if (has('mensajeConfirmacion')) {
    d.mensajeConfirmacion = String(body.mensajeConfirmacion ?? '').trim().slice(0, 2000) || null
    if (d.mensajeConfirmacion && hasContactInfo(String(d.mensajeConfirmacion))) {
      return { ok: false, error: 'El mensaje de confirmación no puede llevar teléfonos, cuentas, correos ni enlaces: el huésped le paga la reserva a RESER-VE.' }
    }
  }
  // Dónde recibe el posadero sus pagos (privado; solo lo ven el dueño y los admins).
  if (has('datosPago')) {
    const list = Array.isArray(body.datosPago) ? body.datosPago : []
    d.datosPago = list.slice(0, 6)
      .filter((x: any) => x && typeof x.metodo === 'string' && PAYOUT_METHODS.includes(x.metodo))
      .map((x: any) => ({ metodo: x.metodo, datos: Object.fromEntries(Object.entries(x.datos ?? {}).slice(0, 8).map(([k, v]) => [String(k).slice(0, 30), String(v ?? '').trim().slice(0, 120)])) }))
  }
  // Cómo paga el huésped: todo a RESER-VE, o anticipo (30% o 50%) y el resto en la posada.
  if (has('pagoModalidad')) d.pagoModalidad = 'completo' // anticipo desactivado por ahora
  if (has('anticipoPct')) d.anticipoPct = [30, 50].includes(Number(body.anticipoPct)) ? Number(body.anticipoPct) : 50
  // Alquiler de la posada entera (opcional): precio por noche de toda la posada; vacío = no se ofrece.
  if (has('enteraPrecio')) {
    const raw = body.enteraPrecio
    if (raw === null || raw === '' || raw === undefined || Number(raw) === 0) d.enteraPrecio = null
    else {
      const v = Number(raw)
      if (!Number.isInteger(v) || v < 1 || v > 50000) return { ok: false, error: 'El precio de la posada entera debe ser un número entre 1 y 50.000 USD' }
      d.enteraPrecio = v
    }
  }
  for (const k of ['tags', 'servicios', 'politicas', 'imgs', 'metodoPago'] as const) {
    if (!partial || has(k)) d[k] = arr(body[k])
  }
  if (Array.isArray(d.politicas)) {
    const faltan = missingInList(d.politicas as string[])
    if (faltan.length) return { ok: false, error: `Elige ${faltan.join(', ')} en las políticas de la posada (son obligatorias).` }
    const ce = cancelPolicyError(d.politicas as string[])
    if (ce) return { ok: false, error: ce }
  }
  const campos: [string, unknown][] = [['El nombre', d.nombre], ['La descripción', d.descripcion], ...((d.politicas as string[]) ?? []).map((p): [string, unknown] => ['Una de las políticas', p])]
  for (const [campo, texto] of campos) {
    const cm = texto ? contactMatch(String(texto)) : null
    if (cm) return { ok: false, error: `${campo} incluye «${cm}», que parece un teléfono, correo, enlace o red social. ${CONTACT_TAIL}` }
  }
  if (Array.isArray(d.imgs) && (d.imgs as string[]).some(u => !/^(https:\/\/|\/images\/)/.test(u))) {
    return { ok: false, error: 'Las fotos deben subirse desde el formulario' }
  }
  return { ok: true, data: d }
}
