import { eq } from 'drizzle-orm';
import { z } from 'zod';
import type { Db, DbOrTx, Tx } from '@/db';
import { CAJA_METHODS, cashMovement, payment } from '@/db/schema';
import { logAudit } from '@/lib/audit';
import { inBookingTx } from '@/lib/booking/core';
import { studioDate } from '@/lib/booking/time';
import { bloquearPagos, bloquearVentas, candadoCaja } from '@/lib/dinero/candados';
import { reciboVigente } from '@/lib/dinero/recibo';
import { puede, type Equipo } from '@/lib/equipo/acceso';
import { PAGOS_NO_SUMAN, PAY_DE, comoPago } from '@/lib/equipo/ventas';
import { UserFacingError } from '@/lib/errors';
import { parseInput } from '@/lib/validation';
import { comoQuedo, conComoQuedo, ventaVisible } from './dia';
import { formasDeCaja, leerDineroDeVenta, porQueNoElDinero, sumarFormas, type DineroLeido } from './dinero-venta';
import { CajaError } from './errores';
import { sustituirReciboPagoTx } from './recibo';
import { NO_VENTA, mismosPagos, vioDeVenta } from './reservas';
import type { LineaCaja, VentaAbierta, VioVenta } from './tipos';

const DATOS = 'Revisa los datos.';

/** Una línea por forma, en centavos enteros y de más de cero. */
export const lineasSchema = z
  .array(z.object({ method: z.enum(CAJA_METHODS, { error: DATOS }), amountCents: z.number({ error: PAGOS_NO_SUMAN }).int(PAGOS_NO_SUMAN).positive(PAGOS_NO_SUMAN).max(10_000_000, PAGOS_NO_SUMAN) }, { error: DATOS }), { error: PAGOS_NO_SUMAN })
  .max(CAJA_METHODS.length, PAGOS_NO_SUMAN)
  .refine((ls) => new Set(ls.map((l) => l.method)).size === ls.length, PAGOS_NO_SUMAN);
/** En minúsculas, como los guarda Postgres: se comparan con los de la base. */
const id = z.guid({ error: DATOS }).transform((v) => v.toLowerCase());
const ids = (tope: number) => z.array(id, { error: DATOS }).max(tope, DATOS);
export const vioSchema = z.object({ pagos: ids(50), reservas: ids(200), esperas: ids(200) }, { error: DATOS });
export const correccionSchema = z.object({ saleId: id, correctionId: id, pagos: lineasSchema, vio: vioSchema }, { error: DATOS });
export type Correccion = z.output<typeof correccionSchema>;

export const sumaDe = (ls: readonly LineaCaja[]) => ls.reduce((s, l) => s + l.amountCents, 0);
export const mismasLineas = (a: readonly LineaCaja[], b: readonly LineaCaja[]) => JSON.stringify(sumarFormas(a)) === JSON.stringify(sumarFormas(b));
/** «$2,100 en efectivo» o «$2,100: $1,000 en efectivo y $1,100 con tarjeta», como lo dice la bitácora de una venta. */
export const enPalabras = (ls: readonly LineaCaja[]) => comoPago(sumaDe(ls), sumarFormas(ls).map((l) => ({ method: PAY_DE[l.method], amountCents: l.amountCents })));

/** Los pagos de caja nuevos de una venta, cada uno con su `cobro` a la misma hora (`now`: hoy, aunque la venta sea de otro día, D1). */
export async function cobrarEnCajaTx(tx: Tx, e: Equipo, input: { saleId: string; lineas: readonly LineaCaja[]; correctionId: string | null }, now: Date): Promise<void> {
  for (const l of sumarFormas(input.lineas)) {
    const [p] = await tx
      .insert(payment)
      .values({ saleId: input.saleId, method: l.method, amountCents: l.amountCents, status: 'pagado', correctionId: input.correctionId, registeredBy: e.id, createdAt: now, paidAt: now })
      .returning({ id: payment.id });
    await tx.insert(cashMovement).values({ kind: 'cobro', method: l.method, amountCents: l.amountCents, paymentId: p.id, saleId: input.saleId, createdBy: e.id, createdAt: now });
  }
}

/**
 * Los pagos de caja en pie salen: quedan `anulado` y cada uno resta en caja con la hora de ahora (D4, D13). Un `traspaso` no
 * se toca. Un pago que ya trae su corrección la conserva: la base la anota una sola vez (`payment_inmutable`). `nota`: la de
 * anular, cuando no se cobró (la pide la spec §3.5 y el movimiento no se puede editar después); una corrección no lleva.
 */
export async function descobrarEnCajaTx(tx: Tx, e: Equipo, d: DineroLeido, porque: { correctionId: string } | { nota: string }, now: Date): Promise<void> {
  const correctionId = 'correctionId' in porque ? porque.correctionId : null;
  const note = 'nota' in porque ? porque.nota : null;
  for (const p of d.pagos) {
    if (p.status !== 'pagado' || (p.method !== 'efectivo' && p.method !== 'terminal' && p.method !== 'transferencia')) continue;
    await tx.update(payment).set({ status: 'anulado', closedAt: now, ...(correctionId && p.correctionId === null ? { correctionId } : {}) }).where(eq(payment.id, p.id));
    await tx.insert(cashMovement).values({ kind: 'cobro_anulado', method: p.method, amountCents: -p.amountCents, paymentId: p.id, saleId: d.venta.id, note, createdBy: e.id, createdAt: now });
  }
}

/**
 * ¿Este mismo envío ya se guardó, y lo guardó esta persona? Los pagos de caja en pie son los de esta corrección, los anotó ella
 * y van en las mismas formas. Se mira antes que el permiso del día, así que solo contesta sí o no: nunca dice nada de la venta.
 */
