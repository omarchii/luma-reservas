import type { MiLugarEnPago } from '@/lib/compra/lugar';
import type { Clase } from './clase';
import type { ClassView, Horario } from './horario';

/*
 * Su lugar apartado mientras paga, visto desde fuera de Pago (N5 de la compra, T8). Puro y sin base: lo que se enseña sale
 * solo de `pagando`, que pone el servidor (`miLugarEnPago`); nunca de lo que recuerde el navegador.
 */

export type ApartadoEnHorario = { classId: string; lugar: MiLugarEnPago };

/**
 * ¿Esa clase del horario enseña su lugar apartado? Solo mientras se puede tomar (llena también: la pudo llenar el suyo). Con
 * una oferta de la lista de espera en la misma clase manda la oferta, igual que en la página de la clase.
 */
export function apartadoDe(c: Pick<ClassView, 'pagando' | 'state' | 'lista'>): MiLugarEnPago | null {
  if (!c.pagando || c.lista === 'ofrecida') return null;
  return c.state === 'libre' || c.state === 'ultimo' || c.state === 'llena' ? c.pagando : null;
}

/** Su lugar apartado en el horario (uno a la vez), o null. */
export function suApartado(h: Pick<Horario, 'days'>): ApartadoEnHorario | null {
  for (const d of h.days)
    for (const c of d.classes) {
      const lugar = apartadoDe(c);
      if (lugar) return { classId: c.id, lugar };
    }
  return null;
}

/** El horario sin `pagando`: con «Cobrar en línea» apagado y al cambiar de clase queda como antes de la compra (D1). */
export function sinApartados(h: Horario): Horario {
  if (!h.days.some((d) => d.classes.some((c) => c.pagando))) return h;
  const quita = (c: ClassView): ClassView => {
    const { pagando, ...resto } = c;
    return pagando ? resto : c;
  };
  return { ...h, days: h.days.map((d) => ({ ...d, classes: d.classes.map(quita) })) };
}

/** Elegir lugar de la clase donde tiene su lugar apartado; null con el cobro apagado o si esa clase ya no se puede tomar. */
export function claseConApartado(c: Pick<Clase, 'pagando' | 'comprar' | 'razon'>): MiLugarEnPago | null {
  if (!c.comprar || !c.pagando) return null;
  return c.razon === null || c.razon === 'llena' ? c.pagando : null;
}
