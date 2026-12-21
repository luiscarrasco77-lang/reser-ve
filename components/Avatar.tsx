'use client'

import { useState } from 'react'

export const iniciales = (nombre?: string | null) => (nombre ?? '').trim().split(/\s+/).filter(Boolean).map(w => w[0]).join('').slice(0, 2).toUpperCase() || '?'

// Foto de perfil redonda. Si no hay foto (o no carga), muestra las iniciales.
export default function Avatar({ src, name, size, letters, background = 'var(--cacao, #E67E22)' }: { src?: string | null; name?: string | null; size: number; letters?: string; background?: string }) {
  const [rota, setRota] = useState<string | null>(null)
  const foto = src && src !== rota ? src : null
  return (
    <span aria-hidden="true" style={{ width: size, height: size, borderRadius: '50%', overflow: 'hidden', flexShrink: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', background: foto ? '#EEE9E1' : background, color: 'white', fontSize: Math.round(size * 0.38), fontWeight: 700, lineHeight: 1 }}>
      {foto
        ? <img src={foto} alt="" width={size} height={size} onError={() => setRota(foto)} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', borderRadius: '50%' }} />
        : letters ?? iniciales(name)}
    </span>
  )
}
