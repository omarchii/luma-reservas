/*
 * Quiénes quedaron sin puesto con la migración de los puestos (plan de Ajustes, A2; spec del panel, sección 9,
 * «Servidor › Migración»). La migración los anota en system_state con `avisadoAt` nulo, y el despliegue
 * (scripts/release.ts) escribe sus nombres en el registro una sola vez.
 *
 * Solo del servidor, pero sin `import 'server-only'`: lo importa scripts/release.ts, que corre con tsx fuera de Next, y
 * ese paquete truena fuera de un componente de servidor.
 */
import { eq, sql } from 'drizzle-orm';
import type { Db, DbOrTx } from '@/db';
import { puesto, systemState } from '@/db/schema';
import { isPgCode } from '@/lib/errors';
import { writeState, type StateKey } from '@/lib/system-state';

export const SIN_PUESTO_KEY: StateKey = 'puestos.quedaron_sin_puesto';
export type QuedoSinPuesto = { id: string; nombre: string; puestoAntes: string | null; activa: boolean };
type Estado = { cuentas?: QuedoSinPuesto[]; avisadas?: number; avisadoAt?: string | null };

/**
 * Justo después de runMigrations (release.ts): los tres de siempre tienen que estar. Si faltan, o si no existe la tabla
 * (42P01: la migración de los puestos no corrió), el despliegue no sigue: release sale con 1 y la versión de antes sigue.
 */
export async function comprobarPuestosDeSiempre(db: DbOrTx): Promise<void> {
  const [{ n }] = await db
    .select({ n: sql<number>`count(*)::int` })
    .from(puesto)
    .where(eq(puesto.deSiempre, true))
    .catch((err: unknown) => {
      if (isPgCode(err, '42P01')) throw new Error('[release] la migración de los puestos no corrió: no existe la tabla puesto', { cause: err });
      throw err;
    });
  if (n !== 3) throw new Error(`[release] faltan puestos de siempre: hay ${n} de 3`);
}

function renglon(c: QuedoSinPuesto): string {
  const antes = c.puestoAntes === null ? 'ya estaba sin puesto' : `su puesto era «${c.puestoAntes}»`;
  return `${c.nombre} (${antes}; ${c.activa ? 'activa' : 'desactivada'})`;
}

/**
 * Los renglones que escribe ahora en el registro del despliegue, uno por cuenta: «Ana (su puesto era «x»; activa)».
 * [] si no hay o ya se avisó. Marca `avisadoAt`, también cuando la lista viene vacía, y borra los nombres: quedan solo
 * en el registro de ese despliegue, y en system_state solo cuántas eran (`avisadas`). Bloquea la fila: dos despliegues a
 * la vez no escriben dos veces.
 */
export async function avisarQuedaronSinPuesto(db: Db): Promise<string[]> {
  return db.transaction(async (tx) => {
    const [fila] = await tx.select({ value: systemState.value }).from(systemState).where(eq(systemState.key, SIN_PUESTO_KEY)).for('update');
    if (!fila) return [];
    const estado = fila.value as Estado;
    if (estado.avisadoAt) return [];
    const cuentas = Array.isArray(estado.cuentas) ? estado.cuentas : [];
    await writeState(tx, SIN_PUESTO_KEY, { cuentas: [], avisadas: cuentas.length, avisadoAt: new Date().toISOString() });
    return cuentas.map(renglon);
  });
}
