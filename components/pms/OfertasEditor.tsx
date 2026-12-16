'use client'

import type { Ofertas, Temporada } from '@/lib/ofertas'

// Ofertas del posadero: fin de semana, entre semana y estadía larga. Todo opcional.
export default function OfertasEditor({ value, onChange, casa, precioNoche }: {
  value: Ofertas; onChange: (o: Ofertas) => void; casa: boolean; precioNoche: number
}) {
  const v = value ?? {}
  const set = (p: Partial<Ofertas>) => onChange({ ...v, ...p })
  const larga = v.larga ?? []
  const temps = v.temporadas ?? []
  const setT = (i: number, p: Partial<Temporada>) => set({ temporadas: temps.map((x, j) => j === i ? { ...x, ...p } : x) })
  const hoy = new Date().toISOString().slice(0, 10)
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
        .of-tp{display:flex;flex-wrap:wrap;gap:.4rem .6rem;align-items:flex-end;background:#FBF6EE;border-radius:10px;padding:.6rem .7rem;margin-top:.5rem}
        .of-tp label{display:flex;flex-direction:column;gap:.2rem;font-size:.72rem;font-weight:700;color:#1A2B4C}
        .of-tp input[type=text]{width:150px}.of-tp input[type=date]{width:140px}.of-tp input[type=number]{width:84px}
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

      <div className="of-row">
        <input type="checkbox" aria-label="Temporadas" checked={temps.length > 0} onChange={e => set({ temporadas: e.target.checked ? [{ nombre: 'Temporada alta', desde: '', hasta: '', pct: 30, minNoches: null }] : [] })} />
        <div className="of-main">
          <div className="of-t">Temporadas (fechas con otro precio)</div>
          <div className="of-s">Carnaval, Semana Santa, agosto, diciembre… Sube (o baja) el precio en esas noches y, si quieres, pide un mínimo de noches. Para bajarlo pon un número negativo (ej. −20).</div>
          {temps.map((x, i) => (
            <div className="of-tp" key={i}>
              <label>Nombre<input className="pms-in" type="text" maxLength={40} value={x.nombre} placeholder="Ej: Carnaval" onChange={e => setT(i, { nombre: e.target.value })} /></label>
              <label>Desde la noche del<input className="pms-in" type="date" min={hoy} value={x.desde} onChange={e => setT(i, { desde: e.target.value, hasta: x.hasta && x.hasta < e.target.value ? e.target.value : x.hasta })} /></label>
              <label>Hasta la noche del<input className="pms-in" type="date" min={x.desde || hoy} value={x.hasta} onChange={e => setT(i, { hasta: e.target.value })} /></label>
              <label>Precio (%)<input className="pms-in" type="number" min={-90} max={300} value={x.pct || ''} placeholder="+30" onChange={e => setT(i, { pct: parseInt(e.target.value) || 0 })} /></label>
              <label>Mínimo de noches<input className="pms-in" type="number" min={2} max={30} value={x.minNoches || ''} placeholder="—" onChange={e => setT(i, { minNoches: parseInt(e.target.value) || null })} /></label>
              <button type="button" className="of-x" aria-label="Quitar temporada" onClick={() => set({ temporadas: temps.filter((_, j) => j !== i) })}>✕</button>
              <small style={{ width: '100%', color: '#5E6A7D', fontSize: '.74rem' }}>{!x.desde || !x.hasta ? 'Elige las fechas.' : x.pct ? `${precioNoche ? `$${precioNoche} → $${Math.round(precioNoche * (1 + x.pct / 100))} la noche` : `${x.pct > 0 ? '+' : ''}${x.pct}% la noche`}${x.minNoches ? ` · mínimo ${x.minNoches} noches` : ''}` : x.minNoches ? `Mismo precio · mínimo ${x.minNoches} noches` : 'Pon un % o un mínimo de noches.'}</small>
            </div>
          ))}
          {temps.length > 0 && temps.length < 20 && <button type="button" className="pms-btn ghost" style={{ marginTop: '.5rem' }} onClick={() => set({ temporadas: [...temps, { nombre: '', desde: '', hasta: '', pct: 20, minNoches: null }] })}>+ Otra temporada</button>}
        </div>
      </div>
    </div>
  )
}
