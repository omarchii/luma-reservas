/*
 * Lo que el despliegue (scripts/release.ts) revisa de los puestos justo después de migrar. El aviso de «quedaron sin
 * puesto» ya no existe (2026-12-13, decisión del usuario): toda cuenta lleva puesto salvo Soporte, y la base lo obliga
 * (CHECK `user_con_puesto`, migración 0026), así que si quedara una, la migración falla y frena el despliegue. La fila
 * `puestos.quedaron_sin_puesto` que dejó la migración 0024 en system_state ya nadie la lee.
 *
 * Solo del servidor, pero sin `import 'server-only'`: lo importa scripts/release.ts, que corre con tsx fuera de Next, y
 * ese paquete truena fuera de un componente de servidor.
 */
import { eq, sql } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { puesto } from '@/db/schema';
import { isPgCode } from '@/lib/errors';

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

/**
 * Si la migración falló por la regla `user_con_puesto` (23514: quedan cuentas sin puesto que no son Soporte), la línea que
 * el despliegue escribe además del error, con qué lectura dice cuáles son; si fue otra cosa, null. Un 23514 de otra regla
 * CHECK no cuenta: el error de Postgres trae en `constraint` el nombre de la que frenó, y se busca en sus causas (el
 * migrador puede envolverlo). La lectura la corre el usuario, nunca el despliegue ni un agente.
 */
export function pistaSiQuedanSinPuesto(err: unknown): string | null {
  if (!violaUserConPuesto(err)) return null;
  return '[release] hay cuentas sin puesto (la regla user_con_puesto no las deja): para saber cuáles, corre scripts/diag-puestos-prod-sin-puesto.ts';
}

function violaUserConPuesto(err: unknown): boolean {
  let e: unknown = err;
  for (let i = 0; e && i < 5; i++) {
    if ((e as { code?: unknown }).code === '23514') return (e as { constraint?: unknown }).constraint === 'user_con_puesto';
    e = (e as { cause?: unknown }).cause;
  }
  return false;
}
