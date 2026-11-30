import { generateText, Output, type FilePart, type ImagePart } from 'ai'
import { z } from 'zod'
import ExcelJS from 'exceljs'
import { AI_MODEL } from './constants'
import { CHANNEL_KEYS } from './channels'

// Asistente de importación: el posadero pega o sube lo que tenga (texto, Excel, CSV, PDF,
// fotos de una libreta o de un chat) y la IA devuelve una lista de reservas para revisar.
// Nada se guarda aquí: el posadero confirma cada reserva y se crea con /api/host/reservations.

export const IMPORT_SOURCES = CHANNEL_KEYS.filter(k => !['reserve', 'google', 'cerrado'].includes(k))

export const MAX_FILES = 5
export const MAX_FILE_BYTES = 8 * 1024 * 1024
export const MAX_TEXT_CHARS = 60_000

const Reserva = z.object({
  huesped: z.string().describe('Nombre del huésped tal como aparece. Vacío si no hay nombre.'),
  llegada: z.string().describe('Fecha de llegada AAAA-MM-DD'),
  salida: z.string().describe('Fecha de salida (día en que se va) AAAA-MM-DD'),
  habitaciones: z.array(z.string()).describe('Nombres o números de habitación mencionados, tal cual. Vacío si no se dice.'),
  cantidadHabitaciones: z.number().int().nullable().describe('Cuántas habitaciones ocupa si se dice y no hay nombres; null si no se sabe'),
  personas: z.number().int().nullable(),
  totalUsd: z.number().nullable().describe('Importe total en dólares si aparece en dólares; null si no o si está en otra moneda'),
  canal: z.string().describe(`Por dónde llegó: uno de ${IMPORT_SOURCES.join(', ')}. "otro" si no se sabe.`),
  telefono: z.string().nullable(),
  email: z.string().nullable(),
  nota: z.string().nullable().describe('Lo demás útil (anticipo, peticiones, moneda original) en una frase corta'),
  confianza: z.enum(['alta', 'media', 'baja']),
  duda: z.string().nullable().describe('Qué no está claro y el posadero debería revisar; null si todo está claro'),
})
const Resultado = z.object({
  reservas: z.array(Reserva),
  avisos: z.array(z.string()).describe('Cosas que no pudiste leer o que ignoraste (cancelaciones, filas sin fecha…), en frases cortas'),
})
export type ReservaIA = z.infer<typeof Reserva>

const SYSTEM = (today: string, rooms: string[]) => `Eres el asistente de RESER-VE que pasa reservas de una posada venezolana a su calendario.
El posadero te manda lo que tenga: mensajes de WhatsApp, una libreta fotografiada, un Excel, un PDF, texto suelto. Extrae SOLO reservas de alojamiento.

Reglas:
- Hoy es ${today} (hora de Venezuela). Si una fecha no trae año, usa la próxima vez que ocurra a partir de hoy (si ya pasó este año, el año siguiente), salvo que el contexto diga otra cosa.
- Formatos de fecha venezolanos: día/mes/año (12/03 es 12 de marzo). "del 12 al 15" = llega el 12 y sale el 15. Si solo dan noches, salida = llegada + noches.
- "salida" es el día en que el huésped se va (no la última noche).
- No inventes nada: si un dato no aparece, déjalo vacío o null. Si dudas de una fecha o de quién es la reserva, ponlo en "duda" y baja la confianza.
- Ignora reservas canceladas y menciónalas en "avisos".
- Habitaciones de esta posada: ${rooms.length ? rooms.join(', ') : 'sin nombres cargados'}. Copia el nombre o número que se mencione tal cual.
- Montos: totalUsd solo si está en dólares. Si está en bolívares u otra moneda, déjalo null y anótalo en "nota".
- Canal: whatsapp, instagram, facebook, telefono, presencial, booking, airbnb, expedia, vrbo, hostelworld, agencia u otro.
- Responde en español.`

// Hoja de cálculo → texto CSV por hoja (las IAs leen mejor el texto plano que el archivo).
async function spreadsheetToText(buf: ArrayBuffer, name: string, isCsv: boolean): Promise<string> {
  const wb = new ExcelJS.Workbook()
  if (isCsv) return new TextDecoder().decode(buf)
  await wb.xlsx.load(buf as unknown as Parameters<typeof wb.xlsx.load>[0])
  const out: string[] = []
  wb.eachSheet(ws => {
    out.push(`# Hoja: ${ws.name}`)
    ws.eachRow({ includeEmpty: false }, row => {
      const vals = (row.values as unknown[]).slice(1).map(v => {
        if (v == null) return ''
        if (v instanceof Date) return v.toISOString().slice(0, 10)
        if (typeof v === 'object') {
          const o = v as { text?: string; result?: unknown; richText?: { text: string }[] }
          if (o.richText) return o.richText.map(r => r.text).join('')
          if (o.result instanceof Date) return o.result.toISOString().slice(0, 10)
          return String(o.text ?? o.result ?? '')
        }
        return String(v)
      })
      out.push(vals.map(s => s.includes(',') ? `"${s.replace(/"/g, '""')}"` : s).join(','))
    })
  })
  return `Archivo: ${name}\n${out.join('\n')}`
}

export type ImportInput = { text: string; files: { name: string; type: string; data: ArrayBuffer }[] }

export async function extractReservations(input: ImportInput, ctx: { today: string; rooms: string[] }) {
  const parts: (FilePart | ImagePart)[] = []
  const textChunks: string[] = []
  if (input.text.trim()) textChunks.push(input.text.trim())
  const skipped: string[] = []
  for (const f of input.files) {
    const lower = f.name.toLowerCase()
    if (/\.(xlsx|xlsm)$/.test(lower) || f.type.includes('spreadsheetml')) textChunks.push(await spreadsheetToText(f.data, f.name, false))
    else if (/\.csv$/.test(lower) || f.type === 'text/csv') textChunks.push(await spreadsheetToText(f.data, f.name, true))
    else if (/\.(txt|md)$/.test(lower) || f.type.startsWith('text/')) textChunks.push(`Archivo: ${f.name}\n${new TextDecoder().decode(f.data)}`)
    else if (f.type === 'application/pdf' || lower.endsWith('.pdf')) parts.push({ type: 'file', data: new Uint8Array(f.data), mediaType: 'application/pdf', filename: f.name })
    else if (f.type.startsWith('image/')) parts.push({ type: 'image', image: new Uint8Array(f.data), mediaType: f.type })
    else skipped.push(f.name)
  }
  const text = textChunks.join('\n\n').slice(0, MAX_TEXT_CHARS)
  if (!text && parts.length === 0) return { reservas: [] as ReservaIA[], avisos: skipped.map(n => `No pude leer ${n}. Envíalo como Excel (.xlsx), CSV, PDF, foto o texto.`) }
  const content = [...(text ? [{ type: 'text' as const, text }] : []), ...parts]
  const { output } = await generateText({
    model: AI_MODEL,
    system: SYSTEM(ctx.today, ctx.rooms),
    messages: [{ role: 'user', content }],
    output: Output.object({ schema: Resultado }),
  })
  return {
    reservas: output.reservas.slice(0, 200),
    avisos: [...output.avisos, ...skipped.map(n => `No pude leer ${n}. Envíalo como Excel (.xlsx), CSV, PDF, foto o texto.`)],
  }
}
