import { randomUUID } from 'node:crypto';
import { and, eq, inArray } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { auditLog, booking, cashCut, cashMovement, freezeRequest, payment, receipt, refund, sale, studentPackage, waitlistEntry } from '@/db/schema';
import { book } from '@/lib/booking/book';
import { cancelBooking } from '@/lib/booking/cancel';
import { NoCreditError, balanceOf, inBookingTx } from '@/lib/booking/core';
import { grantPackage } from '@/lib/booking/packages';
import { studioDate } from '@/lib/booking/time';
import { joinWaitlist } from '@/lib/booking/waitlist';
import { anularVenta, regresoRecomendado, type Regreso } from '@/lib/caja/anular';
import { corregirPago } from '@/lib/caja/corregir';
import { ventaAbierta, ventasDelDia } from '@/lib/caja/dia';
import { movimientosDelDia } from '@/lib/caja/movimientos';
import { paqueteDeVenta } from '@/lib/caja/reservas';
import type { FormaCaja, LineaCaja, VentaAbierta, VioVenta } from '@/lib/caja/tipos';
import { bloquearVentas } from '@/lib/dinero/candados';
import { dineroDeVenta } from '@/lib/dinero/disponible';
import { leerRecibo } from '@/lib/dinero/recibo';
import { SIN_PERMISO, type Equipo } from '@/lib/equipo/acceso';
import { MOTIVOS_AJUSTAR, ajustarPaquete, deshacerCambio } from '@/lib/equipo/saldo';
import { venderPaquete } from '@/lib/equipo/ventas';
import { aplicarAvisoTx } from '@/lib/pagos/aplicar';
import { avisoDe, cobroEs } from '../helpers/avisos';
import { SISTEMA, alumna, at, fillClass, makeClass, makeStudent, makeStudio, type Studio } from '../helpers/booking';
import { ventaAbiertaDePrueba, ventaConTraspasoDePrueba, ventaDeCajaDePrueba } from '../helpers/dinero';
import { makeEquipo } from '../helpers/equipo';
import { invariantesReservas } from '../helpers/invariantes-reservas';
import { vioDe } from '../helpers/vio';
import { startRealPostgres } from './helpers';
import { holdClass, holdStudent, overlapTools, reason } from './overlap';

/* Anular una venta de caja, porque no se cobró o regresando todo el dinero (3c, S4; D4 a D10, D14 a D16). */
let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
let studio: Studio;
let recepcion: Equipo;
let gerencia: Equipo;
const NOW = at('2026-11-23', '10:00');
const NOTA = 'No le alcanzó el efectivo y ya no compró.';
const { overlap } = overlapTools(() => ctx);

beforeAll(async () => {
  ctx = await startRealPostgres();
  studio = await makeStudio(ctx.db);
  recepcion = await makeEquipo(ctx.db, 'recepcion');
  gerencia = await makeEquipo(ctx.db, 'duena');
});
afterEach(async () => ctx?.closeExtras());
afterAll(async () => ctx?.stop());

const lineas = (...ls: [FormaCaja, number][]): LineaCaja[] => ls.map(([method, amountCents]) => ({ method, amountCents }));
const TODO = lineas(['efectivo', 210000]);
const movs = async (saleId: string) => (await ctx.db.select().from(cashMovement).where(eq(cashMovement.saleId, saleId))).map((m) => `${m.kind}:${m.method}:${m.amountCents}`).sort();
const refunds = async (saleId: string) => (await ctx.db.select().from(refund).where(eq(refund.saleId, saleId))).map((r) => `${r.method}:${r.amountCents}:${r.status}:${r.classesEffect}:${r.note}`).sort();
const recibosDe = async (saleId: string) => (await ctx.db.select().from(receipt).where(eq(receipt.saleId, saleId))).map((r) => `${r.kind}:${r.status}`).sort();
const disponible = async (saleId: string) => (await dineroDeVenta(ctx.db, saleId)).disponibleCents;
const filaDe = async (saleId: string) => (await ctx.db.select().from(sale).where(eq(sale.id, saleId)))[0];
const paquete = async (id: string) => (await ctx.db.select().from(studentPackage).where(eq(studentPackage.id, id)))[0];
const bitacora = async (studentId: string) =>
  (await ctx.db.select().from(auditLog).where(and(eq(auditLog.entityId, studentId), inArray(auditLog.action, ['caja.anular', 'caja.reembolsar'])))).map((a) => `${a.action}:${a.actorId === gerencia.id ? 'gerencia' : 'otra'}:${a.summary}`).sort();
const abrir = (saleId: string, now = NOW, e = gerencia) => ventaAbierta(ctx.db, e, saleId, now);
const bien = async (...ids: string[]) => {
  for (const id of ids) expect(await invariantesReservas(ctx.db, id, NOW)).toEqual([]);
};
/**
 * Cada peso, contado una vez: de esas ventas (una sola, o la cadena de un cambio) no queda nada disponible, en caja entró lo
 * mismo que salió, cada pago `anulado` tiene su cobro y su anulación, y cada reembolso su devolución.
 */
const cadaPesoUnaVez = async (...saleIds: string[]) => {
  const ms = await ctx.db.select().from(cashMovement).where(inArray(cashMovement.saleId, saleIds));
  expect(ms.reduce((s, m) => s + m.amountCents, 0)).toBe(0);
  for (const id of saleIds) expect(await disponible(id)).toBe(0);
  for (const p of await ctx.db.select().from(payment).where(inArray(payment.saleId, saleIds))) {
    const suyos = ms.filter((m) => m.paymentId === p.id).map((m) => `${m.kind}:${m.method}:${m.amountCents}`).sort();
    const cobro = `cobro:${p.method}:${p.amountCents}`;
    expect(suyos).toEqual(p.method === 'traspaso' ? [] : p.status === 'anulado' ? [cobro, `cobro_anulado:${p.method}:${-p.amountCents}`] : [cobro]);
  }
  for (const r of await ctx.db.select().from(refund).where(inArray(refund.saleId, saleIds))) {
    expect(ms.filter((m) => m.refundId === r.id).map((m) => `${m.kind}:${m.method}:${m.amountCents}`)).toEqual([`devolucion:${r.method}:${-r.amountCents}`]);
  }
};
/** Como estaba: ni dinero, ni clases, ni recibo. */
const intacta = async (saleId: string) => {
  expect(await movs(saleId)).toEqual(['cobro:efectivo:210000']);
  expect(await recibosDe(saleId)).toEqual(['pago:vigente']);
  expect((await filaDe(saleId)).status).toBe('pagada');
  expect((await paqueteDeVenta(ctx.db, saleId))!.voidedAt).toBeNull();
};

