import { and, asc, eq, ne, sql } from 'drizzle-orm';
import { alias, type AnyPgColumn } from 'drizzle-orm/pg-core';
import type { DbOrTx, Tx } from '@/db';
import { packageType, student, studentPackage } from '@/db/schema';
import { UserFacingError } from '@/lib/errors';

/*
 * La clase muestra es una vez por persona (decidido por el usuario el 2026-12-08): por cuenta (`grantPackageTx`, por tipo)
 * y por celular. Con otro correo u otra cuenta de Google la misma persona es otra alumna; el celular es obligatorio para
 * reservar y se guarda siempre igual, pero no es único ni se verifica: se comparan solo sus dígitos, para que el formato no
 * importe. Sin celular no se compara. Cuenta también la dada de baja (`active` en false): ya la tomó. Sin índice: con
 * pocas alumnas basta recorrer la tabla. Lo lee también `precios.ts`, que llega a un componente de cliente: aquí solo
 * drizzle, el esquema y `errors.ts` (que no importa nada).
 */

/** Los dígitos de un celular, en SQL (como `buscarAlumnas`): «+52 998 214 5530» y «529982145530» dan lo mismo. */
const digitos = (c: AnyPgColumn) => sql`regexp_replace(coalesce(${c}, ''), '[^0-9]', '', 'g')`;

/**
 * El candado del celular de la alumna (`pg_advisory_xact_lock` por sus dígitos), para dar la muestra: dos cuentas con el
 * mismo celular que la toman a la vez van una detrás de la otra, y la segunda ya ve el paquete de la primera (menor 4 de
 * la revisión de la rama de la 2b). Sin celular no hay nada que comparar ni candado. Va después de bloquear a la alumna
 * (`lockStudent`, que además impide que su celular cambie en medio) y es el último del orden: quien lo espera solo tiene
 * a su alumna (y, al llegar sin reserva, su clase, bloqueada antes), que quien lo tiene no pide; así no hay interbloqueo.
 * Su llave, `luma:muestra.celular:<dígitos>`, no choca con las de los demás candados. Sirve porque la transacción es read
 * committed: al soltarse, la consulta de después ya ve el paquete de la otra (con repeatable read dejaría de servir).
 */
export async function candadoCelularMuestra(tx: Tx, studentId: string): Promise<void> {
  const [r] = await tx.select({ d: digitos(student.phone) }).from(student).where(eq(student.id, studentId));
  const d = (r?.d as string | undefined) ?? '';
  if (d) await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`luma:muestra.celular:${d}`}))`);
}

/** Para el equipo con «Ver las alumnas», al dar la muestra (vendida o de cortesía) a quien ya la tomó con otra cuenta. A nadie más: trae el nombre de otra. */
export const muestraOtraCuenta = (nombre: string) => `Ya tomó la clase muestra con otra cuenta (mismo celular): ${nombre}.`;
/** Lo mismo, sin nombrar a nadie: para la alumna (y el texto de siempre del error) y para quien vende sin «Ver las alumnas». */
export const MUESTRA_YA_USADA = 'La clase muestra ya se usó con este celular.';

/**
 * `grantPackageTx` se niega a dar la muestra porque otra cuenta con el mismo celular ya la tomó (revisión de calidad,
 * I-2). Su texto es el de la alumna, que no nombra a nadie; `otra` lleva la otra cuenta para quien la atrape y decida
 * qué enseñar: la venta del equipo (`venderEnTx`) la cambia por `muestraOtraCuenta(otra.nombre)`, la de la ficha, solo a
 * quien tiene «Ver las alumnas» (sin él, `MUESTRA_YA_USADA`; el usuario, 2026-12-09); las acciones de la alumna
 * (`runAlumnaAction`) dan siempre `MUESTRA_YA_USADA`. El cobro en línea del 3 la atrapa por su clase, nunca por su texto (y
 * revisa la muestra antes de cobrar).
 */
export class MuestraOtraCuentaError extends UserFacingError {
  constructor(readonly otra: { id: string; nombre: string }) {
    super(MUESTRA_YA_USADA);
    this.name = 'MuestraOtraCuentaError';
  }
}

/**
 * Otra cuenta con los mismos dígitos de celular que ya tuvo la clase muestra, o null. Su nombre, como lo arma `nombreDe`
 * para el equipo (nombre y apellido). Si hay varias, la primera por nombre.
 */
export async function muestraConMismoCelular(db: DbOrTx, studentId: string): Promise<{ id: string; nombre: string } | null> {
  const otra = alias(student, 'otra');
  const [r] = await db
    .select({ id: otra.id, name: otra.name, lastName: otra.lastName })
    .from(student)
    .innerJoin(otra, and(ne(otra.id, student.id), sql`${digitos(otra.phone)} = ${digitos(student.phone)}`))
    .innerJoin(studentPackage, eq(studentPackage.studentId, otra.id))
    .innerJoin(packageType, and(eq(packageType.id, studentPackage.typeId), eq(packageType.isTrial, true)))
    .where(and(eq(student.id, studentId), sql`${digitos(student.phone)} <> ''`))
    .orderBy(asc(otra.name), asc(otra.lastName), asc(otra.id))
    .limit(1);
  return r ? { id: r.id, nombre: `${r.name} ${r.lastName}`.trim() || 'una alumna' } : null;
}
