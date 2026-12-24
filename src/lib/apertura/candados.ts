import { sql } from 'drizzle-orm';
import type { Tx } from '@/db';

/**
 * Los candados de la base (los disparadores que no dejan borrar ni editar el dinero y lo importado) se quitan solo aquí:
 * para la limpieza de antes de abrir y para borrar a una alumna que lo pide (decidido por el usuario, 2026-12-22). Ninguna
 * pantalla lo usa.
 */
export type Candado = { tabla: string; candado: string };

/** Cómo está cada candado: `O` es puesto, `D` es quitado. Lanza si alguno no existe. */
async function estadoDe(tx: Tx, c: Candado): Promise<string> {
  const { rows } = await tx.execute(
    sql`select tgenabled::text as estado from pg_trigger where not tgisinternal and tgname = ${c.candado} and tgrelid = to_regclass(${`public.${c.tabla}`})`,
  );
  const estado = (rows[0] as { estado?: string } | undefined)?.estado;
  if (!estado) throw new Error(`No existe el candado ${c.candado} en ${c.tabla}: no se tocó nada.`);
  return estado;
}

/**
 * Corre `hacer` sin esos candados y los vuelve a poner, todo en la transacción `tx`: si algo falla, se deshace también el
 * haberlos quitado. Las llaves entre tablas siguen puestas. Antes de ponerlos corre lo diferido (`SET CONSTRAINTS`): con
 * revisiones pendientes, Postgres no deja cambiar la tabla. Al final comprueba que todos quedaron puestos.
 */
export async function sinCandados<T>(tx: Tx, candados: readonly Candado[], hacer: () => Promise<T>): Promise<T> {
  for (const c of candados) {
    if ((await estadoDe(tx, c)) !== 'O') throw new Error(`El candado ${c.candado} de ${c.tabla} ya estaba quitado: revisa la base antes de seguir.`);
  }
  const cambiar = (c: Candado, que: 'DISABLE' | 'ENABLE') =>
    tx.execute(sql`alter table ${sql.identifier(c.tabla)} ${sql.raw(que)} trigger ${sql.identifier(c.candado)}`);
  for (const c of candados) await cambiar(c, 'DISABLE');
  const salida = await hacer();
  await tx.execute(sql`set constraints all immediate`);
  for (const c of candados) await cambiar(c, 'ENABLE');
  for (const c of candados) {
    if ((await estadoDe(tx, c)) !== 'O') throw new Error(`El candado ${c.candado} de ${c.tabla} no volvió a quedar puesto: se deshace todo.`);
  }
  return salida;
}