/** Vendida en caja por Recepción: 12 clases por $2,100, en efectivo si no se dice otra cosa. */
const venta = async (nombre: string, now = NOW, pagos: { method: 'efectivo' | 'tarjeta' | 'transferencia'; amountCents: number }[] = [{ method: 'efectivo', amountCents: 210000 }]) => {
  const studentId = await makeStudent(ctx.db, nombre);
  const v = await venderPaquete(ctx.db, recepcion, { studentId, ventaId: randomUUID(), typeKey: '12', vio: await vioDe(ctx.db, '12'), pago: { cortesia: false, precioVisto: 210000, pagos } }, now);
  return { studentId, saleId: v.ventaId, packageId: v.packageId, vio: (await abrir(v.ventaId, now)).vio };
};
const anular = (v: { saleId: string; vio: VioVenta }, regreso: Regreso | null = null, now = NOW, e = gerencia, db = ctx.db) => anularVenta(db, e, { saleId: v.saleId, nota: NOTA, regreso, vio: v.vio }, now);
let minuto = 0;
/** Una clase a futuro, a una hora que nadie más usa en este archivo (dos clases no empiezan a la vez). */
const clase = (date = '2026-11-26') => makeClass(ctx.db, studio, date, `${12 + Math.floor(minuto / 60)}:${String(minuto++ % 60).padStart(2, '0')}`);
const reservar = async (studentId: string, date?: string, now = NOW) => {
  const classId = await clase(date);
  return { classId, ...(await book(ctx.db, alumna(studentId), { studentId, classId }, now)) };
};
/** Un aviso de la pasarela que confirma el pago de esa compra en línea: la paga y la entrega. */
const pagarEnLinea = (v: { paymentId: string | null; totalCents: number }, ref: string, db = ctx.db) =>
  inBookingTx(db, (tx) =>
    aplicarAvisoTx(
      tx,
      { proveedor: 'simulado', aviso: avisoDe({ tipo: 'cobro.pagado', referencia: ref, pagoId: v.paymentId!, montoCents: v.totalCents }), confirmado: cobroEs({ estado: 'pagado', referencia: ref, montoCents: v.totalCents }) },
      NOW,
    ),
  );

