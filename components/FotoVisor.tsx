'use client'

import { useEffect, useState, type MouseEvent } from 'react'
import { fotoDeAncho } from './FotoPosada'
import { useT } from './LangProvider'

type Props = { imgs: string[]; i: number; alt: string; ancho?: number; className?: string; onClick?: (e: MouseEvent) => void }

// Foto de un visor con flechas. Al cambiar de foto la anterior desaparece al momento y, si la nueva
// tarda, sale un indicador de carga. Las vecinas se descargan antes para que casi nunca haga falta.
// El contenedor debe tener position (relative, fixed…): el indicador se centra en él.
export default function FotoVisor(p: Props) {
  // key: cada foto empieza de cero, sin arrastrar la anterior mientras carga.
  return <Foto key={`${p.i}-${p.imgs[p.i]}`} {...p} />
}

function Foto({ imgs, i, alt, ancho, className, onClick }: Props) {
  const t = useT()
  // Sin `ancho`, ocupa casi toda la pantalla.
  const css = ancho ?? (typeof window === 'undefined' ? 1200 : Math.min(1200, window.innerWidth * 0.9))
  const [px] = useState(css) // fijo mientras se ve: girar el teléfono no la descarga otra vez
  const [original, setOriginal] = useState(false) // la versión ligera falló: se usa la original
  const [estado, setEstado] = useState<'cargando' | 'lista' | 'error'>('cargando')

  // Cuando la actual está lista: las dos siguientes y la anterior.
  useEffect(() => {
    if (estado === 'cargando' || imgs.length < 2) return
    const n = imgs.length
    const vecinas = [...new Set([i + 1, i + 2, i - 1].map(x => (x + n) % n))].filter(x => x !== i).map(x => { const im = new Image(); im.src = fotoDeAncho(imgs[x], px); return im })
    return () => { vecinas.length = 0 }
  }, [estado, i, imgs, px])

  return (
    <>
      <style>{`
        .fv-aviso{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;pointer-events:none;color:#fff;font-size:.9rem;font-weight:600}
        .fv-aviso>span{display:flex;align-items:center;gap:.6rem;background:rgba(15,27,48,.62);padding:.7rem;border-radius:999px}
        .fv-aviso>span.txt{padding:.6rem 1.1rem}
        .fv-aviso .btn-spinner{width:26px;height:26px;border-width:3px}
        .fv-cargando{opacity:0;animation:fvVer .15s ease .12s forwards}
        @keyframes fvVer{to{opacity:1}}
      `}</style>
      {estado !== 'error' && (
        <img
          className={className} src={original ? imgs[i] : fotoDeAncho(imgs[i], px)} alt={alt} onClick={onClick}
          // Si ya estaba descargada, se muestra sin pasar por el indicador.
          ref={el => { if (el?.complete && el.naturalWidth > 0) setEstado('lista') }}
          onLoad={() => setEstado('lista')} onError={() => { if (!original && fotoDeAncho(imgs[i], px) !== imgs[i]) setOriginal(true); else setEstado('error') }}
          style={{ opacity: estado === 'lista' ? 1 : 0 }}
        />
      )}
      {estado === 'cargando' && <div className="fv-aviso fv-cargando" role="status" aria-label={t('Cargando foto')}><span><i className="btn-spinner" /></span></div>}
      {estado === 'error' && <div className="fv-aviso" role="status"><span className="txt">{t('No se pudo cargar esta foto')}</span></div>}
    </>
  )
}
