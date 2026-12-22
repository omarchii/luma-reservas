import { and, eq, gte, inArray } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { sale, saleLine } from '@/db/schema';

/*
 * «La otra compra» (spec 3 §7): la que ya estaba pagada cuando llegó el pago tardío de una compra cancelada o vencida. Vive
 * una sola vez: con ella `cobroPagadoTx` decide si ese pago es de más, y con ella Pago y Pagos y recibos saben si esa otra
 * compra sí le entregó su paquete (arreglos de U4, DIBUJO-u) para no decirle «Ya tenías tu paquete» cuando no lo tiene.
 */

export type VentaCerrada = Pick<typeof sale.$inferSelect, 'id' | 'studentId' | 'channel' | 'status' | 'createdAt' | 'closedAt'>;
export type OtraCompra = {
  id: string;
  /** Algún renglón suyo tiene su paquete. */
  entregada: boolean;
  /** Pagada y con el detalle de por qué no se entregó (`sale_line.delivery_issue`), sin ningún paquete. */
  sinEntregar: boolean;
};

/**
 * Desde cuándo cuenta la otra compra: la más temprana de las dos horas de esta, su creación y su cierre, porque cada venta
 * lleva la hora en que empezó su petición y no la hora en que se guardó. null si esta no es una compra en línea de una
 * alumna ya cerrada (cancelada o vencida).
 * - Vencida (M1): siempre es su creación. Su cierre lo pone el reloj, después de `expires_at`, y la otra puede haber
 *   empezado unos segundos antes de ese cierre.
 * - Cancelada (respuesta del usuario, 2026-12-21): con dos aparatos, la que gana pudo empezar antes que la que cerró esta
 *   (manda la creación), o antes que esta misma, y entonces la cerró con una hora anterior a su creación (manda el cierre).
 */
function desdeCuando(v: VentaCerrada): number | null {
  if (v.channel !== 'en_linea' || !v.studentId || !v.closedAt) return null;
  if (v.status !== 'vencida' && v.status !== 'cancelada') return null;
  return Math.min(v.createdAt.getTime(), v.closedAt.getTime());
}

/**
 * Por cada venta de `ventas`, las otras compras en línea de la misma alumna que están `pagada`, creadas desde `desdeCuando`.
 * Así entra la cadena (la 1 la canceló la 2, la 2 la 3, se pagó la 3) y no una compra vieja. Sin ninguna, la venta no sale
 * en el mapa. Una sola consulta para todas, y ninguna si no hay ninguna venta cerrada.
 * Sin candado propio: para decidir (`cobroPagadoTx`), quien la llama ya tiene el de la alumna (`lockStudentRow`), y una
 * venta en línea solo pasa a `pagada` ahí, bajo ese mismo candado.
 */
export async function otrasComprasPagadas(db: DbOrTx, ventas: readonly VentaCerrada[]): Promise<Map<string, OtraCompra[]>> {
  const cerradas = ventas.flatMap((v) => {
    const desde = desdeCuando(v);
    return desde === null ? [] : [{ id: v.id, studentId: v.studentId!, desde }];
  });
  const out = new Map<string, OtraCompra[]>();
  if (cerradas.length === 0) return out;
  const renglones = await db
    .select({ id: sale.id, studentId: sale.studentId, createdAt: sale.createdAt, packageId: saleLine.packageId, deliveryIssue: saleLine.deliveryIssue })
    .from(sale)
    .leftJoin(saleLine, eq(saleLine.saleId, sale.id))
    .where(
      and(
        inArray(sale.studentId, [...new Set(cerradas.map((c) => c.studentId))]),
        eq(sale.channel, 'en_linea'),
        eq(sale.status, 'pagada'),
        gte(sale.createdAt, new Date(Math.min(...cerradas.map((c) => c.desde)))),
      ),
    );
  for (const c of cerradas) {
    const suyos = renglones.filter((r) => r.studentId === c.studentId && r.id !== c.id && r.createdAt.getTime() >= c.desde);
    if (suyos.length === 0) continue;
    out.set(
      c.id,
      [...new Set(suyos.map((r) => r.id))].map((id) => {
        const deLaVenta = suyos.filter((r) => r.id === id);
        const entregada = deLaVenta.some((r) => r.packageId !== null);
        return { id, entregada, sinEntregar: !entregada && deLaVenta.some((r) => r.deliveryIssue !== null) };
      }),
    );
  }
  return out;
}

/**
 * Su otra compra se pagó y no se entregó: ninguna de las otras le dio su paquete y alguna está pagada con su detalle sin
 * entregar. En cuanto una se entrega, false. Sin otras (la otra se anuló), también false.
 */
export function otraSinEntregar(otras: readonly OtraCompra[] | undefined): boolean {
  return !!otras && !otras.some((o) => o.entregada) && otras.some((o) => o.sinEntregar);
}
