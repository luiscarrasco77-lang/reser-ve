import { NextRequest, NextResponse } from 'next/server'
import { getOwnedPosada } from '@/lib/host-auth'
import { getRooms, listReservations } from '@/lib/pms'
import { isRangeAvailable } from '@/lib/availability'
import { extractReservations, IMPORT_SOURCES, MAX_FILES, MAX_FILE_BYTES, MAX_TEXT_CHARS } from '@/lib/import-ai'

export const maxDuration = 120

const DATE = /^\d{4}-\d{2}-\d{2}$/
const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim()

// Lee lo que manda el posadero y devuelve reservas propuestas (no guarda nada).
// FormData: posada, text, files[] (xlsx, csv, txt, pdf, imágenes).
export async function POST(req: NextRequest) {
  const form = await req.formData().catch(() => null)
  if (!form) return NextResponse.json({ error: 'Envío inválido' }, { status: 400 })
  const p = await getOwnedPosada(form.get('posada'))
  if (!p) return NextResponse.json({ error: 'No encontrada' }, { status: 404 })

  const text = String(form.get('text') ?? '').slice(0, MAX_TEXT_CHARS)
  const files = form.getAll('files').filter((f): f is File => typeof f === 'object' && f !== null && 'arrayBuffer' in f).slice(0, MAX_FILES)
  if (files.some(f => f.size > MAX_FILE_BYTES)) return NextResponse.json({ error: 'Cada archivo puede pesar hasta 8 MB' }, { status: 400 })
  if (!text.trim() && files.length === 0) return NextResponse.json({ error: 'Pega el texto o sube un archivo' }, { status: 400 })

  const rooms = await getRooms(p)
  const today = new Date(Date.now() - 4 * 3600_000).toISOString().slice(0, 10)
  let result
  try {
    result = await extractReservations(
      { text, files: await Promise.all(files.map(async f => ({ name: f.name, type: f.type, data: await f.arrayBuffer() }))) },
      { today, rooms: rooms.map(r => r.name) },
    )
  } catch (e) {
    console.error('import-ai', e)
    return NextResponse.json({ error: 'No pude analizar lo que enviaste. Prueba de nuevo o con menos archivos.' }, { status: 502 })
  }

  // Reservas que ya están en el calendario: para avisar de posibles duplicados.
  const shift = (d: string, y: number) => `${Number(d.slice(0, 4)) + y}${d.slice(4)}`
  const existing = await listReservations(p, shift(today, -1), shift(today, 3)).catch(() => [])
  const proposals = await Promise.all(result.reservas.map(async (r, i) => {
    const okDates = DATE.test(r.llegada) && DATE.test(r.salida) && r.salida > r.llegada
    // Habitaciones mencionadas → ids (por nombre o por número).
    const roomIds: number[] = []
    for (const name of r.habitaciones) {
      const n = norm(name)
      const hit = rooms.find(x => norm(x.name) === n) ?? rooms.find(x => norm(x.name).includes(n) || n.includes(norm(x.name)))
        ?? (/^\d+$/.test(n) ? rooms.find(x => norm(x.name).replace(/\D/g, '') === n) : undefined)
      if (hit && !roomIds.includes(hit.id)) roomIds.push(hit.id)
    }
    const count = roomIds.length || Math.min(p.habitaciones, Math.max(1, r.cantidadHabitaciones ?? 1))
    const problems: string[] = []
    if (!okDates) problems.push('Revisa las fechas')
    if (!r.huesped.trim()) problems.push('Falta el nombre del huésped')
    if (r.habitaciones.length > roomIds.length) problems.push(`No encontré la habitación "${r.habitaciones.filter((_, k) => k >= roomIds.length).join(', ')}"`)
    const dup = okDates ? existing.find(e => e.start === r.llegada && e.end === r.salida && norm(e.guestName || '') === norm(r.huesped)) : undefined
    if (dup) problems.push('Parece que ya está en tu calendario')
    if (okDates && !dup && !(await isRangeAvailable(p, r.llegada, r.salida, count).catch(() => true))) problems.push('No quedan habitaciones libres en esas fechas')
    return {
      id: i,
      guestName: r.huesped.trim(), start: okDates ? r.llegada : '', end: okDates ? r.salida : '',
      roomIds, rooms: count, guests: r.personas ?? null, totalUsd: r.totalUsd ?? null,
      source: IMPORT_SOURCES.includes(r.canal) ? r.canal : 'otro',
      guestPhone: r.telefono ?? '', guestEmail: r.email ?? '', note: r.nota ?? '',
      confidence: r.confianza, doubt: r.duda ?? '', problems, duplicate: !!dup,
    }
  }))
  return NextResponse.json({ proposals, notices: result.avisos, rooms: rooms.map(r => ({ id: r.id, name: r.name })) })
}
