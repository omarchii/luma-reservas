import { and, asc, eq, inArray, isNotNull, ne } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { z } from 'zod';
import type { Db, DbOrTx } from '@/db';
import { CAJA_METHODS, cashMovement, cashMovementCheck, payment, receipt, refund, sale } from '@/db/schema';
import { isRealDate, studioDate, studioTime, timeLabel } from '@/lib/booking/time';
import { formatoFolio } from '@/lib/dinero/folio';
import { puede, type Equipo } from '@/lib/equipo/acceso';
import { UserFacingError } from '@/lib/errors';
import { parseInput } from '@/lib/validation';
import { armarLista, diasConCaja, enUnaLectura, ventasDeCajaDe } from './dia';
import { CajaError } from './errores';
import { movimientosDelDia, paraCuadrar, totalDe, type MovimientoDeCaja, type TipoDeMovimiento } from './movimientos';
import type { FormaCaja, VentaEnLista } from './tipos';

const DATOS = 'Revisa los datos.';

export type RenglonCuadre = {
  movementId: string; saleId: string; nombre: string; que: string; montoCents: number; kind: TipoDeMovimiento; marcado: boolean;
  /** A qué hora se movió ese dinero, y el folio que valía entonces (en una devolución, su «D-»). */
  hora: string; folio: string | null;
  /** El total de la venta, si este cobro es solo una parte («de $2,650»). */
  deCents: number | null;
  /** La venta se cambió por otra: su dinero sí entró ese día («Cambiada»). */
  cambiada: boolean;
  /** Por qué se movió este dinero otro día que el de la venta (F2). */
  motivo: 'devolucion' | 'no_se_cobro' | 'corregida' | null;
  /** Lo que le pasó después de este día: «Anulada hoy», «Corregida hoy» (F2). */
  luego: { que: 'anulada' | 'corregida'; dia: string } | null;
};
/** `pagoAntesDias`: los días en que entró su `anticipoCents`, en orden; vacío si no viene de una venta de otro día. Con uno, «$2,650 los pagó ayer»; con varios, «$2,100 ya pagado antes». */
export type NoSuma = VentaEnLista & { pagoAntesDias: string[] };
/** `hayAntes`: hay un día anterior con ventas de caja o dinero en caja, con la misma cuenta de días que `diasDeCaja`. */
export type Cuadre = { dia: string; hayAntes: boolean; formas: { method: FormaCaja; totalCents: number; renglones: RenglonCuadre[] }[]; noSuman: NoSuma[] };

/**
 * De cada venta que viene de un cambio: `viene`, el día de la venta de donde viene; `dias`, en orden, los días en que entró lo
 * «ya pagado antes»: los de las ventas de sus pagos de origen, aunque haya pasado por varios cambios.
 */
async function deDondeViene(db: DbOrTx, ids: string[]): Promise<Map<string, { viene: string; dias: string[] }>> {
  if (ids.length === 0) return new Map();
  const [antes, origen] = [alias(payment, 'antes'), alias(payment, 'origen')];
  const [vieja, primera] = [alias(sale, 'vieja'), alias(sale, 'primera')];
  const filas = await db
    .select({ saleId: payment.saleId, viene: vieja.createdAt, entro: primera.createdAt })
    .from(payment)
    .innerJoin(antes, eq(antes.id, payment.fromPaymentId))
    .innerJoin(vieja, eq(vieja.id, antes.saleId))
    .innerJoin(origen, eq(origen.id, payment.originPaymentId))
    .innerJoin(primera, eq(primera.id, origen.saleId))
    .where(and(inArray(payment.saleId, ids), eq(payment.method, 'traspaso'), eq(payment.status, 'pagado')));
  const r = new Map<string, { viene: string; dias: string[] }>();
  for (const f of filas) r.set(f.saleId, { viene: studioDate(f.viene), dias: [...new Set([...(r.get(f.saleId)?.dias ?? []), studioDate(f.entro)])].sort() });
  return r;
}

type Detalle = Pick<RenglonCuadre, 'folio' | 'motivo' | 'luego'>;
/**
 * Lo que dice cada renglón además del monto (F2): el folio que valía en ese momento, por qué se movió otro día y qué le pasó
 * después. Vender, corregir, cambiar y anular escriben movimiento, recibo y venta con el mismo `now`, así que las horas se comparan.
 */