export async function yaCorregida(db: DbOrTx, e: Equipo, input: Pick<Correccion, 'saleId' | 'correctionId' | 'pagos'>): Promise<boolean> {
  const d = await leerDineroDeVenta(db, input.saleId);
  const enPie = (d?.pagos ?? []).filter((p) => p.status === 'pagado' && p.method !== 'traspaso');
  return !!d && enPie.length > 0 && enPie.every((p) => p.correctionId === input.correctionId && p.registeredBy === e.id) && mismasLineas(formasDeCaja(d), input.pagos);
}

/**
 * Un id de corrección que ya se usó en otra cosa: de otra venta, datos malos; de esta, ya no está como ese envío la dejó. Con la
 * venta bloqueada no se repite en ella. El mismo id en dos ventas a la vez sí puede pasar en las dos, porque cada una bloquea la
 * suya: el dinero de cada una queda bien, porque los pagos siempre se leen por su venta y nunca solo por este id.
 */
async function revisarCorrectionId(tx: Tx, input: Correccion): Promise<void> {
  const suyos = await tx.select({ saleId: payment.saleId }).from(payment).where(eq(payment.correctionId, input.correctionId));
  if (suyos.some((p) => p.saleId !== input.saleId)) throw new UserFacingError(DATOS);
  if (suyos.length > 0) throw new CajaError('CAMBIO');
}

/**
 * Corregir cómo pagó (spec §11.2; D13), por dentro: el mismo total en otras formas de caja. Los pagos de antes quedan `anulado`
 * y restan hoy; los nuevos suman hoy; el recibo se sustituye por otro con folio nuevo y la fecha de la venta. Lo que llegó por
 * un cambio (`traspaso`) no se reparte. Candados (D15): caja, venta, pagos y folio; ni clases ni alumna, porque solo se compara
 * cómo pagó. **No revisa permisos:** lo hace `corregirPago` antes de abrir la transacción (D16).
 */
export async function corregirEnTx(tx: Tx, e: Equipo, input: Correccion, now: Date): Promise<void> {
  await candadoCaja(tx, 'compartido');
  await bloquearVentas(tx, [input.saleId]);
  const d = await leerDineroDeVenta(tx, input.saleId);
  if (!d || !d.venta.studentId) throw new UserFacingError(NO_VENTA);
  await bloquearPagos(tx, d.pagos.map((p) => p.id));
  await revisarCorrectionId(tx, input);
  if (d.venta.status === 'anulada' || !mismosPagos(vioDeVenta(d, { reservas: [], esperas: [] }), input.vio)) throw new CajaError('CAMBIO');
  const porQueNo = porQueNoElDinero(d);
  if (porQueNo) throw new CajaError(porQueNo);
  const hoy = formasDeCaja(d);
  if (hoy.length === 0) throw new CajaError('SIN_CAMBIOS');
  if (sumaDe(input.pagos) !== sumaDe(hoy)) throw new UserFacingError(PAGOS_NO_SUMAN);
  if (mismasLineas(hoy, input.pagos)) throw new CajaError('SIN_CAMBIOS');
  await descobrarEnCajaTx(tx, e, d, { correctionId: input.correctionId }, now);
  await cobrarEnCajaTx(tx, e, { saleId: input.saleId, lineas: input.pagos, correctionId: input.correctionId }, now);
  const viejo = await reciboVigente(tx, { saleId: input.saleId });
  if (!viejo) throw new Error(`corregirEnTx: la venta ${input.saleId} no tiene recibo vigente.`);
  const nuevo = await sustituirReciboPagoTx(tx, { viejoId: viejo.receiptId, saleId: input.saleId }, now);
  // El dinero, al final: «Lo último» del Inicio lo corta (`sinElCobro`).
  await logAudit(tx, {
    actorId: e.id, action: 'caja.corregir', entity: 'alumna', entityId: d.venta.studentId,
    summary: `Corrigió cómo se pagó ${viejo.folio}, ahora ${nuevo.folio} · ${enPalabras(input.pagos)}`,
  });
}

/** El permiso del día de la venta: el mismo día, `caja.corregir`; otro, `caja.corregir.otros` (D13). */
const permisoDelDia = (e: Equipo, creada: Date, now: Date) => puede(e, studioDate(creada) === studioDate(now) ? 'caja.corregir' : 'caja.corregir.otros');

/**
 * Corregir cómo pagó (spec §11.2; D13 a D16). El orden importa: el permiso general; si ese mismo envío ya lo guardó ella, cómo
 * está hoy la venta (también si después la anularon), sin pedir el permiso del día; si no, ver la venta y el permiso de su día, y
 * solo entonces se mueve dinero. Si la venta ya no es la que vio, `CAMBIO` con la de ahora.
 */
export async function corregirPago(db: Db, e: Equipo, raw: { saleId: string; correctionId: string; pagos: LineaCaja[]; vio: VioVenta }, now: Date): Promise<VentaAbierta> {
  if (!e.permissions.has('caja.corregir.otros')) puede(e, 'caja.corregir');
  const input = parseInput(correccionSchema, raw);
  if (await yaCorregida(db, e, input)) return comoQuedo(db, e, input.saleId, now);
  permisoDelDia(e, (await ventaVisible(db, e, input.saleId, now)).venta.createdAt, now);
  return conComoQuedo(db, e, input.saleId, now, async () => {
    try {
      await inBookingTx(db, (tx) => corregirEnTx(tx, e, input, now));
    } catch (err) {
      // El mismo envío llegó dos veces a la vez: la segunda esperó el candado y ya la encontró hecha.
      if (!(err instanceof CajaError && err.code === 'CAMBIO' && (await yaCorregida(db, e, input)))) throw err;
    }
    return comoQuedo(db, e, input.saleId, now);
  });
}
