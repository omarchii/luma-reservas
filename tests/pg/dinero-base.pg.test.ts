import { randomUUID } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Tx } from '@/db';
import {
  cashCut,
  cashCutLine,
  cashMovement,
  folioCounter,
  gatewayEvent,
  moneyReview,
  payment,
  receipt,
  refund,
  sale,
  saleLine,
  simulatedCharge,
  studentPackage,
} from '@/db/schema';
import { grantPackage } from '@/lib/booking/packages';
import { dineroDeVenta } from '@/lib/dinero/disponible';
import { SISTEMA, at, makeStudent, makeStudio } from '../helpers/booking';
import { AHORA, guardar, intento, mensajeDe, pagoDePrueba, reembolsoDePrueba, tipoId, ventaDePrueba } from '../helpers/dinero-filas';
import { startRealPostgres } from './helpers';

/*
 * Lo que cuida la base (spec del dinero §5, A2), con Postgres real: nada se borra; casi nada se edita, y lo que cambia, por
 * sus flechas y una vez; las cuatro revisiones diferidas al final de la transacción. Las flechas completas, pareja por
 * pareja contra src/lib/dinero/estados.ts, las recorre tests/pg/migracion-dinero.pg.test.ts (A3). Los cortes de prueba
 * van del 1001 y los recibos del 900001 en adelante: la migración siembra el corte 1 y los contadores (A3).
 */

let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
let ana: string;
let tipo: string;
let paquetes: string[];
let m: Mundo;

type Mundo = { venta: string; renglon: string; pago: string; reembolso: string; movimiento: string; corte: string; linea: string; recibo: string; aviso: string; revision: string };

const nada = async () => null;
async function rechaza<T>(preparar: (tx: Tx) => Promise<T>, probar: (tx: Tx, p: T) => Promise<unknown>): Promise<string> {
  const err = await intento(ctx.db, preparar, probar);
  if (err === null) throw new Error('Se esperaba que la base lo rechazara, y lo dejó');
  return mensajeDe(err);
}
/*
 * `rechaza` y `deja` corren en `intento`, que siempre se deshace: prueban solo los disparadores de antes (BEFORE), nunca
 * las revisiones diferidas, que corren al confirmar. Esas se prueban con `guardar`, en «revisiones al final de la transacción».
 */
const deja = <T>(preparar: (tx: Tx) => Promise<T>, probar: (tx: Tx, p: T) => Promise<unknown>) => intento(ctx.db, preparar, probar);

/** Una venta en línea abierta con su pago en el estado que se pida. */
async function enLinea(tx: Tx, status: 'pendiente' | 'fallido' | 'vencido' = 'pendiente') {
  const v = await ventaDePrueba(tx, { studentId: ana, typeId: tipo, status: 'abierta' });
  return { saleId: v.saleId, pagoId: await pagoDePrueba(tx, { saleId: v.saleId, amountCents: 210000, method: 'en_linea', status }) };
}

/** Rehacer, a mano: la nueva recibe el dinero de la vieja por traspasos, y la vieja pasa a anulada «rehecha». */
async function rehacer(tx: Tx, vieja: string, nueva: { id: string; totalCents: number }, traspasos: { de: string; montoCents: number }[]) {
  await ventaDePrueba(tx, { id: nueva.id, studentId: ana, typeId: tipo, listCents: nueva.totalCents });
  for (const t of traspasos) await pagoDePrueba(tx, { saleId: nueva.id, amountCents: t.montoCents, method: 'traspaso', fromPaymentId: t.de, originPaymentId: t.de });
  await tx.update(sale).set({ status: 'anulada', voidedAt: AHORA, voidKind: 'rehecha', replacedBy: nueva.id }).where(eq(sale.id, vieja));
}

/** Una fila guardada de cada tabla del dinero (pasa las revisiones diferidas). */
async function mundoGuardado(): Promise<Mundo> {
  let out: Mundo | null = null;
  const err = await guardar(ctx.db, async (tx) => {
    const v = await ventaDePrueba(tx, { studentId: ana, typeId: tipo });
    const pago = await pagoDePrueba(tx, { saleId: v.saleId, amountCents: 210000 });
    const reembolso = await reembolsoDePrueba(tx, { saleId: v.saleId, amountCents: 10000 });
    const [mov] = await tx
      .insert(cashMovement)
      .values({ kind: 'cobro', method: 'efectivo', amountCents: 210000, paymentId: pago, saleId: v.saleId, createdAt: AHORA })
      .returning({ id: cashMovement.id });
    const [corte] = await tx
      .insert(cashCut)
      .values({ number: 1001, kind: 'corte', openingFloatCents: 0, floatLeftCents: 0, createdAt: AHORA })
      .returning({ id: cashCut.id });
    const [linea] = await tx
      .insert(cashCutLine)
      .values({ cutId: corte.id, method: 'efectivo', expectedCents: 0, countedCents: 0, differenceCents: 0 })
      .returning({ id: cashCutLine.id });
    const [recibo] = await tx
      .insert(receipt)
      .values({ kind: 'pago', prefix: 'L-', number: 900001, saleId: v.saleId, issuedAt: AHORA, snapshot: { prueba: true } })
      .returning({ id: receipt.id });
    await tx.insert(folioCounter).values({ kind: 'pago', nextNumber: 1 }).onConflictDoNothing();
    const [aviso] = await tx
      .insert(gatewayEvent)
      .values({ provider: 'simulado', eventId: 'ev-mundo', type: 'cobro.pagado', raw: {}, receivedAt: AHORA, result: 'aplicado', processedAt: AHORA })
      .returning({ id: gatewayEvent.id });
    const [revision] = await tx
      .insert(moneyReview)
      .values({ kind: 'pago_de_mas', causeId: pago, paymentId: pago, saleId: v.saleId, createdAt: AHORA })
      .returning({ id: moneyReview.id });
    out = { venta: v.saleId, renglon: v.lineId, pago, reembolso, movimiento: mov.id, corte: corte.id, linea: linea.id, recibo: recibo.id, aviso: aviso.id, revision: revision.id };
  });
  if (err !== null || out === null) throw err ?? new Error('No se guardó el mundo de prueba');
  return out;
}

