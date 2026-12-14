// Una vez (14 dic 2026), pedido por el dueño: acomodar y publicar el apartamento de "apartplayasvzla"
// (Chichiriviche) como alquiler completo, con el nombre "Apartamento en Chichiriviche".
// Por defecto SOLO MUESTRA. Uso: npx tsx --env-file=<prod.env> scripts/oneoff-2026-12-apartamento.ts [--send]
import { eq, ilike } from 'drizzle-orm'
import { getDb } from '../lib/db'
import { posadas, users } from '../lib/db/schema'
import { getRooms } from '../lib/pms'
import { roomOffers } from '../lib/canales'
import { cancellationPolicy } from '../lib/cancellation'
import { retireDemoFor } from '../lib/demo'
import { emailHostPosadaApproved } from '../lib/email'
import { enVenezuela } from '../components/UbicacionPicker'

const SEND = process.argv.includes('--send')

async function main() {
  const db = getDb()
  console.log(SEND ? '>>> MODO ENVÍO' : '>>> MODO PRUEBA (no se cambia nada)')
  const [p] = await db.select().from(posadas).where(ilike(posadas.nombre, '%apartplaya%'))
  if (!p) throw new Error('No encontré la posada')
  console.log(`id ${p.id} · ${p.status} · ${p.alojamiento} · tipo ${p.tipo} · $${p.precio}/noche · ${p.capacidad} pers. · dorm ${p.dormitorios} · baños ${p.banos}`)
  console.log(`ubicación ${p.lat}, ${p.lng} · en Venezuela: ${enVenezuela(p.lat, p.lng)} · fotos ${p.imgs.length} · dirección: ${p.direccion ? 'sí' : 'no'}`)
  console.log(`cancelación: ${cancellationPolicy(p.politicas) ?? 'NO TIENE'} · métodos: ${(p.metodoPago ?? []).join(', ')}`)
  const sinContacto = !/\b\d{4}[-\s]?\d{7}\b|@|whatsapp|instagram/i.test(p.descripcion)
  console.log(`descripción sin contactos: ${sinContacto}`)
  if (!SEND) return

  // Alquiler completo: un apartamento para 6 (1 habitación con literas y 1 baño, según su descripción).
  const [u] = await db.update(posadas).set({
    nombre: 'Apartamento en Chichiriviche', tipo: 'Apartamento de playa', alojamiento: 'casa',
    habitaciones: 1, capacidad: Math.max(p.capacidad, 6), dormitorios: p.dormitorios ?? 1, banos: p.banos ?? 1,
    status: 'active', reviewNotes: null, updatedAt: new Date(),
  }).where(eq(posadas.id, p.id)).returning()
  const rooms = await getRooms(u) // crea la unidad "Casa completa" que usa el calendario
  console.log('unidades en el calendario:', rooms.map(r => `${r.name} (${r.capacity} pers., $${r.precio ?? u.precio})`).join('; '))
  const offers = await roomOffers(u, '2027-01-08', '2027-01-10')
  console.log('se puede reservar 8→10 ene:', offers.map(o => `${o.label} $${o.precio} libres ${o.libres}`).join('; '))
  await retireDemoFor(u.id)
  if (u.hostId) {
    const [h] = await db.select({ email: users.email, name: users.name }).from(users).where(eq(users.id, u.hostId))
    if (h) console.log('correo de publicada:', await emailHostPosadaApproved({ hostEmail: h.email, hostName: h.name, posadaNombre: u.nombre, slug: u.slug }))
  }
  console.log('publicada:', u.slug)
}

main().then(() => process.exit(0)).catch(e => { console.error('ERROR', e); process.exit(1) })