async function leerDetalles(db: DbOrTx, dia: string, ms: readonly MovimientoDeCaja[]): Promise<(m: MovimientoDeCaja) => Detalle> {
  const ids = [...new Set(ms.map((m) => m.saleId))];
  if (ids.length === 0) return () => ({ folio: null, motivo: null, luego: null });
  const ventas = new Map((await db.select({ id: sale.id, createdAt: sale.createdAt, voidKind: sale.voidKind, voidedAt: sale.voidedAt }).from(sale).where(inArray(sale.id, ids))).map((v) => [v.id, v]));
  const recibos = await db
    .select({ saleId: receipt.saleId, refundId: receipt.refundId, kind: receipt.kind, prefix: receipt.prefix, number: receipt.number, issuedAt: receipt.issuedAt })
    .from(receipt).where(inArray(receipt.saleId, ids)).orderBy(asc(receipt.number));
  const corregidos = await db.select({ id: payment.id, saleId: payment.saleId, createdAt: payment.createdAt }).from(payment).where(and(inArray(payment.saleId, ids), isNotNull(payment.correctionId)));
  const regresadas = new Set((await db.select({ saleId: refund.saleId }).from(refund).where(and(inArray(refund.saleId, ids), ne(refund.status, 'fallido')))).map((r) => r.saleId));
  const folioDe = (r: (typeof recibos)[number] | undefined) => (r ? formatoFolio(r.prefix, r.number) : null);

  const folioDelMovimiento = (m: MovimientoDeCaja): string | null => {
    if (m.kind === 'devolucion') return folioDe(recibos.find((r) => r.refundId === m.refundId));
    const suyos = recibos.filter((r) => r.saleId === m.saleId && r.kind === 'pago');
    // Lo que resta una corrección lleva el de antes de ella; lo que suma, el que nació con ella.
    const valian = suyos.filter((r) => (m.kind === 'cobro' ? r.issuedAt <= m.createdAt : r.issuedAt < m.createdAt));
    return folioDe(valian.at(-1) ?? suyos[0]);
  };
  const motivoDe = (m: MovimientoDeCaja): RenglonCuadre['motivo'] => {
    const v = ventas.get(m.saleId)!;
    if (m.kind === 'devolucion') return 'devolucion';
    // Se compara el día, no la hora: corregida y anulada sin cobrar el mismo día, solo queda a la vista lo que resta la corrección.
    if (m.kind === 'cobro_anulado') return v.voidKind === 'anulada' && v.voidedAt && studioDate(v.voidedAt) === dia && !regresadas.has(v.id) ? 'no_se_cobro' : 'corregida';
    return studioDate(v.createdAt) < dia && corregidos.some((p) => p.id === m.paymentId) ? 'corregida' : null;
  };
  const luegoDe = (m: MovimientoDeCaja): RenglonCuadre['luego'] => {
    if (m.kind !== 'cobro') return null;
    const v = ventas.get(m.saleId)!;
    if (v.voidKind === 'anulada' && v.voidedAt && studioDate(v.voidedAt) > dia) return { que: 'anulada', dia: studioDate(v.voidedAt) };
    // Cada corrección resta todo lo que estaba en pie: este dinero se fue con la primera de después, no con la última.
    const seFue = corregidos.filter((p) => p.saleId === v.id).map((p) => studioDate(p.createdAt)).sort().find((d) => d > dia);
    return seFue ? { que: 'corregida', dia: seFue } : null;
  };
  return (m) => ({ folio: folioDelMovimiento(m), motivo: motivoDe(m), luego: luegoDe(m) });
}

/** «¿Cuadra el día?» (D3): el dinero que se movió ese día, por forma y con su marca; aparte, las ventas del día que no suman. */
export async function cuadreDelDia(db: Db, e: Equipo, dia: string, now: Date): Promise<Cuadre> {
  puede(e, 'caja.ingresos');
  if (!isRealDate(dia) || dia > studioDate(now)) throw new UserFacingError(DATOS);
  return enUnaLectura(db, (tx) => leerCuadre(tx, dia));
}

/** Del más nuevo al más viejo; a la misma hora (una corrección), lo que resta va arriba, como el dibujo. */
const masNuevoArriba = (a: MovimientoDeCaja, b: MovimientoDeCaja) => b.createdAt.getTime() - a.createdAt.getTime() || a.amountCents - b.amountCents || a.id.localeCompare(b.id);

