// Prefijos telefónicos de todos los países (código ISO → prefijo). El nombre del país sale de
// Intl.DisplayNames en el idioma de la página, así no hay que traducir 200 nombres a mano.
const RAW = `AF93 AL355 DZ213 AS1 AD376 AO244 AI1 AG1 AR54 AM374 AW297 AU61 AT43 AZ994 BS1 BH973 BD880 BB1 BY375 BE32 BZ501 BJ229 BM1 BT975 BO591 BA387 BW267 BR55 VG1 BN673 BG359 BF226 BI257 KH855 CM237 CA1 CV238 KY1 CF236 TD235 CL56 CN86 CO57 KM269 CG242 CD243 CK682 CR506 CI225 HR385 CU53 CW599 CY357 CZ420 DK45 DJ253 DM1 DO1 EC593 EG20 SV503 GQ240 ER291 EE372 SZ268 ET251 FO298 FJ679 FI358 FR33 GF594 PF689 GA241 GM220 GE995 DE49 GH233 GI350 GR30 GL299 GD1 GP590 GU1 GT502 GN224 GW245 GY592 HT509 HN504 HK852 HU36 IS354 IN91 ID62 IR98 IQ964 IE353 IL972 IT39 JM1 JP81 JO962 KZ7 KE254 KI686 XK383 KW965 KG996 LA856 LV371 LB961 LS266 LR231 LY218 LI423 LT370 LU352 MO853 MG261 MW265 MY60 MV960 ML223 MT356 MH692 MQ596 MR222 MU230 YT262 MX52 FM691 MD373 MC377 MN976 ME382 MS1 MA212 MZ258 MM95 NA264 NR674 NP977 NL31 NC687 NZ64 NI505 NE227 NG234 KP850 MK389 NO47 OM968 PK92 PW680 PS970 PA507 PG675 PY595 PE51 PH63 PL48 PT351 PR1 QA974 RE262 RO40 RU7 RW250 KN1 LC1 VC1 WS685 SM378 ST239 SA966 SN221 RS381 SC248 SL232 SG65 SX1 SK421 SI386 SB677 SO252 ZA27 KR82 SS211 ES34 LK94 SD249 SR597 SE46 CH41 SY963 TW886 TJ992 TZ255 TH66 TL670 TG228 TO676 TT1 TN216 TR90 TM993 TC1 TV688 UG256 UA380 AE971 GB44 US1 UY598 VI1 UZ998 VU678 VA39 VE58 VN84 YE967 ZM260 ZW263 BQ599`

export type Prefijo = { iso: string; code: string }
export const PREFIJOS_MUNDO: Prefijo[] = RAW.split(/\s+/).map(x => ({ iso: x.slice(0, 2), code: '+' + x.slice(2) }))

// Los más usados por la comunidad de RESER-VE, arriba de la lista.
export const PREFIJOS_FRECUENTES = ['VE', 'CO', 'ES', 'US', 'PA', 'CL', 'PE', 'AR', 'MX', 'EC', 'DO', 'IT', 'PT']

const flag = (iso: string) => String.fromCodePoint(...[...iso].map(c => 0x1f1a5 + c.charCodeAt(0)))

export function paisNombre(iso: string, lang: string): string {
  try { return new Intl.DisplayNames([lang === 'en' ? 'en' : 'es'], { type: 'region' }).of(iso) ?? iso } catch { return iso }
}

// Opciones del menú: frecuentes primero y luego todos los países por orden alfabético.
export function opcionesPrefijo(lang: string): { iso: string; code: string; label: string; frecuente: boolean }[] {
  const all = PREFIJOS_MUNDO.map(p => ({ ...p, label: `${flag(p.iso)} ${p.code} · ${paisNombre(p.iso, lang)}`, frecuente: PREFIJOS_FRECUENTES.includes(p.iso), nombre: paisNombre(p.iso, lang) }))
  const top = PREFIJOS_FRECUENTES.map(i => all.find(p => p.iso === i)!).filter(Boolean)
  const rest = all.filter(p => !p.frecuente).sort((a, b) => a.nombre.localeCompare(b.nombre, lang === 'en' ? 'en' : 'es'))
  return [...top, ...rest].map(p => ({ iso: p.iso, code: p.code, label: p.label, frecuente: p.frecuente }))
}

// Prefijos compartidos por varios países: cuál mostrar si no sabemos el país.
const POR_DEFECTO: Record<string, string> = { '+1': 'US', '+7': 'RU', '+39': 'IT', '+599': 'CW', '+262': 'RE', '+47': 'NO', '+44': 'GB' }
export const isoDeCodigo = (code: string, preferido?: string) =>
  (preferido && PREFIJOS_MUNDO.find(p => p.iso === preferido && p.code === code)?.iso) || POR_DEFECTO[code] || PREFIJOS_MUNDO.find(p => p.code === code)?.iso || ''

// País de residencia (como se guarda en el perfil, en español) → código ISO.
const PAIS_ISO: Record<string, string> = {
  Venezuela: 'VE', Colombia: 'CO', España: 'ES', 'Estados Unidos': 'US', Panamá: 'PA', Chile: 'CL', Perú: 'PE', Argentina: 'AR',
  México: 'MX', Ecuador: 'EC', 'República Dominicana': 'DO', 'Costa Rica': 'CR', Brasil: 'BR', Canadá: 'CA', Italia: 'IT',
  Portugal: 'PT', Francia: 'FR', Alemania: 'DE', 'Reino Unido': 'GB', Aruba: 'AW', Curazao: 'CW', 'Trinidad y Tobago': 'TT',
  Uruguay: 'UY', Paraguay: 'PY', Bolivia: 'BO', 'Países Bajos': 'NL', Suiza: 'CH',
}
export const isoDePais = (pais?: string | null) => (pais && PAIS_ISO[pais]) || undefined
