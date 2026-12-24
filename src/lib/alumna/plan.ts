import type { packageType } from '@/db/schema';
import { formatMXN } from '@/lib/formato-dinero';

/*
 * La tarjeta de precio, pura (sin base): la arma el servidor (`loadPlans`) y Elige tu paquete en el navegador, con el precio
 * nuevo que trae `paquete_cambio` (T2).
 */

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
  /** Vacío = ilimitado. */
  classes: number | null;
  subtitle: string;
  /** El nombre de la ficha de computadora: el del paquete sin su número (F6). */
  ficha: string;
  /** «Para venir 2 veces por semana», o null con una sola clase (F5). */
  ritmo: string | null;
  /** A la derecha del precio en Paquetes: «$181 por clase», «una clase» o «sin límite». */
  por: string;
  /** Abajo del nombre en la lista de celular: la vigencia, o el subtítulo con una sola clase. */
  detalle: string;
  /** Las palomitas de la tarjeta grande de computadora, todas («8 clases de Reformer», «Vigencia 30 días»). */
  incluye: string[];
  /** Lo que sale cada clase, en centavos, para las barras; null en el Ilimitado. */
  perClassCents: number | null;
  /** El mismo, escrito: «$181». */
  perClassLabel: string | null;
};

/**
 * El paquete de `?paquete=` entre los que enseña la pantalla: por su id (la app) o por su clave (`package_type.key`, la liga
 * del sitio web). null si no está (escondido o una clave que no existe), si viene vacío o si viene repetido en la dirección.
 */
export function planPedido<P extends Pick<Plan, 'id' | 'key'>>(plans: P[], pedido: string | string[] | undefined): P | null {
  if (typeof pedido !== 'string' || !pedido) return null;
  return plans.find((p) => p.id === pedido) ?? plans.find((p) => p.key === pedido) ?? null;
}

export type PlanType = Pick<typeof packageType.$inferSelect, 'id' | 'key' | 'name' | 'subtitle' | 'priceCents' | 'classes' | 'validityDays' | 'isTrial' | 'recommended'>;

/**
 * Para qué alcanza (F5): las clases entre las semanas de vigencia. Parte decimal menor a 0.3, hacia abajo; mayor a
 * 0.7, hacia arriba; en medio, «N o N+1». Ilimitado: «las veces que quieras». Una sola clase: null.
 */
export function ritmo(classes: number | null, validityDays: number): string | null {
  if (classes === null) return 'Para venir las veces que quieras';
  if (classes < 2 || validityDays <= 0) return null;
  const r = classes / (validityDays / 7);
  const a = Math.floor(r);
  const f = r - a;
  let v = f < 0.3 ? [a] : f > 0.7 ? [a + 1] : [a, a + 1];
  if (v[0] < 1) v = [1];
  const veces = v.length > 1 ? `${v[0]} o ${v[1]} veces` : v[0] === 1 ? '1 vez' : `${v[0]} veces`;
  return `Para venir ${veces} por semana`;
}

/** El nombre de la ficha (F6): sin su número; «Clase muestra» → «muestra»; «Ilimitado» → «sin límite». */
export function fichaNombre(name: string, classes: number | null): string {
  let s = name.replace(/^\d+\s*/, '');
  if (classes === 1) s = s.replace(/^clase\s+/i, '');
  if (classes === null) s = s.replace(/^ilimitado\s*/i, '') || 'sin límite';
  return s;
}

export function planFrom(t: PlanType): Plan {
  const vigencia = `Vigencia ${t.validityDays} ${t.validityDays === 1 ? 'día' : 'días'}`;
  const perClassCents = t.classes === null || t.classes <= 0 ? null : Math.round(t.priceCents / t.classes);
  const perClassLabel = perClassCents === null ? null : formatMXN(perClassCents);
  const base = {
    id: t.id,
    key: t.key,
    name: t.name,
    price: formatMXN(t.priceCents),
    recommended: t.recommended,
    trial: t.isTrial,
    classes: t.classes,
    subtitle: t.subtitle,
    ficha: fichaNombre(t.name, t.classes),
    ritmo: ritmo(t.classes, t.validityDays),
    por: t.classes === null ? 'sin límite' : t.classes === 1 ? 'una clase' : perClassLabel ? `${perClassLabel} por clase` : vigencia,
    detalle: t.classes === 1 ? t.subtitle || vigencia : vigencia,
    perClassCents,
    perClassLabel,
  };
  // Lo que ya dice abajo del precio no se repite en las palomitas de la tira del horario (`lines`); `incluye` las lleva todas.
  const plan = (mi: string, incluye: string[]): Plan => ({ ...base, mi, lines: incluye.filter((l) => l !== mi), incluye });
  if (t.classes === null) return plan(t.subtitle || 'Clases ilimitadas', ['Clases ilimitadas', vigencia]);
  if (t.classes === 1) return plan(t.subtitle || vigencia, ['1 clase de Reformer', t.subtitle || vigencia]);
  // Un tipo sin clases (dato mal capturado) no saca precio por clase: va como la clase suelta, sin «1 clase».
  if (t.classes <= 0) return plan(t.subtitle || vigencia, [vigencia]);
  // Con el mismo redondeo que `por` y las barras: el precio por clase ya en centavos enteros.
  return plan(`${perClassLabel} por clase`, [`${t.classes} clases de Reformer`, vigencia]);
}