beforeAll(async () => {
  ctx = await startRealPostgres();
  await makeStudio(ctx.db);
  ana = await makeStudent(ctx.db, 'Ana');
  tipo = await tipoId(ctx.db, '12');
  paquetes = [];
  for (let i = 0; i < 3; i++) paquetes.push(await grantPackage(ctx.db, SISTEMA, { studentId: ana, typeKey: '12' }, at('2026-12-20', '10:00')));
  m = await mundoGuardado();
});
afterAll(async () => {
  await ctx?.stop();
});

const TABLAS = ['sale', 'sale_line', 'payment', 'refund', 'cash_movement', 'cash_cut', 'cash_cut_line', 'receipt', 'folio_counter', 'gateway_event', 'money_review'];

describe('el dinero no se borra (spec §5.1)', () => {
  it.each(TABLAS)('%s', async (tabla) => {
    expect(await rechaza(nada, (tx) => tx.execute(sql.raw(`delete from "${tabla}"`)))).toContain(`El dinero no se borra (${tabla}).`);
  });

  it.each(TABLAS)('%s tampoco se vacía con TRUNCATE', async (tabla) => {
    expect(await rechaza(nada, (tx) => tx.execute(sql.raw(`truncate "${tabla}" cascade`)))).toContain(`El dinero no se borra (${tabla}).`);
  });

  it('simulated_charge sí se borra: es la tabla chica del simulado', async () => {
    const prepara = async (tx: Tx) => {
      await tx.insert(simulatedCharge).values({ ref: `sim-${randomUUID()}`, kind: 'cobro', paymentId: m.pago, amountCents: 1000, status: 'en_proceso', extra: { enProceso: true } });
      return null;
    };
    expect(await deja(prepara, (tx) => tx.delete(simulatedCharge))).toBeNull();
  });
});