describe('anular porque no se cobró (D4)', () => {
  it('quita las clases, deja los pagos anulados, resta hoy en caja y cancela el recibo', async () => {
    const v = await venta('Ana Anula');
    const { folio } = await abrir(v.saleId);
    const r = await anularVenta(ctx.db, gerencia, { saleId: v.saleId, nota: `  ${NOTA} `, regreso: null, vio: v.vio }, NOW);
    expect(r).toMatchObject({ estado: 'anulada', anulada: { por: gerencia.name, cuando: NOW.toISOString(), nota: NOTA, regreso: [], devoluciones: [] }, porQueNo: 'YA_ANULADA' });
    expect(r.puede).toEqual({ corregir: false, cambiar: false, anular: false, regresar: false, reservar: false });
    expect(await movs(v.saleId)).toEqual(['cobro:efectivo:210000', 'cobro_anulado:efectivo:-210000']);
    // La nota va también en caja: así el corte (3d) distingue un «no se cobró» de una corrección (spec §3.5).
    expect((await ctx.db.select().from(cashMovement).where(eq(cashMovement.saleId, v.saleId))).map((m) => [m.kind, m.note]).sort()).toEqual([['cobro', null], ['cobro_anulado', NOTA]]);
    // Pago y venta, con la misma hora: así sabe F9 que ese pago seguía en la venta al anularla.
    const s = await filaDe(v.saleId);
    expect(s).toMatchObject({ voidedAt: NOW, voidedBy: gerencia.id, voidKind: 'anulada', voidNote: NOTA, replacedBy: null });
    expect((await ctx.db.select().from(payment).where(eq(payment.saleId, v.saleId))).map((x) => [x.status, x.closedAt])).toEqual([['anulado', s.voidedAt]]);
    expect(await recibosDe(v.saleId)).toEqual(['pago:cancelado']);
    expect(await refunds(v.saleId)).toEqual([]);
    expect(await paquete(v.packageId)).toMatchObject({ voidedAt: NOW, voidedBy: gerencia.id, voidReason: NOTA });
    expect(await balanceOf(ctx.db, v.packageId)).toBe(0);
    expect(await bitacora(v.studentId)).toEqual([`caja.anular:gerencia:Anuló ${folio} de Ana Anula`]);
    expect((await ventasDelDia(ctx.db, gerencia, {}, NOW)).total!.cents).toBe((await movimientosDelDia(ctx.db, '2026-11-23')).reduce((x, m) => x + m.amountCents, 0));
    await cadaPesoUnaVez(v.saleId);
    await bien(v.studentId);
  });

  it('corregida y después anulada: solo el pago que seguía en pie se cierra con la hora de la venta', async () => {
    const [corrige, anula] = [at('2026-11-23', '11:00'), at('2026-11-23', '12:00')];
    const v = await venta('Ana Corrige Y Anula');
    const { vio } = await corregirPago(ctx.db, gerencia, { saleId: v.saleId, correctionId: randomUUID(), pagos: lineas(['terminal', 210000]), vio: v.vio }, corrige);
    await anular({ ...v, vio }, null, anula);
    const pagos = await ctx.db.select().from(payment).where(eq(payment.saleId, v.saleId));
    expect(Object.fromEntries(pagos.map((p) => [p.method, [p.status, p.closedAt]]))).toEqual({ efectivo: ['anulado', corrige], terminal: ['anulado', anula] });
    expect((await filaDe(v.saleId)).voidedAt).toEqual(anula);
    expect(await recibosDe(v.saleId)).toEqual(['pago:cancelado', 'pago:sustituido']);
    await cadaPesoUnaVez(v.saleId);
  });

  it('repartida en dos formas: cada una sale de caja por lo suyo', async () => {
    const v = await venta('Ana Repartida', NOW, [{ method: 'efectivo', amountCents: 100000 }, { method: 'tarjeta', amountCents: 110000 }]);
    await anular(v);
    expect(await movs(v.saleId)).toEqual(['cobro:efectivo:100000', 'cobro:terminal:110000', 'cobro_anulado:efectivo:-100000', 'cobro_anulado:terminal:-110000']);
    expect((await ctx.db.select().from(payment).where(eq(payment.saleId, v.saleId))).every((p) => p.status === 'anulado' && p.closedAt?.getTime() === NOW.getTime())).toBe(true);
    await cadaPesoUnaVez(v.saleId);
  });

  it('una cortesía se anula sin dinero ni recibo, y no se le puede «regresar» nada', async () => {
    const studentId = await makeStudent(ctx.db, 'Ana Cortesía');
    const { saleId } = await ventaDeCajaDePrueba(ctx.db, { studentId, typeKey: '3', cortesia: true, now: NOW });
    const v = { saleId, vio: (await abrir(saleId)).vio };
    await expect(anular(v, { formas: lineas(['efectivo', 1]) })).rejects.toMatchObject({ code: 'REGRESO_NO_SUMA' });
    expect(await anular(v)).toMatchObject({ estado: 'anulada', cortesia: true });
    // Repetirla tampoco falla.
    expect(await anular(v)).toMatchObject({ estado: 'anulada', cortesia: true });
    expect([await movs(saleId), await recibosDe(saleId)]).toEqual([[], []]);
    expect(await bitacora(studentId)).toEqual(['caja.anular:gerencia:Anuló la cortesía de Ana Cortesía']);
    await cadaPesoUnaVez(saleId);
    await bien(studentId);
  });

  it('una venta de otro mes, sin quién cobró, ya vencida y con el corte cerrado, se anula igual: resta hoy y el corte no cambia', async () => {
    const studentId = await makeStudent(ctx.db, 'Ana Copia');
    const { saleId, packageId } = await ventaDeCajaDePrueba(ctx.db, { studentId, typeKey: '12', conRecibo: true, now: at('2026-10-09', '18:00') });
    const [cobro] = await ctx.db.select().from(cashMovement).where(eq(cashMovement.saleId, saleId));
    const [corte] = await ctx.db.insert(cashCut).values({ number: 9100, kind: 'corte', openingFloatCents: 0, floatLeftCents: 0, createdAt: at('2026-10-09', '21:00') }).returning({ id: cashCut.id });
    await ctx.db.update(cashMovement).set({ cutId: corte.id }).where(eq(cashMovement.id, cobro.id));
    expect((await paquete(packageId)).expiresOn < '2026-11-23').toBe(true);
    expect(await anular({ saleId, vio: (await abrir(saleId)).vio })).toMatchObject({ estado: 'anulada', dia: '2026-10-09', tocadaOtroDia: '2026-11-23' });
    const despues = await ctx.db.select().from(cashMovement).where(eq(cashMovement.saleId, saleId));
    expect(despues.map((m) => [m.kind, studioDate(m.createdAt), m.cutId]).sort()).toEqual([['cobro', '2026-10-09', corte.id], ['cobro_anulado', '2026-11-23', null]]);
    expect((await ventasDelDia(ctx.db, gerencia, { dia: '2026-10-09' }, NOW)).total).toEqual({ cents: 210000, ventas: 1 });
    expect((await ventasDelDia(ctx.db, gerencia, {}, NOW)).deOtroDia).toContainEqual({ saleId, nombre: 'Ana Copia', vendidaEl: '2026-10-09', netoCents: -210000 });
    await cadaPesoUnaVez(saleId);
    await bien(studentId);
  });

  it('quien puede anular pero no ver esa venta no mueve nada: el permiso va antes que el dinero (D16)', async () => {
    const v = await venta('Ana Sin Ver');
    const ciega = await makeEquipo(ctx.db, 'duena', { permissions: ['caja.anular', 'caja.reembolsar'] });
    for (const regreso of [null, { formas: TODO }]) await expect(anular(v, regreso, NOW, ciega)).rejects.toThrow(SIN_PERMISO);
    await expect(anular(v, null, NOW, recepcion)).rejects.toThrow(SIN_PERMISO); // la ve, pero no puede anular
    // Con solo «las de hoy», la de ayer tampoco.
    const deAyer = await venta('Ana De Ayer', at('2026-11-22', '23:50'));
    await expect(anular(deAyer, null, NOW, await makeEquipo(ctx.db, 'duena', { permissions: ['caja.hoy', 'caja.anular'] }))).rejects.toThrow(SIN_PERMISO);
    for (const { saleId } of [v, deAyer]) await intacta(saleId);
  });

  it('una entrada mal formada contesta en español y no mueve nada; la nota va de 1 a 140 letras que se vean', async () => {
    const v = await venta('Ana Datos');
    const bienArmada = { saleId: v.saleId, nota: NOTA, regreso: null, vio: v.vio };
    const mal: unknown[] = [
      null, undefined, {}, { ...bienArmada, saleId: 'x' }, { ...bienArmada, nota: undefined }, { ...bienArmada, nota: '   ' }, { ...bienArmada, nota: '\u200B' }, { ...bienArmada, nota: 'a'.repeat(141) },
      { ...bienArmada, vio: undefined }, { ...bienArmada, regreso: undefined }, { ...bienArmada, regreso: 'x' }, { ...bienArmada, regreso: { formas: [] } }, { ...bienArmada, regreso: { formas: TODO, motivo: 5 } },
      { ...bienArmada, regreso: { formas: TODO, motivo: 'a'.repeat(141) } },
      // El carácter nulo no lo guarda Postgres: se dice aquí, también en un porqué que no haría falta.
      { ...bienArmada, nota: 'No le\u0000 alcanzó' }, { ...bienArmada, nota: `${NOTA}\u0000` },
      { ...bienArmada, regreso: { formas: TODO, motivo: 'Lo pidió\u0000' } }, { ...bienArmada, regreso: { formas: lineas(['transferencia', 210000]), motivo: 'Lo\u0000 pidió' } }, { ...bienArmada, regreso: { formas: lineas(['transferencia', 210000]), motivo: '\u0000' } },
      { ...bienArmada, regreso: { formas: [{ method: 'en_linea', amountCents: 210000 }] } },
    ];
    for (const x of mal) await expect(anularVenta(ctx.db, gerencia, x as never, NOW), JSON.stringify(x)).rejects.toThrow('Revisa los datos.');
    await expect(anular({ saleId: randomUUID(), vio: v.vio })).rejects.toThrow('No encontramos esa venta.');
    await intacta(v.saleId);
    // Los ids en mayúsculas son los mismos.
    const altas = { ...bienArmada, saleId: v.saleId.toUpperCase(), nota: 'a'.repeat(140), vio: { ...v.vio, pagos: v.vio.pagos.map((id) => id.toUpperCase()) } };
    expect(await anularVenta(ctx.db, gerencia, altas, NOW)).toMatchObject({ saleId: v.saleId, estado: 'anulada' });
  });
});

