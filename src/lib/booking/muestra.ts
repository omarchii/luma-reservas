import { and, asc, eq, ne, sql } from 'drizzle-orm';
import { alias, type AnyPgColumn } from 'drizzle-orm/pg-core';
import type { DbOrTx } from '@/db';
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

/** Para el equipo, al dar la muestra (vendida o de cortesía) a quien ya la tomó con otra cuenta. Nunca a la alumna: trae el nombre de otra. */
export const muestraOtraCuenta = (nombre: string) => `Ya tomó la clase muestra con otra cuenta (mismo celular): ${nombre}.`;
/** Lo mismo, para la alumna (y su texto de siempre): sin nombrar a nadie. */
export const MUESTRA_YA_USADA = 'La clase muestra ya se usó con este celular.';

/**
 * `grantPackageTx` se niega a dar la muestra porque otra cuenta con el mismo celular ya la tomó (revisión de calidad,
 * I-2). Su texto es el de la alumna, que no nombra a nadie; `otra` lleva la otra cuenta para quien la atrape y decida
 * qué enseñar: la venta del equipo (`venderEnTx`) la cambia por `muestraOtraCuenta(otra.nombre)`, la de la ficha; las
 * acciones de la alumna (`runAlumnaAction`) dan siempre `MUESTRA_YA_USADA`. El cobro en línea del 3 la atrapa por su clase,
 * nunca por su texto (y revisa la muestra antes de cobrar).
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
