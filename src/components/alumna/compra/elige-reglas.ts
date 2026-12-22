import type { ActionResult } from '@/lib/action-result';
import type { Clase } from '@/lib/alumna/clase';
import { planFrom, type Plan } from '@/lib/alumna/plan';
import type { CompraEmpezada, PedidoCompra } from '@/lib/compra/empezar';
import type { OpcionCompra } from '@/lib/compra/opciones';
import type { ClaseElige, DatosElige, Falla } from './elige-paquete';
import { queHacer, sinRedEsNull } from './ir-a-compra';
import type { ConTope } from './tope-accion';

/*
 * Las reglas puras de Elige tu paquete (N2, T2): sin React ni base, para el servidor (`claseSirve`), la pantalla y sus pruebas.
 */

/** Lo de la clase que va en el pedido. */
type ClaseDelPedido = Pick<ClaseElige, 'id' | 'startsAt' | 'reformerId'>;

/** El pedido de «Continuar» con lo que vio: el precio, las clases y la vigencia de su opción y, con clase, su hora. */
export function pedidoDe(ventaId: string, o: OpcionCompra, clase: ClaseDelPedido | null): PedidoCompra {
  const vio = { priceCents: o.priceCents, classes: o.classes, validityDays: o.validityDays };
  if (!clase) return { ventaId, typeId: o.typeId, vio };
  return { ventaId, typeId: o.typeId, vio: { ...vio, startsAt: clase.startsAt }, classId: clase.id, ...(clase.reformerId ? { reformerId: clase.reformerId } : {}) };
}

/** Lo que cambia en la pantalla al tocar «Continuar». */
export type CambioContinuar = Partial<{ ocupado: boolean; falla: Falla | null; hoja: 'clase_llena' | 'clase_cerrada' | null; ultimo: string; precioNuevo: OpcionCompra }>;

export type EfectosContinuar = {
  pedir: (p: PedidoCompra) => Promise<ActionResult<CompraEmpezada>>;
  conTope: ConTope;
  irACompra: (saleId: string) => void;
  replace: (href: string) => void;
  refresh: () => void;
  poner: (c: CambioContinuar) => void;
};

/**
 * «Continuar» (plan, T2 paso 3, con las respuestas 6 y 7): empieza la compra con el `ventaId` de su elección (el mismo en el
 * doble toque, R5) y hace lo que diga `queHacer`. `candado` cierra el segundo toque mientras espera; con `ir`, con el
 * salón y si no contestó (la página se recarga) se queda cerrado. Nada da algo por pagado: solo empieza la compra.
 */
export async function continuarCompra(
  a: { o: OpcionCompra | null; ventaId: () => string; clase: ClaseDelPedido | null; candado: { current: boolean } },
  e: EfectosContinuar,
): Promise<void> {
  const { o, clase, candado } = a;
  if (!o || candado.current) return;
  candado.current = true;
  e.poner({ falla: null, ocupado: true, ultimo: o.typeId });
  const r = await e.conTope(sinRedEsNull(e.pedir(pedidoDe(a.ventaId(), o, clase))));
  if (r === 'recarga') return;
  const q = queHacer(r);
  // A Pago con carga completa (R2); mientras carga, todo sigue ocupado.
  if ('ir' in q) return e.irACompra(q.ir);
  if ('salon' in q && clase) return e.replace(`/clase/${clase.id}?tomado=1`);
  candado.current = false;
  e.poner({ ocupado: false });
  if ('hoja' in q) e.poner({ hoja: q.hoja });
  else if ('precioNuevo' in q) {
    e.poner({ precioNuevo: q.precioNuevo });
    e.refresh();
  } else if ('recargar' in q || 'salon' in q) e.refresh();
  else if (q.error === 'generico') e.poner({ falla: { tipo: 'otro', mensaje: q.mensaje } });
  else e.poner({ falla: q.error === 'red' ? { tipo: 'red' } : { tipo: 'muchos' } });
}

/** La tarjeta con el precio que trajo `paquete_cambio`: lo demás de su tipo no cambia. */
export function planConPrecio(p: Plan, o: OpcionCompra): Plan {
  return planFrom({ id: p.id, key: p.key, name: p.name, subtitle: p.subtitle, priceCents: o.priceCents, classes: o.classes, validityDays: o.validityDays, isTrial: p.trial, recommended: p.recommended });
}

/** Los datos con los precios nuevos, en el botón y en la tarjeta (respuesta 6: sin hoja, y que no se vea un cuadro el viejo). */
export function conCambios(d: DatosElige, nuevos: Record<string, OpcionCompra>): DatosElige {
  if (Object.keys(nuevos).length === 0) return d;
  return { ...d, opciones: d.opciones.map((o) => nuevos[o.typeId] ?? o), plans: d.plans.map((p) => (nuevos[p.id] ? planConPrecio(p, nuevos[p.id]) : p)) };
}

/** El marcado de computadora, si todavía se vende; si no (se recargó tras `no_se_vende`), el recomendado o el primero. */
export function selPcVivo(d: Pick<DatosElige, 'opciones' | 'plans'>, sel: string | null): string | null {
  if (sel && d.opciones.some((o) => o.typeId === sel)) return sel;
  return d.plans.find((p) => p.recommended)?.id ?? d.plans[0]?.id ?? null;
}

/**
 * ¿La clase de `?clase=` va en «Tu clase»? No si el estudio la quitó, ya empezó o cerró, aún no abre o ya es suya; salvo que
 * tenga ahí su lugar apartado (volvió de Pago). La llena sí va: «Continuar» abre su hoja.
 */
export function claseSirve(c: Pick<Clase, 'razon' | 'pagando'>): boolean {
  if (c.pagando) return true;
  return c.razon === null || c.razon === 'llena';
}
