import { eq } from 'drizzle-orm';
import { z } from 'zod';
import type { Db, DbOrTx, Tx } from '@/db';
import { cashMovement, refund, sale, student } from '@/db/schema';
import { logAudit } from '@/lib/audit';
import { anularPaqueteTx } from '@/lib/booking/anular';
import { dineroDeVenta } from '@/lib/dinero/disponible';
import { cancelarReciboTx, emitirReciboDevolucionTx, reciboVigente } from '@/lib/dinero/recibo';
import { puede, type Equipo } from '@/lib/equipo/acceso';
import { PAGOS_NO_SUMAN } from '@/lib/equipo/ventas';
import { UserFacingError } from '@/lib/errors';
import { parseInput, sinTextoVisible } from '@/lib/validation';
import { descobrarEnCajaTx, enPalabras, lineasSchema, mismasLineas, sumaDe, vioSchema } from './corregir';
import { comoQuedo, conComoQuedo, ventaVisible } from './dia';
import { formasPorOrigen, leerDineroDeVenta, porQueNoElDinero, sumarFormas, vieneDeUnCambio, type DineroLeido } from './dinero-venta';
import { CajaError } from './errores';
import { NO_VENTA, cancelarLoReservadoTx, enVentaBloqueada, mismoVio, porQueNoElUso, soltarLugaresTx, usoDePaquete, vioDeVenta, type VentaBloqueada } from './reservas';
import type { LineaCaja, VentaAbierta, VioVenta } from './tipos';

export type Regreso = { formas: LineaCaja[]; motivo?: string };

const DATOS = 'Revisa los datos.';
/** El tope de la nota (dibujo p15-h.js: «{n} de 140»), el mismo de `anularPaqueteTx`. */
const NOTA_MAX = 140;
/** Sin el carácter nulo, como `texto` de `sesion.ts` (no se importa de ahí: trae la sesión de Next): Postgres no lo guarda. */
const texto = z.string({ error: DATOS }).refine((v) => !v.includes('\u0000'), DATOS);
const entrada = z.object(
  {
    saleId: z.guid({ error: DATOS }).transform((v) => v.toLowerCase()),
    nota: texto.trim().max(NOTA_MAX, DATOS).refine((v) => !sinTextoVisible(v), DATOS),
    regreso: z
      .object(
        // Un porqué sin letras que se vean es como no decirlo: `FALTA_MOTIVO`, si hacía falta.
        { formas: lineasSchema.min(1, DATOS), motivo: texto.trim().max(NOTA_MAX, DATOS).transform((v) => (sinTextoVisible(v) ? '' : v)).optional() },
        { error: DATOS },
      )
      .nullable(),
    vio: vioSchema,
  },
  { error: DATOS },
);
type Entrada = z.output<typeof entrada>;

/** Un regreso en cero, negativo, con centavos sueltos o con una forma repetida tampoco suma: lo dice con el código de anular, no con el texto de vender. */
function leerEntrada(raw: unknown): Entrada {
  try {
    return parseInput(entrada, raw);
  } catch (err) {
    if (err instanceof UserFacingError && err.message === PAGOS_NO_SUMAN) throw new CajaError('REGRESO_NO_SUMA');
    throw err;
  }
}

/** Con qué formas entró el dinero en pie de la venta: la que se recomienda al regresarlo (D6). En una que viene de un cambio, la de origen. */
export async function regresoRecomendado(db: DbOrTx, saleId: string): Promise<LineaCaja[]> {
  const d = await leerDineroDeVenta(db, saleId);
  if (!d) throw new UserFacingError(NO_VENTA);
  return formasPorOrigen(d);
}

/** Lo que se anota en cada reembolso (D6): como pagó, la nota de anular; en otra forma, por qué (vacío si no lo dijo). */
const notaDelRegreso = (d: DineroLeido, regreso: NonNullable<Entrada['regreso']>, nota: string): string =>
  mismasLineas(regreso.formas, formasPorOrigen(d)) ? nota : (regreso.motivo ?? '');

/** ¿Este envío ya se guardó? La misma persona, la misma nota y el mismo regreso, con su porqué (D14). Solo contesta sí o no. */
async function yaAnulada(db: Db, e: Equipo, input: Entrada): Promise<boolean> {
  const d = await leerDineroDeVenta(db, input.saleId);
  const v = d?.venta;
  if (!d || v?.status !== 'anulada' || v.voidKind !== 'anulada' || v.voidedBy !== e.id || v.voidNote !== input.nota) return false;
  const { regreso } = input;
  const hechos = d.reembolsos.filter((r) => r.status !== 'fallido');
  if (!regreso) return hechos.length === 0;
  const nota = notaDelRegreso(d, regreso, input.nota);
  return hechos.every((r) => r.note === nota) && mismasLineas(hechos.flatMap((r) => (r.method === 'pasarela' ? [] : [{ method: r.method, amountCents: r.amountCents }])), regreso.formas);
}

/** Lo que impide tocar una venta con su paquete, en este orden: el dinero (D8), el uso (D9) y lo que se vio (D14). También lo usa Cambiar (S7). */
export async function revisarVentaTx(tx: Tx, v: VentaBloqueada, vio: VioVenta, now: Date): Promise<void> {
  if (v.dinero.venta.status === 'anulada') throw new CajaError('CAMBIO');
  const porQueNo = porQueNoElDinero(v.dinero) ?? porQueNoElUso(await usoDePaquete(tx, v.paquete.id, now));
  if (porQueNo) throw new CajaError(porQueNo);
  if (!mismoVio(vioDeVenta(v.dinero, v.reservado), vio)) throw new CajaError('CAMBIO');
}

