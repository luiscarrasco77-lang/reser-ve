// Ejemplos para Aurora que cambian solos con la fecha: siempre hablan de meses y temporadas
// que vienen (nunca de un mes que ya pasó).

const MES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

// Temporadas venezolanas (mes de inicio, 0 = enero) con su frase en español e inglés.
const TEMPORADAS: { m: number; es: string; en: string }[] = [
  { m: 1, es: 'Carnaval en la playa con amigos, 4 noches', en: 'Carnival at the beach with friends, 4 nights' },
  { m: 2, es: 'Semana Santa en la montaña, en familia', en: 'Easter week in the mountains with family' },
  { m: 6, es: 'Vacaciones de agosto con niños, playa y piscina', en: 'August holidays with kids, beach and pool' },
  { m: 11, es: 'Fin de año frente al mar, 2 personas', en: "New Year's by the sea, 2 people" },
]

export function auroraExamples(lang: 'es' | 'en', now = new Date()): string[] {
  const m = now.getMonth()
  const next = (m + 1) % 12
  const later = (m + 2) % 12
  const mes = (i: number) => (lang === 'en' ? MONTH[i] : MES[i])
  // La próxima temporada que todavía no ha empezado (o la de este mes si estamos en ella).
  const temporada = [...TEMPORADAS].sort((a, b) => ((a.m - m + 12) % 12) - ((b.m - m + 12) % 12))[0]
  return lang === 'en'
    ? [
        `5 days of beach and adventure in ${mes(later)}, 500 USDT budget`,
        temporada.en,
        `Romantic weekend by the sea in ${mes(next)}`,
        'I want to see Angel Falls and the tepuis, 6 days',
      ]
    : [
        `5 días entre playa y aventura en ${mes(later)}, presupuesto 500 USDT`,
        temporada.es,
        `Fin de semana romántico frente al mar en ${mes(next)}`,
        'Quiero ver el Salto Ángel y los tepuyes, 6 días',
      ]
}
