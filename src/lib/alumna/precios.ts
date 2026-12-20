import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { booking, packageType, studentPackage } from '@/db/schema';
import { muestraConMismoCelular } from '@/lib/booking/muestra';
import { formatMXN } from '@/lib/formato-dinero';
import { planFrom, type Plan } from './plan';

/** «$1,450»: vive en `@/lib/formato-dinero` (puro); se vuelve a exportar para `ventas.ts`, `paquetes.ts` y sus pruebas. */
export { formatMXN };

export { fichaNombre, planFrom, ritmo, type Plan, type PlanType } from './plan';

/** Los paquetes que el estudio enseña, en su orden. Sin `trial`, sin la clase muestra. */
export async function loadPlans(db: DbOrTx, opts: { trial: boolean }): Promise<Plan[]> {
  const rows = await db.select().from(packageType).where(eq(packageType.visible, true)).orderBy(asc(packageType.sortOrder));
  return rows.filter((t) => opts.trial || !t.isTrial).map(planFrom);
}

/** El precio de la clase muestra («¿Primera vez en LÜMA?», lectura 17), o null si el estudio no la enseña. */
export async function trialPrice(db: DbOrTx): Promise<string | null> {
  const [t] = await db
    .select({ priceCents: packageType.priceCents })
    .from(packageType)
    .where(and(eq(packageType.isTrial, true), eq(packageType.visible, true)))
    .orderBy(asc(packageType.sortOrder))
    .limit(1);
  return t ? formatMXN(t.priceCents) : null;
}

/**
 * ¿Ya tomó clase? Si reservó alguna vez (aunque la cancelara tarde) o tuvo clase muestra (lectura 18), ella o otra cuenta
 * con su mismo celular (2026-12-08).
 */
export async function hasTakenClass(db: DbOrTx, studentId: string): Promise<boolean> {
  const [b] = await db
    .select({ id: booking.id })
    .from(booking)
    .where(and(eq(booking.studentId, studentId), inArray(booking.status, ['reservada', 'tomada', 'falta', 'cancelada_tarde'])))
    .limit(1);
  if (b) return true;
  const [t] = await db
    .select({ id: studentPackage.id })
    .from(studentPackage)
    .innerJoin(packageType, eq(packageType.id, studentPackage.typeId))
    .where(and(eq(studentPackage.studentId, studentId), eq(packageType.isTrial, true), isNull(studentPackage.voidedAt)))
    .limit(1);
  if (t) return true;
  // Otra cuenta con su mismo celular ya tuvo la muestra: tampoco se le ofrece «¿Primera vez?» (el servidor no se la daría).
  // Solo el sí o el no: el nombre de esa cuenta no le llega.
  return (await muestraConMismoCelular(db, studentId)) !== null;
}