async function leerCuadre(db: DbOrTx, dia: string): Promise<Cuadre> {
  const ms = paraCuadrar(await movimientosDelDia(db, dia)).sort(masNuevoArriba);
  const delDia = await ventasDeCajaDe(db, dia);
  // Una devolución de hoy puede ser de una venta de otro día: se arman también esas.
  const suyasDelDia = new Set(delDia.map((v) => v.id));
  const faltan = [...new Set(ms.map((m) => m.saleId))].filter((id) => !suyasDelDia.has(id));
  const otras = faltan.length === 0 ? [] : await db.select().from(sale).where(inArray(sale.id, faltan));
  const lista = await armarLista(db, [...delDia, ...otras]);
  const porId = new Map(lista.map((v) => [v.saleId, v]));
  const detalle = await leerDetalles(db, dia, ms);
  const formas = CAJA_METHODS.map((method) => {
    const suyos = ms.filter((m) => m.method === method);
    return {
      method,
      totalCents: totalDe(suyos),
      renglones: suyos.map((m) => {
        const v = porId.get(m.saleId)!;
        return {
          movementId: m.id, saleId: m.saleId, nombre: v.nombre, que: v.que, montoCents: m.amountCents, kind: m.kind, marcado: m.marcado,
          hora: timeLabel(studioTime(m.createdAt)), deCents: Math.abs(m.amountCents) < v.totalCents ? v.totalCents : null, cambiada: v.estado === 'cambiada',
          ...detalle(m),
        };
      }),
    };
  });
  const conRenglon = new Set(ms.map((m) => m.saleId));
  const suyas = lista.filter((v) => suyasDelDia.has(v.saleId));
  const anticipos = await deDondeViene(db, suyas.filter((v) => v.anticipoCents > 0).map((v) => v.saleId));
  const noSuman = suyas.flatMap((v): NoSuma[] => {
    // Solo si viene directo de una venta de otro día: con dos cambios el mismo día, ese dinero ya salió en la de en medio.
    const a = anticipos.get(v.saleId);
    const pagoAntesDias = a && a.viene !== dia ? a.dias : [];
    // Lo que le pase otro día no cambia este (D3): anulada, para este día, es solo la que se anuló ese mismo día.
    const anuladaEseDia = v.estado === 'anulada' && v.tocadaOtroDia === null;
    const fuera = v.cortesia || (anuladaEseDia ? !conRenglon.has(v.saleId) : pagoAntesDias.length > 0);
    return fuera ? [{ ...v, pagoAntesDias }] : [];
  });
  return { dia, hayAntes: (await diasConCaja(db, dia, 1)).length > 0, formas, noSuman };
}

const marcaSchema = z.object({ movementId: z.guid({ error: DATOS }), marcado: z.boolean({ error: DATOS }) }, { error: DATOS });
/**
 * Pone o quita la marca de «ya la revisé» en un movimiento de caja (D3). Marcar dos veces deja la primera; quitar la que no
 * está no hace nada. Un cobro que ese mismo día se anuló ya no sale: `CAMBIO`. Sin candado: si alguien lo anula en ese instante,
 * la marca queda en un renglón que ya no se enseña y no suma. El permiso va antes que todo: sin él no se dice si existe.
 */
export async function marcarCuadre(db: Db, e: Equipo, raw: { movementId: string; marcado: boolean }, now: Date): Promise<void> {
  puede(e, 'caja.ingresos');
  const input = parseInput(marcaSchema, raw);
  if (!input.marcado) {
    await db.delete(cashMovementCheck).where(eq(cashMovementCheck.movementId, input.movementId));
    return;
  }
  const [m] = await db.select({ id: cashMovement.id, kind: cashMovement.kind, createdAt: cashMovement.createdAt }).from(cashMovement).where(eq(cashMovement.id, input.movementId));
  // Una entrada o un retiro de efectivo no son ventas: no salen al cuadrar.
  if (!m || m.kind === 'entrada' || m.kind === 'retiro') throw new UserFacingError(DATOS);
  const seCuadra = paraCuadrar(await movimientosDelDia(db, studioDate(m.createdAt))).some((x) => x.id === m.id);
  if (!seCuadra) throw new CajaError('CAMBIO');
  await db.insert(cashMovementCheck).values({ movementId: m.id, checkedBy: e.id, checkedAt: now }).onConflictDoNothing({ target: cashMovementCheck.movementId });
}
