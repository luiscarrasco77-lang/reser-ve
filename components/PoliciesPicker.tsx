'use client'

import { POLICY_EXTRAS, POLICY_FIELDS, REQUIRED_POLICIES, type PolicyState } from '@/lib/policies'
import { DAY_OPTIONS, MAX_TIERS, NO_REEMBOLSABLE, PCT_OPTIONS, buildTiers, dayLabel, parseTiers, tiersError, type Tier } from '@/lib/cancellation'

// Políticas de la posada con menús desplegables (se usa dentro de los formularios de
// nueva posada y editar posada, que ya traen los estilos .field / .field-row).
export default function PoliciesPicker({ value, onChange }: { value: PolicyState; onChange: (v: PolicyState) => void }) {
  const set = (key: string, v: string) => onChange({ ...value, values: { ...value.values, [key]: v } })
  const toggle = (e: string) => onChange({ ...value, extras: value.extras.includes(e) ? value.extras.filter(x => x !== e) : [...value.extras, e] })
  return (
    <div>
      <p style={{ fontSize: '0.82rem', color: 'var(--muted)', margin: '0 0 1rem', lineHeight: 1.5 }}>
        Cancelación, check-in, check-out y pago son obligatorios (*). Las demás, elige las que apliquen; las que dejes en “Sin especificar” no aparecen en tu página. Si tienes alguna regla distinta, escríbela abajo.
      </p>
      <CancelPicker value={value.values.cancelacion ?? ''} onChange={v => set('cancelacion', v)} />
      <div className="field-row">
        {POLICY_FIELDS.filter(f => f.key !== 'cancelacion').map(f => (
          <div className="field" key={f.key}>
            {(() => {
              const req = REQUIRED_POLICIES.some(r => r.key === f.key)
              const empty = req && !value.values[f.key]
              return (
                <>
                  <label>{f.label}{req && <span style={{ color: '#B42318' }}> *</span>}</label>
                  <select value={value.values[f.key] ?? ''} onChange={e => set(f.key, e.target.value)} required={req} aria-required={req}
                    style={empty ? { borderColor: 'rgba(180,35,24,.45)' } : undefined}>
                    {f.options.map(o => <option key={o} value={o} disabled={req && !o}>{o || (req ? 'Elige una opción' : 'Sin especificar')}</option>)}
                  </select>
                </>
              )
            })()}
          </div>
        ))}
      </div>
      <div style={{ margin: '0.4rem 0 1.4rem' }}>
        <div style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--indigo)', marginBottom: '0.2rem' }}>Más detalles de tu posada</div>
        <p style={{ fontSize: '0.8rem', color: 'var(--muted)', margin: '0 0 0.9rem' }}>Marca todo lo que aplique. Ayuda al viajero a saber qué esperar y evita malentendidos.</p>
        {POLICY_EXTRAS.map(g => (
          <div key={g.group} style={{ marginBottom: '1rem' }}>
            <div style={{ fontSize: '0.7rem', fontWeight: 800, letterSpacing: '0.08em', textTransform: 'uppercase', color: 'var(--muted)', marginBottom: '0.5rem' }}>{g.group}</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
              {g.items.map(([es]) => {
                const on = value.extras.includes(es)
                return (
                  <button type="button" key={es} onClick={() => toggle(es)} aria-pressed={on} className="pol-chip" style={{
                    padding: '0.45rem 0.8rem', borderRadius: 999, fontSize: '0.8rem', fontFamily: 'inherit', cursor: 'pointer',
                    border: `1.5px solid ${on ? 'var(--cacao)' : 'var(--line)'}`, background: on ? 'rgba(230,126,34,0.08)' : 'white',
                    color: on ? 'var(--cacao)' : 'var(--indigo)', fontWeight: on ? 700 : 500, transition: 'transform .15s var(--ease-out), background-color .15s ease, color .15s ease, border-color .15s ease, box-shadow .15s ease, opacity .15s ease', textAlign: 'left',
                  }}>{on ? '✓ ' : ''}{es}</button>
                )
              })}
            </div>
          </div>
        ))}
      </div>
      <div className="field">
        <label>Otras políticas <span style={{ fontWeight: 400, color: 'var(--muted)', textTransform: 'none', letterSpacing: 0 }}>(opcional, una por línea)</span></label>
        <textarea value={value.otras} onChange={e => onChange({ ...value, otras: e.target.value })} rows={2}
          placeholder={'Ej: Se ofrece traslado desde el aeropuerto con costo adicional'} />
      </div>
    </div>
  )
}

