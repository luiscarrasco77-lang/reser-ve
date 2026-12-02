'use client'

import { POLICY_EXTRAS, POLICY_FIELDS, REQUIRED_POLICIES, type PolicyState } from '@/lib/policies'
import { CANCEL_AFTER, CANCEL_WINDOWS, NO_REEMBOLSABLE, buildCancel, parseCancel } from '@/lib/cancellation'

// Políticas de la posada con menús desplegables (se usa dentro de los formularios de
// nueva posada y editar posada, que ya traen los estilos .field / .field-row).
export default function PoliciesPicker({ value, onChange }: { value: PolicyState; onChange: (v: PolicyState) => void }) {
  const set = (key: string, v: string) => onChange({ ...value, values: { ...value.values, [key]: v } })
  const toggle = (e: string) => onChange({ ...value, extras: value.extras.includes(e) ? value.extras.filter(x => x !== e) : [...value.extras, e] })
  return (
    <div>
      <p style={{ fontSize: '0.82rem', color: 'var(--muted)', margin: '0 0 1rem', lineHeight: 1.5 }}>
        Check-in, check-out y pago son obligatorios (*). Las demás, elige las que apliquen; las que dejes en “Sin especificar” no aparecen en tu página. Si tienes alguna regla distinta, escríbela abajo.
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

// Cancelación como en Airbnb: ¿cancelación gratis?, ¿hasta cuándo?, ¿y después?
function CancelPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const c = parseCancel(value)
  const mode = c.mode === 'other' ? 'other' : c.mode
  const win = c.win ?? '48 h'
  const after = c.after ?? 'nada'
  const box = { border: '1.5px solid var(--line)', borderRadius: 10, padding: '1rem', marginBottom: '1.2rem', background: '#FFFDF9' } as const
  const chip = (on: boolean) => ({ padding: '.5rem .85rem', borderRadius: 999, fontSize: '.82rem', fontFamily: 'inherit', cursor: 'pointer', border: `1.5px solid ${on ? 'var(--cacao)' : 'var(--line)'}`, background: on ? 'rgba(230,126,34,0.08)' : 'white', color: on ? 'var(--cacao)' : 'var(--indigo)', fontWeight: on ? 700 : 500 }) as const
  return (
    <div style={box}>
      <div style={{ fontWeight: 700, fontSize: '.9rem', color: 'var(--indigo)', marginBottom: '.2rem' }}>Cancelación</div>
      <p style={{ fontSize: '.8rem', color: 'var(--muted)', margin: '0 0 .7rem', lineHeight: 1.5 }}>El huésped verá la fecha exacta hasta la que puede cancelar gratis, según el día que llegue (como en Airbnb).</p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '.45rem', marginBottom: '.8rem' }}>
        <button type="button" style={chip(mode === 'free')} aria-pressed={mode === 'free'} onClick={() => onChange(buildCancel(win, after))}>Acepto cancelación gratis</button>
        <button type="button" style={chip(mode === 'none')} aria-pressed={mode === 'none'} onClick={() => onChange(NO_REEMBOLSABLE)}>No reembolsable</button>
        <button type="button" style={chip(mode === '')} aria-pressed={mode === ''} onClick={() => onChange('')}>Sin especificar</button>
      </div>
      {mode === 'other' && <p style={{ fontSize: '.8rem', color: '#B54708', margin: '0 0 .6rem' }}>Tu política actual: «{value}». Elige una opción de arriba para cambiarla.</p>}
      {mode === 'free' && (
        <div className="field-row">
          <div className="field">
            <label>¿Hasta cuándo puede cancelar gratis?</label>
            <select value={win} onChange={e => onChange(buildCancel(e.target.value, after))}>
              {CANCEL_WINDOWS.map(w => <option key={w.k} value={w.k}>Hasta {w.k} antes de la llegada</option>)}
            </select>
          </div>
          <div className="field">
            <label>Si cancela después de ese plazo…</label>
            <select value={after} onChange={e => onChange(buildCancel(win, e.target.value))}>
              {CANCEL_AFTER.map(a => <option key={a.key} value={a.key}>{a.label}</option>)}
            </select>
          </div>
        </div>
      )}
      {mode === 'free' && <p style={{ fontSize: '.8rem', color: 'var(--muted)', margin: '.2rem 0 0' }}>Ejemplo: si llega el 20 de diciembre, podrá cancelar gratis hasta el {(() => { const d = new Date(Date.UTC(2026, 11, 20) - (CANCEL_WINDOWS.find(w => w.k === win)?.h ?? 48) * 3600_000); return `${d.getUTCDate()} de ${['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'][d.getUTCMonth()]}` })()}.</p>}
    </div>
  )
}
