import type { T } from './i18n'

// Texto de valoración: "★ 4.8 · 12 reseñas", "Nueva" si aún no tiene reseñas verificadas,
// o "Posada de ejemplo" si es del catálogo de demostración (no es un alojamiento real).
export function ratingText(rating: number, reviews: number, short = false, t: T = s => s, isDemo = false): string {
  if (isDemo) return short ? t('Ejemplo') : t('Posada de ejemplo')
  if (!reviews) return short ? t('Nueva') : t('Nueva en RESER-VE')
  return short ? `★ ${rating} (${reviews})` : `★ ${rating} · ${t(reviews === 1 ? '{n} reseña' : '{n} reseñas', { n: reviews })}`
}