// Cancelación por plazos: «hasta X días antes → se devuelve Y%», hasta 5 plazos.
// A menos días antes de la llegada, menor devolución (si no, se avisa del error).
const DEFAULT_TIERS: Tier[] = [{ days: 14, pct: 100 }, { days: 3, pct: 50 }]
function CancelPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const parsed = parseTiers(value)
  const mode = !value ? '' : parsed === 'none' ? 'none' : parsed ? 'tiers' : 'other'
  const tiers: Tier[] = Array.isArray(parsed) ? parsed : []
  const err = mode === 'tiers' ? tiersError(tiers) : null
  const setTiers = (ts: Tier[]) => onChange(buildTiers(ts))
  const setTier = (i: number, v: Partial<Tier>) => setTiers(tiers.map((t, j) => j === i ? { ...t, ...v } : t))
  const addTier = () => {
    const last = tiers[tiers.length - 1] ?? { days: 30, pct: 100 }
    const days = DAY_OPTIONS.find(d => d < last.days) ?? 0
    const pct = PCT_OPTIONS.find(p => p < last.pct) ?? 10
    setTiers([...tiers, { days, pct }])
  }
  const box = { border: '1.5px solid ' + (mode === '' ? 'rgba(180,35,24,.45)' : 'var(--line)'), borderRadius: 10, padding: '1rem', marginBottom: '1.2rem', background: '#FFFDF9' } as const
  const chip = (on: boolean) => ({ padding: '.5rem .85rem', borderRadius: 999, fontSize: '.82rem', fontFamily: 'inherit', cursor: 'pointer', border: `1.5px solid ${on ? 'var(--cacao)' : 'var(--line)'}`, background: on ? 'rgba(230,126,34,0.08)' : 'white', color: on ? 'var(--cacao)' : 'var(--indigo)', fontWeight: on ? 700 : 500 }) as const
  const sel = { padding: '.55rem .6rem', border: '1.5px solid var(--line)', borderRadius: 8, fontFamily: 'inherit', fontSize: '.86rem', background: '#fff', color: 'var(--indigo)', minWidth: 0, width: '100%' } as const
  return (
    <div style={box}>
      <div style={{ fontWeight: 700, fontSize: '.9rem', color: 'var(--indigo)', marginBottom: '.2rem' }}>Cancelación <span style={{ color: '#B42318' }}>*</span></div>
      <p style={{ fontSize: '.8rem', color: 'var(--muted)', margin: '0 0 .7rem', lineHeight: 1.5 }}>Di cuánto le devuelves al huésped según cuántos días antes cancele. Puedes poner hasta {MAX_TIERS} plazos; el huésped verá las fechas exactas según el día que llegue.</p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '.45rem', marginBottom: '.8rem' }}>
        <button type="button" style={chip(mode === 'tiers')} aria-pressed={mode === 'tiers'} onClick={() => mode !== 'tiers' && setTiers(DEFAULT_TIERS)}>Con devolución por plazos</button>
        <button type="button" style={chip(mode === 'none')} aria-pressed={mode === 'none'} onClick={() => onChange(NO_REEMBOLSABLE)}>No reembolsable</button>
      </div>
      {mode === '' && <p style={{ fontSize: '.8rem', color: '#B42318', margin: 0 }}>Elige una opción: es obligatoria.</p>}
      {mode === 'other' && <p style={{ fontSize: '.8rem', color: '#B54708', margin: '0 0 .6rem' }}>Tu política actual: «{value}». Elige una opción de arriba para cambiarla.</p>}
      {mode === 'tiers' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '.5rem' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1.3fr) minmax(0,1fr) 36px', gap: '.5rem', fontSize: '.74rem', fontWeight: 700, color: 'var(--muted)' }}><span>Cancela hasta… (antes de llegar)</span><span>Se le devuelve</span><span /></div>
          {tiers.map((t, i) => (
            <div key={i} style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1.3fr) minmax(0,1fr) 36px', gap: '.5rem', alignItems: 'center' }}>
              <select aria-label={`Plazo ${i + 1}`} style={sel} value={t.days} onChange={e => setTier(i, { days: Number(e.target.value) })}>
                {DAY_OPTIONS.map(d => <option key={d} value={d}>{d === 0 ? 'El día de llegada' : d === 1 ? '1 día' : `${d} días`}</option>)}
              </select>
              <select aria-label={`Devolución del plazo ${i + 1}`} style={sel} value={t.pct} onChange={e => setTier(i, { pct: Number(e.target.value) })}>
                {PCT_OPTIONS.map(p => <option key={p} value={p}>{p}%</option>)}
              </select>
              <button type="button" aria-label="Quitar este plazo" disabled={tiers.length === 1} onClick={() => setTiers(tiers.filter((_, j) => j !== i))}
                style={{ width: 36, height: 36, border: '1.5px solid var(--line)', background: '#fff', borderRadius: 8, cursor: 'pointer', color: '#B42318', opacity: tiers.length === 1 ? .35 : 1 }}>✕</button>
            </div>
          ))}
          {tiers.length < MAX_TIERS && <button type="button" onClick={addTier} style={{ alignSelf: 'flex-start', border: '1.5px dashed rgba(230,126,34,.5)', background: 'rgba(230,126,34,.05)', color: '#B85A0D', fontFamily: 'inherit', fontWeight: 700, fontSize: '.84rem', padding: '.5rem .85rem', borderRadius: 8, cursor: 'pointer' }}>+ Añadir otro plazo</button>}
          {err
            ? <p role="alert" style={{ fontSize: '.8rem', color: '#B42318', margin: '.2rem 0 0', lineHeight: 1.5 }}>{err}</p>
            : <p style={{ fontSize: '.8rem', color: 'var(--muted)', margin: '.2rem 0 0', lineHeight: 1.5 }}>{tiers[tiers.length - 1]?.days > 0 ? `Si cancela con menos de ${dayLabel(tiers[tiers.length - 1].days).replace(' antes', '')} antes de llegar, no se le devuelve nada.` : 'Hasta el día de llegada se le devuelve lo indicado.'} Si cancela, se le devuelve por el mismo método con el que pagó.</p>}
        </div>
      )}
    </div>
  )
}
