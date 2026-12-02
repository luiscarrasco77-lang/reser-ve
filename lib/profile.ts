// Datos de perfil que pedimos al crear la cuenta (sin base de datos: se usa también en el navegador).
// Inspirado en lo que piden Booking/Airbnb, pero corto: lo justo para conocer a viajeros y posaderos
// y poder segmentar en el CRM (edad, residencia, cómo viajan, rol en la posada…).

export const VE_ESTADOS = [
  'Amazonas', 'Anzoátegui', 'Apure', 'Aragua', 'Barinas', 'Bolívar', 'Carabobo', 'Cojedes', 'Delta Amacuro',
  'Distrito Capital', 'Falcón', 'Guárico', 'La Guaira', 'Lara', 'Mérida', 'Miranda', 'Monagas', 'Nueva Esparta',
  'Portuguesa', 'Sucre', 'Táchira', 'Trujillo', 'Yaracuy', 'Zulia', 'Dependencias Federales',
]

export const PAISES = [
  'Venezuela', 'Colombia', 'España', 'Estados Unidos', 'Panamá', 'Chile', 'Perú', 'Argentina', 'México', 'Ecuador',
  'República Dominicana', 'Costa Rica', 'Brasil', 'Canadá', 'Italia', 'Portugal', 'Francia', 'Alemania', 'Reino Unido',
  'Otro país',
]

// Prefijos telefónicos (se elige el país y se escribe solo el número, como en las plataformas grandes).
export const PREFIJOS: { pais: string; code: string; flag: string }[] = [
  { pais: 'Venezuela', code: '+58', flag: '🇻🇪' }, { pais: 'Colombia', code: '+57', flag: '🇨🇴' }, { pais: 'España', code: '+34', flag: '🇪🇸' },
  { pais: 'Estados Unidos', code: '+1', flag: '🇺🇸' }, { pais: 'Panamá', code: '+507', flag: '🇵🇦' }, { pais: 'Chile', code: '+56', flag: '🇨🇱' },
  { pais: 'Perú', code: '+51', flag: '🇵🇪' }, { pais: 'Argentina', code: '+54', flag: '🇦🇷' }, { pais: 'México', code: '+52', flag: '🇲🇽' },
  { pais: 'Ecuador', code: '+593', flag: '🇪🇨' }, { pais: 'República Dominicana', code: '+1', flag: '🇩🇴' }, { pais: 'Costa Rica', code: '+506', flag: '🇨🇷' },
  { pais: 'Brasil', code: '+55', flag: '🇧🇷' }, { pais: 'Canadá', code: '+1', flag: '🇨🇦' }, { pais: 'Italia', code: '+39', flag: '🇮🇹' },
  { pais: 'Portugal', code: '+351', flag: '🇵🇹' }, { pais: 'Francia', code: '+33', flag: '🇫🇷' }, { pais: 'Alemania', code: '+49', flag: '🇩🇪' },
  { pais: 'Reino Unido', code: '+44', flag: '🇬🇧' }, { pais: 'Aruba', code: '+297', flag: '🇦🇼' }, { pais: 'Curazao', code: '+599', flag: '🇨🇼' },
  { pais: 'Trinidad y Tobago', code: '+1', flag: '🇹🇹' }, { pais: 'Uruguay', code: '+598', flag: '🇺🇾' }, { pais: 'Paraguay', code: '+595', flag: '🇵🇾' },
  { pais: 'Bolivia', code: '+591', flag: '🇧🇴' }, { pais: 'Países Bajos', code: '+31', flag: '🇳🇱' }, { pais: 'Suiza', code: '+41', flag: '🇨🇭' },
]
export const prefijoDe = (pais?: string | null) => PREFIJOS.find(p => p.pais === pais)?.code ?? '+58'

// "+58 4141234567" → { code: '+58', num: '4141234567' }
export function splitPhone(phone?: string | null): { code: string; num: string } {
  const m = /^(\+\d{1,4})\s*(.*)$/.exec((phone ?? '').trim())
  return m ? { code: m[1], num: m[2].replace(/\D/g, '') } : { code: '', num: (phone ?? '').replace(/\D/g, '') }
}
// Une prefijo y número quitando el 0 inicial nacional (0414… → 414…). null si no parece un teléfono.
export function joinPhone(code: string, num: string): string | null {
  const c = /^\+\d{1,4}$/.test(code) ? code : ''
  const n = num.replace(/\D/g, '').replace(/^0+/, '')
  return c && n.length >= 6 && n.length <= 14 ? `${c} ${n}` : null
}

export const COMO_NOS_CONOCISTE = ['Instagram', 'TikTok', 'Facebook', 'Google', 'Un amigo o familiar', 'Una posada', 'Prensa o radio', 'Otro']

