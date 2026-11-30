'use client'

import type { CSSProperties } from 'react'

// Campo de fecha que SIEMPRE se lee día/mes/año (como en Venezuela), sea cual sea el idioma
// del navegador. Por debajo hay un <input type="date"> nativo e invisible que ocupa todo el campo:
// al tocarlo se abre el calendario del teléfono o del navegador, y el valor sigue siendo AAAA-MM-DD.
type Props = {
  value: string
  onChange: (value: string) => void
  min?: string
  max?: string
  required?: boolean
  id?: string
  className?: string
  style?: CSSProperties
  placeholder?: string
  'aria-label'?: string
}

export const fmtDMY = (v: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v)
  return m ? `${m[3]}/${m[2]}/${m[1]}` : ''
}

export default function DateInput({ value, onChange, min, max, required, id, className = '', style, placeholder = 'dd/mm/aaaa', ...rest }: Props) {
  const text = fmtDMY(value)
  return (
    <span className={`di ${className}`} style={style}>
      <span className={`di-text${text ? '' : ' di-ph'}`} aria-hidden="true">{text || placeholder}</span>
      <svg className="di-ic" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /></svg>
      <input
        type="date" className="di-native" id={id} value={value} min={min} max={max} required={required}
        aria-label={rest['aria-label']}
        onChange={e => onChange(e.target.value)}
        // En escritorio, abrir el calendario al hacer clic en cualquier parte del campo.
        onClick={e => { try { (e.currentTarget as HTMLInputElement & { showPicker?: () => void }).showPicker?.() } catch { /* sin soporte */ } }}
      />
    </span>
  )
}
