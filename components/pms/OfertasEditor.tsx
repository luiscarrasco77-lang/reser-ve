'use client'

import type { Ofertas } from '@/lib/ofertas'

// Ofertas del posadero: fin de semana, entre semana y estadía larga. Todo opcional.
export default function OfertasEditor({ value, onChange, casa, precioNoche }: {
  value: Ofertas; onChange: (o: Ofertas) => void; casa: boolean; precioNoche: number
}) {
  const v = value ?? {}
  const set = (p: Partial<Ofertas>) => onChange({ ...v, ...p })
  const larga = v.larga ?? []
  const num = (s: string) => parseInt(s) || 0
  return (
    <div className="of">
      <style>{`
        .of-row{display:flex;gap:.6rem;align-items:flex-start;padding:.75rem 0;border-bottom:1px solid rgba(26,43,76,.06);flex-wrap:wrap}
        .of-row:last-child{border-bottom:none}
        .of-row input[type=checkbox]{margin-top:.25rem;accent-color:#E67E22}
        .of-main{flex:1;min-width:220px}
        .of-t{font-weight:700;font-size:.88rem;color:#1A2B4C}
        .of-s{font-size:.76rem;color:#5E6A7D;margin-top:.15rem;line-height:1.45}
        .of-in{display:flex;gap:.4rem;align-items:center;flex-wrap:wrap;margin-top:.45rem;font-size:.82rem;color:#1A2B4C}
        .of-in input[type=number]{width:84px}
        .of-x{border:none;background:none;color:#B42318;cursor:pointer;font-size:.85rem}
      `}</style>

      <div className="of-row">
        <input type="checkbox" aria-label="Oferta de fin de semana" checked={!!v.finde} onChange={e => set({ finde: e.target.checked ? (casa ? { precio: Math.round(precioNoche * 2 * 0.85) || 1 } : { pct: 15 }) : null })} />
        <div className="of-main">
          <div className="of-t">Precio de fin de semana</div>
          <div className="of-s">Llegada el viernes y salida el domingo (noches de viernes y sábado). {casa ? `Normal serían $${precioNoche * 2}.` : 'Se descuenta en esas dos noches.'}</div>
          {v.finde && (casa ? (
            <div className="of-in">Por el fin de semana completo: $<input className="pms-in" type="number" min={1} value={v.finde.precio ?? ''} onChange={e => set({ finde: { precio: num(e.target.value) } })} /> en total</div>
          ) : (
            <div className="of-in">Descuento: <input className="pms-in" type="number" min={1} max={90} value={v.finde.pct ?? ''} onChange={e => set({ finde: { pct: num(e.target.value) } })} /> %</div>
          ))}
        </div>
      </div>

      <div className="of-row">
        <input type="checkbox" aria-label="Descuento entre semana" checked={!!v.semana} onChange={e => set({ semana: e.target.checked ? { pct: 10 } : null })} />
        <div className="of-main">
          <div className="of-t">Descuento entre semana</div>
          <div className="of-s">Para las noches de domingo a jueves, cuando suele haber menos movimiento.</div>
          {v.semana && <div className="of-in">Descuento: <input className="pms-in" type="number" min={1} max={90} value={v.semana.pct || ''} onChange={e => set({ semana: { pct: num(e.target.value) } })} /> %</div>}
        </div>
      </div>

      <div className="of-row">
        <input type="checkbox" aria-label="Descuento por estadía larga" checked={larga.length > 0} onChange={e => set({ larga: e.target.checked ? [{ noches: 3, pct: 10 }] : [] })} />
        <div className="of-main">
          <div className="of-t">Descuento por estadía larga</div>
          <div className="of-s">Premia a quien se queda más noches. Se aplica el mejor tramo que alcance.</div>
          {larga.map((x, i) => (
            <div className="of-in" key={i}>
              Desde <input className="pms-in" type="number" min={2} max={30} value={x.noches || ''} onChange={e => set({ larga: larga.map((y, j) => j === i ? { ...y, noches: num(e.target.value) } : y) })} /> noches:
              <input className="pms-in" type="number" min={1} max={90} value={x.pct || ''} onChange={e => set({ larga: larga.map((y, j) => j === i ? { ...y, pct: num(e.target.value) } : y) })} /> % menos
              <button type="button" className="of-x" aria-label="Quitar tramo" onClick={() => set({ larga: larga.filter((_, j) => j !== i) })}>✕</button>
            </div>
          ))}
          {larga.length > 0 && larga.length < 3 && <button type="button" className="pms-btn ghost" style={{ marginTop: '.5rem' }} onClick={() => set({ larga: [...larga, { noches: Math.max(...larga.map(x => x.noches)) + 4, pct: Math.min(90, Math.max(...larga.map(x => x.pct)) + 5) }] })}>+ Otro tramo</button>}
        </div>
      </div>
    </div>
  )
}
