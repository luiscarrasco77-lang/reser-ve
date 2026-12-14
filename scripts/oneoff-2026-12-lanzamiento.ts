// Tareas de una vez tras el lanzamiento (diciembre 2026). Por defecto SOLO MUESTRA lo que haría.
// Uso: npx tsx --env-file=<prod.env> scripts/oneoff-2026-12-lanzamiento.ts [--send] [--only=opinion,ia,bienvenida,tickets]
//  · opinion:    correo pidiendo su opinión a los posaderos que ya enviaron su posada (y no la han dado).
//  · ia:         analiza con la IA todas las posadas reales y avisa a los posaderos de lo que les falta.
//  · bienvenida: mensaje de bienvenida con el 5% a los viajeros registrados en diciembre.
//  · tickets:    en tickets de soporte cuyo último mensaje es del usuario y es corto o poco claro,
//                Chigüi le pide con amabilidad que lo explique mejor.
import { and, asc, eq, gte, inArray, lt, ne } from 'drizzle-orm'
import { getDb } from '../lib/db'
import { conversations, feedback, messages, posadas, users } from '../lib/db/schema'
import { emailHostFeedbackRequest } from '../lib/email'
import { analyzePosada, avisarFaltantes } from '../lib/posada-ai-review'
import { sendWelcomePromoMessage } from '../lib/welcome'
import { generateVeraReply, getVeraUserId } from '../lib/vera'
import { PROMO_FROM, PROMO_UNTIL } from '../lib/promo'

const SEND = process.argv.includes('--send')
const only = (process.argv.find(a => a.startsWith('--only='))?.slice(7).split(',')) ?? ['opinion', 'ia', 'bienvenida', 'tickets']
const first = (n?: string | null) => (n ?? '').split(' ')[0]

async function main() {
  const db = getDb()
  console.log(SEND ? '>>> MODO ENVÍO' : '>>> MODO PRUEBA (no se envía nada)')

  if (only.includes('opinion')) {
    const ps = await db.select({ slug: posadas.slug, nombre: posadas.nombre, hostId: posadas.hostId, status: posadas.status }).from(posadas)
      .where(and(eq(posadas.isDemo, false), ne(posadas.status, 'draft')))
    const done = new Set((await db.select({ u: feedback.userId }).from(feedback)).map(r => r.u))
    const byHost = new Map<number, typeof ps[number]>()
    for (const p of ps) if (p.hostId && !done.has(p.hostId) && !byHost.has(p.hostId)) byHost.set(p.hostId, p)
    const hosts = byHost.size ? await db.select({ id: users.id, name: users.name, email: users.email, role: users.role }).from(users).where(inArray(users.id, [...byHost.keys()])) : []
    const list = hosts.filter(h => h.role !== 'admin')
    console.log(`\n[opinión] ${list.length} posaderos recibirían el correo:`)
    for (const h of list) {
      const p = byHost.get(h.id)!
      console.log(`  - ${first(h.name)} · ${p.nombre} (${p.status})`)
      if (SEND) console.log('    enviado:', await emailHostFeedbackRequest({ hostEmail: h.email, hostName: h.name, posadaNombre: p.nombre, slug: p.slug }))
    }
  }

  if (only.includes('ia')) {
    const ps = await db.select({ id: posadas.id, nombre: posadas.nombre, status: posadas.status, reviewNotes: posadas.reviewNotes }).from(posadas)
      .where(and(eq(posadas.isDemo, false), ne(posadas.status, 'draft')))
    console.log(`\n[ia] ${ps.length} posadas reales para analizar:`)
    for (const p of ps) {
      const r = await analyzePosada(p.id)
      if (!r) { console.log(`  - ${p.nombre}: la IA falló`); continue }
      const pausada = p.reviewNotes === 'Pausada por el posadero.'
      console.log(`  - ${p.nombre} (${p.status}) → ${r.veredicto} ${r.puntuacion}/10 · le falta: ${r.faltantes.length}${pausada ? ' · pausada por el posadero, no se le avisa' : ''}`)
      r.faltantes.forEach(f => console.log(`      · ${f.slice(0, 110)}`))
      if (SEND && r.faltantes.length && !pausada) console.log('    aviso:', await avisarFaltantes(p.id))
    }
  }

  if (only.includes('bienvenida')) {
    const veraId = await getVeraUserId()
    const us = await db.select({ id: users.id, name: users.name, email: users.email, role: users.role, createdAt: users.createdAt }).from(users)
      .where(and(eq(users.role, 'traveler'), gte(users.createdAt, new Date(PROMO_FROM)), lt(users.createdAt, new Date(PROMO_UNTIL)), ne(users.id, veraId)))
    // Quien ya tiene el mensaje (se registró con la versión nueva) no lo recibe otra vez.
    const yaTienen = new Set((await db.select({ u: conversations.userId }).from(conversations).where(eq(conversations.subject, 'Tu regalo de bienvenida: 5% en tu primera reserva'))).map(r => r.u))
    const list = us.filter(u => !yaTienen.has(u.id) && !/@reserve\.test$/i.test(u.email))
    console.log(`\n[bienvenida] ${list.length} viajeros registrados en diciembre recibirían el mensaje (Mensajes + correo):`)
    for (const u of list) {
      console.log(`  - ${first(u.name)} (${u.createdAt.toISOString().slice(0, 10)})`)
      if (SEND) console.log('    enviado:', !!(await sendWelcomePromoMessage(u, { email: true })))
    }
  }

  if (only.includes('tickets')) {
    const veraId = await getVeraUserId()
    const convs = await db.select().from(conversations).where(eq(conversations.type, 'support'))
    console.log(`\n[tickets] revisando ${convs.length} tickets de soporte…`)
    let n = 0
    for (const c of convs) {
      const hist = await db.select().from(messages).where(eq(messages.conversationId, c.id)).orderBy(asc(messages.createdAt))
      const visibles = hist.filter(m => m.senderRole !== 'internal')
      const last = visibles[visibles.length - 1]
      if (!last || last.senderRole === 'admin' || last.senderId === veraId) continue
      if (hist.some(m => m.senderRole === 'admin' && m.senderId !== veraId)) continue // ya lo lleva una persona
      const corto = last.body.trim().length < 60
      if (!corto) continue
      n++
      console.log(`  - #${c.id} «${c.subject.slice(0, 50)}»: "${last.body.trim().slice(0, 60)}"`)
      if (SEND) { await generateVeraReply(c.id); console.log('    Chigüi respondió') }
    }
    console.log(`  ${n} tickets con un último mensaje corto sin responder.`)
  }
}

main().then(() => process.exit(0)).catch(e => { console.error('ERROR', e); process.exit(1) })