describe('anular regresando todo (D5, D6, D7)', () => {
  it('con la forma recomendada: un reembolso, una devolución y un D- por forma; los pagos siguen en pie y el disponible queda en 0', async () => {
    const v = await venta('Ana Regresa');
    const luego = at('2026-11-23', '11:00');
    const { folio } = await abrir(v.saleId);
    const formas = await regresoRecomendado(ctx.db, v.saleId);
    expect(formas).toEqual(TODO);
    const r = await anular(v, { formas }, luego);
    expect(r).toMatchObject({ estado: 'anulada', anulada: { nota: NOTA, cuando: luego.toISOString(), regreso: formas, devoluciones: [expect.stringMatching(/^D-\d{4,}$/)] } });
    // Como pagó: la nota es la de anular, no un porqué (F1).
    expect(r.devoluciones).toMatchObject([{ folio: r.anulada!.devoluciones[0], method: 'efectivo', amountCents: 210000, cuando: luego.toISOString(), por: gerencia.name, de: null, pago: ['efectivo'], porQue: null }]);
    expect(await refunds(v.saleId)).toEqual([`efectivo:210000:hecho:dejar:${NOTA}`]);
    expect(await movs(v.saleId)).toEqual(['cobro:efectivo:210000', 'devolucion:efectivo:-210000']);
    expect(await recibosDe(v.saleId)).toEqual(['devolucion:vigente', 'pago:cancelado']);
    const [d] = await ctx.db.select().from(receipt).where(and(eq(receipt.saleId, v.saleId), eq(receipt.kind, 'devolucion')));
    expect(leerRecibo(d.snapshot)).toMatchObject({ tipo: 'devolucion', fecha: '2026-11-23', devuelveDe: folio, totalCents: 210000 });
    expect((await ctx.db.select().from(payment).where(eq(payment.saleId, v.saleId))).map((p) => [p.status, p.closedAt])).toEqual([['pagado', null]]);
    expect(await paquete(v.packageId)).toMatchObject({ voidedAt: luego, voidReason: NOTA });
    expect(await bitacora(v.studentId)).toEqual([
      `caja.anular:gerencia:Anuló ${folio} de Ana Regresa`,
      `caja.reembolsar:gerencia:Le devolvió su dinero a Ana Regresa (${r.anulada!.devoluciones[0]}) · $2,100 en efectivo`,
    ]);
    await cadaPesoUnaVez(v.saleId);
    await bien(v.studentId);
  });

  it('repartida en dos formas y regresada como pagó: un D- por forma, sin pedir por qué', async () => {
    const v = await venta('Ana Dos Formas', NOW, [{ method: 'efectivo', amountCents: 100000 }, { method: 'tarjeta', amountCents: 110000 }]);
    // El orden en que llegan no importa.
    const r = await anular(v, { formas: lineas(['terminal', 110000], ['efectivo', 100000]) });
    expect(r.devoluciones.map((d) => [d.method, d.amountCents, d.porQue])).toEqual([['efectivo', 100000, null], ['terminal', 110000, null]]);
    expect(new Set(r.anulada!.devoluciones).size).toBe(2);
    expect(await refunds(v.saleId)).toEqual([`efectivo:100000:hecho:dejar:${NOTA}`, `terminal:110000:hecho:dejar:${NOTA}`]);
    expect(await movs(v.saleId)).toEqual(['cobro:efectivo:100000', 'cobro:terminal:110000', 'devolucion:efectivo:-100000', 'devolucion:terminal:-110000']);
    await cadaPesoUnaVez(v.saleId);
  });

  it('en otra forma pide por qué, y ese porqué queda en el reembolso; la nota de anular, en la venta', async () => {
    const v = await venta('Ana Otra Forma');
    const formas = lineas(['efectivo', 100000], ['transferencia', 110000]);
    for (const motivo of [undefined, '   ', '\u200B']) await expect(anular(v, { formas, motivo })).rejects.toMatchObject({ code: 'FALTA_MOTIVO' });
    await intacta(v.saleId);
    const r = await anular(v, { formas, motivo: ' No había tanto efectivo ' });
    expect(await refunds(v.saleId)).toEqual(['efectivo:100000:hecho:dejar:No había tanto efectivo', 'transferencia:110000:hecho:dejar:No había tanto efectivo']);
    // Solo se enseña donde pasa de lo que pagó así (F1).
    expect(r.devoluciones.map((d) => [d.method, d.porQue])).toEqual([['efectivo', null], ['transferencia', 'No había tanto efectivo']]);
    expect((await filaDe(v.saleId)).voidNote).toBe(NOTA);
    expect(await recibosDe(v.saleId)).toEqual(['devolucion:vigente', 'devolucion:vigente', 'pago:cancelado']);
    await cadaPesoUnaVez(v.saleId);
  });

  it('pagó con dos formas y todo se fue en efectivo: el efectivo pasa de lo que pagó así y dice por qué; como pagó, un porqué de más no se guarda', async () => {
    const dos = await venta('Ana Todo Efectivo', NOW, [{ method: 'efectivo', amountCents: 100000 }, { method: 'tarjeta', amountCents: 110000 }]);
    expect((await anular(dos, { formas: TODO, motivo: 'Lo pidió en efectivo' })).devoluciones).toMatchObject([{ method: 'efectivo', amountCents: 210000, pago: ['efectivo', 'terminal'], porQue: 'Lo pidió en efectivo' }]);
    await cadaPesoUnaVez(dos.saleId);
    const igual = await venta('Ana Porqué De Más');
    await anular(igual, { formas: TODO, motivo: 'No hacía falta' });
    expect(await refunds(igual.saleId)).toEqual([`efectivo:210000:hecho:dejar:${NOTA}`]);
  });

  it('corregida antes: se recomienda la forma en que quedó, no la primera', async () => {
    const v = await venta('Ana Corregida Regresa');
    const { vio } = await corregirPago(ctx.db, gerencia, { saleId: v.saleId, correctionId: randomUUID(), pagos: lineas(['transferencia', 210000]), vio: v.vio }, NOW);
    const formas = await regresoRecomendado(ctx.db, v.saleId);
    expect(formas).toEqual(lineas(['transferencia', 210000]));
    expect((await anular({ ...v, vio }, { formas })).devoluciones).toMatchObject([{ method: 'transferencia', porQue: null }]);
    expect(await movs(v.saleId)).toEqual(['cobro:efectivo:210000', 'cobro:transferencia:210000', 'cobro_anulado:efectivo:-210000', 'devolucion:transferencia:-210000']);
    await cadaPesoUnaVez(v.saleId);
  });

  it('de menos o de más: no, y no toca nada; sin «Devolver dinero», tampoco', async () => {
    const v = await venta('Ana Suma');
    for (const cents of [209999, 210001]) await expect(anular(v, { formas: lineas(['efectivo', cents]) })).rejects.toMatchObject({ code: 'REGRESO_NO_SUMA' });
    const sinDevolver = await makeEquipo(ctx.db, 'duena', { permissions: ['caja.ingresos', 'caja.anular'] });
    for (const e of [sinDevolver, recepcion]) await expect(anular(v, { formas: TODO }, NOW, e)).rejects.toThrow(SIN_PERMISO);
    await intacta(v.saleId);
    // Decir que no se cobró sí puede.
    expect(await anular(v, null, NOW, sinDevolver)).toMatchObject({ estado: 'anulada', anulada: { por: sinDevolver.name } });
  });

  it('en cero, negativo, con centavos sueltos o con una forma repetida: REGRESO_NO_SUMA, sin tocar nada ni decirle nada a quien no puede ver la venta', async () => {
    const v = await venta('Ana Suma Rara');
    const ciega = await makeEquipo(ctx.db, 'duena', { permissions: ['caja.anular', 'caja.reembolsar'] });
    const noSuma = { code: 'REGRESO_NO_SUMA', message: 'No suma lo que pagó: elige otra vez cómo se lo regresas.' };
    const raras = [
      lineas(['efectivo', 0]), lineas(['efectivo', -210000]), lineas(['efectivo', 209999.5]), lineas(['efectivo', 210000], ['terminal', 0]), lineas(['efectivo', 220000], ['terminal', -10000]),
      lineas(['efectivo', 100000], ['efectivo', 110000]), lineas(['efectivo', 105000.5], ['terminal', 104999.5]), lineas(['efectivo', Number.NaN]), lineas(['efectivo', 10_000_001]),
    ];
    for (const formas of raras) {
      const cual = JSON.stringify(formas);
      await expect(anular(v, { formas }), cual).rejects.toMatchObject(noSuma);
      // Quien no la puede ver oye lo mismo de esta venta que de una que no existe.
      for (const saleId of [v.saleId, randomUUID()]) await expect(anular({ saleId, vio: v.vio }, { formas }, NOW, ciega), cual).rejects.toMatchObject(noSuma);
      await expect(anular(v, { formas }, NOW, recepcion), cual).rejects.toThrow(SIN_PERMISO);
    }
    expect(await refunds(v.saleId)).toEqual([]);
    await intacta(v.saleId);
  });

  it('la que viene de un cambio solo se anula regresando todo, también lo que se pagó antes en su forma de origen, y la vieja no se reabre (D7)', async () => {
    const studentId = await makeStudent(ctx.db, 'Ana Cadena');
    const vieja = await ventaDeCajaDePrueba(ctx.db, { studentId, typeKey: '3', conRecibo: true, pagos: [{ method: 'transferencia', amountCents: 60000 }], now: NOW });
    const { saleId } = await ventaConTraspasoDePrueba(ctx.db, { viejaId: vieja.saleId, typeKey: '12', diferencia: lineas(['terminal', 150000]), now: NOW });
    const v = { saleId, vio: (await abrir(saleId)).vio };
    // Aunque la pantalla no lo ofrezca (F3): a quien diga que no se cobró, cómo está la venta.
    await expect(anular(v)).rejects.toMatchObject({ code: 'SOLO_REGRESANDO', actual: { saleId, estado: 'normal', vieneDeCambio: true, puede: { anular: true, regresar: true } } });
    const formas = await regresoRecomendado(ctx.db, saleId);
    expect(formas).toEqual(lineas(['terminal', 150000], ['transferencia', 60000]));
    // Solo la diferencia no es todo.
    await expect(anular(v, { formas: lineas(['terminal', 150000]) })).rejects.toMatchObject({ code: 'REGRESO_NO_SUMA' });
    const { folio: folioViejo } = await abrir(vieja.saleId);
    const r = await anular(v, { formas });
    expect(r.devoluciones.map((d) => [d.method, d.amountCents, d.de, d.porQue])).toEqual([['terminal', 150000, null, null], ['transferencia', 60000, folioViejo, null]]);
    expect((await ctx.db.select().from(payment).where(eq(payment.saleId, saleId))).map((p) => `${p.method}:${p.status}`).sort()).toEqual(['terminal:pagado', 'traspaso:pagado']);
    expect(await filaDe(vieja.saleId)).toMatchObject({ status: 'anulada', voidKind: 'rehecha', replacedBy: saleId });
    await cadaPesoUnaVez(vieja.saleId, saleId);
    // La que se cambió ya no se anula: el dinero está en la nueva.
    await expect(anular({ saleId: vieja.saleId, vio: { pagos: [], reservas: [], esperas: [] } })).rejects.toMatchObject({ code: 'CAMBIO', actual: { estado: 'cambiada' } });
  });

  it('la que pasó a otra alumna se le regresa a quien la tiene, sin tocar a la de antes', async () => {
    const [ana, karla] = [await makeStudent(ctx.db, 'Ana Pasa'), await makeStudent(ctx.db, 'Karla Recibe')];
    const vieja = await ventaDeCajaDePrueba(ctx.db, { studentId: ana, typeKey: '3', conRecibo: true, now: NOW });
    const n = await ventaConTraspasoDePrueba(ctx.db, { viejaId: vieja.saleId, typeKey: '3', diferencia: [], now: NOW, studentId: karla, por: gerencia.id });
    const r = await anular({ saleId: n.saleId, vio: (await abrir(n.saleId)).vio }, { formas: await regresoRecomendado(ctx.db, n.saleId) });
    expect(r).toMatchObject({ estado: 'anulada', studentId: karla, veniaDe: 'Ana Pasa', anulada: { regreso: lineas(['efectivo', 60000]) } });
    expect([await bitacora(ana), (await bitacora(karla)).length]).toEqual([[], 2]);
    expect((await paquete(n.packageId)).voidedAt).toEqual(NOW);
    expect(await movs(n.saleId)).toEqual(['devolucion:efectivo:-60000']);
    await cadaPesoUnaVez(vieja.saleId, n.saleId);
  });
});

