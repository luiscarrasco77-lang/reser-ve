'use client'

import type { Ninos, Ofertas } from '@/lib/ofertas'

// Precios para niños: gratis hasta cierta edad, con descuento hasta otra y si los bebés ocupan cama.
// Se guarda dentro de las reglas de precio de la posada (ofertas.ninos).
export default function NinosEditor({ value, onChange, porPersona, casa }: {
  value: Ofertas; onChange: (o: Ofertas) => void; porPersona: boolean; casa: boolean
}) {
  const n: Ninos = value?.ninos ?? {}
  const on = !!value?.ninos
  const set = (p: Partial<Ninos>) => onChange({ ...value, ninos: { ...n, ...p } })
  const edad = (s: string) => (s === '' ? null : Math.max(0, Math.min(17, parseInt(s) || 0)))
  const nota = casa
    ? 'Tu casa tiene un precio fijo por noche: estas reglas cuentan para la capacidad y para los servicios por persona (desayuno, tours…).'
    : porPersona
      ? 'Cobras por persona: los niños pagan según estas reglas.'
      : 'Cobras por habitación: los niños gratis que duermen con sus padres no ocupan plaza, y los descuentos se aplican a los servicios por persona (desayuno, tours…).'
  return (
    <div className="nn">
      <style>{`
        .nn{border:1.5px dashed rgba(230,126,34,.45);background:#FFFBF5;border-radius:12px;padding:.85rem 1rem;margin:.6rem 0 1rem}
        .nn-t{display:flex;gap:.7rem;align-items:flex-start;cursor:pointer;color:#1A2B4C}
        .nn-t input{width:18px;height:18px;margin-top:2px;accent-color:#C96510;flex:none}
        .nn-t span{display:flex;flex-direction:column;gap:.2rem;font-size:.9rem}.nn-t small{color:#5B6880;font-size:.8rem;line-height:1.45}
        .nn-g{display:flex;flex-wrap:wrap;gap:.5rem .9rem;align-items:center;margin-top:.7rem;font-size:.84rem;color:#1A2B4C}
        .nn-g input[type=number]{width:70px}
        .nn-c{display:flex;gap:.5rem;align-items:center;font-size:.84rem;color:#1A2B4C;margin-top:.6rem;cursor:pointer}
        .nn-c input{accent-color:#C96510}
        .nn small.nn-n{display:block;margin-top:.6rem;color:#5B6880;font-size:.76rem;line-height:1.45}
      `}</style>
      <label className="nn-t">
        <input type="checkbox" checked={on} onChange={e => onChange({ ...value, ninos: e.target.checked ? { gratisHasta: 2, descHasta: null, descPct: null, sinCama: true } : null })} />
        <span><strong>Precios para niños</strong><small>Por ejemplo: bebés gratis hasta 2 años y niños hasta 11 años a mitad de precio. El viajero indica la edad de cada niño al reservar.</small></span>
      </label>
      {on && (
        <>
          <div className="nn-g">
            Gratis de 0 a <input className="pms-in" type="number" min={0} max={17} value={n.gratisHasta ?? ''} placeholder="2" onChange={e => set({ gratisHasta: edad(e.target.value) })} /> años
          </div>
          <div className="nn-g">
            Con descuento hasta los <input className="pms-in" type="number" min={1} max={17} value={n.descHasta ?? ''} placeholder="11" onChange={e => set({ descHasta: edad(e.target.value) })} /> años:
            <input className="pms-in" type="number" min={1} max={100} value={n.descPct ?? ''} placeholder="50" onChange={e => set({ descPct: e.target.value === '' ? null : Math.max(1, Math.min(100, parseInt(e.target.value) || 0)) })} /> % menos
            <span style={{ color: '#5B6880', fontSize: '.76rem' }}>(déjalo vacío si no das descuento)</span>
          </div>
          {n.gratisHasta != null && (
            <label className="nn-c"><input type="checkbox" checked={!!n.sinCama} onChange={e => set({ sinCama: e.target.checked })} /> Los niños gratis duermen con sus padres (no ocupan plaza)</label>
          )}
          <small className="nn-n">{nota} Los mayores de {Math.max(n.descPct ? n.descHasta ?? -1 : -1, n.gratisHasta ?? -1)} años pagan como adultos.</small>
        </>
      )}
    </div>
  )
}