// Viajeros
export const VIAJA_CON = ['Pareja', 'Familia con niños', 'Familia', 'Amigos', 'Solo/a', 'Trabajo']
export const MOTIVO_VIAJE = ['Playa', 'Montaña', 'Naturaleza y aventura', 'Ciudad', 'Escapada de fin de semana', 'Trabajo']

// Posaderos
export const ROL_POSADA = [
  { key: 'dueno', label: 'Soy dueño/a' },
  { key: 'familia', label: 'Familiar del dueño/a' },
  { key: 'gerente', label: 'Encargado/a o gerente' },
  { key: 'empleado', label: 'Trabajo en la posada' },
  { key: 'agencia', label: 'Agencia o administrador de alojamientos' },
  { key: 'otro', label: 'Otro' },
]
export const NUM_ALOJAMIENTOS = ['1', '2 a 3', '4 a 10', 'Más de 10']
export const OTRAS_PLATAFORMAS = ['Booking', 'Airbnb', 'Expedia', 'Instagram', 'WhatsApp', 'Ninguna']

export const GENEROS = ['Mujer', 'Hombre', 'Otro', 'Prefiero no decir']

export type Perfil = {
  genero?: string
  viajaCon?: string[]
  motivos?: string[]
  rolPosada?: string
  numAlojamientos?: string
  plataformas?: string[]
}

export const rolLabel = (k?: string | null) => ROL_POSADA.find(r => r.key === k)?.label ?? ''

// Edad a partir de AAAA-MM-DD (null si no hay fecha válida).
export function edad(birth?: string | null, today = new Date()): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birth ?? '')
  if (!m) return null
  let a = today.getUTCFullYear() - Number(m[1])
  const mm = today.getUTCMonth() + 1, dd = today.getUTCDate()
  if (mm < Number(m[2]) || (mm === Number(m[2]) && dd < Number(m[3]))) a--
  return a >= 0 && a < 120 ? a : null
}

export const RANGOS_EDAD = [
  { key: '18-24', min: 18, max: 24 }, { key: '25-34', min: 25, max: 34 }, { key: '35-44', min: 35, max: 44 },
  { key: '45-54', min: 45, max: 54 }, { key: '55-64', min: 55, max: 64 }, { key: '65+', min: 65, max: 200 },
]
export const rangoEdad = (e: number | null) => e == null ? null : RANGOS_EDAD.find(r => e >= r.min && e <= r.max)?.key ?? null

// Limpia lo que llega del formulario (registro o «Mi cuenta»). Devuelve solo campos válidos.
const pick = (v: unknown, list: readonly string[]) => (typeof v === 'string' && list.includes(v) ? v : undefined)
const pickMany = (v: unknown, list: readonly string[]) => (Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === 'string' && list.includes(x)))] : undefined)

export function cleanProfileInput(b: Record<string, unknown>) {
  const out: {
    birthDate?: string | null; country?: string | null; region?: string | null; phone?: string | null
    howHeard?: string | null; marketingOptIn?: boolean; perfil?: Perfil
  } = {}
  if ('birthDate' in b) {
    const e = edad(String(b.birthDate ?? ''))
    out.birthDate = e != null && e >= 18 ? String(b.birthDate) : null
  }
  if ('country' in b) out.country = pick(b.country, PAISES) ?? null
  if ('region' in b) {
    const r = typeof b.region === 'string' ? b.region.trim().slice(0, 60) : ''
    out.region = (out.country ?? b.country) === 'Venezuela' ? (VE_ESTADOS.includes(r) ? r : null) : (r || null)
  }
  if ('phone' in b) { const p = splitPhone(typeof b.phone === 'string' ? b.phone : ''); out.phone = joinPhone(p.code, p.num) }
  if ('howHeard' in b) out.howHeard = pick(b.howHeard, COMO_NOS_CONOCISTE) ?? null
  if ('marketingOptIn' in b) out.marketingOptIn = b.marketingOptIn === true
  const p: Perfil = {}
  const g = pick(b.genero, GENEROS); if (g) p.genero = g
  const vc = pickMany(b.viajaCon, VIAJA_CON); if (vc?.length) p.viajaCon = vc
  const mo = pickMany(b.motivos, MOTIVO_VIAJE); if (mo?.length) p.motivos = mo
  const rp = pick(b.rolPosada, ROL_POSADA.map(r => r.key)); if (rp) p.rolPosada = rp
  const na = pick(b.numAlojamientos, NUM_ALOJAMIENTOS); if (na) p.numAlojamientos = na
  const pl = pickMany(b.plataformas, OTRAS_PLATAFORMAS); if (pl?.length) p.plataformas = pl
  if (['genero', 'viajaCon', 'motivos', 'rolPosada', 'numAlojamientos', 'plataformas'].some(k => k in b)) out.perfil = p
  return out
}