describe('lo que lo impide (D8, D9)', () => {
  it('con una clase usada o un ajuste, no: dice cuál y cómo está', async () => {
    const usada = await venta('Ana Usó');
    const b = await reservar(usada.studentId, '2026-11-24');
    await ctx.db.update(booking).set({ status: 'cancelada_tarde' }).where(eq(booking.id, b.bookingId));
    for (const regreso of [null, { formas: TODO }]) await expect(anular(usada, regreso)).rejects.toMatchObject({ code: 'YA_USADO', actual: { usadas: 1, estado: 'normal' } });
    await intacta(usada.saleId);
    const ajustada = await venta('Ana Ajuste');
    await ajustarPaquete(ctx.db, gerencia, { packageId: ajustada.packageId, studentId: ajustada.studentId, quedan: 13, motivo: MOTIVOS_AJUSTAR[0] }, NOW);
    await expect(anular(ajustada)).rejects.toMatchObject({ code: 'CON_AJUSTES', actual: { ajusteNeto: 1 } });
    await intacta(ajustada.saleId);
  });

  it('un ajuste deshecho sigue impidiéndolo; una clase que ya empezó sin marcar cuenta como usada', async () => {
    const v = await venta('Ana Deshecho');
    const { adjustmentId } = await ajustarPaquete(ctx.db, gerencia, { packageId: v.packageId, studentId: v.studentId, quedan: 10, motivo: MOTIVOS_AJUSTAR[1] }, NOW);
    await deshacerCambio(ctx.db, gerencia, { adjustmentId, studentId: v.studentId }, NOW);
    await expect(anular(v, { formas: TODO })).rejects.toMatchObject({ code: 'CON_AJUSTES', actual: { ajusteNeto: 0 } });
    const e = await venta('Ana Empezó');
    await reservar(e.studentId, '2026-11-24');
    const { vio } = await abrir(e.saleId);
    await expect(anular({ ...e, vio }, null, at('2026-11-24', '23:00'))).rejects.toMatchObject({ code: 'YA_USADO', actual: { usadas: 1 } });
    for (const { saleId } of [v, e]) await intacta(saleId);
  });

  it('pagada en línea, o con dinero que entró en línea: VENTA_EN_LINEA y no mueve nada (D8)', async () => {
    const studentId = await makeStudent(ctx.db, 'Ana En Línea');
    const entregada = await ventaAbiertaDePrueba(ctx.db, { studentId, typeKey: '3', minutos: 15, now: NOW, pendiente: { referencia: 'ch_an_1' } });
    await expect(anular({ saleId: entregada.saleId, vio: { pagos: [], reservas: [], esperas: [] } })).rejects.toThrow('No encontramos esa venta.'); // sin pagar, para Caja no existe
    await pagarEnLinea(entregada, 'ch_an_1');
    // Cambiada en caja (3d): el dinero sigue siendo de la tarjeta.
    const deLinea = await ventaAbiertaDePrueba(ctx.db, { studentId, typeKey: '3', minutos: 15, now: NOW, pendiente: { referencia: 'ch_an_2' } });
    await pagarEnLinea(deLinea, 'ch_an_2');
    const cambiada = await ventaConTraspasoDePrueba(ctx.db, { viejaId: deLinea.saleId, typeKey: '12', diferencia: lineas(['efectivo', 150000]), now: NOW });
    for (const [saleId, cents] of [[entregada.saleId, 60000], [cambiada.saleId, 210000]] as const) {
      const v = { saleId, vio: (await abrir(saleId)).vio };
      const antes = await movs(saleId);
      for (const regreso of [null, { formas: lineas(['efectivo', cents]) }]) await expect(anular(v, regreso)).rejects.toMatchObject({ code: 'VENTA_EN_LINEA', actual: { saleId, porQueNo: 'VENTA_EN_LINEA' } });
      expect(await movs(saleId)).toEqual(antes);
      expect((await filaDe(saleId)).status).toBe('pagada');
      expect((await paqueteDeVenta(ctx.db, saleId))!.voidedAt).toBeNull();
    }
  });

  it('pagada en línea y sin entregar su paquete: también VENTA_EN_LINEA, no «no encontramos esa venta»', async () => {
    const v = await ventaAbiertaDePrueba(ctx.db, { studentId: await makeStudent(ctx.db, 'Ana Sin Entregar'), typeKey: '3', minutos: 15, now: NOW, pendiente: { referencia: 'ch_an_3' } });
    await ctx.db.transaction(async (tx) => {
      await tx.update(payment).set({ status: 'pagado', paidAt: NOW }).where(eq(payment.id, v.paymentId!));
      await tx.update(sale).set({ status: 'pagada', paidAt: NOW }).where(eq(sale.id, v.saleId));
    });
    await expect(anular({ saleId: v.saleId, vio: (await abrir(v.saleId)).vio })).rejects.toMatchObject({ code: 'VENTA_EN_LINEA', actual: { saleId: v.saleId } });
  });

  it('con dinero ya devuelto: YA_DEVUELTA, y no se regresa otra vez', async () => {
    const v = await venta('Ana Ya Devuelta');
    // Una parte, como la dejará Devolver (3d): la venta sigue pagada.
    await ctx.db.transaction(async (tx) => {
      const [r] = await tx.insert(refund).values({ saleId: v.saleId, method: 'efectivo', amountCents: 10000, status: 'hecho', classesEffect: 'dejar', note: 'Una parte', createdBy: gerencia.id, createdAt: NOW, doneAt: NOW }).returning({ id: refund.id });
      await tx.insert(cashMovement).values({ kind: 'devolucion', method: 'efectivo', amountCents: -10000, refundId: r.id, saleId: v.saleId, createdBy: gerencia.id, createdAt: NOW });
    });
    for (const regreso of [null, { formas: lineas(['efectivo', 200000]) }, { formas: TODO }]) await expect(anular(v, regreso)).rejects.toMatchObject({ code: 'YA_DEVUELTA' });
    expect(await movs(v.saleId)).toEqual(['cobro:efectivo:210000', 'devolucion:efectivo:-10000']);
  });
});

