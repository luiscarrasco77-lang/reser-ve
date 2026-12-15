// Envía a los viajeros ya registrados en la promoción de bienvenida (2–31 dic 2026) el correo
// que confirma su 5% de descuento en la primera reserva.
//
// Uso:
//   npx tsx scripts/send-promo-5-email.ts            → solo cuenta destinatarios (no envía)
//   npx tsx scripts/send-promo-5-email.ts --enviar   → envía de verdad
//
// Por defecto solo a quien aceptó recibir correos (marketingOptIn). Con --todos incluye también
// a quien no lo aceptó (decídelo antes de enviar).
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs'
import { and, eq, gte, lt } from 'drizzle-orm'
import { getDb } from '../lib/db'
import { users } from '../lib/db/schema'
import { emailPromoConfirm } from '../lib/email'
import { PROMO_FROM, PROMO_UNTIL, WELCOME_PCT } from '../lib/promo'

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))
// Registro de enviados: si se corta (p. ej. límite diario del proveedor), al repetir no se duplica.
const LOG = 'private/promo-5-enviados.txt'

async function main() {
  const enviar = process.argv.includes('--enviar')
  const todos = process.argv.includes('--todos')

  const db = getDb()
  const all = await db
    .select({ email: users.email, name: users.name, optIn: users.marketingOptIn })
    .from(users)
    .where(and(
      eq(users.role, 'traveler'),
      gte(users.createdAt, new Date(PROMO_FROM)),
      lt(users.createdAt, new Date(PROMO_UNTIL)),
    ))

  const destinatarios = todos ? all : all.filter(u => u.optIn)
  console.log(`Viajeros registrados en la promoción: ${all.length}`)
  console.log(`Con correos aceptados: ${all.filter(u => u.optIn).length}`)
  console.log(`Destinatarios de este envío${todos ? ' (todos)' : ' (solo los que aceptan correos)'}: ${destinatarios.length}`)

  if (!enviar) {
    console.log(`\nNo se envió nada. Para enviar de verdad: npx tsx scripts/send-promo-5-email.ts${todos ? ' --todos' : ''} --enviar`)
    return
  }

  mkdirSync('private', { recursive: true })
  const yaEnviados = new Set(existsSync(LOG) ? readFileSync(LOG, 'utf8').split('\n').filter(Boolean) : [])
  const pendientes = destinatarios.filter(u => !yaEnviados.has(u.email))
  console.log(`Ya enviados antes: ${destinatarios.length - pendientes.length} · Pendientes: ${pendientes.length}`)
  let ok = 0
  let fallos = 0
  let seguidos = 0
  for (const u of pendientes) {
    const sent = await emailPromoConfirm({ email: u.email, name: u.name }).catch(() => false)
    if (sent) { ok++; seguidos = 0; appendFileSync(LOG, u.email + '\n') }
    else {
      fallos++; seguidos++
      console.error(`✗ No se pudo enviar a ${u.email}`)
      if (seguidos >= 3) { console.error('Se detiene tras 3 fallos seguidos (¿límite diario?). Repite el comando más tarde: no reenvía a quien ya lo recibió.'); break }
    }
    await sleep(600) // no superar el límite de envíos por segundo
  }
  console.log(`\nEnviados: ${ok} · Fallidos: ${fallos} · Descuento anunciado: ${WELCOME_PCT}%`)
}

main().then(() => process.exit(0)).catch(e => { console.error(e); process.exit(1) })
