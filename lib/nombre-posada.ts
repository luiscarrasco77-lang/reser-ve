// Ordena el nombre de una posada: quita espacios de más y, si está escrito TODO en mayúsculas o todo en
// minúsculas, lo pasa a formato de título («POSADA CASA DEL MAR» → «Posada Casa del Mar»).
// Si ya mezcla mayúsculas y minúsculas se respeta tal cual: lo escribió así a propósito.
const ENLACES = new Set(['de', 'del', 'y', 'e', 'en', 'a', 'al', 'con', 'para', 'por'])
const ARTICULOS = new Set(['el', 'la', 'los', 'las'])
const SIGLAS = /^(i{1,3}|iv|vi{0,3}|ix|xi{0,3}|th|ph)$/

const M = (s: string) => s.toLocaleUpperCase('es')
// Primera letra, tras guion, barra o comillas, y tras el apóstrofo de «D'Rocha».
const capital = (s: string) => s.replace(/(^|[-–/(«"“])(\p{L})/gu, (_, a: string, b: string) => a + M(b)).replace(/^(\p{L}['’])(\p{L})/u, (_, a: string, b: string) => a + M(b))

export function ordenarNombre(entrada: string): string {
  const nombre = entrada.replace(/\s+/g, ' ').trim()
  const letras = nombre.replace(/[^\p{L}]/gu, '')
  const mayus = letras === letras.toLocaleUpperCase('es')
  const minus = letras === letras.toLocaleLowerCase('es')
  if (!letras || (!mayus && !minus)) return nombre
  // Una sola palabra corta en mayúsculas suele ser una sigla o marca (KAI, ABC).
  if (mayus && letras.length <= 4 && !nombre.includes(' ')) return nombre
  const palabras = nombre.toLocaleLowerCase('es').split(' ')
  return palabras.map((p, i) => {
    if (/\d/.test(p) || SIGLAS.test(p)) return p.toLocaleUpperCase('es')
    const previa = palabras[i - 1]
    if (i > 0 && /[\p{L}\d]$/u.test(previa) && (ENLACES.has(p) || (ARTICULOS.has(p) && ENLACES.has(previa)))) return p
    return capital(p)
  }).join(' ')
}