describe('lo que no se edita, y lo que cambia una vez (spec §5.1; 3b §13)', () => {
  it('la venta: su estado por sus flechas y sus columnas de cierre, una vez', async () => {
    const venta = eq(sale.id, m.venta);
    expect(await rechaza(nada, (tx) => tx.update(sale).set({ createdBy: 'otra' }).where(venta))).toContain('La venta no se edita');
    expect(await rechaza(nada, (tx) => tx.update(sale).set({ status: 'abierta' }).where(venta))).toContain('La venta no puede pasar de «pagada» a «abierta».');
    expect(await rechaza(nada, (tx) => tx.update(sale).set({ paidAt: new Date(AHORA.getTime() + 1) }).where(venta))).toContain('La hora del pago de la venta se anota una vez');
    expect(await rechaza(nada, (tx) => tx.update(sale).set({ voidNote: 'Nota' }).where(venta))).toContain('La anulación de la venta se anota una vez');
    expect(await rechaza(enLinea, (tx, p) => tx.update(sale).set({ closedAt: AHORA }).where(eq(sale.id, p.saleId)))).toContain(
      'La hora del cierre de la venta se anota una vez, al vencer o cancelarse.',
    );
    const anular = (tx: Tx, nota: string) =>
      tx.update(sale).set({ status: 'anulada', voidedAt: AHORA, voidedBy: 'gaby', voidKind: 'anulada', voidNote: nota }).where(venta);
    expect(await deja(nada, (tx) => anular(tx, 'Se vendió dos veces'))).toBeNull();
    expect(
      await rechaza(
        async (tx) => {
          await anular(tx, 'Una');
          return null;
        },
        (tx) => tx.update(sale).set({ voidNote: 'Otra' }).where(venta),
      ),
    ).toContain('La anulación de la venta se anota una vez');
  });

  it('el renglón: el paquete y el motivo de no entrega, de vacío a lleno, una vez', async () => {
    const renglon = eq(saleLine.id, m.renglon);
    expect(await rechaza(nada, (tx) => tx.update(saleLine).set({ name: 'Otro' }).where(renglon))).toContain('El renglón de una venta no se edita.');
    expect(await deja(nada, (tx) => tx.update(saleLine).set({ packageId: paquetes[0] }).where(renglon))).toBeNull();
    expect(
      await rechaza(
        async (tx) => {
          await tx.update(saleLine).set({ packageId: paquetes[0] }).where(renglon);
          return null;
        },
        (tx) => tx.update(saleLine).set({ packageId: paquetes[1] }).where(renglon),
      ),
    ).toContain('se anotan una vez');
  });

  it('el pago: cada columna de cierre en su momento; la referencia y el motivo como pide el 3b', async () => {
    const pago = eq(payment.id, m.pago);
    expect(await rechaza(nada, (tx) => tx.update(payment).set({ amountCents: 1 }).where(pago))).toContain('El pago no se edita');
    expect(await rechaza(nada, (tx) => tx.update(payment).set({ paidAt: new Date(AHORA.getTime() + 1) }).where(pago))).toContain('La hora del pago se anota una vez');
    expect(await rechaza(nada, (tx) => tx.update(payment).set({ failureCode: 'fondos' }).where(pago))).toContain('El motivo del rechazo solo cambia mientras el pago no está pagado.');
    expect(await rechaza(nada, (tx) => tx.update(payment).set({ correctionId: randomUUID() }).where(pago))).toContain('La corrección se anota al anular el pago.');
    expect(await rechaza(nada, (tx) => tx.update(payment).set({ closedAt: AHORA }).where(pago))).toContain(
      'La hora del cierre de un pago se anota una vez, al fallar, vencer o anularse.',
    );
    const del = (id: string) => eq(payment.id, id);
    // El pago tardío: de vencido o fallido a pagado, y conserva su hora de cierre y su motivo (E2).
    for (const status of ['vencido', 'fallido'] as const) {
      const conMotivo = async (tx: Tx) => {
        const p = await enLinea(tx, status);
        await tx.update(payment).set({ failureCode: 'fondos' }).where(del(p.pagoId));
        return p;
      };
      const tarde = async (tx: Tx, p: { pagoId: string }) => {
        await tx.update(payment).set({ status: 'pagado', providerRef: `r-${p.pagoId}`, paidAt: AHORA }).where(del(p.pagoId));
        const [fila] = await tx.select({ closedAt: payment.closedAt, failureCode: payment.failureCode }).from(payment).where(del(p.pagoId));
        expect(fila).toEqual({ closedAt: AHORA, failureCode: 'fondos' });
      };
      expect(await deja(conMotivo, tarde)).toBeNull();
    }
    // La referencia: de vacío a lleno, una vez, también en un pago vencido o fallido (3b §13; lo pide E4).
    expect(
      await rechaza(enLinea, async (tx, p) => {
        await tx.update(payment).set({ providerRef: 'r-1' }).where(del(p.pagoId));
        await tx.update(payment).set({ providerRef: 'r-2' }).where(del(p.pagoId));
      }),
    ).toContain('La referencia, el detalle y la corrección de un pago se anotan una vez.');
    for (const status of ['vencido', 'fallido'] as const) {
      expect(await deja((tx) => enLinea(tx, status), (tx, p) => tx.update(payment).set({ providerRef: 'r-tarde' }).where(del(p.pagoId)))).toBeNull();
    }
    // El motivo cambia mientras no está pagado (cobro.rechazado sobre un pendiente, 3b).
    expect(
      await deja(enLinea, async (tx, p) => {
        await tx.update(payment).set({ failureCode: 'fondos' }).where(del(p.pagoId));
        await tx.update(payment).set({ failureCode: 'banco' }).where(del(p.pagoId));
      }),
    ).toBeNull();
    // Pagado con su detalle y como pago de más, en la misma escritura; después, ni el exceso ni el detalle cambian.
    const pagar = (tx: Tx, id: string) =>
      tx.update(payment).set({ status: 'pagado', providerRef: `r-${id}`, paidAt: AHORA, excess: true, detail: { marca: 'visa', ultimos4: '4242' } }).where(del(id));
    expect(await deja(enLinea, (tx, p) => pagar(tx, p.pagoId))).toBeNull();
    const pagado = async (tx: Tx) => {
      const p = await enLinea(tx);
      await pagar(tx, p.pagoId);
      return p;
    };
    expect(await rechaza(pagado, (tx, p) => tx.update(payment).set({ excess: false }).where(del(p.pagoId)))).toContain('El pago de más se anota al pasar el pago a pagado');
    expect(await rechaza(pagado, (tx, p) => tx.update(payment).set({ detail: { marca: 'mastercard' } }).where(del(p.pagoId)))).toContain('se anotan una vez');
    // Uno de caja se anula una vez, con su corrección y su hora de cierre.
    expect(await deja(nada, (tx) => tx.update(payment).set({ status: 'anulado', closedAt: AHORA, correctionId: randomUUID() }).where(pago))).toBeNull();
  });

  it('el reembolso: referencia, motivo y hora, una vez', async () => {
    const r = eq(refund.id, m.reembolso);
    expect(await rechaza(nada, (tx) => tx.update(refund).set({ amountCents: 1 }).where(r))).toContain('El reembolso no se edita');
    expect(await rechaza(nada, (tx) => tx.update(refund).set({ doneAt: new Date(AHORA.getTime() + 1) }).where(r))).toContain('La hora del reembolso se anota una vez');
    const aLaTarjeta = async (tx: Tx) => {
      const v = await ventaDePrueba(tx, { studentId: ana, typeId: tipo, channel: 'en_linea' });
      const p = await pagoDePrueba(tx, { saleId: v.saleId, amountCents: 210000, method: 'en_linea' });
      return reembolsoDePrueba(tx, { saleId: v.saleId, amountCents: 1000, method: 'pasarela', paymentId: p, status: 'pendiente' });
    };
    expect(
      await rechaza(aLaTarjeta, async (tx, id) => {
        await tx.update(refund).set({ providerRef: 'rf-1' }).where(eq(refund.id, id));
        await tx.update(refund).set({ providerRef: 'rf-2' }).where(eq(refund.id, id));
      }),
    ).toContain('La referencia y el motivo del rechazo de un reembolso se anotan una vez.');
    // Uno hecho a la tarjeta pasa a fallido si se revierte (reembolso.revertido), con su motivo y su hora tal como estaba.
    const hecho = async (tx: Tx) => {
      const v = await ventaDePrueba(tx, { studentId: ana, typeId: tipo, channel: 'en_linea' });
      const p = await pagoDePrueba(tx, { saleId: v.saleId, amountCents: 210000, method: 'en_linea' });
      return reembolsoDePrueba(tx, { saleId: v.saleId, amountCents: 1000, method: 'pasarela', paymentId: p, status: 'hecho' });
    };
    expect(await deja(hecho, (tx, id) => tx.update(refund).set({ status: 'fallido', failureCode: 'revertido' }).where(eq(refund.id, id)))).toBeNull();
  });

  it('la caja: el movimiento solo toma su corte, una vez; los cortes no se editan', async () => {
    const mov = eq(cashMovement.id, m.movimiento);
    expect(await rechaza(nada, (tx) => tx.update(cashMovement).set({ amountCents: 1 }).where(mov))).toContain('Los movimientos de caja no se editan.');
    const tomado = async (tx: Tx) => {
      await tx.update(cashMovement).set({ cutId: m.corte }).where(mov);
      const [c] = await tx.insert(cashCut).values({ number: 1002, kind: 'corte', openingFloatCents: 0, floatLeftCents: 0, createdAt: AHORA }).returning({ id: cashCut.id });
      return c.id;
    };
    expect(await rechaza(tomado, (tx, otro) => tx.update(cashMovement).set({ cutId: otro }).where(mov))).toContain('Un movimiento que ya tomó un corte no cambia de corte.');
    expect(await rechaza(nada, (tx) => tx.update(cashCut).set({ note: 'Otra' }).where(eq(cashCut.id, m.corte)))).toContain('Los cortes de caja no se editan (cash_cut).');
    expect(await rechaza(nada, (tx) => tx.update(cashCutLine).set({ countedCents: 1, differenceCents: 1 }).where(eq(cashCutLine.id, m.linea)))).toContain(
      'Los cortes de caja no se editan (cash_cut_line).',
    );
  });

  it('el recibo: lo que dijo se queda; vigente → sustituido (con el que lo sustituye) o cancelado', async () => {
    const rec = eq(receipt.id, m.recibo);
    expect(await rechaza(nada, (tx) => tx.update(receipt).set({ snapshot: { otro: true } }).where(rec))).toContain('El recibo no se edita');
    const otro = async (tx: Tx) =>
      (await tx.insert(receipt).values({ kind: 'pago', prefix: 'L-', number: 900002, saleId: m.venta, issuedAt: AHORA, snapshot: {} }).returning({ id: receipt.id }))[0].id;
    expect(await deja(otro, (tx, nuevo) => tx.update(receipt).set({ status: 'sustituido', replacedBy: nuevo }).where(rec))).toBeNull();
    const cancelado = async (tx: Tx) => {
      await tx.update(receipt).set({ status: 'cancelado' }).where(rec);
      return null;
    };
    expect(await rechaza(cancelado, (tx) => tx.update(receipt).set({ status: 'vigente' }).where(rec))).toContain('El recibo no puede pasar de «cancelado» a «vigente».');
  });

  it('el contador de folios solo avanza de uno en uno', async () => {
    const pago = eq(folioCounter.kind, 'pago');
    expect(await deja(nada, (tx) => tx.update(folioCounter).set({ nextNumber: sql`${folioCounter.nextNumber} + 1` }).where(pago))).toBeNull();
    for (const salto of [sql`${folioCounter.nextNumber} + 2`, sql`${folioCounter.nextNumber} - 1`]) {
      expect(await rechaza(nada, (tx) => tx.update(folioCounter).set({ nextNumber: salto }).where(pago))).toContain('El contador de folios solo avanza de uno en uno.');
    }
    // Una columna que llegue después queda fija sola, aunque el número avance bien.
    const conOtra = async (tx: Tx) => {
      await tx.execute(sql`alter table folio_counter add column extra text`);
      return null;
    };
    expect(
      await rechaza(conOtra, (tx) => tx.execute(sql`update folio_counter set extra = 'x', next_number = next_number + 1 where kind = 'pago'`)),
    ).toContain('El contador de folios solo avanza de uno en uno.');
  });

  it('el aviso: lo que llegó no cambia; el resultado, una vez, salvo error → aplicado o no_cuadra; los intentos no bajan', async () => {
    expect(await rechaza(nada, (tx) => tx.update(gatewayEvent).set({ note: 'Otra' }).where(eq(gatewayEvent.id, m.aviso)))).toContain('El aviso ya se aplicó: no cambia.');
    const conError = async (tx: Tx) =>
      (
        await tx
          .insert(gatewayEvent)
          .values({ provider: 'simulado', eventId: `ev-${randomUUID()}`, type: 'cobro.rechazado', raw: { a: 1 }, receivedAt: AHORA, result: 'error', attempts: 2 })
          .returning({ id: gatewayEvent.id })
      )[0].id;
    const del = (id: string) => eq(gatewayEvent.id, id);
    expect(await rechaza(conError, (tx, id) => tx.update(gatewayEvent).set({ raw: { a: 2 } }).where(del(id)))).toContain('El aviso no se edita');
    expect(await deja(conError, (tx, id) => tx.update(gatewayEvent).set({ attempts: 3, nextTryAt: AHORA, note: 'Reintento' }).where(del(id)))).toBeNull();
    expect(await deja(conError, (tx, id) => tx.update(gatewayEvent).set({ result: 'aplicado', processedAt: AHORA }).where(del(id)))).toBeNull();
    expect(await deja(conError, (tx, id) => tx.update(gatewayEvent).set({ result: 'no_cuadra', processedAt: AHORA }).where(del(id)))).toBeNull();
    // «Ya lo revisé» de un aviso en error (E1b): se queda en error, con su hora.
    expect(await deja(conError, (tx, id) => tx.update(gatewayEvent).set({ processedAt: AHORA }).where(del(id)))).toBeNull();
    expect(await rechaza(conError, (tx, id) => tx.update(gatewayEvent).set({ result: 'ignorado', processedAt: AHORA }).where(del(id)))).toContain(
      'El resultado del aviso no puede pasar de «error» a «ignorado».',
    );
    expect(await rechaza(conError, (tx, id) => tx.update(gatewayEvent).set({ attempts: 1 }).where(del(id)))).toContain('Los intentos de un aviso no bajan.');
  });

  it('«Por revisar»: lo que lo causó no cambia; el «Ya lo revisé», una vez', async () => {
    const rev = eq(moneyReview.id, m.revision);
    expect(await rechaza(nada, (tx) => tx.update(moneyReview).set({ kind: 'sin_entregar' }).where(rev))).toContain('Lo que cayó en «Por revisar» no se edita.');
    const revisar = (tx: Tx, nota: string) => tx.update(moneyReview).set({ reviewedBy: 'gaby', reviewedAt: AHORA, reviewNote: nota }).where(rev);
    expect(await deja(nada, (tx) => revisar(tx, 'Se devolvió en caja'))).toBeNull();
    const revisado = async (tx: Tx) => {
      await revisar(tx, 'Una');
      return null;
    };
    expect(await rechaza(revisado, (tx) => revisar(tx, 'Otra'))).toContain('El «Ya lo revisé» se anota una vez.');
  });

  it('un paquete anulado sigue anulado; sus fechas y su fila sí se mueven (spec §3.9; D2)', async () => {
    const pkg = eq(studentPackage.id, paquetes[2]);
    const anular = (tx: Tx) => tx.update(studentPackage).set({ voidedAt: AHORA, voidedBy: 'gaby', voidReason: 'Se dio por error' }).where(pkg);
    expect(await deja(nada, anular)).toBeNull();
    const anulado = async (tx: Tx) => {
      await anular(tx);
      return null;
    };
    expect(await rechaza(anulado, (tx) => tx.update(studentPackage).set({ voidReason: 'Otro motivo' }).where(pkg))).toContain('Un paquete anulado sigue anulado');
    expect(await rechaza(anulado, (tx) => tx.update(studentPackage).set({ voidedAt: null, voidedBy: null, voidReason: null }).where(pkg))).toContain(
      'Un paquete anulado sigue anulado',
    );
    expect(await deja(anulado, (tx) => tx.update(studentPackage).set({ expiresOn: '2027-12-31' }).where(pkg))).toBeNull();
  });
});