describe('sus reservas, su fila y sus pausas (D10, D12)', () => {
  it('cancela lo que tenía reservado y le da el lugar a la que esperaba', async () => {
    const v = await venta('Ana Reservó');
    const bea = await makeStudent(ctx.db, 'Bea En Lista');
    await grantPackage(ctx.db, SISTEMA, { studentId: bea, typeKey: '12' }, NOW);
    const b = await reservar(v.studentId);
    for (let i = 0; i < 4; i++) {
      const x = await makeStudent(ctx.db, `Llena A${i}`);
      await grantPackage(ctx.db, SISTEMA, { studentId: x, typeKey: '12' }, NOW);
      await book(ctx.db, alumna(x), { studentId: x, classId: b.classId }, NOW);
    }
    const w = await joinWaitlist(ctx.db, alumna(bea), { studentId: bea, classId: b.classId }, NOW);
    // Lo que vio antes de que reservara ya no es lo que hay.
    await expect(anular(v)).rejects.toMatchObject({ code: 'CAMBIO', actual: { vio: { reservas: [b.bookingId] } } });
    await intacta(v.saleId);
    await anular({ ...v, vio: (await abrir(v.saleId)).vio });
    expect((await ctx.db.select().from(booking).where(eq(booking.id, b.bookingId)))[0].status).toBe('cancelada');
    expect((await ctx.db.select().from(waitlistEntry).where(eq(waitlistEntry.id, w.entryId)))[0].status).toBe('ofrecida');
    expect(await balanceOf(ctx.db, v.packageId)).toBe(0);
    await cadaPesoUnaVez(v.saleId);
    await bien(v.studentId, bea);
  });

  it('sale de la lista que solo este paquete cubría', async () => {
    const v = await venta('Ana Solo Lista');
    const llena = await clase();
    await fillClass(ctx.db, llena, NOW);
    const w = await joinWaitlist(ctx.db, alumna(v.studentId), { studentId: v.studentId, classId: llena }, NOW);
    const { vio } = await abrir(v.saleId);
    expect(vio.esperas).toEqual([w.entryId]);
    await anular({ ...v, vio }, { formas: TODO });
    expect((await ctx.db.select().from(waitlistEntry).where(eq(waitlistEntry.id, w.entryId)))[0].status).toBe('retirada');
    await bien(v.studentId);
  });

  it('si ya había renovado, conserva su lugar en la lista: su otro paquete empieza hoy y cubre esa clase', async () => {
    const v = await venta('Ana Renovó');
    const segundo = await grantPackage(ctx.db, SISTEMA, { studentId: v.studentId, typeKey: '3' }, NOW);
    const llena = await clase();
    await fillClass(ctx.db, llena, NOW);
    const w = await joinWaitlist(ctx.db, alumna(v.studentId), { studentId: v.studentId, classId: llena }, NOW);
    const { vio } = await abrir(v.saleId);
    expect(vio.esperas).toEqual([]);
    await anular({ ...v, vio });
    expect((await ctx.db.select().from(waitlistEntry).where(eq(waitlistEntry.id, w.entryId)))[0].status).toBe('esperando');
    expect(await paquete(segundo)).toMatchObject({ followsId: null, startsOn: '2026-11-23' });
    await bien(v.studentId);
  });

  it('la que esperaba en la fila se anula sin tocar la que está en curso, y la de atrás la espera a ella', async () => {
    const studentId = await makeStudent(ctx.db, 'Ana En Fila');
    const vende = () => ventaDeCajaDePrueba(ctx.db, { studentId, typeKey: '12', conRecibo: true, now: NOW });
    const [a, b, c] = [await vende(), await vende(), await vende()];
    const antes = await paquete(a.packageId);
    expect(await abrir(b.saleId)).toMatchObject({ enFila: true });
    await anular({ saleId: b.saleId, vio: (await abrir(b.saleId)).vio }, { formas: TODO });
    expect(await paquete(a.packageId)).toEqual(antes);
    expect(await paquete(c.packageId)).toMatchObject({ followsId: a.packageId, voidedAt: null });
    expect((await paquete(c.packageId)).startsOn > '2026-11-23').toBe(true);
    await cadaPesoUnaVez(b.saleId);
    await bien(studentId);
  });

  it('con una pausa sin contestar se anula y la solicitud queda no aceptada por quien anuló; la aceptada se queda como está (D12)', async () => {
    const pausada = async (nombre: string, status: 'en_revision' | 'aceptada') => {
      const v = await venta(nombre);
      const [q] = await ctx.db
        .insert(freezeRequest)
        .values({ packageId: v.packageId, studentId: v.studentId, reason: 'viaje', fromDate: '2026-12-05', toDate: '2026-12-09', status, decidedAt: status === 'aceptada' ? NOW : null })
        .returning({ id: freezeRequest.id });
      expect(await anular({ ...v, vio: (await abrir(v.saleId)).vio })).toMatchObject({ estado: 'anulada', pausa: null });
      await cadaPesoUnaVez(v.saleId);
      return (await ctx.db.select().from(freezeRequest).where(eq(freezeRequest.id, q.id)))[0];
    };
    expect(await pausada('Ana Pausa Pedida', 'en_revision')).toMatchObject({ status: 'no_aceptada', decidedBy: gerencia.id });
    expect(await pausada('Ana Pausa Aceptada', 'aceptada')).toMatchObject({ status: 'aceptada', decidedBy: null });
  });
});

