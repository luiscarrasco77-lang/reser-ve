// Ejecuta un archivo .sql (sentencias separadas por ";") contra DATABASE_URL.
// Uso: DATABASE_URL=… npx tsx scripts/run-sql.ts scripts/migrate-XXXX.sql
import { neon } from '@neondatabase/serverless'
import { readFileSync } from 'fs'

const file = process.argv[2]
if (!file) { console.error('Falta el archivo .sql'); process.exit(1) }
const sql = neon(process.env.DATABASE_URL!)
const stmts = readFileSync(file, 'utf8').split('\n').filter(l => !l.trim().startsWith('--')).join('\n').split(';').map(s => s.trim()).filter(Boolean)
;(async () => {
  for (const s of stmts) { await sql.query(s); console.log('ok:', s.split('\n')[0].slice(0, 70)) }
})().catch(e => { console.error('ERROR', e.message); process.exit(1) })
