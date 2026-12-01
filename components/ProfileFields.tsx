'use client'

import DateInput from '@/components/DateInput'
import { useT } from '@/components/LangProvider'
import { COMO_NOS_CONOCISTE, GENEROS, MOTIVO_VIAJE, NUM_ALOJAMIENTOS, OTRAS_PLATAFORMAS, PAISES, ROL_POSADA, VE_ESTADOS, VIAJA_CON } from '@/lib/profile'

export type ProfileForm = {
  birthDate: string; country: string; region: string; phone: string; howHeard: string; marketingOptIn: boolean
  genero: string; viajaCon: string[]; motivos: string[]; rolPosada: string; numAlojamientos: string; plataformas: string[]
}
export const EMPTY_PROFILE: ProfileForm = {
  birthDate: '', country: 'Venezuela', region: '', phone: '', howHeard: '', marketingOptIn: true,
  genero: '', viajaCon: [], motivos: [], rolPosada: '', numAlojamientos: '', plataformas: [],
}

// Hace 18 años (fecha máxima de nacimiento).
const maxBirth = () => { const d = new Date(); d.setFullYear(d.getFullYear() - 18); return d.toISOString().slice(0, 10) }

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
        .pf .field label{display:block;font-size:.75rem;font-weight:700;color:#7A8699;margin-bottom:.4rem}
        .pf .field input:not([type=checkbox]){width:100%;box-sizing:border-box;margin:0;padding:.82rem 1rem;border:1.5px solid rgba(26,43,76,.08);border-radius:12px;font-size:.9rem;font-family:inherit;color:#1A2B4C;background:white;outline:none}
        .pf .field input:focus{border-color:#E67E22}
        .pf .pf-check input{width:auto;margin:.15rem 0 0;padding:0}
                .pf-sec{font-size:.75rem;font-weight:800;color:#C96510;margin:1.2rem 0 .7rem;letter-spacing:.02em}
        .pf-row{display:grid;grid-template-columns:1fr 1fr;gap:.7rem}
        @media(max-width:460px){.pf-row{grid-template-columns:1fr}}
        .pf .field select{width:100%;padding:.82rem 1rem;border:1.5px solid rgba(26,43,76,.08);border-radius:12px;font-size:.9rem;font-family:inherit;color:#1A2B4C;background:white;outline:none}
        .pf .field select:focus{border-color:#E67E22}
        .pf .di.pf-date{display:flex;align-items:center;width:100%;padding:.82rem 1rem;border:1.5px solid rgba(26,43,76,.08);border-radius:12px;font-size:.9rem;background:white;color:#1A2B4C}
        .pf-chips{display:flex;flex-wrap:wrap;gap:.4rem}
        .pf .pf-chip{border:1.5px solid rgba(26,43,76,.12);background:white;color:#1A2B4C;font:inherit;font-size:.8rem;font-weight:600;padding:.45rem .75rem;border-radius:99px !important;cursor:pointer}
        .pf .pf-chip.on{border-color:#E67E22;background:rgba(230,126,34,.08);color:#B85A0D}
        .pf-q{display:block;font-size:.75rem;font-weight:700;color:#7A8699;margin-bottom:.45rem}
        .pf-opt{font-weight:500;color:#A0A9B8}
        .pf-check{display:flex;gap:.55rem;align-items:flex-start;font-size:.8rem;color:#4A5568;margin-top:1rem;cursor:pointer}
        .pf-check input{margin-top:.15rem;accent-color:#E67E22}
      `}</style>
      <div className="pf-sec">{t('SOBRE TI')}</div>
      <div className="pf-row">
        <div className="field">
          <label>{t('Fecha de nacimiento')}</label>
          <DateInput className="pf-date" value={v.birthDate} max={maxBirth()} onChange={x => set({ birthDate: x })} aria-label={t('Fecha de nacimiento')} required />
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
          <select id="pf-pais" value={v.country} onChange={e => set({ country: e.target.value, region: '' })} required>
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
        <label htmlFor="pf-tel">{t('Teléfono o WhatsApp')} <span className="pf-opt">({t('opcional')})</span></label>
        <input id="pf-tel" type="tel" autoComplete="tel" value={v.phone} maxLength={25} onChange={e => set({ phone: e.target.value })} placeholder="+58 414 1234567" />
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
export function profileError(v: ProfileForm, role: 'traveler' | 'host'): string | null {
  if (!v.birthDate) return 'Indica tu fecha de nacimiento (debes ser mayor de edad)'
  if (!v.country) return 'Indica tu país de residencia'
  if (v.country === 'Venezuela' && !v.region) return 'Indica tu estado de residencia'
  if (role === 'host' && !v.rolPosada) return 'Cuéntanos cuál es tu rol en la posada'
  return null
}
