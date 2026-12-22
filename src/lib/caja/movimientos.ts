import { and, asc, eq, gte, inArray, lt } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
import { cashMovement, cashMovementCheck } from '@/db/schema';
import { addDays, studioDate, studioInstant } from '@/lib/booking/time';
import type { SaleRow } from '@/lib/dinero/candados';
import type { FormaCaja } from './tipos';

export type TipoDeMovimiento = 'cobro' | 'cobro_anulado' | 'devolucion';
export type MovimientoDeCaja = {
  id: string; kind: TipoDeMovimiento; method: FormaCaja; amountCents: number; paymentId: string | null; refundId: string | null; saleId: string;
  createdAt: Date; marcado: boolean;
  /** Un cobro y su anulación del mismo día: no salen al cuadrar (D3). En el total suman cero, así que da igual. */
  seCancela: boolean;
};

/** El día de Cancún, de medianoche a medianoche. */
export const rangoDelDia = (dia: string) => ({ desde: studioInstant(dia, '00:00'), hasta: studioInstant(addDays(dia, 1), '00:00') });

/**
 * Lo que suma ese día en Caja (D1): cobros, cobros anulados y devoluciones por la hora en que se hicieron. Las entradas y
 * los retiros de efectivo no son ventas. Un traspaso no tiene movimiento.
 */
export async function movimientosDelDia(db: DbOrTx, dia: string): Promise<MovimientoDeCaja[]> {
  const { desde, hasta } = rangoDelDia(dia);
  const filas = await db
    .select({ m: cashMovement, marcado: cashMovementCheck.movementId })
    .from(cashMovement)
    .leftJoin(cashMovementCheck, eq(cashMovementCheck.movementId, cashMovement.id))
    .where(and(inArray(cashMovement.kind, ['cobro', 'cobro_anulado', 'devolucion']), gte(cashMovement.createdAt, desde), lt(cashMovement.createdAt, hasta)))
    .orderBy(asc(cashMovement.createdAt), asc(cashMovement.id));
  const cobrados = new Set(filas.filter((f) => f.m.kind === 'cobro').map((f) => f.m.paymentId));
  const anulados = new Set(filas.filter((f) => f.m.kind === 'cobro_anulado').map((f) => f.m.paymentId));
  return filas.map(({ m, marcado }) => ({
    id: m.id, kind: m.kind as TipoDeMovimiento, method: m.method, amountCents: m.amountCents, paymentId: m.paymentId, refundId: m.refundId,
    // `cash_movement_links_check`: estos tres tipos siempre llevan su venta.
    saleId: m.saleId!, createdAt: m.createdAt, marcado: marcado !== null,
    seCancela: m.paymentId !== null && cobrados.has(m.paymentId) && anulados.has(m.paymentId),
  }));
}
export const totalDe = (ms: readonly MovimientoDeCaja[]) => ms.reduce((s, m) => s + m.amountCents, 0);
/** Los que se revisan al cuadrar: todos menos los que se cancelan entre sí. */
export const paraCuadrar = (ms: readonly MovimientoDeCaja[]) => ms.filter((m) => !m.seCancela);

export type VentaParaContar = Pick<SaleRow, 'id' | 'status' | 'voidKind' | 'voidedAt' | 'replacedBy'>;
/**
 * «En N ventas» (D2): las ventas de ese día con un cobro de ese día en pie. La que ese mismo día se anuló no cuenta; la
 * que ese mismo día se cambió cuenta como la nueva, una sola vez. Lo que le pase otro día no la mueve de aquí.
 */
export function ventasQueCuentan(dia: string, ms: readonly MovimientoDeCaja[], ventas: readonly VentaParaContar[]): number {
  const conCobro = new Set(ms.filter((m) => m.kind === 'cobro' && !m.seCancela).map((m) => m.saleId));
  const porId = new Map(ventas.map((v) => [v.id, v]));
  const cuentan = new Set<string>();
  for (const v of ventas) {
    if (!conCobro.has(v.id)) continue;
    let x: VentaParaContar | undefined = v;
    while (x && x.voidedAt && studioDate(x.voidedAt) === dia) x = x.voidKind === 'rehecha' && x.replacedBy ? porId.get(x.replacedBy) : undefined;
    if (x) cuentan.add(x.id);
  }
  return cuentan.size;
}