/** Lo que se regresa es todo el dinero en pie, y en otra forma dice por qué (D5, D6). Da la nota de los reembolsos. */
async function revisarRegresoTx(tx: Tx, d: DineroLeido, regreso: NonNullable<Entrada['regreso']>, nota: string): Promise<string> {
  if (sumaDe(regreso.formas) !== (await dineroDeVenta(tx, d.venta.id)).disponibleCents) throw new CajaError('REGRESO_NO_SUMA');
  const suya = notaDelRegreso(d, regreso, nota);
  if (!suya) throw new CajaError('FALTA_MOTIVO');
  return suya;
}

/**
 * Regresa en caja lo que se dice, por forma: un reembolso hecho, una devolución con fecha de hoy y su comprobante «D-»
 * (D5). La suma ya se revisó contra el disponible. Los folios, al final: son el último candado (D15).
 */
async function regresarTx(tx: Tx, e: Equipo, input: { saleId: string; formas: LineaCaja[]; nota: string }, now: Date): Promise<string[]> {
  const ids: string[] = [];
  for (const l of sumarFormas(input.formas)) {
    const [r] = await tx
      .insert(refund)
      .values({ saleId: input.saleId, method: l.method, amountCents: l.amountCents, status: 'hecho', classesEffect: 'dejar', note: input.nota, createdBy: e.id, createdAt: now, doneAt: now })
      .returning({ id: refund.id });
    await tx.insert(cashMovement).values({ kind: 'devolucion', method: l.method, amountCents: -l.amountCents, refundId: r.id, saleId: input.saleId, createdBy: e.id, createdAt: now });
    ids.push(r.id);
  }
  const folios: string[] = [];
  for (const id of ids) folios.push((await emitirReciboDevolucionTx(tx, id, now)).folio);
  return folios;
}

/**
 * Anula una venta de caja que nadie ha usado (spec §11.2 y §11.3). `regreso: null`: no se cobró (D4). Con `regreso`: ya
 * tenía el dinero y se le regresa todo (D5). Le quita las clases, cancela lo que tenía reservado con ellas y suelta sus
 * lugares. Todo el dinero se mueve hoy: el día en que se vendió no cambia.
 */
export async function anularVenta(db: Db, e: Equipo, raw: { saleId: string; nota: string; regreso: Regreso | null; vio: VioVenta }, now: Date): Promise<VentaAbierta> {
  const actor = puede(e, 'caja.anular');
  const input = leerEntrada(raw);
  const { saleId, nota, regreso } = input;
  if (regreso) puede(e, 'caja.reembolsar');
  // La repetición, antes que ver la venta (D14): ya se guardó, y lo guardó esta persona.
  if (await yaAnulada(db, e, input)) return comoQuedo(db, e, saleId, now);
  const vista = await ventaVisible(db, e, saleId, now);
  return conComoQuedo(db, e, saleId, now, async () => {
    // Antes de bloquear: una pagada en línea puede no tener paquete todavía, y el canal no cambia.
    if (porQueNoElDinero(vista) === 'VENTA_EN_LINEA') throw new CajaError('VENTA_EN_LINEA');
    try {
      await enVentaBloqueada(db, { saleId }, now, async (tx, v) => {
        await revisarVentaTx(tx, v, input.vio, now);
        if (!regreso && vieneDeUnCambio(v.dinero)) throw new CajaError('SOLO_REGRESANDO');
        const notaRegreso = regreso ? await revisarRegresoTx(tx, v.dinero, regreso, nota) : nota;
        const quitado = await cancelarLoReservadoTx(tx, actor, v, now);
        await anularPaqueteTx(tx, actor, { packageId: v.paquete.id, motivo: nota }, now);
        await soltarLugaresTx(tx, v, quitado, now);
        // El pago y la venta se cierran con el mismo `now`: así se sabe que ese pago seguía en la venta al anularla (F9).
        if (!regreso) await descobrarEnCajaTx(tx, e, v.dinero, { nota }, now);
        await tx.update(sale).set({ status: 'anulada', voidedAt: now, voidedBy: e.id, voidKind: 'anulada', voidNote: nota }).where(eq(sale.id, saleId));
        const recibo = await reciboVigente(tx, { saleId });
        if (recibo) await cancelarReciboTx(tx, recibo.receiptId);
        const folios = regreso ? await regresarTx(tx, e, { saleId, formas: regreso.formas, nota: notaRegreso }, now) : [];
        const queda = (await dineroDeVenta(tx, saleId)).disponibleCents;
        if (queda !== 0) throw new Error(`anularVenta: a la venta ${saleId} le quedaron ${queda} centavos.`);
        const [a] = await tx.select({ name: student.name, lastName: student.lastName }).from(student).where(eq(student.id, v.paquete.studentId));
        const quien = `${a.name} ${a.lastName}`.trim();
        const suya = { actorId: e.id, entity: 'alumna', entityId: v.paquete.studentId };
        // Solo una venta de $0 va sin recibo.
        await logAudit(tx, { ...suya, action: 'caja.anular', summary: recibo ? `Anuló ${recibo.folio} de ${quien}` : `Anuló la cortesía de ${quien}` });
        // El dinero, al final: «Lo último» del Inicio lo corta (`sinElCobro`).
        if (regreso) await logAudit(tx, { ...suya, action: 'caja.reembolsar', summary: `Le devolvió su dinero a ${quien} (${folios.join(', ')}) · ${enPalabras(regreso.formas)}` });
      });
    } catch (err) {
      // El mismo envío llegó dos veces a la vez: la segunda esperó los candados y ya la encontró hecha.
      if (!(err instanceof CajaError && err.code === 'CAMBIO' && (await yaAnulada(db, e, input)))) throw err;
    }
    return comoQuedo(db, e, saleId, now);
  });
}
