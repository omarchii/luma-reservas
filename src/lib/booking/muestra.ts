import { and, asc, eq, isNull, ne, sql } from 'drizzle-orm';
import { alias, type AnyPgColumn } from 'drizzle-orm/pg-core';
import type { DbOrTx, Tx } from '@/db';
import { packageType, student, studentPackage } from '@/db/schema';
import { NOMBRE_BORRADA } from '@/lib/alumna-borrada';
import { UserFacingError } from '@/lib/errors';
import { conMarca } from './muestra-marcas';

/*
 * La clase muestra es una vez por persona (decidido por el usuario el 2026-12-08): por cuenta (`muestraTomadaTx`: un
 * paquete de muestra sin anular, 3a) y por celular. Con otro correo u otra cuenta de Google la misma persona es otra
 * alumna; el celular es obligatorio para reservar y se guarda siempre igual, pero no es único ni se verifica: se comparan
 * solo sus dígitos, para que el formato no importe. Sin celular no se compara. Cuenta también la dada de baja (`active`
 * en false): ya la tomó. Sin índice: con pocas alumnas basta recorrer la tabla. Lo lee también `precios.ts`, que llega a
 * un componente de cliente: aquí nada de `node:`. La que ya la tomó y pidió que la borraran cuenta por su marca
 * (`muestra-marcas.ts`): por correo en `muestraTomada` y por celular en `muestraConMismoCelular`.
 */

/** Los dígitos de un celular, en SQL (como `buscarAlumnas`): «+52 998 111 5530» y «529981115530» dan lo mismo. */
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
 * para el equipo (nombre y apellido). Si hay varias, la primera por nombre. Si la que la tomó se borró, «Alumna borrada» y sin
 * id. Las marcas se miran después de las cuentas: si se borra en medio, o todavía se ve su cuenta o ya se ve su marca.
 * `menos`: un paquete que no cuenta, el de la venta que se está cambiando (caja, 3c), que al guardar ya no estará; se quita
 * aquí, no después, para que se vea cualquier otra. Una marca cuenta siempre: no es de ese paquete.
 */
export async function muestraConMismoCelular(db: DbOrTx, studentId: string, menos?: string): Promise<{ id: string; nombre: string } | null> {
  const otra = alias(student, 'otra');
  const [r] = await db
    .select({ id: otra.id, name: otra.name, lastName: otra.lastName })
    .from(student)
    .innerJoin(otra, and(ne(otra.id, student.id), sql`${digitos(otra.phone)} = ${digitos(student.phone)}`))
    .innerJoin(studentPackage, and(eq(studentPackage.studentId, otra.id), isNull(studentPackage.voidedAt), menos ? ne(studentPackage.id, menos) : undefined))
    .innerJoin(packageType, and(eq(packageType.id, studentPackage.typeId), eq(packageType.isTrial, true)))
    .where(and(eq(student.id, studentId), sql`${digitos(student.phone)} <> ''`))
    .orderBy(asc(otra.name), asc(otra.lastName), asc(otra.id))
    .limit(1);
  if (r) return { id: r.id, nombre: `${r.name} ${r.lastName}`.trim() || 'una alumna' };
  const [s] = await db.select({ phone: student.phone }).from(student).where(eq(student.id, studentId));
  return (await conMarca(db, { celulares: [s?.phone ?? null] })).celulares.length > 0 ? { id: '', nombre: NOMBRE_BORRADA } : null;
}

/**
 * ¿Ya tomó la muestra con esta cuenta, o con una de su mismo correo que se borró? Un paquete de muestra suyo que no está anulado (M7: uno anulado ya no cuenta). Una
 * compra en línea abierta no cuenta: en recepción la persona está enfrente y no se le frena la venta (spec 3b §7 y §15
 * fila 14); cancelar esa compra desde la caja, y la regla única para ofrecer y cobrar en línea, llegan con el 3b-1. Otra
 * cuenta con su mismo celular la ve `muestraConMismoCelular`, como hoy. Con la alumna ya bloqueada: así dos pestañas no
 * la dan dos veces. `menos`: un paquete que no cuenta, como en `muestraConMismoCelular`; su marca cuenta siempre.
 */
export async function muestraTomada(db: DbOrTx, studentId: string, menos?: string): Promise<boolean> {
  const [p] = await db
    .select({ id: studentPackage.id })
    .from(studentPackage)
    .innerJoin(packageType, eq(packageType.id, studentPackage.typeId))
    .where(and(eq(studentPackage.studentId, studentId), eq(packageType.isTrial, true), isNull(studentPackage.voidedAt), menos ? ne(studentPackage.id, menos) : undefined))
    .limit(1);
  if (p) return true;
  const [s] = await db.select({ email: student.email }).from(student).where(eq(student.id, studentId));
  return s !== undefined && (await conMarca(db, { correos: [s.email] })).correos.length > 0;
}
/** La misma pregunta dentro de una venta o una entrega. */
export const muestraTomadaTx: (tx: Tx, studentId: string) => Promise<boolean> = muestraTomada;
