import { sql } from 'drizzle-orm';
import type { Db, Tx } from '@/db';
import { inBookingTx } from '@/lib/booking/core';

/*
 * El candado del pago. `share row exclusive` deja leer y no choca con las llaves que apuntan a `nomina_cierre`; dos que
 * escriben van en fila. Va de primera instrucción: en `repeatable read` la vista se congela con el primer SELECT o cambio,
 * y LOCK TABLE no la congela (https://www.postgresql.org/docs/17/sql-lock.html, leída el 2026-12-29).
 */
export function enNomina<T>(db: Pick<Db, 'transaction'>, fn: (tx: Tx) => Promise<T>, opts: { instante?: boolean } = {}): Promise<T> {
  const conCandado = async (tx: Tx) => {
    await tx.execute(sql`lock table nomina_cierre in share row exclusive mode`);
    return fn(tx);
  };
  // `inBookingTx` repite con 40001 y 40P01; el nivel se pone aquí para no tocar core.ts.
  const base = opts.instante ? { transaction: ((f: (tx: Tx) => Promise<T>) => db.transaction(f, { isolationLevel: 'repeatable read' })) as Db['transaction'] } : db;
  return inBookingTx(base, conCandado);
}
