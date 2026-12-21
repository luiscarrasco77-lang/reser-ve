'use client'

import { useEffect, useRef, useState, type ImgHTMLAttributes } from 'react'
import { getImageProps } from 'next/image'

// Solo las fotos de posadas guardadas en nuestro almacén (ver images.remotePatterns en next.config.ts).
const NUESTRA = /^https:\/\/gbx1hz8nzzgvkuoy\.public\.blob\.vercel-storage\.com\/posadas\/[^?#]+\.(jpe?g|png|webp)$/i

// Versiones ligeras (WebP, varios anchos) de una foto. El navegador elige la que le toca según `sizes`.
// Devuelve la original si no es de las nuestras.
export function fotoLigera(src: string, sizes: string): { src: string; srcSet?: string; sizes?: string } {
  if (!NUESTRA.test(src)) return { src }
  const { props } = getImageProps({ src, alt: '', width: 1800, height: 1350, sizes, quality: 75 })
  return { src, srcSet: props.srcSet, sizes }
}

// Una sola versión ligera, para los visores: `ancho` es lo que ocupará en pantalla (px).
// Sin srcset, el navegador respeta el tamaño real y no encoge las fotos pequeñas.
export function fotoDeAncho(src: string, ancho: number): string {
  if (!NUESTRA.test(src)) return src
  const pide = ancho * Math.min(2, typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1)
  const w = [640, 828, 1200, 1800].find(x => x >= pide) ?? 1800 // = deviceSizes de next.config.ts
  return `/_next/image?url=${encodeURIComponent(src)}&w=${w}&q=75`
}

// <img> de una foto de posada. Si la versión ligera falla (por ejemplo, al agotar el cupo mensual
// de Vercel), carga la original: nunca se queda sin foto.
export default function FotoPosada({ src, sizes, alt, ...rest }: { src: string; sizes: string; alt: string } & Omit<ImgHTMLAttributes<HTMLImageElement>, 'src' | 'srcSet' | 'sizes' | 'alt'>) {
  const [fallo, setFallo] = useState<string | null>(null)
  const img = useRef<HTMLImageElement>(null)
  // Si falló antes de que React tomara el control de la página, onError no llega. Las diferidas
  // (lazy) no cuentan: antes de descargarse parecen fallidas sin serlo.
  useEffect(() => {
    const el = img.current
    if (el && el.loading !== 'lazy' && el.srcset && el.currentSrc && el.complete && el.naturalWidth === 0) setFallo(src)
  }, [src])
  const f = fallo === src ? { src } : fotoLigera(src, sizes)
  return (
    <img
      {...rest} {...f} alt={alt}
      onError={() => setFallo(src)}
      ref={img}
    />
  )
}