describe('revisiones al final de la transacción (spec §5.2)', () => {
  it('las cuatro existen con su nombre, diferibles y diferidas', async () => {
    const r = await ctx.db.execute<{ conname: string; condeferrable: boolean; condeferred: boolean }>(
      sql`select conname, condeferrable, condeferred from pg_constraint where contype = 't' and conname in ('sale_revisada', 'sale_line_revisada', 'payment_revisado', 'refund_revisado') order by conname`,
    );
    expect(r.rows).toEqual(['payment_revisado', 'refund_revisado', 'sale_line_revisada', 'sale_revisada'].map((conname) => ({ conname, condeferrable: true, condeferred: true })));
  });

  const ventaSola = (id: string) =>
    ({ id, studentId: ana, channel: 'caja', status: 'pagada', listTotalCents: 210000, discountCents: 0, totalCents: 210000, createdAt: AHORA, paidAt: AHORA }) as const;

  it('una venta que no suma sus renglones no se guarda, y dice cuál', async () => {
    const id = randomUUID();
    const err = await guardar(ctx.db, async (tx) => {
      await tx.insert(sale).values(ventaSola(id));
      await tx.insert(saleLine).values({ saleId: id, position: 1, kind: 'paquete', packageTypeId: tipo, name: '3 clases', classes: 3, validityDays: 30, isTrial: false, listPriceCents: 60000, discountCents: 0, totalCents: 60000 });
      await pagoDePrueba(tx, { saleId: id, amountCents: 210000 });
    });
    expect(mensajeDe(err)).toContain(`La venta ${id} no suma sus renglones`);
    expect(await ctx.db.select().from(sale).where(eq(sale.id, id))).toEqual([]);
  });

  it('sin renglones no se guarda; y con SET CONSTRAINTS … IMMEDIATE se revisa en ese momento', async () => {
    const id = randomUUID();
    expect(mensajeDe(await guardar(ctx.db, (tx) => tx.insert(sale).values(ventaSola(id))))).toContain(`La venta ${id} no tiene renglones.`);
    const otra = randomUUID();
    const err = await intento(
      ctx.db,
      async (tx) => {
        await tx.insert(sale).values(ventaSola(otra));
        return null;
      },
      (tx) => tx.execute(sql`set constraints sale_revisada immediate`),
    );
    expect(mensajeDe(err)).toContain(`La venta ${otra} no tiene renglones.`);
  });

  it('cortesía solo si todos sus renglones lo son', async () => {
    const id = randomUUID();
    const err = await guardar(ctx.db, async (tx) => {
      await tx.insert(sale).values({ ...ventaSola(id), listTotalCents: 15000, discountCents: 15000, totalCents: 0, cortesia: false });
      await tx.insert(saleLine).values({ saleId: id, position: 1, kind: 'paquete', packageTypeId: tipo, name: 'Clase muestra', classes: 1, validityDays: 30, isTrial: true, listPriceCents: 15000, discountCents: 15000, totalCents: 0, cortesia: true });
    });
    expect(mensajeDe(err)).toContain(`La venta ${id} es cortesía solo si todos sus renglones lo son.`);
  });

  it('una venta pagada suma su total en pagos pagados, sin contar los de más', async () => {
    const corta = randomUUID();
    const err = await guardar(ctx.db, async (tx) => {
      await ventaDePrueba(tx, { id: corta, studentId: ana, typeId: tipo });
      await pagoDePrueba(tx, { saleId: corta, amountCents: 200000 });
    });
    expect(mensajeDe(err)).toContain(`La venta ${corta} está pagada con 200000 y su total es 210000.`);
    const conDeMas = await guardar(ctx.db, async (tx) => {
      const v = await ventaDePrueba(tx, { studentId: ana, typeId: tipo, channel: 'en_linea' });
      await pagoDePrueba(tx, { saleId: v.saleId, amountCents: 210000, method: 'en_linea' });
      await pagoDePrueba(tx, { saleId: v.saleId, amountCents: 50000, method: 'en_linea', excess: true });
    });
    expect(conDeMas).toBeNull();
    const soloDeMas = randomUUID();
    const err2 = await guardar(ctx.db, async (tx) => {
      await ventaDePrueba(tx, { id: soloDeMas, studentId: ana, typeId: tipo, channel: 'en_linea' });
      await pagoDePrueba(tx, { saleId: soloDeMas, amountCents: 210000, method: 'en_linea', excess: true });
    });
    expect(mensajeDe(err2)).toContain(`La venta ${soloDeMas} está pagada con 0 y su total es 210000.`);
  });

  it('un reembolso de más no se guarda; los fallidos no cuentan', async () => {
    const id = randomUUID();
    expect(
      await guardar(ctx.db, async (tx) => {
        await ventaDePrueba(tx, { id, studentId: ana, typeId: tipo, channel: 'en_linea' });
        const p = await pagoDePrueba(tx, { saleId: id, amountCents: 210000, method: 'en_linea' });
        await reembolsoDePrueba(tx, { saleId: id, amountCents: 210000, method: 'pasarela', paymentId: p, status: 'fallido' });
        await reembolsoDePrueba(tx, { saleId: id, amountCents: 210000 });
      }),
    ).toBeNull();
    const err = await guardar(ctx.db, (tx) => reembolsoDePrueba(tx, { saleId: id, amountCents: 1 }));
    expect(mensajeDe(err)).toContain(`La venta ${id} devolvería o pasaría más de lo que tiene: pagado 210000, traspasado 0, reembolsado 210001.`);
  });

  it('un traspaso solo sale de la venta que esta reemplaza (I3)', async () => {
    let ajeno = '';
    expect(
      await guardar(ctx.db, async (tx) => {
        const x = await ventaDePrueba(tx, { studentId: ana, typeId: tipo, channel: 'en_linea' });
        ajeno = await pagoDePrueba(tx, { saleId: x.saleId, amountCents: 210000, method: 'en_linea' });
      }),
    ).toBeNull();
    const nueva = randomUUID();
    const err = await guardar(ctx.db, async (tx) => {
      await ventaDePrueba(tx, { id: nueva, studentId: ana, typeId: tipo });
      await pagoDePrueba(tx, { saleId: nueva, amountCents: 210000, method: 'traspaso', fromPaymentId: ajeno, originPaymentId: ajeno });
    });
    expect(mensajeDe(err)).toContain(`que no es la que reemplaza la venta ${nueva}.`);
  });

  it('de un pago no se pasa más de su monto', async () => {
    const vieja = randomUUID();
    let pA = '';
    expect(
      await guardar(ctx.db, async (tx) => {
        await ventaDePrueba(tx, { id: vieja, studentId: ana, typeId: tipo, channel: 'en_linea' });
        pA = await pagoDePrueba(tx, { saleId: vieja, amountCents: 100000, method: 'en_linea' });
        await pagoDePrueba(tx, { saleId: vieja, amountCents: 110000, method: 'en_linea' });
      }),
    ).toBeNull();
    const err = await guardar(ctx.db, (tx) => rehacer(tx, vieja, { id: randomUUID(), totalCents: 150000 }, [{ de: pA, montoCents: 150000 }]));
    expect(mensajeDe(err)).toContain(`Del pago ${pA} se pasaría 150000 y solo tiene 100000.`);
  });

  it('a la tarjeta: un pago de su venta o el origen de sus traspasos, y nunca más de lo que se pagó con él (I3)', async () => {
    const vieja = randomUUID();
    let pA = '';
    expect(
      await guardar(ctx.db, async (tx) => {
        await ventaDePrueba(tx, { id: vieja, studentId: ana, typeId: tipo, channel: 'en_linea' });
        pA = await pagoDePrueba(tx, { saleId: vieja, amountCents: 210000, method: 'en_linea' });
      }),
    ).toBeNull();
    const nueva = randomUUID();
    expect(
      await guardar(ctx.db, async (tx) => {
        await rehacer(tx, vieja, { id: nueva, totalCents: 210000 }, [{ de: pA, montoCents: 210000 }]);
        // Un pago de más en la nueva: le deja dinero, para que lo que frene abajo sea el tope del pago y no el disponible.
        await pagoDePrueba(tx, { saleId: nueva, amountCents: 50000, method: 'en_linea', excess: true });
      }),
    ).toBeNull();
    const ajena = randomUUID();
    const errAjena = await guardar(ctx.db, async (tx) => {
      await ventaDePrueba(tx, { id: ajena, studentId: ana, typeId: tipo });
      await pagoDePrueba(tx, { saleId: ajena, amountCents: 210000 });
      await reembolsoDePrueba(tx, { saleId: ajena, amountCents: 1000, method: 'pasarela', paymentId: pA });
    });
    expect(mensajeDe(errAjena)).toContain(`va a la tarjeta de otra venta (pago ${pA}).`);
    expect(await guardar(ctx.db, (tx) => reembolsoDePrueba(tx, { saleId: nueva, amountCents: 210000, method: 'pasarela', paymentId: pA }))).toBeNull();
    const errMas = await guardar(ctx.db, (tx) => reembolsoDePrueba(tx, { saleId: nueva, amountCents: 1, method: 'pasarela', paymentId: pA }));
    expect(mensajeDe(errMas)).toContain(`Al pago ${pA} se le devolvería 210001 y solo se pagó 210000.`);
  });

  it('un traspaso solo sale de un pago pagado y lleva el origen de su dinero', async () => {
    const vieja = randomUUID();
    let pagado = '';
    let caido = '';
    expect(
      await guardar(ctx.db, async (tx) => {
        await ventaDePrueba(tx, { id: vieja, studentId: ana, typeId: tipo, channel: 'en_linea' });
        pagado = await pagoDePrueba(tx, { saleId: vieja, amountCents: 210000, method: 'en_linea' });
        caido = await pagoDePrueba(tx, { saleId: vieja, amountCents: 1000, method: 'en_linea', status: 'fallido' });
      }),
    ).toBeNull();
    const nueva = randomUUID();
    let traspaso = '';
    const errCaido = await guardar(ctx.db, async (tx) => {
      await ventaDePrueba(tx, { id: nueva, studentId: ana, typeId: tipo, listCents: 1000 });
      traspaso = await pagoDePrueba(tx, { saleId: nueva, amountCents: 1000, method: 'traspaso', fromPaymentId: caido, originPaymentId: caido });
      await tx.update(sale).set({ status: 'anulada', voidedAt: AHORA, voidKind: 'rehecha', replacedBy: nueva }).where(eq(sale.id, vieja));
    });
    expect(mensajeDe(errCaido)).toContain(`El traspaso ${traspaso} sale del pago ${caido}, que no está pagado.`);
    const errOrigen = await guardar(ctx.db, async (tx) => {
      await ventaDePrueba(tx, { id: nueva, studentId: ana, typeId: tipo, listCents: 1000 });
      traspaso = await pagoDePrueba(tx, { saleId: nueva, amountCents: 1000, method: 'traspaso', fromPaymentId: pagado, originPaymentId: caido });
      await tx.update(sale).set({ status: 'anulada', voidedAt: AHORA, voidKind: 'rehecha', replacedBy: nueva }).where(eq(sale.id, vieja));
    });
    expect(mensajeDe(errOrigen)).toContain(`El traspaso ${traspaso} no lleva el pago de origen de su dinero.`);
  });

  it('el pago del que salió un traspaso no se anula: el traspaso se vuelve a revisar al cerrar', async () => {
    const vieja = randomUUID();
    let pA = '';
    let traspaso = '';
    expect(
      await guardar(ctx.db, async (tx) => {
        await ventaDePrueba(tx, { id: vieja, studentId: ana, typeId: tipo });
        pA = await pagoDePrueba(tx, { saleId: vieja, amountCents: 210000 });
      }),
    ).toBeNull();
    const nueva = randomUUID();
    expect(
      await guardar(ctx.db, async (tx) => {
        await rehacer(tx, vieja, { id: nueva, totalCents: 210000 }, [{ de: pA, montoCents: 210000 }]);
        [{ id: traspaso }] = await tx.select({ id: payment.id }).from(payment).where(eq(payment.saleId, nueva));
      }),
    ).toBeNull();
    const err = await guardar(ctx.db, (tx) => tx.update(payment).set({ status: 'anulado', closedAt: AHORA, correctionId: randomUUID() }).where(eq(payment.id, pA)));
    expect(mensajeDe(err)).toContain(`El traspaso ${traspaso} sale del pago ${pA}, que no está pagado.`);
  });

  it('un reembolso es de un renglón de su venta, vuelve a pedir solo uno fallido y a la tarjeta va contra un pago en línea', async () => {
    let id = '';
    const errRenglon = await guardar(ctx.db, async (tx) => {
      const v = await ventaDePrueba(tx, { studentId: ana, typeId: tipo });
      await pagoDePrueba(tx, { saleId: v.saleId, amountCents: 210000 });
      id = await reembolsoDePrueba(tx, { saleId: v.saleId, amountCents: 1000, saleLineId: m.renglon });
    });
    expect(mensajeDe(errRenglon)).toContain(`El reembolso ${id} es de un renglón de otra venta.`);
    const errOtraVez = await guardar(ctx.db, async (tx) => {
      id = await reembolsoDePrueba(tx, { saleId: m.venta, amountCents: 1000, retryOf: m.reembolso });
    });
    expect(mensajeDe(errOtraVez)).toContain(`El reembolso ${id} vuelve a pedir uno que no falló o que es de otra venta.`);
    const errCaja = await guardar(ctx.db, async (tx) => {
      id = await reembolsoDePrueba(tx, { saleId: m.venta, amountCents: 1000, method: 'pasarela', paymentId: m.pago });
    });
    expect(mensajeDe(errCaja)).toContain(`El reembolso ${id} va contra el pago ${m.pago}, que no es un pago en línea pagado de esa pasarela.`);
  });
});

