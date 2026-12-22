import { randomUUID } from 'node:crypto';
import { asc, eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { Tx } from '@/db';
import { auditLog, cashCut, cashMovement, payment, receipt, sale } from '@/db/schema';
import { inBookingTx } from '@/lib/booking/core';
import { studioDate } from '@/lib/booking/time';
import { cobrarEnCajaTx, corregirEnTx, correccionSchema, descobrarEnCajaTx, lineasSchema, yaCorregida } from '@/lib/caja/corregir';
import { leerDineroDeVenta } from '@/lib/caja/dinero-venta';
import { sustituirReciboPagoTx } from '@/lib/caja/recibo';
import { vioDeVenta } from '@/lib/caja/reservas';
import type { FormaCaja, LineaCaja } from '@/lib/caja/tipos';
import { bloquearVentas } from '@/lib/dinero/candados';
import { emitirReciboPagoTx, leerRecibo } from '@/lib/dinero/recibo';
import { dineroDeVenta } from '@/lib/dinero/disponible';
import type { Equipo } from '@/lib/equipo/acceso';
import { PAGOS_NO_SUMAN } from '@/lib/equipo/ventas';
import { at, makeStudent, makeStudio } from '../helpers/booking';
import { pagoEnLineaPagadoDePrueba, ventaAbiertaDePrueba, ventaConTraspasoDePrueba, ventaDeCajaDePrueba } from '../helpers/dinero';
import { makeEquipo } from '../helpers/equipo';
import { startRealPostgres } from './helpers';
import { overlapTools, reason } from './overlap';

/* Corregir cómo pagó (3c, D13 a D16) y el recibo que sustituye al anterior. */
let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
let recepcion: Equipo;
const NOW = at('2026-11-23', '10:00');
const { overlap } = overlapTools(() => ctx);

beforeAll(async () => {
  ctx = await startRealPostgres();
  await makeStudio(ctx.db);
  recepcion = await makeEquipo(ctx.db, 'recepcion');
});
afterEach(async () => ctx?.closeExtras());
afterAll(async () => ctx?.stop());

const lineas = (...ls: [FormaCaja, number][]): LineaCaja[] => ls.map(([method, amountCents]) => ({ method, amountCents }));
const movs = async (saleId: string) => (await ctx.db.select().from(cashMovement).where(eq(cashMovement.saleId, saleId))).map((m) => `${m.kind}:${m.method}:${m.amountCents}`).sort();
const recibosDe = (saleId: string) => ctx.db.select().from(receipt).where(eq(receipt.saleId, saleId)).orderBy(asc(receipt.number));

describe('las piezas: el dinero que sale y el que entra, y el recibo que sustituye', () => {
  const cambiarFormas = (saleId: string, porque: { correctionId: string } | { nota: string }, nuevas: LineaCaja[], now: Date) => async (tx: Tx) => {
    const d = (await leerDineroDeVenta(tx, saleId))!;
    await descobrarEnCajaTx(tx, recepcion, d, porque, now);
    await cobrarEnCajaTx(tx, recepcion, { saleId, lineas: nuevas, correctionId: 'correctionId' in porque ? porque.correctionId : null }, now);
  };

  it('el recibo nuevo toma el lugar del viejo: folio nuevo, mismos renglones, la fecha de la venta y las formas de ahora', async () => {
    const v = await ventaDeCajaDePrueba(ctx.db, { studentId: await makeStudent(ctx.db, 'Ana Recibo'), typeKey: '12', conRecibo: true, now: at('2026-11-20', '19:00') });
    const nuevo = await ctx.db.transaction(async (tx) => {
      await cambiarFormas(v.saleId, { correctionId: randomUUID() }, lineas(['terminal', 210000]), NOW)(tx);
      return sustituirReciboPagoTx(tx, { viejoId: v.recibo!.receiptId, saleId: v.saleId }, NOW);
    });
    const [viejo, vigente] = await recibosDe(v.saleId);
    expect([viejo.status, viejo.replacedBy, vigente.status, vigente.replacedBy]).toEqual(['sustituido', nuevo.receiptId, 'vigente', null]);
    expect(nuevo.folio).not.toBe(v.recibo!.folio);
    const [antes, ahora] = [leerRecibo(viejo.snapshot), leerRecibo(vigente.snapshot)];
    expect(ahora).toMatchObject({ fecha: '2026-11-20', totalCents: 210000, pagos: [{ forma: 'terminal', montoCents: 210000 }] });
    expect(ahora.renglones).toEqual(antes.renglones);
    expect(vigente.issuedAt).toEqual(NOW);
  });

  it('solo sustituye al vigente: un segundo recibo, o uno ya sustituido, no pasa y el folio no se gasta', async () => {
    const v = await ventaDeCajaDePrueba(ctx.db, { studentId: await makeStudent(ctx.db, 'Ana Un Recibo'), typeKey: '12', conRecibo: true, now: NOW });
    await expect(ctx.db.transaction((tx) => emitirReciboPagoTx(tx, v.saleId, NOW))).rejects.toThrow('ya tiene su recibo');
    const dos = await ctx.db.transaction((tx) => sustituirReciboPagoTx(tx, { viejoId: v.recibo!.receiptId, saleId: v.saleId }, NOW));
    await expect(ctx.db.transaction((tx) => sustituirReciboPagoTx(tx, { viejoId: v.recibo!.receiptId, saleId: v.saleId }, NOW))).rejects.toThrow('ya tiene su recibo');
    const tres = await ctx.db.transaction((tx) => sustituirReciboPagoTx(tx, { viejoId: dos.receiptId, saleId: v.saleId }, NOW));
    const recibos = await recibosDe(v.saleId);
    expect(recibos.map((x) => x.status)).toEqual(['sustituido', 'sustituido', 'vigente']);
    expect(recibos.map((x) => x.replacedBy)).toEqual([dos.receiptId, tres.receiptId, null]);
    expect(recibos[2].number - recibos[1].number).toBe(1);
  });

  it('una corrección no lleva nota y un «no se cobró» sí; el dinero queda en el día en que se hace', async () => {
    const studentId = await makeStudent(ctx.db, 'Ana Nota');
    const [a, b] = [await ventaDeCajaDePrueba(ctx.db, { studentId, typeKey: '12', now: NOW }), await ventaDeCajaDePrueba(ctx.db, { studentId, typeKey: '12', now: NOW })];
    const luego = at('2026-11-24', '09:00');
    const correctionId = randomUUID();
    // El orden en que llegan las formas no importa y una forma en 0 no se guarda.
    await ctx.db.transaction(cambiarFormas(a.saleId, { correctionId }, lineas(['terminal', 110000], ['efectivo', 100000], ['transferencia', 0]), luego));
    expect(await movs(a.saleId)).toEqual(['cobro:efectivo:100000', 'cobro:efectivo:210000', 'cobro:terminal:110000', 'cobro_anulado:efectivo:-210000']);
    const deA = await ctx.db.select().from(cashMovement).where(eq(cashMovement.saleId, a.saleId));
    expect(deA.every((m) => m.note === null)).toBe(true);
    expect(deA.filter((m) => m.createdAt.getTime() === luego.getTime())).toHaveLength(3);
    const pagos = await ctx.db.select().from(payment).where(eq(payment.saleId, a.saleId));
    expect(pagos.map((p) => `${p.status}:${p.method}:${p.amountCents}`).sort()).toEqual(['anulado:efectivo:210000', 'pagado:efectivo:100000', 'pagado:terminal:110000']);
    expect(pagos.every((p) => p.correctionId === correctionId)).toBe(true);

    // Con una nota (anular, S4) sale con ella y sin corrección: se cobra otra vez solo para que la venta sume.
    await ctx.db.transaction(cambiarFormas(b.saleId, { nota: 'No se cobró' }, lineas(['efectivo', 210000]), luego));
    const anulado = (await ctx.db.select().from(cashMovement).where(eq(cashMovement.saleId, b.saleId))).filter((m) => m.kind === 'cobro_anulado');
    expect(anulado).toMatchObject([{ note: 'No se cobró', amountCents: -210000, createdBy: recepcion.id }]);
    expect((await ctx.db.select().from(payment).where(eq(payment.saleId, b.saleId))).every((p) => p.correctionId === null)).toBe(true);
  });

  it('un traspaso no se toca, y un pago que nació de una corrección conserva la suya', async () => {
    const vieja = await ventaDeCajaDePrueba(ctx.db, { studentId: await makeStudent(ctx.db, 'Ana Traspaso'), typeKey: '3', now: NOW });
    const { saleId } = await ventaConTraspasoDePrueba(ctx.db, { viejaId: vieja.saleId, typeKey: '12', diferencia: lineas(['efectivo', 150000]), now: NOW });
    const [c1, c2] = [randomUUID(), randomUUID()];
    await ctx.db.transaction(cambiarFormas(saleId, { correctionId: c1 }, lineas(['terminal', 150000]), NOW));
    await ctx.db.transaction(cambiarFormas(saleId, { correctionId: c2 }, lineas(['transferencia', 150000]), NOW));
    const pagos = await ctx.db.select().from(payment).where(eq(payment.saleId, saleId));
    const cual = (id: string | null) => (id === c1 ? 1 : id === c2 ? 2 : 0);
    expect(pagos.map((p) => `${p.method}:${p.status}:${cual(p.correctionId)}`).sort()).toEqual(['efectivo:anulado:1', 'terminal:anulado:1', 'transferencia:pagado:2', 'traspaso:pagado:0']);
    expect((await dineroDeVenta(ctx.db, saleId)).disponibleCents).toBe(210000);
  });

  it('las líneas: una por forma, en centavos enteros y de más de cero', () => {
    expect(lineasSchema.parse(lineas(['terminal', 110000], ['efectivo', 100000]))).toHaveLength(2);
    for (const mal of [lineas(['terminal', 105000], ['terminal', 105000]), lineas(['terminal', 210000], ['efectivo', 0]), lineas(['efectivo', -100]), lineas(['efectivo', 100.5])]) {
      const r = lineasSchema.safeParse(mal);
      expect(r.success ? 'pasó' : r.error.issues[0].message).toBe(PAGOS_NO_SUMAN);
    }
    expect(lineasSchema.safeParse([{ method: 'en_linea', amountCents: 100 }]).success).toBe(false);
  });

  it('una entrada mal formada siempre contesta en español', () => {
    const bien = { saleId: randomUUID(), correctionId: randomUUID(), pagos: lineas(['terminal', 210000]), vio: { pagos: [randomUUID()], reservas: [], esperas: [] } };
    expect(correccionSchema.safeParse(bien).success).toBe(true);
    const pago = (amountCents: unknown) => ({ ...bien, pagos: [{ method: 'terminal', amountCents }] });
    const montos = [pago(NaN), pago('210000'), pago(undefined), pago(null), pago(Infinity), pago(0.5), pago(-1), pago(10_000_001)];
    const otras = [
      undefined, null, 'x', [], {},
      { ...bien, saleId: undefined }, { ...bien, correctionId: 'x' },
      { ...bien, pagos: [null] }, { ...bien, pagos: ['x'] }, { ...bien, pagos: [{ amountCents: 100 }] }, { ...bien, pagos: undefined }, { ...bien, pagos: 'x' },
      { ...bien, vio: undefined }, { ...bien, vio: null }, { ...bien, vio: {} }, { ...bien, vio: { ...bien.vio, pagos: 'x' } }, { ...bien, vio: { ...bien.vio, pagos: [null] } },
      { ...bien, vio: { ...bien.vio, reservas: undefined } }, { ...bien, vio: { ...bien.vio, esperas: Array(201).fill(randomUUID()) } },
    ];
    for (const x of [...montos, ...otras]) {
      const r = correccionSchema.safeParse(x);
      for (const m of r.success ? ['pasó'] : r.error.issues.map((i) => i.message)) expect([PAGOS_NO_SUMAN, 'Revisa los datos.'], JSON.stringify(x)).toContain(m);
    }
  });
});

describe('la corrección por dentro (`corregirEnTx`, D13 a D15)', () => {
  type Pedido = { saleId: string; correctionId: string; pagos: LineaCaja[]; vio: { pagos: string[]; reservas: string[]; esperas: string[] } };
  const corregir = (input: Pedido, now = NOW, db = ctx.db) => inBookingTx(db, (tx) => corregirEnTx(tx, recepcion, correccionSchema.parse(input), now));
  const vioDe = async (saleId: string) => vioDeVenta((await leerDineroDeVenta(ctx.db, saleId))!, { reservas: [], esperas: [] });
  const venta = async (nombre: string, now = NOW) => {
    const v = await ventaDeCajaDePrueba(ctx.db, { studentId: await makeStudent(ctx.db, nombre), typeKey: '12', conRecibo: true, now });
    return { ...v, vio: await vioDe(v.saleId) };
  };

  it('corrige, sustituye el recibo y lo anota con el dinero al final; ese mismo envío ya se reconoce, y solo de quien lo mandó', async () => {
    const v = await venta('Ana Dentro');
    const input = { saleId: v.saleId, correctionId: randomUUID(), pagos: lineas(['terminal', 110000], ['efectivo', 100000]), vio: v.vio };
    expect(await yaCorregida(ctx.db, recepcion, input)).toBe(false);
    await corregir(input);
    expect(await movs(v.saleId)).toEqual(['cobro:efectivo:100000', 'cobro:efectivo:210000', 'cobro:terminal:110000', 'cobro_anulado:efectivo:-210000']);
    const recibos = await recibosDe(v.saleId);
    expect(recibos.map((x) => x.status)).toEqual(['sustituido', 'vigente']);
    const [{ studentId }] = await ctx.db.select({ studentId: sale.studentId }).from(sale).where(eq(sale.id, v.saleId));
    const [a] = await ctx.db.select().from(auditLog).where(eq(auditLog.entityId, studentId!));
    const [viejo, nuevo] = recibos.map((x) => leerRecibo(x.snapshot).folio);
    expect(a).toMatchObject({ action: 'caja.corregir', entity: 'alumna', actorId: recepcion.id, summary: `Corrigió cómo se pagó ${viejo}, ahora ${nuevo} · $2,100: $1,000 en efectivo y $1,100 con tarjeta` });

    expect(await yaCorregida(ctx.db, recepcion, input)).toBe(true);
    expect(await yaCorregida(ctx.db, await makeEquipo(ctx.db, 'recepcion'), input)).toBe(false);
    expect(await yaCorregida(ctx.db, recepcion, { ...input, correctionId: randomUUID() })).toBe(false);
    expect(await yaCorregida(ctx.db, recepcion, { ...input, pagos: lineas(['terminal', 210000]) })).toBe(false);
    // Los ids en mayúsculas son los mismos: se guardan y se comparan en minúsculas.
    expect(await yaCorregida(ctx.db, recepcion, correccionSchema.parse({ ...input, correctionId: input.correctionId.toUpperCase() }))).toBe(true);
  });

  it('dos a la vez con lo mismo que vieron: gana la primera, la otra recibe CAMBIO y el dinero se mueve una vez', async () => {
    const v = await venta('Ana A La Vez');
    const con = (method: FormaCaja) => () => corregir({ saleId: v.saleId, correctionId: randomUUID(), pagos: lineas([method, 210000]), vio: v.vio }, NOW, ctx.newDb());
    const r = await overlap<void>((tx) => bloquearVentas(tx, [v.saleId]), [con('terminal'), con('transferencia')], { inOrder: true });
    expect(r.map((x) => x.status)).toEqual(['fulfilled', 'rejected']);
    expect(reason(r[1])).toMatchObject({ code: 'CAMBIO' });
    expect(await movs(v.saleId)).toEqual(['cobro:efectivo:210000', 'cobro:terminal:210000', 'cobro_anulado:efectivo:-210000']);
  });

  it('un id de corrección ya usado no sirve para otra cosa: de esta venta, CAMBIO; de otra, datos malos', async () => {
    const [a, b] = [await venta('Ana Id'), await venta('Bea Id')];
    const correctionId = randomUUID();
    await corregir({ saleId: a.saleId, correctionId, pagos: lineas(['terminal', 210000]), vio: a.vio });
    // Aunque haya vuelto a leer la venta: sin esto, dos correcciones quedarían con el mismo id.
    await expect(corregir({ saleId: a.saleId, correctionId, pagos: lineas(['transferencia', 210000]), vio: await vioDe(a.saleId) })).rejects.toMatchObject({ code: 'CAMBIO' });
    await expect(corregir({ saleId: b.saleId, correctionId, pagos: lineas(['terminal', 210000]), vio: b.vio })).rejects.toThrow('Revisa los datos.');
    expect([await movs(a.saleId), await movs(b.saleId)].map((x) => x.length)).toEqual([3, 1]);
  });

  it('otro día y con el corte ya cerrado: los movimientos son de hoy, sin corte, y el de la venta no se toca', async () => {
    const v = await venta('Ana Corte', at('2026-11-20', '19:00'));
    const [m] = await ctx.db.select().from(cashMovement).where(eq(cashMovement.saleId, v.saleId));
    const [corte] = await ctx.db.insert(cashCut).values({ number: 9000, kind: 'corte', openingFloatCents: 0, floatLeftCents: 0, createdAt: at('2026-11-20', '21:00') }).returning({ id: cashCut.id });
    await ctx.db.update(cashMovement).set({ cutId: corte.id }).where(eq(cashMovement.id, m.id));
    await corregir({ saleId: v.saleId, correctionId: randomUUID(), pagos: lineas(['terminal', 210000]), vio: v.vio });
    const despues = await ctx.db.select().from(cashMovement).where(eq(cashMovement.saleId, v.saleId));
    expect(despues.find((x) => x.id === m.id)!.cutId).toBe(corte.id);
    expect(despues.filter((x) => x.id !== m.id).map((x) => [x.cutId, studioDate(x.createdAt)])).toEqual([[null, '2026-11-23'], [null, '2026-11-23']]);
    expect(leerRecibo((await recibosDe(v.saleId))[1].snapshot).fecha).toBe('2026-11-20');
  });

  it('igual que antes, que no suma, en línea, cortesía o anulada: no, y no escribe nada', async () => {
    const v = await venta('Ana Nada');
    const con = (pagos: LineaCaja[]) => corregir({ saleId: v.saleId, correctionId: randomUUID(), pagos, vio: v.vio });
    await expect(con(lineas(['efectivo', 210000]))).rejects.toMatchObject({ code: 'SIN_CAMBIOS' });
    for (const p of [lineas(['terminal', 200000]), []]) await expect(con(p)).rejects.toThrow(PAGOS_NO_SUMAN);
    await expect(corregir({ saleId: randomUUID(), correctionId: randomUUID(), pagos: lineas(['terminal', 210000]), vio: v.vio })).rejects.toThrow('No encontramos esa venta.');

    const studentId = await makeStudent(ctx.db, 'Bea Nada');
    const enLinea = await ventaAbiertaDePrueba(ctx.db, { studentId, typeKey: '12', minutos: 15, now: NOW, pendiente: { proveedor: 'simulado' } });
    await pagoEnLineaPagadoDePrueba(ctx.db, { paymentId: enLinea.paymentId!, now: NOW });
    await expect(corregir({ saleId: enLinea.saleId, correctionId: randomUUID(), pagos: lineas(['efectivo', 210000]), vio: await vioDe(enLinea.saleId) })).rejects.toMatchObject({ code: 'VENTA_EN_LINEA' });
    const regalo = await ventaDeCajaDePrueba(ctx.db, { studentId, typeKey: '12', cortesia: true, now: NOW });
    await expect(corregir({ saleId: regalo.saleId, correctionId: randomUUID(), pagos: lineas(['efectivo', 210000]), vio: await vioDe(regalo.saleId) })).rejects.toMatchObject({ code: 'SIN_CAMBIOS' });

    await ctx.db.update(sale).set({ status: 'anulada', voidedAt: NOW, voidedBy: recepcion.id, voidKind: 'anulada', voidNote: 'Prueba' }).where(eq(sale.id, v.saleId));
    await expect(con(lineas(['terminal', 210000]))).rejects.toMatchObject({ code: 'CAMBIO' });
    expect([await movs(v.saleId), await movs(enLinea.saleId), await movs(regalo.saleId)].map((x) => x.length)).toEqual([1, 0, 0]);
    expect((await recibosDe(v.saleId)).map((x) => x.status)).toEqual(['vigente']);
  });

  it('en una venta que viene de un cambio solo se corrige la diferencia', async () => {
    const vieja = await ventaDeCajaDePrueba(ctx.db, { studentId: await makeStudent(ctx.db, 'Ana Diferencia'), typeKey: '3', now: NOW });
    const { saleId } = await ventaConTraspasoDePrueba(ctx.db, { viejaId: vieja.saleId, typeKey: '12', diferencia: lineas(['efectivo', 150000]), now: NOW });
    const vio = await vioDe(saleId);
    await expect(corregir({ saleId, correctionId: randomUUID(), pagos: lineas(['terminal', 210000]), vio })).rejects.toThrow(PAGOS_NO_SUMAN);
    await corregir({ saleId, correctionId: randomUUID(), pagos: lineas(['terminal', 150000]), vio });
    expect((await ctx.db.select().from(payment).where(eq(payment.saleId, saleId))).map((p) => `${p.method}:${p.status}`).sort()).toEqual(['efectivo:anulado', 'terminal:pagado', 'traspaso:pagado']);
    expect((await dineroDeVenta(ctx.db, saleId)).disponibleCents).toBe(210000);
  });
});
