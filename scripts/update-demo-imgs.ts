// Actualiza SOLO las fotos de las posadas de ejemplo (isDemo) con las de lib/data.ts.
// No toca posadas reales, precios, estados ni nada más.  Uso: DATABASE_URL=… npx tsx scripts/update-demo-imgs.ts
import { neon } from '@neondatabase/serverless'
import { posadas } from '../lib/data'

const sql = neon(process.env.DATABASE_URL!)
;(async () => {
  let n = 0
  for (const p of posadas) {
    const r = await sql.query('UPDATE posadas SET imgs = $1::json, updated_at = now() WHERE slug = $2 AND is_demo = true RETURNING slug', [JSON.stringify(p.imgs), p.slug])
    n += r.length
  }
  console.log(`Fotos actualizadas en ${n} posadas de ejemplo (de ${posadas.length} en el catálogo).`)
})().catch(e => { console.error('ERROR', e.message); process.exit(1) })
