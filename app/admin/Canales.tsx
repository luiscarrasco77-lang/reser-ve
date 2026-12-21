'use client'

import { useState } from 'react'
import { channel } from '@/lib/channels'
import type { CanalDetalle } from '@/lib/canales-stats'

const dia = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString('es-VE', { day: 'numeric', month: 'short', year: 'numeric' })
const cuenta = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`

// Canales de donde vienen las reservas. Cada canal se abre y muestra en qué posadas están y sus fechas.
export default function Canales({ canales }: { canales: CanalDetalle[] }) {
  const [abierto, setAbierto] = useState<string | null>(null)
  const max = Math.max(1, ...canales.map(c => c.noches))
  return (
    <div className="cn">
      <style>{`
        .cn{background:white;border:1.5px solid var(--line);border-radius:12px;padding:1rem 1.2rem;margin:0 0 1rem}
        .cn-t{font-weight:700;margin-bottom:.2rem}
        .cn-s{font-size:.78rem;color:var(--muted);margin-bottom:.5rem}
        .cn-fila{display:grid;grid-template-columns:150px 1fr auto 14px;gap:.7rem;align-items:center;width:calc(100% + 1rem);margin:0 -.5rem;padding:.55rem .5rem;border:0;border-radius:8px;background:none;font:inherit;font-size:.82rem;color:inherit;text-align:left;cursor:pointer}
        .cn-fila:hover,.cn-fila[aria-expanded=true]{background:rgba(26,43,76,.04)}
        .cn-fila:focus-visible{outline:2px solid var(--navy,#1A2B4C);outline-offset:1px}
        .cn-n{display:flex;align-items:center;gap:.4rem;font-weight:600}
        .cn-n i{width:8px;height:8px;border-radius:50%;flex-shrink:0}
        .cn-b{height:8px;background:rgba(26,43,76,.07);border-radius:6px;overflow:hidden}
        .cn-b i{display:block;height:100%;border-radius:6px}
        .cn-c{color:var(--muted);text-align:right;min-width:140px}
        .cn-f{color:var(--muted);transition:transform .15s}
        .cn-fila[aria-expanded=true] .cn-f{transform:rotate(180deg)}
        .cn-d{padding:.2rem 0 .7rem;display:grid;gap:.6rem}
        .cn-p{border:1px solid var(--line);border-radius:10px;padding:.7rem .9rem;font-size:.82rem}
        .cn-pc{display:flex;flex-wrap:wrap;justify-content:space-between;gap:.2rem 1rem}
        .cn-pc a{font-weight:700;color:var(--navy,#1A2B4C);text-decoration:underline;text-underline-offset:2px}
        .cn-l{list-style:none;margin:.45rem 0 0;padding:0}
        .cn-l li{display:flex;flex-wrap:wrap;justify-content:space-between;gap:.1rem 1rem;padding:.3rem 0;border-top:1px solid var(--line)}
        .cn-m{color:var(--muted)}
        .cn-x{margin-top:.5rem}
        .cn-x summary{cursor:pointer;color:var(--muted);font-weight:600}
        @media(max-width:640px){.cn-fila{grid-template-columns:1fr auto 14px}.cn-b{grid-column:1/-1;grid-row:2}.cn-c{min-width:0}}
      `}</style>
      <div className="cn-t">Canales de reserva de los posaderos</div>
      <div className="cn-s">Noches reservadas por canal, según lo que los posaderos anotan o sincronizan en su calendario (sin contar las posadas de demostración). Toca un canal para ver las posadas.</div>
      {canales.map(c => {
        const { label, color } = channel(c.source)
        const abre = abierto === c.source
        return (
          <div key={c.source}>
            <button type="button" className="cn-fila" aria-expanded={abre} onClick={() => setAbierto(abre ? null : c.source)}>
              <span className="cn-n"><i style={{ background: color }} />{label}</span>
              <span className="cn-b"><i style={{ width: `${(c.noches / max) * 100}%`, background: color }} /></span>
              <span className="cn-c">{cuenta(c.noches, 'noche', 'noches')} · {cuenta(c.reservas, 'reserva', 'reservas')}</span>
              <svg className="cn-f" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
            </button>
            {abre && (
              <div className="cn-d">
                {c.posadas.map(p => {
                  const reservas = p.fechas.filter(f => !f.cerrada)
                  const cerradas = p.fechas.filter(f => f.cerrada)
                  const lista = (fs: typeof p.fechas) => (
                    <ul className="cn-l">
                      {fs.map((f, i) => (
                        <li key={i}><span>{dia(f.desde)} → {dia(f.hasta)}</span><span className="cn-m">{cuenta(f.noches, 'noche', 'noches')}{f.habitaciones > 1 ? ` · ${f.habitaciones} habitaciones` : ''}</span></li>
                      ))}
                    </ul>
                  )
                  return (
                    <div key={p.id} className="cn-p">
                      <div className="cn-pc">
                        {p.publicada ? <a href={`/posadas/${p.slug}`} target="_blank" rel="noreferrer">{p.nombre}</a> : <strong>{p.nombre} <span className="cn-m">(sin publicar)</span></strong>}
                        <span className="cn-m">{reservas.length ? `${cuenta(p.noches, 'noche', 'noches')} · ${cuenta(reservas.length, 'reserva', 'reservas')}` : 'Sin reservas'}</span>
                      </div>
                      {reservas.length > 0 && lista(reservas)}
                      {cerradas.length > 0 && (
                        <details className="cn-x">
                          <summary>{cuenta(cerradas.length, 'período cerrado', 'períodos cerrados')} en {label} (aparte de las reservas)</summary>
                          {lista(cerradas)}
                        </details>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