/*
 * Rehacer y reembolsar, en positivo (spec §18, B1): las operaciones son del 3c y el 3d, pero la base que las cuida es de
 * A2. Las filas se arman a mano, como las escribirían esas operaciones, y cada caso lleva junto la mordida que la base
 * rechaza al confirmar. Lo que ya prueban las de arriba (el tope de un pago al traspasar, un traspaso desde una venta
 * ajena, la tarjeta de otra venta) no se repite.
 */
describe('rehacer y reembolsar: la base acepta lo correcto y rechaza lo de al lado (spec §11.2, §11.3 y §18, B1)', () => {
  const disponible = async (id: string) => (await dineroDeVenta(ctx.db, id)).disponibleCents;

  it('de $2,100 mixto a $1,500: traspasa T = $1,500, devuelve los $600 en la vieja y luego todo lo de la nueva', async () => {
    const vieja = randomUUID();
    let efectivo = '';
    let terminal = '';
    expect(
      await guardar(ctx.db, async (tx) => {
        await ventaDePrueba(tx, { id: vieja, studentId: ana, typeId: tipo });
        efectivo = await pagoDePrueba(tx, { saleId: vieja, amountCents: 100000 });
        terminal = await pagoDePrueba(tx, { saleId: vieja, amountCents: 110000, method: 'terminal' });
      }),
    ).toBeNull();
    // Sin el mínimo, la nueva sumaría $2,100 en pagos (el ejemplo de la spec §11.2).
    const sinMinimo = randomUUID();
    const errSinMinimo = await guardar(ctx.db, async (tx) => {
      await rehacer(tx, vieja, { id: sinMinimo, totalCents: 150000 }, [{ de: terminal, montoCents: 110000 }, { de: efectivo, montoCents: 100000 }]);
    });
    expect(mensajeDe(errSinMinimo)).toContain(`La venta ${sinMinimo} está pagada con 210000 y su total es 150000.`);
    // Lo que sobra, un centavo de más en la vieja.
    const errSobrante = await guardar(ctx.db, async (tx) => {
      await rehacer(tx, vieja, { id: randomUUID(), totalCents: 150000 }, [{ de: terminal, montoCents: 110000 }, { de: efectivo, montoCents: 40000 }]);
      await reembolsoDePrueba(tx, { saleId: vieja, amountCents: 60001 });
    });
    expect(mensajeDe(errSobrante)).toContain(`La venta ${vieja} devolvería o pasaría más de lo que tiene: pagado 210000, traspasado 150000, reembolsado 60001.`);
    // En un paso: primero la terminal, luego el efectivo; los $600 que sobran se devuelven en efectivo en la vieja.
    const nueva = randomUUID();
    expect(
      await guardar(ctx.db, async (tx) => {
        await rehacer(tx, vieja, { id: nueva, totalCents: 150000 }, [{ de: terminal, montoCents: 110000 }, { de: efectivo, montoCents: 40000 }]);
        await reembolsoDePrueba(tx, { saleId: vieja, amountCents: 60000 });
      }),
    ).toBeNull();
    expect(await dineroDeVenta(ctx.db, vieja)).toEqual({ pagadoCents: 210000, excesoCents: 0, traspasadoCents: 150000, reembolsadoCents: 60000, disponibleCents: 0 });
    expect(await disponible(nueva)).toBe(150000);
    // Después, la nueva se reembolsa toda, por las formas en que entró ese dinero; sigue pagada (un reembolso no cambia su estado).
    expect(
      await guardar(ctx.db, async (tx) => {
        await reembolsoDePrueba(tx, { saleId: nueva, amountCents: 110000, method: 'terminal' });
        await reembolsoDePrueba(tx, { saleId: nueva, amountCents: 40000 });
      }),
    ).toBeNull();
    expect(await dineroDeVenta(ctx.db, nueva)).toEqual({ pagadoCents: 150000, excesoCents: 0, traspasadoCents: 0, reembolsadoCents: 150000, disponibleCents: 0 });
    const errMas = await guardar(ctx.db, (tx) => reembolsoDePrueba(tx, { saleId: nueva, amountCents: 1 }));
    expect(mensajeDe(errMas)).toContain(`La venta ${nueva} devolvería o pasaría más de lo que tiene: pagado 150000, traspasado 0, reembolsado 150001.`);
    const [{ status }] = await ctx.db.select({ status: sale.status }).from(sale).where(eq(sale.id, nueva));
    expect(status).toBe('pagada');
  });

  it('tras un reembolso parcial a la tarjeta: el traspaso lleva solo lo que queda, y el tope del pago suma las dos ventas', async () => {
    const vieja = randomUUID();
    let pA = '';
    expect(
      await guardar(ctx.db, async (tx) => {
        await ventaDePrueba(tx, { id: vieja, studentId: ana, typeId: tipo, channel: 'en_linea' });
        pA = await pagoDePrueba(tx, { saleId: vieja, amountCents: 210000, method: 'en_linea' });
      }),
    ).toBeNull();
    expect(await guardar(ctx.db, (tx) => reembolsoDePrueba(tx, { saleId: vieja, amountCents: 60000, method: 'pasarela', paymentId: pA }))).toBeNull();
    // Pasar también lo ya reembolsado: cada traspaso cabe en su pago, pero la vieja quedaría debajo de cero.
    const errReembolsado = await guardar(ctx.db, (tx) => rehacer(tx, vieja, { id: randomUUID(), totalCents: 210000 }, [{ de: pA, montoCents: 210000 }]));
    expect(mensajeDe(errReembolsado)).toContain(`La venta ${vieja} devolvería o pasaría más de lo que tiene: pagado 210000, traspasado 210000, reembolsado 60000.`);
    // Lo que queda, $1,500, a una nueva de $1,500: T = mínimo(1,500, 1,500); la vieja queda en cero.
    const nueva = randomUUID();
    expect(await guardar(ctx.db, (tx) => rehacer(tx, vieja, { id: nueva, totalCents: 150000 }, [{ de: pA, montoCents: 150000 }]))).toBeNull();
    expect(await dineroDeVenta(ctx.db, vieja)).toEqual({ pagadoCents: 210000, excesoCents: 0, traspasadoCents: 150000, reembolsadoCents: 60000, disponibleCents: 0 });
    // Todo lo de la nueva, a la misma tarjeta: $600 desde la vieja más $1,500 desde la nueva llegan justo a lo que se pagó.
    expect(await guardar(ctx.db, (tx) => reembolsoDePrueba(tx, { saleId: nueva, amountCents: 150000, method: 'pasarela', paymentId: pA }))).toBeNull();
    expect(await disponible(nueva)).toBe(0);
    const errMas = await guardar(ctx.db, (tx) => reembolsoDePrueba(tx, { saleId: nueva, amountCents: 1, method: 'pasarela', paymentId: pA }));
    expect(mensajeDe(errMas)).toContain(`Al pago ${pA} se le devolvería 210001 y solo se pagó 210000.`);
  });

  it('a uno más caro: el traspaso de todo más un cobro nuevo de la diferencia, justo el total', async () => {
    const vieja = randomUUID();
    let efectivo = '';
    expect(
      await guardar(ctx.db, async (tx) => {
        await ventaDePrueba(tx, { id: vieja, studentId: ana, typeId: tipo, listCents: 150000 });
        efectivo = await pagoDePrueba(tx, { saleId: vieja, amountCents: 150000 });
      }),
    ).toBeNull();
    const masCaro = async (tx: Tx, nueva: string, diferenciaCents: number) => {
      await rehacer(tx, vieja, { id: nueva, totalCents: 210000 }, [{ de: efectivo, montoCents: 150000 }]);
      const cobro = await pagoDePrueba(tx, { saleId: nueva, amountCents: diferenciaCents, method: 'terminal' });
      await tx.insert(cashMovement).values({ kind: 'cobro', method: 'terminal', amountCents: diferenciaCents, paymentId: cobro, saleId: nueva, createdAt: AHORA });
    };
    for (const [diferencia, suma] of [
      [59999, 209999],
      [60001, 210001],
    ]) {
      const otra = randomUUID();
      expect(mensajeDe(await guardar(ctx.db, (tx) => masCaro(tx, otra, diferencia)))).toContain(`La venta ${otra} está pagada con ${suma} y su total es 210000.`);
    }
    const nueva = randomUUID();
    expect(await guardar(ctx.db, (tx) => masCaro(tx, nueva, 60000))).toBeNull();
    expect(await dineroDeVenta(ctx.db, vieja)).toEqual({ pagadoCents: 150000, excesoCents: 0, traspasadoCents: 150000, reembolsadoCents: 0, disponibleCents: 0 });
    expect(await dineroDeVenta(ctx.db, nueva)).toEqual({ pagadoCents: 210000, excesoCents: 0, traspasadoCents: 0, reembolsadoCents: 0, disponibleCents: 210000 });
  });
});
