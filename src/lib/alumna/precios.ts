import { and, asc, eq, inArray } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { booking, packageType, studentPackage } from '@/db/schema';

/** Una tarjeta de precio (`tiraW` y `tarjeta` del diseño). */
export type Plan = {
  id: string;
  key: string;
  name: string;
  /** «$1,450». */
  price: string;
  /** Abajo del precio: «$181 por clase» o su texto («Tu primera clase, una sola vez»). */
  mi: string;
  /** Las palomitas: «8 clases de Reformer», «Vigencia 30 días». Sin la que repite `mi`, así que pueden ser menos de dos. */
  lines: string[];
  recommended: boolean;
  trial: boolean;
};

type PlanType = Pick<typeof packageType.$inferSelect, 'id' | 'key' | 'name' | 'subtitle' | 'priceCents' | 'classes' | 'validityDays' | 'isTrial' | 'recommended'>;

/** «$1,450»: pesos sin centavos, como la web. */
export const formatMXN = (cents: number) => `$${new Intl.NumberFormat('es-MX', { maximumFractionDigits: 0 }).format(Math.round(cents / 100))}`;

export function planFrom(t: PlanType): Plan {
  const vigencia = `Vigencia ${t.validityDays} ${t.validityDays === 1 ? 'día' : 'días'}`;
  const base = { id: t.id, key: t.key, name: t.name, price: formatMXN(t.priceCents), recommended: t.recommended, trial: t.isTrial };
  // Lo que ya dice abajo del precio no se repite en las palomitas.
  const plan = (mi: string, lines: string[]): Plan => ({ ...base, mi, lines: lines.filter((l) => l !== mi) });
  if (t.classes === null) return plan(t.subtitle || 'Clases ilimitadas', ['Clases ilimitadas', vigencia]);
  if (t.classes === 1) return plan(t.subtitle || vigencia, ['1 clase de Reformer', t.subtitle || vigencia]);
  // Un tipo sin clases (dato mal capturado) no saca precio por clase: va como la clase suelta, sin «1 clase».
  if (t.classes <= 0) return plan(t.subtitle || vigencia, [vigencia]);
  return plan(`${formatMXN(t.priceCents / t.classes)} por clase`, [`${t.classes} clases de Reformer`, vigencia]);
}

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

/** ¿Ya tomó clase? Si reservó alguna vez (aunque la cancelara tarde) o tuvo clase muestra (lectura 18). */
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
    .where(and(eq(studentPackage.studentId, studentId), eq(packageType.isTrial, true)))
    .limit(1);
  return !!t;
}
