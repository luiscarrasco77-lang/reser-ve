// Una vez (14 dic 2026), pedido por el dueño: publicar Casa molinagroup con su oferta de fin de semana
// ($250 llegada viernes / salida domingo) y Posada Aruma con su ubicación según la dirección que escribió.
// Por defecto SOLO MUESTRA. Uso: npx tsx --env-file=<prod.env> scripts/oneoff-2026-12-aprobar.ts [--send]
import { eq, ilike } from 'drizzle-orm'
import { getDb } from '../lib/db'
import { posadas, users } from '../lib/db/schema'
import { parseOfertas, precioEstadia } from '../lib/ofertas'
import { retireDemoFor } from '../lib/demo'
import { emailHostPosadaApproved } from '../lib/email'

const SEND = process.argv.includes('--send')

async function geocode(q: string) {
  const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q)}&countrycodes=ve&format=json&limit=3`
  const r = await fetch(url, { headers: { 'User-Agent': 'RESER-VE/1.0 (https://reser-ve.com)' } })
  return (await r.json()) as { lat: string; lon: string; display_name: string }[]
}

async function aprobar(id: number, set: Partial<typeof posadas.$inferInsert>) {
  const db = getDb()
  const [p] = await db.update(posadas).set({ ...set, status: 'active', reviewNotes: null, updatedAt: new Date() }).where(eq(posadas.id, id)).returning()
  await retireDemoFor(p.id)
  if (p.hostId) {
    const [h] = await db.select({ email: users.email, name: users.name }).from(users).where(eq(users.id, p.hostId))
    if (h) console.log('   correo de publicada:', await emailHostPosadaApproved({ hostEmail: h.email, hostName: h.name, posadaNombre: p.nombre, slug: p.slug }))
  }
}

async function main() {
  const db = getDb()
  console.log(SEND ? '>>> MODO ENVÍO' : '>>> MODO PRUEBA (no se cambia nada)')

  const [casa] = await db.select().from(posadas).where(ilike(posadas.nombre, '%molinagroup%'))
  if (!casa) throw new Error('No encontré Casa molinagroup')
  const ofertas = parseOfertas({ finde: { precio: 250 } }, casa.alojamiento === 'casa')
  const prueba = precioEstadia(casa.precio, '2026-12-18', 2, ofertas)
  console.log(`\n[Casa molinagroup] id ${casa.id} · ${casa.status} · ${casa.alojamiento} · $${casa.precio}/noche · ${casa.precioModo}`)
  console.log('   descripción:', (casa.descripcion.match(/.{0,80}(fin de semana|250|25%).{0,80}/i)?.[0] ?? '(sin mención)').replace(/\s+/g, ' '))
  console.log('   oferta:', JSON.stringify(ofertas), `· vie 18 → dom 20 dic: $${prueba.base} → $${prueba.total}`)
  if (casa.alojamiento !== 'casa') console.log('   ⚠ no es casa completa: el precio fijo de fin de semana no se aplica')
  if (SEND && ofertas.finde) await aprobar(casa.id, { ofertas })

  const [aruma] = await db.select().from(posadas).where(ilike(posadas.nombre, '%aruma%'))
  if (!aruma) throw new Error('No encontré Posada Aruma')
  console.log(`\n[Posada Aruma] id ${aruma.id} · ${aruma.status} · punto actual ${aruma.lat}, ${aruma.lng}`)
  let hit = null as null | { lat: string; lon: string; display_name: string }
  for (const q of ['Calle Camino Real, Playa El Agua', 'Boulevard Playa El Agua', 'Playa El Agua, Nueva Esparta']) {
    const r = await geocode(q)
    if (r.length) { hit = r[0]; console.log(`   «${q}» → ${r[0].lat}, ${r[0].lon} · ${r[0].display_name.slice(0, 90)}`); break }
    await new Promise(r => setTimeout(r, 1100))
  }
  if (!hit) throw new Error('No encontré la dirección de Aruma')
  if (SEND) await aprobar(aruma.id, { lat: Number(hit.lat), lng: Number(hit.lon) })
}

main().then(() => process.exit(0)).catch(e => { console.error('ERROR', e); process.exit(1) })
