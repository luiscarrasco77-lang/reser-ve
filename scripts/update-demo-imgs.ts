// Actualiza SOLO las fotos de las posadas de ejemplo (isDemo) con las de lib/data.ts.
// No toca posadas reales, precios, estados ni nada más.  Uso: DATABASE_URL=… npx tsx scripts/update-demo-imgs.ts
import { neon } from '@neondatabase/serverless'
import { posadas } from '../lib/data'

const stayImg = (id: string) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=1600&q=80`
// Demos que solo existen en la base de datos (no están en lib/data.ts): portada de hospedaje + una
// habitación delante de sus fotos actuales (los paisajes quedan después).
const SOLO_BD: Record<string, string[]> = {
  'posada-choroni': [stayImg('photo-1795638379318-2d93aa09762d'), stayImg('photo-1662385930165-49ebaa03b152')],
  'posada-chichiriviche': [stayImg('photo-1602002418211-9d76470fa71f'), stayImg('photo-1611971263023-105938ce12ed')],
}

const sql = neon(process.env.DATABASE_URL!)
;(async () => {
  let n = 0
  for (const p of posadas) {
    const r = await sql.query('UPDATE posadas SET imgs = $1::json, updated_at = now() WHERE slug = $2 AND is_demo = true RETURNING slug', [JSON.stringify(p.imgs), p.slug])
    n += r.length
  }
  for (const [slug, front] of Object.entries(SOLO_BD)) {
    const [row] = await sql.query('SELECT imgs FROM posadas WHERE slug = $1 AND is_demo = true', [slug]) as { imgs: string[] }[]
    if (!row) continue
    const rest = (row.imgs ?? []).filter(u => !front.includes(u))
    const r = await sql.query('UPDATE posadas SET imgs = $1::json, updated_at = now() WHERE slug = $2 AND is_demo = true RETURNING slug', [JSON.stringify([...front, ...rest]), slug])
    n += r.length
  }
  console.log(`Fotos actualizadas en ${n} posadas de ejemplo.`)
})().catch(e => { console.error('ERROR', e.message); process.exit(1) })
