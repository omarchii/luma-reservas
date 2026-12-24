import { and, asc, desc, eq, isNull } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { classSession, packageType, studentPackage } from '@/db/schema';
import { loadPackages, usedThatDay } from '@/lib/booking/core';
import { ultimoDeLaFila, ventaLeSirve } from '@/lib/booking/decide';
import { fechasEnFila } from '@/lib/booking/fila';
import { getBookingRules } from '@/lib/booking/rules';
import { studioDate } from '@/lib/booking/time';
import { isUuid } from '@/lib/validation';
import { cobrarEnLineaActivo } from './encender';

/*
 * Lo que la alumna puede comprar en línea (spec 3b §2). Es lo mismo que vende Paquetes (`loadPlans` con `trial: false`:
 * tipos visibles, en su orden) **sin la clase muestra**, que el 30 se compra en el estudio (decisión 1 del plan).
 * Cada opción lleva el precio de hoy: el que se cobra lo fija la venta al nacer (K2), nunca el navegador.
 */

export type OpcionCompra = {
  typeId: string;
  name: string;
  classes: number | null;
  validityDays: number;
  priceCents: number;
  /** Con clase: si comprarlo hoy le deja tomarla (`ventaLeSirve`). Sin clase: null. */
  sirveParaClase: boolean | null;
  /** Si va a esperar en fila detrás del que tiene (regla 1): Pago lo dice en un renglón. */
  empiezaEnFila: boolean;
};

type Tipo = { id: string; name: string; classes: number | null; validityDays: number; priceCents: number };

/** Lo que pesa por alumna (sus paquetes, lo usado ese día, la fila) se lee una vez y sirve para todos los tipos. */
async function medidor(db: DbOrTx, studentId: string, classId: string | undefined, now: Date): Promise<(t: Tipo) => OpcionCompra> {
  const hoy = studioDate(now);
  const pkgs = await loadPackages(db, studentId);
  // `ventaLeSirve` pone el paquete nuevo detrás de `ultimoDeLaFila` (la muestra no, pero aquí no se vende).
  const empiezaEnFila = ultimoDeLaFila(pkgs, hoy) !== null;
  let sirve: ((t: Tipo) => boolean) | null = null;
  if (classId && isUuid(classId)) {
    const [cls] = await db.select({ localDate: classSession.localDate }).from(classSession).where(eq(classSession.id, classId));
    if (cls) {
      const rules = await getBookingRules(db);
      const usadas = await usedThatDay(db, studentId, cls.localDate, rules);
      const enFila = await fechasEnFila(db, studentId, pkgs, hoy);
      sirve = (t) => ventaLeSirve(pkgs, { classes: t.classes, validityDays: t.validityDays, isTrial: false }, cls.localDate, hoy, usadas, rules, enFila);
    }
  }
  return (t) => ({
    typeId: t.id,
    name: t.name,
    classes: t.classes,
    validityDays: t.validityDays,
    priceCents: t.priceCents,
    sirveParaClase: sirve ? sirve(t) : null,
    empiezaEnFila,
  });
}

const COLUMNAS = { id: packageType.id, name: packageType.name, classes: packageType.classes, validityDays: packageType.validityDays, priceCents: packageType.priceCents };
/** Se vende en línea: se ve en Paquetes y no es la muestra (decisión 1). */
const SE_VENDE = and(eq(packageType.visible, true), eq(packageType.isTrial, false));

/** Lo que vende Paquetes, sin la muestra. Con clase, cada uno probado contra su fecha. Vacío si «Cobrar en línea» está apagado. */
export async function paquetesParaComprar(db: DbOrTx, studentId: string, input: { classId?: string }, now: Date): Promise<OpcionCompra[]> {
  if (!(await cobrarEnLineaActivo(db))) return [];
  const tipos = await db.select(COLUMNAS).from(packageType).where(SE_VENDE).orderBy(asc(packageType.sortOrder));
  if (tipos.length === 0) return [];
  const medir = await medidor(db, studentId, input.classId, now);
  return tipos.map(medir);
}

/** Un tipo, como lo ofrecería `paquetesParaComprar`; null si no se vende (oculto, la muestra o no existe). No mira «Cobrar en línea». */
export async function opcionParaTipo(db: DbOrTx, studentId: string, typeId: string, input: { classId?: string }, now: Date): Promise<OpcionCompra | null> {
  if (!isUuid(typeId)) return null;
  const [t] = await db.select(COLUMNAS).from(packageType).where(and(eq(packageType.id, typeId), SE_VENDE));
  if (!t) return null;
  return (await medidor(db, studentId, input.classId, now))(t);
}

/** «Desde $1,450» de la tarjeta del horario: el más barato de más de una clase (D4 del plan de las pantallas); null si no hay. */
export function desdeDe(opciones: Pick<OpcionCompra, 'classes' | 'priceCents'>[]): number | null {
  const precios = opciones.filter((o) => o.classes !== 1).map((o) => o.priceCents);
  return precios.length > 0 ? Math.min(...precios) : null;
}

/** El «Desde» de lo que se vende hoy, sin leer nada de la alumna (la tarjeta del horario). No mira «Cobrar en línea». */
export async function precioDesde(db: DbOrTx): Promise<number | null> {
  return desdeDe(await db.select({ classes: packageType.classes, priceCents: packageType.priceCents }).from(packageType).where(SE_VENDE));
}

/**
 * «Comprar otro igual» (regla 15): el último paquete que recibió, de cualquier origen (caja, en línea, cortesía, la carga),
 * menos la muestra y menos uno anulado. Null si ese tipo ya no se vende o con «Cobrar en línea» apagado.
 */
export async function ultimoParaRepetir(db: DbOrTx, studentId: string, now: Date): Promise<OpcionCompra | null> {
  if (!(await cobrarEnLineaActivo(db))) return null;
  const [ultimo] = await db
    .select({ typeId: studentPackage.typeId })
    .from(studentPackage)
    .innerJoin(packageType, eq(packageType.id, studentPackage.typeId))
    .where(and(eq(studentPackage.studentId, studentId), eq(packageType.isTrial, false), isNull(studentPackage.voidedAt)))
    .orderBy(desc(studentPackage.createdAt), desc(studentPackage.id))
    .limit(1);
  if (!ultimo) return null;
  return opcionParaTipo(db, studentId, ultimo.typeId, {}, now);
}
