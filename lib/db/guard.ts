import { sql, type SQL } from 'drizzle-orm'
import { getDb } from './index'

// Escrituras que no pueden pisarse (última habitación, reembolsos, pagos a posadas).
// En una sola transacción: 1) toma un candado con ese nombre, 2) comprueba que no haya conflicto
// y 3) escribe. Si dos peticiones llegan a la vez, la segunda espera y ve lo que hizo la primera.
// El driver HTTP de Neon no permite leer y decidir dentro de la transacción; por eso la
// comprobación provoca un error (división por cero) que la deshace entera.
export class Conflict extends Error {
  constructor() { super('conflict'); this.name = 'Conflict' }
}

const isAbort = (e: unknown): boolean => {
  for (let x = e as { code?: string; cause?: unknown } | undefined, i = 0; x && i < 5; x = x.cause as typeof x, i++) if (x.code === '22012') return true
  return false
}

export async function guarded<T = unknown>(lock: string, conflict: SQL, queries: unknown[]): Promise<T[]> {
  const db = getDb()
  try {
    const res = await db.batch([
      db.execute(sql`select pg_advisory_xact_lock(hashtext(${lock}))`),
      db.execute(sql`select 1 / (case when ${conflict} then 0 else 1 end) as ok`),
      ...queries,
    ] as unknown as Parameters<typeof db.batch>[0])
    return (res as unknown as T[]).slice(2)
  } catch (e) {
    if (isAbort(e)) throw new Conflict()
    throw e
  }
}
