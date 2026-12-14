'use client'

import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'

const noop = () => () => {}
import { useLang, useT } from '@/components/LangProvider'
import { isoDeCodigo, isoDePais, opcionesPrefijo } from '@/lib/phone-codes'
import { COMO_NOS_CONOCISTE, GENEROS, MOTIVO_VIAJE, NUM_ALOJAMIENTOS, OTRAS_PLATAFORMAS, PAISES, ROL_POSADA, VE_ESTADOS, VIAJA_CON, joinPhone, prefijoDe, splitPhone } from '@/lib/profile'

export type ProfileForm = {
  birthDate: string; country: string; region: string; phone: string; howHeard: string; marketingOptIn: boolean
  genero: string; viajaCon: string[]; motivos: string[]; rolPosada: string; numAlojamientos: string; plataformas: string[]
}
export const EMPTY_PROFILE: ProfileForm = {
  birthDate: '', country: 'Venezuela', region: '', phone: '+58', howHeard: '', marketingOptIn: true,
  genero: '', viajaCon: [], motivos: [], rolPosada: '', numAlojamientos: '', plataformas: [],
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

// Fecha de nacimiento con tres menús (día, mes, año), como Booking: llegar al año es un toque.
function BirthDate({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const t = useT()
  const [d, setD] = useState(''), [m, setM] = useState(''), [y, setY] = useState('')
  useEffect(() => {
    const x = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
    if (x) { setY(x[1]); setM(String(Number(x[2]))); setD(String(Number(x[3]))) }
  }, [value])
  const upd = (nd: string, nm: string, ny: string) => {
    setD(nd); setM(nm); setY(ny)
    if (nd && nm && ny) {
      const max = new Date(Number(ny), Number(nm), 0).getDate()
      const day = Math.min(Number(nd), max)
      onChange(`${ny}-${String(nm).padStart(2, '0')}-${String(day).padStart(2, '0')}`)
    } else onChange('')
  }
  const now = new Date().getFullYear()
  const years = Array.from({ length: 83 }, (_, i) => String(now - 18 - i))
  return (
    <div className="pf-bd" id="pf-bd" role="group" aria-label={t('Fecha de nacimiento')}>
      <select aria-label={t('Día')} value={d} onChange={e => upd(e.target.value, m, y)} required>
        <option value="">{t('Día')}</option>{Array.from({ length: 31 }, (_, i) => <option key={i} value={String(i + 1)}>{i + 1}</option>)}
      </select>
      <select aria-label={t('Mes')} value={m} onChange={e => upd(d, e.target.value, y)} required>
        <option value="">{t('Mes')}</option>{MESES.map((x, i) => <option key={x} value={String(i + 1)}>{t(x.charAt(0).toUpperCase() + x.slice(1))}</option>)}
      </select>
      <select aria-label={t('Año')} value={y} onChange={e => upd(d, m, e.target.value)} required>
        <option value="">{t('Año')}</option>{years.map(x => <option key={x} value={x}>{x}</option>)}
      </select>
    </div>
  )
}

// Teléfono: país (con su prefijo) + número, como en las plataformas grandes. Todos los países.
export function PhoneField({ value, country, onChange, host = false, id = 'pf-tel', required = true }: { value: string; country?: string; onChange: (v: string) => void; host?: boolean; id?: string; required?: boolean }) {
  const t = useT()
  const { lang } = useLang()
  const sp = splitPhone(value)
  const code = sp.code || (host ? '+58' : prefijoDe(country))
  const num = sp.num
  const ok = !num || !!joinPhone(code, num)
  // Los nombres de país salen de Intl, que cambia un poco entre el servidor y el navegador:
  // la lista completa se pinta solo en el navegador (antes, solo la opción elegida).
  const isClient = useSyncExternalStore(noop, () => true, () => false)
  const all = useMemo(() => opcionesPrefijo(lang), [lang])
  // País elegido en el menú; si el prefijo cambia por otro lado, se deduce del prefijo.
  const [picked, setPicked] = useState('')
  const iso = picked && all.some(o => o.iso === picked && o.code === code) ? picked : isoDeCodigo(code, isoDePais(country))
  const opts = isClient ? all : all.filter(o => o.iso === iso)
  return (
    <>
      <div className="pf-tel">
        <select aria-label={t('Prefijo del país')} value={iso} onChange={e => { const o = all.find(x => x.iso === e.target.value); if (!o) return; setPicked(o.iso); onChange(`${o.code} ${num}`.trim()) }}>
          {opts.map(o => <option key={o.iso} value={o.iso}>{o.label}</option>)}
        </select>
        <input id={id} type="tel" inputMode="tel" autoComplete="tel-national" value={num} maxLength={16} required={required}
          onChange={e => onChange(`${code} ${e.target.value.replace(/[^\d]/g, '')}`)} placeholder={code === '+58' ? '414 1234567' : t('Tu número')} aria-describedby={`${id}-h`} />
      </div>
      <div id={`${id}-h`} className="pf-help" style={{ color: ok ? undefined : '#B42318' }}>{!ok ? t('Revisa el número: debe tener entre 6 y 14 dígitos.') : host ? t('Elige el país de tu número. Si tienes, mejor uno de Venezuela. Sin el 0 inicial.') : t('Para avisarte de tus reservas por WhatsApp. Sin el 0 inicial.')}</div>
    </>
  )
}

// Campos de perfil del registro y de «Mi cuenta». Cortos, con opciones para tocar.
export default function ProfileFields({ value: v, onChange, role }: { value: ProfileForm; onChange: (v: ProfileForm) => void; role: 'traveler' | 'host' }) {
  const t = useT()
  const set = (p: Partial<ProfileForm>) => onChange({ ...v, ...p })
  const toggle = (k: 'viajaCon' | 'motivos' | 'plataformas', x: string) => {
    const cur = v[k]
    let next = cur.includes(x) ? cur.filter(y => y !== x) : [...cur, x]
    if (k === 'plataformas') next = x === 'Ninguna' ? (cur.includes('Ninguna') ? [] : ['Ninguna']) : next.filter(y => y !== 'Ninguna')
    set({ [k]: next } as Partial<ProfileForm>)
  }
  const Chips = ({ list, sel, onPick, labels }: { list: string[]; sel: (x: string) => boolean; onPick: (x: string) => void; labels?: Record<string, string> }) => (
    <div className="pf-chips">{list.map(x => <button key={x} type="button" className={`pf-chip${sel(x) ? ' on' : ''}`} aria-pressed={sel(x)} onClick={() => onPick(x)}>{t(labels?.[x] ?? x)}</button>)}</div>
  )
  return (
    <div className="pf">
      <style>{`
        .pf .field{margin-bottom:1rem}
        .pf .field label{display:block;font-size:.75rem;font-weight:700;color:#5E6A7D;margin-bottom:.4rem}
        .pf .field input:not([type=checkbox]){width:100%;box-sizing:border-box;margin:0;padding:.82rem 1rem;border:1.5px solid rgba(26,43,76,.08);border-radius:12px;font-size:.9rem;font-family:inherit;color:#1A2B4C;background:white;outline:none}
        .pf .field input:focus{border-color:#E67E22}
        .pf .pf-check input{width:auto;margin:.15rem 0 0;padding:0}
                .pf-sec{font-size:.75rem;font-weight:800;color:#B85A0D;margin:1.2rem 0 .7rem;letter-spacing:.02em}
        .pf-row{display:grid;grid-template-columns:1fr 1fr;gap:.7rem}
        @media(max-width:460px){.pf-row{grid-template-columns:1fr}}
        .pf .field select{width:100%;padding:.82rem 1rem;border:1.5px solid rgba(26,43,76,.08);border-radius:12px;font-size:.9rem;font-family:inherit;color:#1A2B4C;background:white;outline:none}
        .pf .field select:focus{border-color:#E67E22}
        .pf .di.pf-date{display:flex;align-items:center;width:100%;padding:.82rem 1rem;border:1.5px solid rgba(26,43,76,.08);border-radius:12px;font-size:.9rem;background:white;color:#1A2B4C}
        .pf-bd{display:grid;grid-template-columns:.8fr 1.4fr 1fr;gap:.4rem}
        .pf .pf-bd select{padding:.82rem .6rem}
        .pf-tel{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,1.4fr);gap:.4rem}
        .pf-help{font-size:.74rem;color:#5E6A7D;margin-top:.35rem}
        .pf-chips{display:flex;flex-wrap:wrap;gap:.4rem}
        .pf .pf-chip{border:1.5px solid rgba(26,43,76,.12);background:white;color:#1A2B4C;font:inherit;font-size:.8rem;font-weight:600;padding:.45rem .75rem;border-radius:99px !important;cursor:pointer}
        .pf .pf-chip.on{border-color:#E67E22;background:rgba(230,126,34,.08);color:#B85A0D}
        .pf-q{display:block;font-size:.75rem;font-weight:700;color:#5E6A7D;margin-bottom:.45rem}
        .pf-opt{font-weight:500;color:#6B7689}
        .pf-check{display:flex;gap:.55rem;align-items:flex-start;font-size:.8rem;color:#4A5568;margin-top:1rem;cursor:pointer}
        .pf-check input{margin-top:.15rem;accent-color:#E67E22}
      `}</style>
      <div className="pf-sec">{t('SOBRE TI')}</div>
      <div className="pf-row">
        <div className="field">
          <label>{t('Fecha de nacimiento')}</label>
          <BirthDate value={v.birthDate} onChange={x => set({ birthDate: x })} />
        </div>
        <div className="field">
          <label htmlFor="pf-gen">{t('Género')} <span className="pf-opt">({t('opcional')})</span></label>
          <select id="pf-gen" value={v.genero} onChange={e => set({ genero: e.target.value })}>
            <option value="">—</option>{GENEROS.map(g => <option key={g} value={g}>{t(g)}</option>)}
          </select>
        </div>
      </div>
      <div className="pf-row">
        <div className="field">
          <label htmlFor="pf-pais">{t('País donde vives')}</label>
          {/* Con una opción vacía visible: si el autocompletado deja un valor raro, se ve «Elige tu país» y no un
              «Venezuela» falso que no se puede volver a elegir. Valores fuera de la lista se ignoran. */}
          <select id="pf-pais" value={PAISES.includes(v.country) ? v.country : ''} onChange={e => { const c = e.target.value; if (!PAISES.includes(c)) return; set({ country: c, region: '', ...(splitPhone(v.phone).num || role === 'host' ? {} : { phone: prefijoDe(c) }) }) }} required>
            <option value="" disabled>{t('Elige tu país')}</option>
            {PAISES.map(p => <option key={p} value={p}>{t(p)}</option>)}
          </select>
        </div>
        <div className="field">
          {v.country === 'Venezuela' ? (
            <>
              <label htmlFor="pf-est">{t('Estado')}</label>
              <select id="pf-est" value={v.region} onChange={e => set({ region: e.target.value })} required>
                <option value="">{t('Elige tu estado')}</option>{VE_ESTADOS.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </>
          ) : (
            <>
              <label htmlFor="pf-reg">{t('Estado o región')} <span className="pf-opt">({t('opcional')})</span></label>
              <input id="pf-reg" value={v.region} maxLength={60} onChange={e => set({ region: e.target.value })} placeholder={t('Ej: Madrid, Florida…')} />
            </>
          )}
        </div>
      </div>
      <div className="field">
        <label htmlFor="pf-tel">{t('Teléfono o WhatsApp')}</label>
        <PhoneField value={v.phone} country={v.country} host={role === 'host'} onChange={x => set({ phone: x })} />
      </div>

      {role === 'host' ? (
        <>
          <div className="pf-sec">{t('SOBRE TU ALOJAMIENTO')}</div>
          <div className="field"><span className="pf-q">{t('¿Cuál es tu rol?')}</span>
            <Chips list={ROL_POSADA.map(r => r.key)} labels={Object.fromEntries(ROL_POSADA.map(r => [r.key, r.label]))} sel={x => v.rolPosada === x} onPick={x => set({ rolPosada: x })} />
          </div>
          <div className="field"><span className="pf-q">{t('¿Cuántos alojamientos manejas?')} <span className="pf-opt">({t('opcional')})</span></span>
            <Chips list={NUM_ALOJAMIENTOS} sel={x => v.numAlojamientos === x} onPick={x => set({ numAlojamientos: v.numAlojamientos === x ? '' : x })} />
          </div>
          <div className="field"><span className="pf-q">{t('¿Dónde recibes reservas hoy?')} <span className="pf-opt">({t('opcional')})</span></span>
            <Chips list={OTRAS_PLATAFORMAS} sel={x => v.plataformas.includes(x)} onPick={x => toggle('plataformas', x)} />
          </div>
        </>
      ) : (
        <>
          <div className="pf-sec">{t('CÓMO TE GUSTA VIAJAR')} <span className="pf-opt">({t('opcional')})</span></div>
          <div className="field"><span className="pf-q">{t('¿Con quién sueles viajar?')}</span>
            <Chips list={VIAJA_CON} sel={x => v.viajaCon.includes(x)} onPick={x => toggle('viajaCon', x)} />
          </div>
          <div className="field"><span className="pf-q">{t('¿Qué tipo de viaje te gusta?')}</span>
            <Chips list={MOTIVO_VIAJE} sel={x => v.motivos.includes(x)} onPick={x => toggle('motivos', x)} />
          </div>
        </>
      )}

      <div className="field">
        <label htmlFor="pf-how">{t('¿Cómo nos conociste?')} <span className="pf-opt">({t('opcional')})</span></label>
        <select id="pf-how" value={v.howHeard} onChange={e => set({ howHeard: e.target.value })}>
          <option value="">—</option>{COMO_NOS_CONOCISTE.map(c => <option key={c} value={c}>{t(c)}</option>)}
        </select>
      </div>
      <label className="pf-check"><input type="checkbox" checked={v.marketingOptIn} onChange={e => set({ marketingOptIn: e.target.checked })} />{t('Quiero recibir ofertas, novedades y nuevas posadas por correo.')}</label>
    </div>
  )
}

// Valida lo mínimo antes de enviar. Devuelve el texto del error o null.
// Campo al que llevar al usuario según el error (para no dejarlo buscando).
export function profileErrorField(err: string): string | null {
  if (err.includes('país')) return 'pf-pais'
  if (err.includes('estado de residencia')) return 'pf-est'
  if (err.includes('teléfono')) return 'pf-tel'
  if (err.includes('fecha de nacimiento')) return 'pf-bd'
  return null
}

export function profileError(v: ProfileForm, role: 'traveler' | 'host'): string | null {
  if (!v.birthDate) return 'Indica tu fecha de nacimiento (debes ser mayor de edad)'
  { const p = splitPhone(v.phone); if (!joinPhone(p.code, p.num)) return 'Escribe tu teléfono o WhatsApp' }
  if (!v.country || !PAISES.includes(v.country)) return 'Indica tu país de residencia'
  if (v.country === 'Venezuela' && !v.region) return 'Indica tu estado de residencia'
  if (role === 'host' && !v.rolPosada) return 'Cuéntanos cuál es tu rol en la posada'
  return null
}