describe('repetir y dos a la vez (D14, D15)', () => {
  it('si se la corrigieron mientras escribía la nota, CAMBIO trae la de ahora con lo que hoy se regresaría, y con eso sí se anula', async () => {
    // Lo que necesita la hoja para quedarse abierta con la nota escrita (`yh-an-cambio`): si todavía se puede y qué forma sale elegida.
    const v = await venta('Ana Nota A Medias');
    await corregirPago(ctx.db, gerencia, { saleId: v.saleId, correctionId: randomUUID(), pagos: lineas(['terminal', 210000]), vio: v.vio }, NOW);
    const input = { saleId: v.saleId, nota: NOTA, regreso: { formas: TODO }, vio: v.vio };
    const err = await anularVenta(ctx.db, gerencia, input, NOW).catch((x: unknown) => x as { actual: VentaAbierta });
    expect(err).toMatchObject({ code: 'CAMBIO', actual: { estado: 'corregida', puede: { anular: true, regresar: true }, regresoSugerido: lineas(['terminal', 210000]) } });
    const { actual } = err as { actual: VentaAbierta };
    expect(await anularVenta(ctx.db, gerencia, { ...input, regreso: { formas: actual.regresoSugerido! }, vio: actual.vio }, NOW)).toMatchObject({ estado: 'anulada', anulada: { regreso: lineas(['terminal', 210000]) } });
    await cadaPesoUnaVez(v.saleId);
  });

  it('anula a las 11:59 PM y reintenta a las 12:01 AM: recibe cómo quedó, sin volver a mover dinero; otra persona, otra nota u otro regreso, sin permiso', async () => {
    const [antes, despues] = [at('2026-11-23', '23:59'), at('2026-11-24', '00:01')];
    const deHoy = () => makeEquipo(ctx.db, 'duena', { permissions: ['caja.hoy', 'caja.anular', 'caja.reembolsar'] });
    const [ella, otra] = [await deHoy(), await deHoy()];
    for (const regreso of [null, { formas: TODO }]) {
      const v = await venta(`Ana Medianoche ${regreso ? 'Regresa' : 'No Cobró'}`, antes);
      const input = { saleId: v.saleId, nota: NOTA, regreso, vio: v.vio };
      await anularVenta(ctx.db, ella, input, antes);
      const caja = await movs(v.saleId);
      expect(await anularVenta(ctx.db, ella, input, despues)).toMatchObject({ estado: 'anulada', anulada: { por: ella.name, nota: NOTA, regreso: regreso?.formas ?? [] } });
      const alReves = regreso ? null : { formas: TODO };
      const no: [Equipo, typeof input][] = [[otra, input], [ella, { ...input, nota: 'Otra cosa' }], [ella, { ...input, regreso: alReves }]];
      for (const [e, x] of no) await expect(anularVenta(ctx.db, e, x, despues)).rejects.toThrow(SIN_PERMISO);
      expect(await movs(v.saleId)).toEqual(caja);
      expect(await refunds(v.saleId)).toHaveLength(regreso ? 1 : 0);
      // Contestar la repetición no abre la venta: quien solo ve las de hoy sigue sin poder abrirla.
      await expect(abrir(v.saleId, despues, ella)).rejects.toThrow(SIN_PERMISO);
      await cadaPesoUnaVez(v.saleId);
    }
  });

  it('con otro porqué ya no es el mismo envío: el que quedó guardado es el primero', async () => {
    const v = await venta('Ana Otro Porqué');
    const formas = lineas(['terminal', 210000]);
    const r = await anular(v, { formas, motivo: 'No había efectivo' });
    expect(await anular(v, { formas, motivo: 'No había efectivo' })).toEqual(r);
    await expect(anular(v, { formas, motivo: 'Lo pidió así' })).rejects.toMatchObject({ code: 'CAMBIO', actual: { estado: 'anulada' } });
    expect(await refunds(v.saleId)).toEqual(['terminal:210000:hecho:dejar:No había efectivo']);
  });

  it('el mismo envío dos veces a la vez anula una sola vez; el de otra persona recibe cómo quedó', async () => {
    const v = await venta('Ana Doble');
    const otra = await makeEquipo(ctx.db, 'duena');
    const con = (e: Equipo) => () => anular(v, { formas: TODO }, NOW, e, ctx.newDb());
    const r = await overlap<unknown>(holdStudent(v.studentId), [con(gerencia), con(gerencia), con(otra)], { inOrder: true });
    expect(r.map((x) => x.status)).toEqual(['fulfilled', 'fulfilled', 'rejected']);
    expect(reason(r[2])).toMatchObject({ code: 'CAMBIO', actual: { estado: 'anulada', anulada: { por: gerencia.name } } });
    expect(await refunds(v.saleId)).toHaveLength(1);
    // Igual, pero diciendo que no se cobró: no se da por hecho.
    await expect(anular(v)).rejects.toMatchObject({ code: 'CAMBIO' });
    await cadaPesoUnaVez(v.saleId);
    await bien(v.studentId);
  });

  it('una dice que no se cobró y otra que se lo regresa, a la vez: gana la primera y el dinero sale una sola vez', async () => {
    for (const primero of ['no se cobró', 'regresa'] as const) {
      const v = await venta(`Ana Las Dos ${primero}`);
      const otra = await makeEquipo(ctx.db, 'duena');
      const ops = [() => anular(v, null, NOW, gerencia, ctx.newDb()), () => anular(v, { formas: TODO }, NOW, otra, ctx.newDb())];
      const r = await overlap<unknown>(holdStudent(v.studentId), primero === 'regresa' ? ops.reverse() : ops, { inOrder: true });
      expect(r.map((x) => x.status), primero).toEqual(['fulfilled', 'rejected']);
      expect(reason(r[1]), primero).toMatchObject({ code: 'CAMBIO', actual: { estado: 'anulada', anulada: { regreso: primero === 'regresa' ? TODO : [] } } });
      expect(await movs(v.saleId), primero).toEqual(['cobro:efectivo:210000', primero === 'regresa' ? 'devolucion:efectivo:-210000' : 'cobro_anulado:efectivo:-210000']);
      await cadaPesoUnaVez(v.saleId);
    }
  });

  it('a la vez que otra corrige cómo pagó: la segunda recibe CAMBIO con cómo quedó, en los dos órdenes', async () => {
    for (const primero of ['corregir', 'anular'] as const) {
      for (const regreso of [null, { formas: TODO }]) {
        const v = await venta(`Ana Corrige Vez ${primero}`);
        const ops: Record<typeof primero, () => Promise<unknown>> = {
          anular: () => anular(v, regreso, NOW, gerencia, ctx.newDb()),
          corregir: () => corregirPago(ctx.newDb(), recepcion, { saleId: v.saleId, correctionId: randomUUID(), pagos: lineas(['terminal', 210000]), vio: v.vio }, NOW),
        };
        const r = await overlap((tx) => bloquearVentas(tx, [v.saleId]), primero === 'anular' ? [ops.anular, ops.corregir] : [ops.corregir, ops.anular], { inOrder: true });
        expect(r.map((x) => x.status), primero).toEqual(['fulfilled', 'rejected']);
        expect(reason(r[1]), primero).toMatchObject({ code: 'CAMBIO', actual: primero === 'anular' ? { estado: 'anulada' } : { estado: 'corregida', formas: lineas(['terminal', 210000]) } });
        if (primero === 'anular') await cadaPesoUnaVez(v.saleId);
        else {
          expect(await disponible(v.saleId)).toBe(210000);
          expect((await paquete(v.packageId)).voidedAt).toBeNull();
        }
      }
    }
  });

  it('a la vez que ella reserva: si reservó antes, CAMBIO y su clase sigue; si se anuló antes, ya no puede reservar', async () => {
    for (const primero of ['reservar', 'anular'] as const) {
      const v = await venta(`Ana Reserva Vez ${primero}`);
      const classId = await clase();
      const ops: Record<typeof primero, () => Promise<unknown>> = {
        anular: () => anular(v, { formas: TODO }, NOW, gerencia, ctx.newDb()),
        reservar: () => book(ctx.newDb(), alumna(v.studentId), { studentId: v.studentId, classId }, NOW),
      };
      const r = await overlap(holdStudent(v.studentId), primero === 'anular' ? [ops.anular, ops.reservar] : [ops.reservar, ops.anular], { inOrder: true });
      expect(r.map((x) => x.status), primero).toEqual(['fulfilled', 'rejected']);
      if (primero === 'anular') {
        expect(reason(r[1])).toBeInstanceOf(NoCreditError);
        await cadaPesoUnaVez(v.saleId);
      } else {
        const [b] = await ctx.db.select().from(booking).where(eq(booking.studentId, v.studentId));
        expect(b.status).toBe('reservada');
        expect(reason(r[1])).toMatchObject({ code: 'CAMBIO', actual: { estado: 'normal', vio: { reservas: [b.id] } } });
        await intacta(v.saleId);
      }
      await bien(v.studentId);
    }
  });

  it('a la vez que ella cancela su clase: si canceló antes, CAMBIO; si se anuló antes, ya no la cancela; la clase regresa una sola vez', async () => {
    for (const primero of ['cancelar', 'anular'] as const) {
      const v = await venta(`Ana Cancela Vez ${primero}`);
      const b = await reservar(v.studentId, '2026-11-27');
      const { vio } = await abrir(v.saleId);
      const ops: Record<typeof primero, () => Promise<unknown>> = {
        anular: () => anular({ ...v, vio }, null, NOW, gerencia, ctx.newDb()),
        cancelar: () => cancelBooking(ctx.newDb(), alumna(v.studentId), { studentId: v.studentId, bookingId: b.bookingId }, NOW),
      };
      const r = await overlap(holdClass(b.classId), primero === 'anular' ? [ops.anular, ops.cancelar] : [ops.cancelar, ops.anular], { inOrder: true });
      expect(r.map((x) => x.status), primero).toEqual(['fulfilled', 'rejected']);
      if (primero === 'cancelar') {
        expect(reason(r[1])).toMatchObject({ code: 'CAMBIO', actual: { estado: 'normal', vio: { reservas: [] } } });
        await intacta(v.saleId);
      } else await cadaPesoUnaVez(v.saleId);
      expect(await balanceOf(ctx.db, v.packageId), primero).toBe(primero === 'anular' ? 0 : 12);
      await bien(v.studentId);
    }
  });

  it('a la vez que le venden otro paquete o entra su compra en línea: pasan las dos, sin trabarse, y el otro queda empezando hoy', async () => {
    for (const cual of ['caja', 'en línea'] as const) {
      for (const primero of ['anular', 'comprar'] as const) {
        const caso = `${cual}, primero ${primero}`;
        const v = await venta(`Ana Compra Vez ${caso}`);
        const ref = `ch_vez_${primero}`;
        const linea = cual === 'en línea' ? await ventaAbiertaDePrueba(ctx.db, { studentId: v.studentId, typeKey: '3', minutos: 15, now: NOW, pendiente: { referencia: ref } }) : null;
        const vio3 = await vioDe(ctx.db, '3');
        const anula = () => anular(v, { formas: TODO }, NOW, gerencia, ctx.newDb()) as Promise<unknown>;
        const compra = (): Promise<unknown> =>
          linea
            ? pagarEnLinea(linea, ref, ctx.newDb())
            : venderPaquete(ctx.newDb(), recepcion, { studentId: v.studentId, ventaId: randomUUID(), typeKey: '3', vio: vio3, pago: { cortesia: false, precioVisto: 60000, pagos: [{ method: 'efectivo', amountCents: 60000 }] } }, NOW);
        const r = await overlap(holdStudent(v.studentId), primero === 'anular' ? [anula, compra] : [compra, anula], { inOrder: true });
        expect(r.map(reason), caso).toEqual([null, null]);
        const enPie = (await ctx.db.select().from(studentPackage).where(eq(studentPackage.studentId, v.studentId))).filter((p) => !p.voidedAt);
        expect(enPie.map((p) => [p.classes, p.startsOn, p.followsId]), caso).toEqual([[3, '2026-11-23', null]]);
        await cadaPesoUnaVez(v.saleId);
        await bien(v.studentId);
      }
    }
  });
});
