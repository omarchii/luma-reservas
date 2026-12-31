import { randomUUID } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { classSession, packageType, payment, paymentHold, reformer, sale, saleLine, simulatedCharge, student, waitlistEntry } from '@/db/schema';
import { book } from '@/lib/booking/book';
import { grantPackage } from '@/lib/booking/packages';
import { addDays, studioDate } from '@/lib/booking/time';
import { consultarPago, consultarVencido } from '@/lib/compra/consultar';
import { empezarCompra, reintentarCobro, type PedidoCompra } from '@/lib/compra/empezar';
import { getLegalTexts } from '@/lib/legal/texts';
import { CobroEnProcesoError, PasarelaLentaError } from '@/lib/pagos/tipos';
import { SISTEMA, alumna, fillClass, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { cobroEs } from './helpers/avisos';
import { compraDePrueba, tipoDe } from './helpers/compra';
import { createTestDb } from './helpers/db';
import { avisoGuardadoDePrueba, pagoEnLineaPagadoDePrueba } from './helpers/dinero';
import { intentoDePrueba } from './helpers/dinero-filas';
import { nuevoConductorFalso } from './helpers/pagos-falso';

const estado = vi.hoisted(() => ({ cobros: true, cancelarLanza: false, entrePasos: null as null | ((d: unknown) => Promise<void>) }));
vi.mock('@/lib/compra/encender', () => ({ cobrarEnLineaActivo: async () => estado.cobros }));
// `entrePasos`: un cambio que llega después del paso 1 y antes de la transacción (como el `cobro.en_proceso` de otro
// aparato; hallazgo de Fable, F1): `empezarCompra` lee el lugar apartado con `db`, fuera de la transacción, justo antes de
// abrirla (dentro, con su `tx`, se desharía con ella).
vi.mock('@/lib/compra/lugar', async (original) => {
  const real = await original<typeof import('@/lib/compra/lugar')>();
  return {
    ...real,
    lugarApartadoDe: async (...a: Parameters<typeof real.lugarApartadoDe>) => {
      await estado.entrePasos?.(a[0]);
      return real.lugarApartadoDe(...a);
    },
  };
});
// `cancelarLanza`: `cancelarCobroDe` lanza (una falla de la base), para probar que la compra nueva ya guardada no se pierde.
// También por `cancelarVencido` (K2: el camino único de los pagos que se vencen marcados), que la llama por dentro.
vi.mock('@/lib/pagos/cobrar', async (original) => {
  const real = await original<typeof import('@/lib/pagos/cobrar')>();
  return {
    ...real,
    cancelarCobroDe: async (...a: Parameters<typeof real.cancelarCobroDe>) => {
      if (estado.cancelarLanza) throw new Error('la base no contestó');
      return real.cancelarCobroDe(...a);
    },
    cancelarVencido: async (...a: Parameters<typeof real.cancelarVencido>) => {
      if (estado.cancelarLanza) throw new Error('la base no contestó');
      return real.cancelarVencido(...a);
    },
  };
});

const MIN = 60_000;
let db: Db;
let studio: Studio;
let ana: string;
let now: Date;
let cls: string;
beforeEach(async () => {
  // Inventada aquí: la llave del simulado nunca va en un archivo de configuración del repo.
  vi.stubEnv('PAYMENTS_PROVIDER', 'simulado');
  vi.stubEnv('PAGOS_SIMULADO_LLAVE', 'k'.repeat(32));
  estado.cobros = true;
  estado.cancelarLanza = false;
  estado.entrePasos = null;
  db = await createTestDb();
  studio = await makeStudio(db);
  ana = await makeStudent(db, 'Ana');
  now = new Date();
  cls = await makeClass(db, studio, addDays(studioDate(now), 2), '18:00');
});
afterEach(() => vi.unstubAllEnvs());

/** Lo que manda la pantalla: lo que vio es lo de la base (también la hora de la clase), salvo que la prueba lo cambie. */
async function pedido(key: string, extra: Partial<PedidoCompra> = {}): Promise<PedidoCompra> {
  const t = await tipoDe(db, key);
  const [c] = extra.classId ? await db.select({ startsAt: classSession.startsAt }).from(classSession).where(eq(classSession.id, extra.classId)) : [];
  const vio = { priceCents: t.priceCents, classes: t.classes, validityDays: t.validityDays, ...(c ? { startsAt: c.startsAt.toISOString() } : {}) };
  return { ventaId: randomUUID(), typeId: t.id, vio, ...extra };
}
const ventaDe = async (id: string) => (await db.select().from(sale).where(eq(sale.id, id)))[0];
const pagosDe = (saleId: string) => db.select().from(payment).where(eq(payment.saleId, saleId));
const lugaresDe = (studentId: string) => db.select().from(paymentHold).where(eq(paymentHold.studentId, studentId)).orderBy(paymentHold.createdAt);
const ventasDe = (studentId: string) => db.select().from(sale).where(eq(sale.studentId, studentId));
const r = (i: number) => studio.reformers[i].id;
/** Una pasarela que dice «sin pagar» de la compra anterior. */
const sinPagar = () => {
  const c = nuevoConductorFalso();
  c.consultarCobro.mockResolvedValue(cobroEs({ estado: 'pendiente' }));
  return c;
};

describe('empezarCompra: nace la compra (spec 3b §3)', () => {
  it('venta en línea abierta con su copia, términos y vencimiento; pago pendiente con su cobro abierto', async () => {
    const p = await pedido('12');
    expect(await empezarCompra(db, ana, p, now)).toEqual({ ok: true, saleId: p.ventaId, abierta: true });
    const v = await ventaDe(p.ventaId);
    expect(v).toMatchObject({ studentId: ana, channel: 'en_linea', status: 'abierta', totalCents: 210000, listTotalCents: 210000, discountCents: 0, classId: null, reformerId: null, termsVersion: (await getLegalTexts(db)).version });
    expect(v.expiresAt!.getTime()).toBe(now.getTime() + 30 * MIN);
    expect(await db.select().from(saleLine).where(eq(saleLine.saleId, p.ventaId))).toEqual([
      expect.objectContaining({ position: 1, kind: 'paquete', packageTypeId: p.typeId, name: '12 clases', classes: 12, validityDays: 30, isTrial: false, totalCents: 210000 }),
    ]);
    expect(await pagosDe(p.ventaId)).toEqual([expect.objectContaining({ status: 'pendiente', method: 'en_linea', provider: 'simulado', amountCents: 210000, providerRef: expect.any(String) })]);
  });

  it('con clase y el reformer libre: aparta ese lugar', async () => {
    const p = await pedido('12', { classId: cls, reformerId: r(2) });
    expect((await empezarCompra(db, ana, p, now)).ok).toBe(true);
    expect(await ventaDe(p.ventaId)).toMatchObject({ classId: cls, reformerId: r(2) });
    expect(await lugaresDe(ana)).toEqual([expect.objectContaining({ saleId: p.ventaId, classId: cls, reformerId: r(2), status: 'apartado' })]);
  });

  it('con clase y sin reformer («Comprar otro igual»): aparta el sugerido', async () => {
    const p = await pedido('12', { classId: cls });
    await empezarCompra(db, ana, p, now);
    const [lugar] = await lugaresDe(ana);
    expect(lugar.status).toBe('apartado');
    expect((await ventaDe(p.ventaId)).reformerId).toBe(lugar.reformerId);
  });

  // Caso 39: lo que manda el navegador no cuenta; el precio sale de la base.
  it('si el precio cambió: paquete_cambio con lo nuevo, y no se crea nada', async () => {
    const p = await pedido('12');
    await db.update(packageType).set({ priceCents: 220000 }).where(eq(packageType.id, p.typeId));
    expect(await empezarCompra(db, ana, p, now)).toEqual({ ok: false, motivo: 'paquete_cambio', nuevo: expect.objectContaining({ typeId: p.typeId, priceCents: 220000 }) });
    expect(await ventasDe(ana)).toEqual([]);
  });

  it('la muestra se compra en el estudio; un tipo oculto no se vende; apagado no empieza (decisión 1)', async () => {
    expect(await empezarCompra(db, ana, await pedido('muestra'), now)).toEqual({ ok: false, motivo: 'muestra_en_estudio' });
    const oculto = await pedido('3');
    await db.update(packageType).set({ visible: false }).where(eq(packageType.id, oculto.typeId));
    expect(await empezarCompra(db, ana, oculto, now)).toEqual({ ok: false, motivo: 'no_se_vende' });
    estado.cobros = false;
    expect(await empezarCompra(db, ana, await pedido('12'), now)).toEqual({ ok: false, motivo: 'cobros_apagados' });
    expect(await ventasDe(ana)).toEqual([]);
  });

  it('un pedido mal armado: algo_cambio', async () => {
    const p = await pedido('12');
    expect(await empezarCompra(db, ana, { ...p, ventaId: 'no-es-uuid' }, now)).toEqual({ ok: false, motivo: 'algo_cambio' });
    expect(await empezarCompra(db, ana, { ...p, reformerId: r(0) }, now)).toEqual({ ok: false, motivo: 'algo_cambio' }); // reformer sin clase
    expect(await empezarCompra(db, ana, { ...p, classId: cls }, now)).toEqual({ ok: false, motivo: 'algo_cambio' }); // clase sin la hora que vio
  });

  // Spec 3b §5.7, revisión, hallazgo 17: nunca a una hora que no aceptó.
  it('la clase se movió desde que la vio: algo_cambio, y no se crea nada ni se aparta', async () => {
    const p = await pedido('12', { classId: cls, reformerId: r(2) });
    const antes = { ...p, vio: { ...p.vio, startsAt: new Date(Date.parse(p.vio.startsAt!) - 60 * MIN).toISOString() } };
    expect(await empezarCompra(db, ana, antes, now)).toEqual({ ok: false, motivo: 'algo_cambio' });
    expect(await ventasDe(ana)).toEqual([]);
    expect(await lugaresDe(ana)).toEqual([]);
  });

  // Revisión, hallazgo 39: los candados del 2 lanzan texto; la compra devuelve su clave.
  it('una clase que no existe: clase_cerrada; una cuenta inactiva: algo_cambio; nunca un texto', async () => {
    const base = await pedido('12');
    const fantasma = { ...base, classId: '00000000-0000-4000-8000-000000000000', vio: { ...base.vio, startsAt: now.toISOString() } };
    expect(await empezarCompra(db, ana, fantasma, now)).toEqual({ ok: false, motivo: 'clase_cerrada' });
    await db.update(student).set({ active: false }).where(eq(student.id, ana));
    expect(await empezarCompra(db, ana, await pedido('12'), now)).toEqual({ ok: false, motivo: 'algo_cambio' });
    expect(await ventasDe(ana)).toEqual([]);
  });
});

describe('empezarCompra: topes (spec 3b §11.7; caso 43)', () => {
  it('con 20 compras en la última hora: muchas_compras', async () => {
    for (let i = 0; i < 20; i++) await compraDePrueba(db, { studentId: ana, typeKey: '3', now: new Date(now.getTime() - (i + 1) * MIN), status: 'cancelada' });
    expect(await empezarCompra(db, ana, await pedido('12'), now)).toEqual({ ok: false, motivo: 'muchas_compras' });
  });

  it('con 5 rechazos en la última hora tampoco empieza otra: muchas_compras', async () => {
    const vieja = await compraDePrueba(db, { studentId: ana, typeKey: '3', now: new Date(now.getTime() - 40 * MIN), status: 'cancelada', pendiente: { referencia: 'ch_vieja' } });
    for (let i = 0; i < 5; i++) await intentoDePrueba(db, { paymentId: vieja.paymentId!, studentId: ana, createdAt: new Date(now.getTime() - (i + 1) * MIN) });
    expect(await empezarCompra(db, ana, await pedido('12'), now)).toEqual({ ok: false, motivo: 'muchas_compras' });
  });
});

describe('empezarCompra: el lugar ya no está (spec 3b §3; caso 12 en Postgres real)', () => {
  it('el reformer lo tiene otra y quedan otros: lugar_tomado, y no se crea nada', async () => {
    const bea = await makeStudent(db, 'Bea');
    await grantPackage(db, SISTEMA, { studentId: bea, typeKey: '12' }, now);
    await book(db, alumna(bea), { studentId: bea, classId: cls, reformerId: r(2) }, now);
    expect(await empezarCompra(db, ana, await pedido('12', { classId: cls, reformerId: r(2) }), now)).toEqual({ ok: false, motivo: 'lugar_tomado' });
    expect(await ventasDe(ana)).toEqual([]);
  });

  it('la clase se llenó: clase_llena, con reformer o sin él', async () => {
    await fillClass(db, cls, now);
    expect(await empezarCompra(db, ana, await pedido('12', { classId: cls, reformerId: r(0) }), now)).toEqual({ ok: false, motivo: 'clase_llena' });
    expect(await empezarCompra(db, ana, await pedido('12', { classId: cls }), now)).toEqual({ ok: false, motivo: 'clase_llena' });
  });

  it('la clase se canceló o ya no se puede reservar: clase_cerrada', async () => {
    await db.update(classSession).set({ status: 'cancelada' }).where(eq(classSession.id, cls));
    expect(await empezarCompra(db, ana, await pedido('12', { classId: cls }), now)).toEqual({ ok: false, motivo: 'clase_cerrada' });
    const pasada = await makeClass(db, studio, studioDate(new Date(now.getTime() - 24 * 60 * MIN)), '18:00');
    expect(await empezarCompra(db, ana, await pedido('12', { classId: pasada }), now)).toEqual({ ok: false, motivo: 'clase_cerrada' });
    expect(await ventasDe(ana)).toEqual([]);
  });

  it('una clase abierta sola de un día que todavía no ve se compra con su lugar, como su día abierto (crítica 1, F1)', async () => {
    const lejos = await makeClass(db, studio, addDays(studioDate(now), 30), '18:00');
    expect(await empezarCompra(db, ana, await pedido('12', { classId: lejos, reformerId: r(1) }), now)).toEqual({ ok: false, motivo: 'clase_cerrada' });
    await db.update(classSession).set({ abiertaSolaAt: now }).where(eq(classSession.id, lejos));
    const p = await pedido('12', { classId: lejos, reformerId: r(1) });
    expect((await empezarCompra(db, ana, p, now)).ok).toBe(true);
    expect(await lugaresDe(ana)).toEqual([expect.objectContaining({ saleId: p.ventaId, classId: lejos, reformerId: r(1), status: 'apartado' })]);
  });

  // Spec 3b §2 y §5.2: si el paquete no la cubre, se compra igual, con la clase pedida y sin apartar.
  it('el paquete no cubre la clase: la compra nace sin lugar y con la clase pedida', async () => {
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: 'ilimitado' }, now);
    const manana = await makeClass(db, studio, addDays(studioDate(now), 2), '08:00');
    await book(db, alumna(ana), { studentId: ana, classId: manana }, now);
    const p = await pedido('12', { classId: cls, reformerId: r(1) });
    expect((await empezarCompra(db, ana, p, now)).ok).toBe(true);
    expect(await ventaDe(p.ventaId)).toMatchObject({ classId: cls, reformerId: r(1) });
    expect(await lugaresDe(ana)).toEqual([]);
    // Sin lugar, la misma compra se devuelve igual (spec 3b §3, paso 1; pregunta 9).
    expect(await empezarCompra(db, ana, await pedido('12', { classId: cls, reformerId: r(1) }), new Date(now.getTime() + MIN))).toEqual({ ok: true, saleId: p.ventaId, abierta: true });
  });
});

describe('empezarCompra: doble toque y la misma compra (casos 1 y 6)', () => {
  it('el mismo ventaId dos veces: la misma compra, un pago y un cobro', async () => {
    const p = await pedido('12', { classId: cls, reformerId: r(0) });
    const a = await empezarCompra(db, ana, p, now);
    expect(await empezarCompra(db, ana, p, new Date(now.getTime() + 1000))).toEqual(a);
    expect(await ventasDe(ana)).toHaveLength(1);
    const pagos = await pagosDe(p.ventaId);
    expect(pagos).toHaveLength(1);
    expect(await db.select().from(simulatedCharge).where(eq(simulatedCharge.paymentId, pagos[0].id))).toHaveLength(1);
  });

  it('el mismo ventaId con otro paquete, o de otra alumna: algo_cambio', async () => {
    const p = await pedido('12');
    await empezarCompra(db, ana, p, now);
    expect(await empezarCompra(db, ana, await pedido('3', { ventaId: p.ventaId }), now)).toEqual({ ok: false, motivo: 'algo_cambio' });
    const bea = await makeStudent(db, 'Bea');
    expect(await empezarCompra(db, bea, p, now)).toEqual({ ok: false, motivo: 'algo_cambio' });
  });

  it('otra compra abierta igual y con tiempo: devuelve esa misma', async () => {
    const p = await pedido('12', { classId: cls, reformerId: r(0) });
    await empezarCompra(db, ana, p, now);
    const otraVez = await pedido('12', { classId: cls, reformerId: r(0) });
    expect(await empezarCompra(db, ana, otraVez, new Date(now.getTime() + MIN))).toEqual({ ok: true, saleId: p.ventaId, abierta: true });
    expect(await ventasDe(ana)).toHaveLength(1);
  });

  it('la pasarela no contesta al abrir: la compra y su lugar siguen; el reintento usa el mismo pago y la misma clave', async () => {
    const cae = nuevoConductorFalso();
    cae.crearCobro.mockRejectedValueOnce(new PasarelaLentaError(10_000));
    const p = await pedido('12', { classId: cls, reformerId: r(0) });
    expect(await empezarCompra(db, ana, p, now, { conductor: cae })).toEqual({ ok: true, saleId: p.ventaId, abierta: false });
    const [pago] = await pagosDe(p.ventaId);
    expect(pago).toMatchObject({ status: 'pendiente', providerRef: null });
    expect((await lugaresDe(ana))[0].status).toBe('apartado');
    expect(await reintentarCobro(db, ana, p.ventaId, new Date(now.getTime() + MIN), { conductor: cae })).toEqual({ abierta: true });
    expect(cae.crearCobro.mock.calls.map(([q]) => q.pagoId)).toEqual([pago.id, pago.id]);
    expect(await pagosDe(p.ventaId)).toEqual([expect.objectContaining({ id: pago.id, status: 'pendiente', providerRef: expect.any(String) })]);
  });

  // Cuarta vuelta de Pago, 2: a los 60 s sin respuesta la página se recarga, y con ella nace otro `ventaId`.
  it('la primera se quedó colgada pidiendo el cobro y, tras recargar, empieza otra vez con otro ventaId: una compra, un pago y la misma clave', async () => {
    const lenta = nuevoConductorFalso();
    const crear = lenta.crearCobro.getMockImplementation()!;
    let suelta!: () => void;
    const puerta = new Promise<void>((s) => (suelta = s));
    lenta.crearCobro.mockImplementationOnce(async (q) => {
      await puerta;
      return crear(q);
    });
    const p = await pedido('12', { classId: cls, reformerId: r(0) });
    const colgada = empezarCompra(db, ana, p, now, { conductor: lenta });
    await vi.waitFor(() => expect(lenta.crearCobro).toHaveBeenCalledTimes(1));
    const otra = await pedido('12', { classId: cls, reformerId: r(0) });
    expect(await empezarCompra(db, ana, otra, new Date(now.getTime() + MIN), { conductor: lenta })).toEqual({ ok: true, saleId: p.ventaId, abierta: true });
    suelta();
    expect(await colgada).toEqual({ ok: true, saleId: p.ventaId, abierta: true });
    expect(await ventasDe(ana)).toHaveLength(1);
    const [pago, ...mas] = await pagosDe(p.ventaId);
    expect(mas).toEqual([]);
    expect(lenta.crearCobro.mock.calls.map(([q]) => q.pagoId)).toEqual([pago.id, pago.id]);
    expect(lenta.cancelarCobro).not.toHaveBeenCalled();
  });

  it('«Intentar otra vez» colgada tras un rechazo y repetida al recargar: un solo pago nuevo, con la misma clave', async () => {
    const lenta = nuevoConductorFalso();
    const crear = lenta.crearCobro.getMockImplementation()!;
    let suelta!: () => void;
    const puerta = new Promise<void>((s) => (suelta = s));
    lenta.crearCobro.mockImplementationOnce(async (q) => {
      await puerta;
      return crear(q);
    });
    const c = await compraDePrueba(db, { studentId: ana, typeKey: '12', now, pendiente: { referencia: 'ch_ana' } });
    await db.update(payment).set({ failureCode: 'fondos' }).where(eq(payment.id, c.paymentId!));
    await intentoDePrueba(db, { paymentId: c.paymentId!, studentId: ana, failureCode: 'fondos', createdAt: now });
    const colgada = reintentarCobro(db, ana, c.saleId, now, { conductor: lenta });
    await vi.waitFor(() => expect(lenta.crearCobro).toHaveBeenCalledTimes(1));
    expect(await reintentarCobro(db, ana, c.saleId, new Date(now.getTime() + MIN), { conductor: lenta })).toEqual({ abierta: true });
    suelta();
    expect(await colgada).toEqual({ abierta: true });
    const pagos = await pagosDe(c.saleId);
    expect(pagos.map((x) => x.status).sort()).toEqual(['pendiente', 'vencido']);
    const nuevo = pagos.find((x) => x.status === 'pendiente')!;
    expect(lenta.crearCobro.mock.calls.map(([q]) => q.pagoId)).toEqual([nuevo.id, nuevo.id]);
  });
});

describe('empezarCompra: otra compra abierta, preguntando antes (spec 3b §3, paso 1; casos 4 y 10)', () => {
  const cobroDe = async (saleId: string) => (await pagosDe(saleId))[0];

  it('la anterior sin pagar: la cancela después de preguntar, y su cobro se cancela fuera de la transacción', async () => {
    const pasarela = sinPagar();
    const vieja = await compraDePrueba(db, { studentId: ana, typeKey: '3', now: new Date(now.getTime() - MIN), pendiente: { referencia: 'ch_vieja' } });
    expect((await empezarCompra(db, ana, await pedido('12'), now, { conductor: pasarela })).ok).toBe(true);
    expect(await ventaDe(vieja.saleId)).toMatchObject({ status: 'cancelada' });
    expect(await cobroDe(vieja.saleId)).toMatchObject({ status: 'vencido' });
    expect(pasarela.cancelarCobro).toHaveBeenCalledWith('ch_vieja');
    expect(pasarela.consultarCobro.mock.invocationCallOrder[0]).toBeLessThan(pasarela.cancelarCobro.mock.invocationCallOrder[0]);
  });

  // R34: sin saber si la anterior se canceló, la nueva queda guardada pero no abre su cobro; la lleva a la que se confirma.
  it('si cancelar el cobro de la anterior lanza después del commit: la compra nueva sigue, sin abrir su cobro, y empezarCompra no lanza', async () => {
    const pasarela = sinPagar();
    const vieja = await compraDePrueba(db, { studentId: ana, typeKey: '3', now: new Date(now.getTime() - MIN), pendiente: { referencia: 'ch_vieja' } });
    estado.cancelarLanza = true;
    const p = await pedido('12');
    expect(await empezarCompra(db, ana, p, now, { conductor: pasarela })).toEqual({ ok: false, motivo: 'confirmando', saleId: vieja.saleId });
    expect(pasarela.crearCobro).not.toHaveBeenCalled();
    expect(await ventaDe(vieja.saleId)).toMatchObject({ status: 'cancelada' });
    expect(await ventaDe(p.ventaId)).toMatchObject({ status: 'abierta' });
  });

  it('la anterior ya se pagó: la aplica como un aviso y la lleva a ella, sin cancelarla ni empezar otra', async () => {
    const pasarela = nuevoConductorFalso();
    const vieja = await compraDePrueba(db, { studentId: ana, typeKey: '3', now: new Date(now.getTime() - MIN), pendiente: { referencia: 'ch_vieja' } });
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'pagado', referencia: 'ch_vieja', montoCents: vieja.totalCents, moneda: 'MXN', cobradoEn: now }));
    const p = await pedido('12');
    expect(await empezarCompra(db, ana, p, now, { conductor: pasarela })).toEqual({ ok: false, motivo: 'ya_pagada', saleId: vieja.saleId });
    expect(await ventaDe(vieja.saleId)).toMatchObject({ status: 'pagada' });
    expect(await ventaDe(p.ventaId)).toBeUndefined();
    expect(pasarela.cancelarCobro).not.toHaveBeenCalled();
  });

  it('la anterior en proceso: no empieza otra y la lleva a la que se confirma (caso 4)', async () => {
    const pasarela = nuevoConductorFalso();
    const vieja = await compraDePrueba(db, { studentId: ana, typeKey: '3', now: new Date(now.getTime() - MIN), pendiente: { referencia: 'ch_vieja' } });
    pasarela.consultarCobro.mockResolvedValueOnce(cobroEs({ estado: 'en_proceso', referencia: 'ch_vieja' }));
    expect(await empezarCompra(db, ana, await pedido('12'), now, { conductor: pasarela })).toEqual({ ok: false, motivo: 'confirmando', saleId: vieja.saleId });
    expect(await ventaDe(vieja.saleId)).toMatchObject({ status: 'abierta' });
    expect(await cobroDe(vieja.saleId)).toMatchObject({ status: 'pendiente', gatewayState: 'en_proceso', checkedAt: now });
  });

  it('la pasarela no contesta por la anterior: no la cancela sin saber', async () => {
    const pasarela = nuevoConductorFalso();
    const vieja = await compraDePrueba(db, { studentId: ana, typeKey: '3', now: new Date(now.getTime() - MIN), pendiente: { referencia: 'ch_vieja' } });
    pasarela.consultarCobro.mockRejectedValueOnce(new PasarelaLentaError(10_000));
    expect(await empezarCompra(db, ana, await pedido('12'), now, { conductor: pasarela })).toEqual({ ok: false, motivo: 'confirmando', saleId: vieja.saleId });
    expect(await ventaDe(vieja.saleId)).toMatchObject({ status: 'abierta' });
    expect(await cobroDe(vieja.saleId)).toMatchObject({ status: 'pendiente', gatewayState: 'sin_respuesta' });
  });

  // Hallazgo de Fable (F1, dos aparatos): el paso 1 vio la anterior pendiente y, antes de que esta tome el candado, el otro
  // aparato la deja en proceso (su `cobro.en_proceso`). Bajo candado ya no se cancela: confirmando con la anterior (caso 4).
  it('la anterior pasa a en proceso entre el paso 1 y el candado: confirmando, sin cancelarla ni crear otra (caso 4)', async () => {
    const pasarela = nuevoConductorFalso();
    const vieja = await compraDePrueba(db, { studentId: ana, typeKey: '3', now: new Date(now.getTime() - MIN), pendiente: { referencia: 'ch_vieja' } });
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'pendiente', referencia: 'ch_vieja' }));
    estado.entrePasos = async (d) => {
      if (d !== db) return;
      await db.update(payment).set({ gatewayState: 'en_proceso' }).where(eq(payment.id, vieja.paymentId));
    };
    const p = await pedido('12');
    expect(await empezarCompra(db, ana, p, now, { conductor: pasarela })).toEqual({ ok: false, motivo: 'confirmando', saleId: vieja.saleId });
    expect(await ventaDe(vieja.saleId)).toMatchObject({ status: 'abierta' });
    expect(await cobroDe(vieja.saleId)).toMatchObject({ status: 'pendiente', gatewayState: 'en_proceso' });
    expect(await ventaDe(p.ventaId)).toBeUndefined();
    expect(pasarela.cancelarCobro).not.toHaveBeenCalled();
  });

  // Variante (b): se leyó sin referencia y la pasarela no contestó (se podía cancelar); mientras, `pedirCobro` del otro
  // aparato anota la referencia y enseña la pieza. Bajo candado: pendiente, con referencia y sin respuesta → confirmando.
  it('la anterior sin referencia y sin respuesta recibe su referencia antes del candado: confirmando, sin cancelarla', async () => {
    const pasarela = nuevoConductorFalso();
    const vieja = await compraDePrueba(db, { studentId: ana, typeKey: '3', now: new Date(now.getTime() - MIN), pendiente: {} });
    pasarela.consultarCobro.mockRejectedValue(new PasarelaLentaError(10_000));
    estado.entrePasos = async (d) => {
      if (d !== db) return;
      await db.update(payment).set({ providerRef: 'ch_otro_aparato' }).where(eq(payment.id, vieja.paymentId));
    };
    const p = await pedido('12');
    expect(await empezarCompra(db, ana, p, now, { conductor: pasarela })).toEqual({ ok: false, motivo: 'confirmando', saleId: vieja.saleId });
    expect(await ventaDe(vieja.saleId)).toMatchObject({ status: 'abierta' });
    expect(await cobroDe(vieja.saleId)).toMatchObject({ status: 'pendiente', providerRef: 'ch_otro_aparato', gatewayState: 'sin_respuesta' });
    expect(await ventaDe(p.ventaId)).toBeUndefined();
    expect(pasarela.cancelarCobro).not.toHaveBeenCalled();
  });

  // La referencia cambió y la pasarela sí contestó (no existía todavía): no se cancela con lo que se preguntó por otra cosa;
  // se repite el paso 1 y se pregunta por el cobro con su referencia nueva.
  it('la referencia de la anterior cambia entre el paso 1 y el candado: repite y pregunta por el cobro nuevo', async () => {
    const pasarela = nuevoConductorFalso();
    const vieja = await compraDePrueba(db, { studentId: ana, typeKey: '3', now: new Date(now.getTime() - MIN), pendiente: {} });
    pasarela.consultarCobro
      .mockResolvedValueOnce(cobroEs({ estado: 'no_existe' }))
      .mockResolvedValueOnce(cobroEs({ estado: 'en_proceso', referencia: 'ch_otro_aparato' }));
    let una = false;
    estado.entrePasos = async (d) => {
      if (d !== db || una) return;
      una = true;
      await db.update(payment).set({ providerRef: 'ch_otro_aparato' }).where(eq(payment.id, vieja.paymentId));
    };
    const p = await pedido('12');
    expect(await empezarCompra(db, ana, p, now, { conductor: pasarela })).toEqual({ ok: false, motivo: 'confirmando', saleId: vieja.saleId });
    expect(pasarela.consultarCobro).toHaveBeenCalledTimes(2);
    expect(pasarela.consultarCobro.mock.calls[1][0]).toMatchObject({ referencia: 'ch_otro_aparato' });
    expect(await ventaDe(vieja.saleId)).toMatchObject({ status: 'abierta' });
    expect(await ventaDe(p.ventaId)).toBeUndefined();
    expect(pasarela.cancelarCobro).not.toHaveBeenCalled();
  });

  // Pregunta 7 (resuelta el 2026-12-19, investigación parte 4): sin referencia, la búsqueda por nuestro id no contestó; el
  // cobro de la anterior nunca se le enseñó a nadie y no se pudo pagar.
  it('la anterior sin referencia y la pasarela sin contestar: la cancela y sigue', async () => {
    const pasarela = nuevoConductorFalso();
    const vieja = await compraDePrueba(db, { studentId: ana, typeKey: '3', now: new Date(now.getTime() - MIN), pendiente: {} });
    pasarela.consultarCobro.mockRejectedValueOnce(new PasarelaLentaError(10_000));
    const p = await pedido('12');
    expect(await empezarCompra(db, ana, p, now, { conductor: pasarela })).toEqual({ ok: true, saleId: p.ventaId, abierta: true });
    expect(await ventaDe(vieja.saleId)).toMatchObject({ status: 'cancelada' });
  });

  // Pregunta 7: sin referencia se pregunta por nuestro id (Conekta: `external_reference`); lo que encuentre decide.
  it('la anterior sin referencia, y la pasarela la encuentra limpia por nuestro id: anota su referencia y la cancela allá', async () => {
    const pasarela = nuevoConductorFalso();
    const vieja = await compraDePrueba(db, { studentId: ana, typeKey: '3', now: new Date(now.getTime() - MIN), pendiente: {} });
    pasarela.consultarCobro.mockResolvedValueOnce(cobroEs({ estado: 'pendiente', referencia: 'ch_hallada' }));
    expect((await empezarCompra(db, ana, await pedido('12'), now, { conductor: pasarela })).ok).toBe(true);
    expect(pasarela.consultarCobro).toHaveBeenCalledWith({ referencia: undefined, pagoId: vieja.paymentId });
    // La referencia que anotó la consulta es la consultada (revisión de F1, menor 2): no repite el paso 1 en falso.
    expect(pasarela.consultarCobro).toHaveBeenCalledTimes(1);
    expect(await cobroDe(vieja.saleId)).toMatchObject({ status: 'vencido', providerRef: 'ch_hallada' });
    expect(pasarela.cancelarCobro).toHaveBeenCalledWith('ch_hallada');
  });

  it('la anterior sin referencia, y la pasarela la encuentra pagada por nuestro id: ya_pagada, sin cancelarla', async () => {
    const pasarela = nuevoConductorFalso();
    const vieja = await compraDePrueba(db, { studentId: ana, typeKey: '3', now: new Date(now.getTime() - MIN), pendiente: {} });
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'pagado', referencia: 'ch_hallada', montoCents: vieja.totalCents, moneda: 'MXN', cobradoEn: now }));
    expect(await empezarCompra(db, ana, await pedido('12'), now, { conductor: pasarela })).toEqual({ ok: false, motivo: 'ya_pagada', saleId: vieja.saleId });
    expect(await ventaDe(vieja.saleId)).toMatchObject({ status: 'pagada' });
    expect(pasarela.cancelarCobro).not.toHaveBeenCalled();
  });

  // Revisión, hallazgo 40: un aviso la paga mientras se pregunta; `consultarPago` lo ve bajo candado y dice pagada.
  it('el aviso la paga mientras la pasarela contesta «sin pagar»: ya_pagada, sin cancelarla', async () => {
    const pasarela = nuevoConductorFalso();
    const vieja = await compraDePrueba(db, { studentId: ana, typeKey: '3', now: new Date(now.getTime() - MIN), pendiente: { referencia: 'ch_vieja' } });
    pasarela.consultarCobro.mockImplementationOnce(async () => {
      await pagoEnLineaPagadoDePrueba(db, { paymentId: vieja.paymentId, referencia: 'ch_vieja', now });
      return cobroEs({ estado: 'pendiente', referencia: 'ch_vieja' });
    });
    expect(await empezarCompra(db, ana, await pedido('12'), now, { conductor: pasarela })).toEqual({ ok: false, motivo: 'ya_pagada', saleId: vieja.saleId });
    expect(await ventaDe(vieja.saleId)).toMatchObject({ status: 'pagada' });
    expect(pasarela.cancelarCobro).not.toHaveBeenCalled();
  });
});

// La tabla de «Nombres compartidos» › K2: una sola forma de anotar una consulta (revisión, hallazgo 12; la usan K3 y N2).
describe('consultarPago: lo que anota de cada respuesta', () => {
  const pendiente = async (referencia = 'ch_ana') => (await compraDePrueba(db, { studentId: ana, typeKey: '12', now, pendiente: { referencia } })).paymentId;
  const fila = async (id: string) => (await db.select({ gatewayState: payment.gatewayState, failureCode: payment.failureCode, checkedAt: payment.checkedAt }).from(payment).where(eq(payment.id, id)))[0];

  it.each([
    ['en proceso', cobroEs({ estado: 'en_proceso' }), { tipo: 'en_proceso' }, { gatewayState: 'en_proceso', failureCode: null }],
    ['pendiente con motivo: el intento no pasó y el cobro sigue vivo', cobroEs({ estado: 'pendiente', codigoFallo: 'fondos' }), { tipo: 'no_pagado', rechazo: 'fondos', vivo: true }, { gatewayState: 'rechazado', failureCode: 'fondos' }],
    ['fallido sin motivo: técnico, y ya murió', cobroEs({ estado: 'fallido' }), { tipo: 'no_pagado', rechazo: 'tecnico', vivo: false }, { gatewayState: 'rechazado', failureCode: 'tecnico' }],
    ['pendiente sin motivo: vivo', cobroEs({ estado: 'pendiente' }), { tipo: 'no_pagado', rechazo: null, vivo: true }, { gatewayState: 'no_pagado', failureCode: null }],
    ['vencido: ya murió', cobroEs({ estado: 'vencido' }), { tipo: 'no_pagado', rechazo: null, vivo: false }, { gatewayState: 'no_pagado', failureCode: null }],
    ['no existe: nada vivo', cobroEs({ estado: 'no_existe' }), { tipo: 'no_pagado', rechazo: null, vivo: false }, { gatewayState: 'no_pagado', failureCode: null }],
  ] as const)('%s', async (_que, respuesta, esperado, anotado) => {
    const pasarela = nuevoConductorFalso();
    pasarela.consultarCobro.mockResolvedValueOnce(respuesta);
    const id = await pendiente();
    expect(await consultarPago(db, id, now, { conductor: pasarela })).toEqual(esperado);
    expect(await fila(id)).toEqual({ ...anotado, checkedAt: now });
  });

  it('no contesta: sin_respuesta', async () => {
    const pasarela = nuevoConductorFalso();
    pasarela.consultarCobro.mockRejectedValueOnce(new PasarelaLentaError(10_000));
    const id = await pendiente();
    expect(await consultarPago(db, id, now, { conductor: pasarela })).toEqual({ tipo: 'sin_respuesta' });
    expect(await fila(id)).toMatchObject({ gatewayState: 'sin_respuesta' });
  });

  it('sinPreguntar: no llama y anota sin_respuesta', async () => {
    const pasarela = nuevoConductorFalso();
    const id = await pendiente('ch_ana');
    expect(await consultarPago(db, id, now, { conductor: pasarela, sinPreguntar: true })).toEqual({ tipo: 'sin_respuesta' });
    expect(pasarela.consultarCobro).not.toHaveBeenCalled();
    expect(await fila(id)).toEqual({ gatewayState: 'sin_respuesta', failureCode: null, checkedAt: now });
  });

  // Revisión de F1 (menor 1): un `cobro.en_proceso` llega mientras se pregunta. Una respuesta que no es definitiva (pendiente
  // sin motivo, o sin respuesta) no lo pisa: se dice en proceso, y `crearTx` no deja nacer otra compra encima.
  it.each([
    ['pendiente sin motivo', async () => cobroEs({ estado: 'pendiente', referencia: 'ch_ana' })],
    ['sin respuesta', async () => {
      throw new PasarelaLentaError(10_000);
    }],
  ] as const)('pasa a en proceso mientras se pregunta y la respuesta es «%s»: no lo pisa, en_proceso', async (_que, responde) => {
    const pasarela = nuevoConductorFalso();
    const id = await pendiente();
    pasarela.consultarCobro.mockImplementationOnce(async () => {
      await db.update(payment).set({ gatewayState: 'en_proceso' }).where(eq(payment.id, id));
      return responde();
    });
    expect(await consultarPago(db, id, now, { conductor: pasarela })).toEqual({ tipo: 'en_proceso' });
    expect(await fila(id)).toEqual({ gatewayState: 'en_proceso', failureCode: null, checkedAt: now });
  });

  it('un en proceso que ya estaba antes de preguntar sí se pisa con la respuesta (si no, nunca se limpiaría)', async () => {
    const pasarela = nuevoConductorFalso();
    const id = await pendiente();
    await db.update(payment).set({ gatewayState: 'en_proceso' }).where(eq(payment.id, id));
    pasarela.consultarCobro.mockResolvedValueOnce(cobroEs({ estado: 'pendiente', referencia: 'ch_ana' }));
    expect(await consultarPago(db, id, now, { conductor: pasarela })).toEqual({ tipo: 'no_pagado', rechazo: null, vivo: true });
    expect(await fila(id)).toEqual({ gatewayState: 'no_pagado', failureCode: null, checkedAt: now });
  });

  it('ya pagado antes de preguntar: null, sin llamar', async () => {
    const pasarela = nuevoConductorFalso();
    const id = await pendiente();
    await pagoEnLineaPagadoDePrueba(db, { paymentId: id, referencia: 'ch_ana', now });
    expect(await consultarPago(db, id, now, { conductor: pasarela })).toBeNull();
    expect(pasarela.consultarCobro).not.toHaveBeenCalled();
  });

  // Tercera vuelta de la revisión de K2 (decisión 16): se leyó pendiente y, mientras se preguntaba, venció y su cancelación
  // no se confirmó (lo que deja `cancelarCobroDe` con un false). Si el cobro sigue vivo allá, la marca se queda: solo
  // `consultarVencido`, tras una cancelación confirmada, la quita.
  /** La pasarela, mientras contesta, ve que el pago vence con su cancelación sin confirmar. */
  const venceAMediaPregunta = (pasarela: ReturnType<typeof nuevoConductorFalso>, id: string, respuesta: ReturnType<typeof cobroEs>) =>
    pasarela.consultarCobro.mockImplementationOnce(async () => {
      await db.update(payment).set({ status: 'vencido', closedAt: now, gatewayState: 'sin_respuesta' }).where(eq(payment.id, id));
      return respuesta;
    });

  it.each([
    ['sin motivo', cobroEs({ estado: 'pendiente', referencia: 'ch_ana' }), null],
    ['con un intento rechazado', cobroEs({ estado: 'pendiente', codigoFallo: 'fondos', referencia: 'ch_ana' }), 'fondos'],
  ] as const)('vence a media pregunta y su cobro sigue vivo (%s): no_pagado vivo, y la marca se queda', async (_que, respuesta, rechazo) => {
    const pasarela = nuevoConductorFalso();
    const id = await pendiente();
    venceAMediaPregunta(pasarela, id, respuesta);
    expect(await consultarPago(db, id, now, { conductor: pasarela })).toEqual({ tipo: 'no_pagado', rechazo, vivo: true });
    expect(await fila(id)).toEqual({ gatewayState: 'sin_respuesta', failureCode: null, checkedAt: now });
  });

  it('vence a media pregunta sin referencia y la pasarela lo halla vivo por nuestro id: anota la referencia y la marca se queda', async () => {
    const pasarela = nuevoConductorFalso();
    const id = (await compraDePrueba(db, { studentId: ana, typeKey: '12', now, pendiente: {} })).paymentId!;
    venceAMediaPregunta(pasarela, id, cobroEs({ estado: 'pendiente', referencia: 'ch_hallada' }));
    expect(await consultarPago(db, id, now, { conductor: pasarela })).toEqual({ tipo: 'no_pagado', rechazo: null, vivo: true, referencia: 'ch_hallada' });
    expect(await db.select({ providerRef: payment.providerRef, gatewayState: payment.gatewayState }).from(payment).where(eq(payment.id, id))).toEqual([
      { providerRef: 'ch_hallada', gatewayState: 'sin_respuesta' },
    ]);
  });

  it('vence a media pregunta y su cobro ya murió allá: la marca se va (no hay nada que cancelar)', async () => {
    const pasarela = nuevoConductorFalso();
    const id = await pendiente();
    venceAMediaPregunta(pasarela, id, cobroEs({ estado: 'vencido', referencia: 'ch_ana' }));
    expect(await consultarPago(db, id, now, { conductor: pasarela })).toEqual({ tipo: 'no_pagado', rechazo: null, vivo: false });
    expect(await fila(id)).toEqual({ gatewayState: 'no_pagado', failureCode: null, checkedAt: now });
  });

  // Decisión 19 (K2): la pasarela lo da por pagado, pero su consulta `consulta:<pago>` ya se procesó sin pagarlo (no cuadró,
  // se ignoró o «Ya lo revisé»): sigue vencido y marcado. Sin su hora, `seguimiento` lo volvía a pedir cada minuto.
  const consultaProcesada = (pasarela: ReturnType<typeof nuevoConductorFalso>, id: string) =>
    avisoGuardadoDePrueba(db, {
      tipo: 'cobro.pagado', proveedor: pasarela.proveedor, eventoId: `consulta:${id}`, result: 'no_cuadra', processedAt: now, paymentId: id, receivedAt: now,
    });
  const diceQuePagado = () => cobroEs({ estado: 'pagado', referencia: 'ch_ana', montoCents: 1, cobradoEn: now });

  it('un vencido marcado que la pasarela da por pagado, con su consulta ya procesada: anota la hora y la marca se queda', async () => {
    const pasarela = nuevoConductorFalso();
    const id = await pendiente();
    await db.update(payment).set({ status: 'vencido', closedAt: now, gatewayState: 'sin_respuesta', checkedAt: new Date(now.getTime() - 20 * MIN) }).where(eq(payment.id, id));
    await consultaProcesada(pasarela, id);
    pasarela.consultarCobro.mockResolvedValueOnce(diceQuePagado());
    expect(await consultarPago(db, id, now, { conductor: pasarela })).toEqual({ tipo: 'pagado', aplicado: false });
    expect(await fila(id)).toEqual({ gatewayState: 'sin_respuesta', failureCode: null, checkedAt: now });
    expect((await db.select({ status: payment.status }).from(payment).where(eq(payment.id, id)))[0].status).toBe('vencido');
  });

  it('un pendiente que la pasarela da por pagado, con su consulta ya procesada: queda en proceso, para que «Pagar» no vuelva', async () => {
    const pasarela = nuevoConductorFalso();
    const id = await pendiente();
    await consultaProcesada(pasarela, id);
    pasarela.consultarCobro.mockResolvedValueOnce(diceQuePagado());
    expect(await consultarPago(db, id, now, { conductor: pasarela })).toEqual({ tipo: 'pagado', aplicado: false });
    expect(await fila(id)).toEqual({ gatewayState: 'en_proceso', failureCode: null, checkedAt: now });
  });
});

describe('empezarCompra: un lugar a la vez (spec 3b §5.3 y §5.4; casos 17 y 18)', () => {
  it('en la misma clase con otro paquete: el lugar pasa a la compra nueva con su mismo tiempo, sin ofrecerse', async () => {
    const c = sinPagar();
    const a = await pedido('12', { classId: cls, reformerId: r(0) });
    await empezarCompra(db, ana, a, now, { conductor: c });
    const [primero] = await lugaresDe(ana);
    const b = await pedido('3', { classId: cls, reformerId: r(0) });
    await empezarCompra(db, ana, b, new Date(now.getTime() + 3 * MIN), { conductor: c });
    expect(await lugaresDe(ana)).toEqual([
      expect.objectContaining({ id: primero.id, status: 'soltado', closeReason: 'otra_compra' }),
      expect.objectContaining({ saleId: b.ventaId, reformerId: r(0), status: 'apartado', expiresAt: primero.expiresAt }),
    ]);
    expect(await ventaDe(a.ventaId)).toMatchObject({ status: 'cancelada' });
  });

  it('sin clase, desde Paquetes: se lleva su clase y su lugar si el paquete la cubre', async () => {
    const c = sinPagar();
    await empezarCompra(db, ana, await pedido('12', { classId: cls, reformerId: r(1) }), now, { conductor: c });
    const b = await pedido('3');
    await empezarCompra(db, ana, b, new Date(now.getTime() + MIN), { conductor: c });
    expect(await ventaDe(b.ventaId)).toMatchObject({ classId: cls, reformerId: r(1) });
    expect((await lugaresDe(ana)).filter((l) => l.status === 'apartado')).toEqual([expect.objectContaining({ saleId: b.ventaId, reformerId: r(1) })]);
  });

  it('en otra clase: el anterior se suelta y se aparta el nuevo', async () => {
    const c = sinPagar();
    const otra = await makeClass(db, studio, addDays(studioDate(now), 3), '18:00');
    await empezarCompra(db, ana, await pedido('12', { classId: cls, reformerId: r(0) }), now, { conductor: c });
    await empezarCompra(db, ana, await pedido('12', { classId: otra, reformerId: r(0) }), new Date(now.getTime() + MIN), { conductor: c });
    expect((await lugaresDe(ana)).map((l) => [l.classId, l.status, l.closeReason])).toEqual([
      [cls, 'soltado', 'otra_compra'],
      [otra, 'apartado', null],
    ]);
  });

  // Caso 17 (respuesta del usuario a la pregunta 9, 2026-12-19): la primera sigue abierta y con tiempo, aunque su lugar
  // ya venció. Es «la misma»: se devuelve esa, sin lugar, y nunca se vuelve a apartar, porque sus diez minutos en esa clase
  // cuentan desde el primer lugar (spec 3b §3, paso 1, y §5.3). No se pregunta a la pasarela ni se cancela nada.
  it('caso 17: deja vencer el tiempo y vuelve a tocar la misma clase: la misma compra, sin lugar nuevo', async () => {
    const c = sinPagar();
    const a = await pedido('12', { classId: cls, reformerId: r(0) });
    await empezarCompra(db, ana, a, now, { conductor: c });
    const antes = await lugaresDe(ana);
    expect(antes).toHaveLength(1);
    const b = await pedido('12', { classId: cls, reformerId: r(0) });
    expect(await empezarCompra(db, ana, b, new Date(now.getTime() + 11 * MIN), { conductor: c })).toEqual({ ok: true, saleId: a.ventaId, abierta: true });
    // El mismo lugar, sin tocar: ni uno nuevo ni más tiempo (si sigue `apartado`, lo cierran `revisarCompra` o el reloj).
    expect(await lugaresDe(ana)).toEqual(antes);
    expect(await ventasDe(ana)).toHaveLength(1);
    expect(await ventaDe(b.ventaId)).toBeUndefined();
    expect(await ventaDe(a.ventaId)).toMatchObject({ status: 'abierta', classId: cls, reformerId: r(0) });
    expect(c.consultarCobro).not.toHaveBeenCalled();
    expect(c.cancelarCobro).not.toHaveBeenCalled();
    expect(c.crearCobro).toHaveBeenCalledTimes(1); // solo el de la primera: su cobro ya estaba abierto
  });

  it('caso 18: alterna entre dos clases: nunca dos a la vez, y cada una con sus 10 minutos desde la primera vez', async () => {
    const c = sinPagar();
    const otra = await makeClass(db, studio, addDays(studioDate(now), 3), '18:00');
    await empezarCompra(db, ana, await pedido('12', { classId: cls, reformerId: r(0) }), now, { conductor: c });
    await empezarCompra(db, ana, await pedido('12', { classId: otra, reformerId: r(0) }), new Date(now.getTime() + 3 * MIN), { conductor: c });
    await empezarCompra(db, ana, await pedido('12', { classId: cls, reformerId: r(0) }), new Date(now.getTime() + 6 * MIN), { conductor: c });
    const apartados = (await lugaresDe(ana)).filter((l) => l.status === 'apartado');
    expect(apartados).toHaveLength(1);
    expect(apartados[0]).toMatchObject({ classId: cls });
    expect(apartados[0].expiresAt.getTime()).toBe(now.getTime() + 10 * MIN);
  });
});

// Revisión de K2, decisión 14: un pago vencido cuya cancelación la pasarela no confirmó (lo deja así `reintentarCobro` →
// `cancelarCobroDe`) pudo cobrarse; la compra no se cancela sin preguntar también por él.
// Revisión de K2, segunda vuelta (decisión 15): la única forma de consultar un pago vencido. Solo el cobro vivo allá se
// cancela, fuera de toda transacción; uno que ya murió no (el simulado da false al cancelar uno fallido).
describe('consultarVencido: consultar un vencido y cancelar su cobro si sigue vivo', () => {
  async function vencido(gatewayState: 'sin_respuesta' | 'en_proceso' | null = 'sin_respuesta') {
    const c = await compraDePrueba(db, { studentId: ana, typeKey: '12', now: new Date(now.getTime() - MIN), pendiente: { referencia: 'ch_v' } });
    await db.update(payment).set({ status: 'vencido', closedAt: now, gatewayState }).where(eq(payment.id, c.paymentId!));
    return c.paymentId!;
  }
  const fila = async (id: string) => (await db.select().from(payment).where(eq(payment.id, id)))[0];

  it('vivo y la pasarela confirma la cancelación: cancelado, y la marca se va', async () => {
    const pasarela = nuevoConductorFalso();
    pasarela.consultarCobro.mockResolvedValueOnce(cobroEs({ estado: 'pendiente', referencia: 'ch_v' }));
    const id = await vencido();
    expect(await consultarVencido(db, id, now, { conductor: pasarela })).toEqual({ tipo: 'cancelado' });
    expect(pasarela.cancelarCobro).toHaveBeenCalledWith('ch_v');
    expect(pasarela.consultarCobro.mock.invocationCallOrder[0]).toBeLessThan(pasarela.cancelarCobro.mock.invocationCallOrder[0]);
    expect(await fila(id)).toMatchObject({ status: 'vencido', gatewayState: 'no_pagado' });
  });

  it.each([
    ['contesta false', (c: ReturnType<typeof nuevoConductorFalso>) => c.cancelarCobro.mockResolvedValueOnce(false), 'sin_respuesta'],
    ['con un cargo en curso', (c: ReturnType<typeof nuevoConductorFalso>) => c.cancelarCobro.mockRejectedValueOnce(new CobroEnProcesoError('ch_v')), 'en_proceso'],
  ] as const)('vivo y la cancelación sin confirmar (%s): sin_confirmar, y queda marcado otra vez', async (_que, falla, quedo) => {
    const pasarela = nuevoConductorFalso();
    pasarela.consultarCobro.mockResolvedValueOnce(cobroEs({ estado: 'pendiente', codigoFallo: 'fondos', referencia: 'ch_v' }));
    falla(pasarela);
    const id = await vencido();
    expect(await consultarVencido(db, id, now, { conductor: pasarela })).toEqual({ tipo: 'sin_confirmar' });
    expect(await fila(id)).toMatchObject({ status: 'vencido', gatewayState: quedo });
  });

  it.each(['fallido', 'vencido', 'no_existe'] as const)('ya muerto allá (%s): muerto, sin pedir cancelar, y la marca se va', async (allá) => {
    const pasarela = nuevoConductorFalso();
    pasarela.consultarCobro.mockResolvedValueOnce(cobroEs({ estado: allá, referencia: 'ch_v' }));
    const id = await vencido();
    expect(await consultarVencido(db, id, now, { conductor: pasarela })).toEqual({ tipo: 'muerto' });
    expect(pasarela.cancelarCobro).not.toHaveBeenCalled();
    expect((await fila(id)).gatewayState).not.toBe('sin_respuesta');
  });

  it('en proceso, o sin respuesta: sin_confirmar, sin pedir cancelar', async () => {
    const pasarela = nuevoConductorFalso();
    pasarela.consultarCobro.mockResolvedValueOnce(cobroEs({ estado: 'en_proceso', referencia: 'ch_v' })).mockRejectedValueOnce(new PasarelaLentaError(10_000));
    const id = await vencido();
    expect(await consultarVencido(db, id, now, { conductor: pasarela })).toEqual({ tipo: 'sin_confirmar' });
    expect(await fila(id)).toMatchObject({ gatewayState: 'en_proceso' });
    expect(await consultarVencido(db, id, now, { conductor: pasarela })).toEqual({ tipo: 'sin_confirmar' });
    expect(await fila(id)).toMatchObject({ gatewayState: 'sin_respuesta' });
    expect(await consultarVencido(db, id, now, { conductor: pasarela, sinPreguntar: true })).toEqual({ tipo: 'sin_confirmar' });
    expect(pasarela.consultarCobro).toHaveBeenCalledTimes(2);
    expect(pasarela.cancelarCobro).not.toHaveBeenCalled();
  });

  it('pagado: lo aplica, sin cancelar', async () => {
    const pasarela = nuevoConductorFalso();
    const id = await vencido();
    const { amountCents } = await fila(id);
    pasarela.consultarCobro.mockResolvedValueOnce(cobroEs({ estado: 'pagado', referencia: 'ch_v', montoCents: amountCents, moneda: 'MXN', cobradoEn: now }));
    expect(await consultarVencido(db, id, now, { conductor: pasarela })).toEqual({ tipo: 'pagado', aplicado: true });
    expect(pasarela.cancelarCobro).not.toHaveBeenCalled();
  });

  // Decisión 16: la marca de un vencido vivo solo se va con la cancelación confirmada, después de ella.
  it('vivo con un intento rechazado y la cancelación confirmada: la marca se va como rechazado', async () => {
    const pasarela = nuevoConductorFalso();
    pasarela.consultarCobro.mockResolvedValueOnce(cobroEs({ estado: 'pendiente', codigoFallo: 'fondos', referencia: 'ch_v' }));
    const id = await vencido();
    expect(await consultarVencido(db, id, now, { conductor: pasarela })).toEqual({ tipo: 'cancelado' });
    expect(await fila(id)).toMatchObject({ status: 'vencido', gatewayState: 'rechazado', failureCode: null, checkedAt: now });
  });

  it('vivo y cancelarCobroDe lanza (la base): la marca se queda', async () => {
    const pasarela = nuevoConductorFalso();
    pasarela.consultarCobro.mockResolvedValueOnce(cobroEs({ estado: 'pendiente', referencia: 'ch_v' }));
    const id = await vencido();
    estado.cancelarLanza = true;
    await expect(consultarVencido(db, id, now, { conductor: pasarela })).rejects.toThrow('la base no contestó');
    expect(await fila(id)).toMatchObject({ status: 'vencido', gatewayState: 'sin_respuesta', checkedAt: now });
  });

  // Revisión de K2, tercera vuelta, MENOR 2: el vencido vivo sin referencia.
  describe('sin referencia', () => {
    async function vencidoSinReferencia(gatewayState: 'sin_respuesta' | null) {
      const c = await compraDePrueba(db, { studentId: ana, typeKey: '12', now: new Date(now.getTime() - MIN), pendiente: {} });
      await db.update(payment).set({ status: 'vencido', closedAt: now, gatewayState }).where(eq(payment.id, c.paymentId!));
      return c.paymentId!;
    }

    it.each([
      ['confirma', true, { tipo: 'cancelado' }, 'no_pagado'],
      ['no confirma', false, { tipo: 'sin_confirmar' }, 'sin_respuesta'],
    ] as const)('la pasarela lo halla vivo por nuestro id y %s la cancelación', async (_que, cancela, esperado, quedo) => {
      const pasarela = nuevoConductorFalso();
      pasarela.consultarCobro.mockResolvedValueOnce(cobroEs({ estado: 'pendiente', referencia: 'ch_hallada' }));
      pasarela.cancelarCobro.mockResolvedValueOnce(cancela);
      const id = await vencidoSinReferencia('sin_respuesta');
      expect(await consultarVencido(db, id, now, { conductor: pasarela })).toEqual(esperado);
      expect(pasarela.consultarCobro).toHaveBeenCalledWith({ referencia: undefined, pagoId: id });
      expect(pasarela.cancelarCobro).toHaveBeenCalledWith('ch_hallada');
      expect(await fila(id)).toMatchObject({ providerRef: 'ch_hallada', gatewayState: quedo });
    });

    it.each(['sin_respuesta', null] as const)(
      'vivo allá pero sin referencia que cancelar (marca %s): sin_confirmar, y queda marcado para seguimiento',
      async (marca) => {
        const pasarela = nuevoConductorFalso();
        pasarela.consultarCobro.mockResolvedValueOnce(cobroEs({ estado: 'pendiente', referencia: null }));
        const id = await vencidoSinReferencia(marca);
        expect(await consultarVencido(db, id, now, { conductor: pasarela })).toEqual({ tipo: 'sin_confirmar' });
        expect(pasarela.cancelarCobro).not.toHaveBeenCalled();
        expect(await fila(id)).toMatchObject({ providerRef: null, gatewayState: 'sin_respuesta', checkedAt: now });
      },
    );
  });

  it('un pago que no está vencido: null, sin preguntar', async () => {
    const pasarela = nuevoConductorFalso();
    const c = await compraDePrueba(db, { studentId: ana, typeKey: '12', now, pendiente: { referencia: 'ch_p' } });
    expect(await consultarVencido(db, c.paymentId!, now, { conductor: pasarela })).toBeNull();
    expect(await consultarVencido(db, randomUUID(), now, { conductor: pasarela })).toBeNull();
    expect(pasarela.consultarCobro).not.toHaveBeenCalled();
  });
});

describe('empezarCompra: la anterior con un pago vencido sin confirmar (revisión de K2)', () => {
  /**
   * Un rechazo y «Intentar otra vez»: el pago 1 vence y su cancelación falla con `error` (null: se confirma). Con `error`, el
   * pago 2 ya no se abre (R34); aquí se le pone su cobro a mano, como el de una compra de antes de ese arreglo: las defensas
   * con los dos cobros vivos siguen probándose.
   */
  async function rechazadaYReintentada(error: Error | null) {
    const pasarela = nuevoConductorFalso();
    const antes = new Date(now.getTime() - 2 * MIN);
    const vieja = await compraDePrueba(db, { studentId: ana, typeKey: '3', now: antes, pendiente: { referencia: 'ch_1' } });
    const p1 = vieja.paymentId!;
    await db.update(payment).set({ failureCode: 'fondos' }).where(eq(payment.id, p1));
    await intentoDePrueba(db, { paymentId: p1, studentId: ana, failureCode: 'fondos', createdAt: antes });
    if (error) pasarela.cancelarCobro.mockRejectedValueOnce(error);
    pasarela.consultarCobro.mockResolvedValueOnce(cobroEs({ estado: 'pendiente', referencia: 'ch_1', codigoFallo: 'fondos' }));
    expect(await reintentarCobro(db, ana, vieja.saleId, new Date(now.getTime() - MIN), { conductor: pasarela })).toEqual({ abierta: error === null });
    expect(pasarela.crearCobro).toHaveBeenCalledTimes(error ? 0 : 1);
    if (error) await db.update(payment).set({ providerRef: 'ch_2' }).where(and(eq(payment.saleId, vieja.saleId), eq(payment.status, 'pendiente')));
    pasarela.consultarCobro.mockClear();
    const p2 = (await pagosDe(vieja.saleId)).find((x) => x.status === 'pendiente')!;
    return { pasarela, vieja, p1, p2 };
  }
  /** La pasarela contesta por el pago 1 con `deP1`; por el pago 2, «sin pagar». */
  const contesta = (c: ReturnType<typeof nuevoConductorFalso>, p1: string, deP1: () => Promise<ReturnType<typeof cobroEs>>) =>
    c.consultarCobro.mockImplementation(async (q) => (q.pagoId === p1 ? deP1() : cobroEs({ estado: 'pendiente', referencia: q.referencia ?? null })));

  it.each([
    ['con un cargo en curso (CobroEnProcesoError), y la pasarela sigue diciendo en proceso', new CobroEnProcesoError('ch_1'), 'en_proceso', async () => cobroEs({ estado: 'en_proceso', referencia: 'ch_1' })],
    ['con otro error, y la pasarela no contesta', new Error('la pasarela respondió 503'), 'sin_respuesta', async () => Promise.reject(new PasarelaLentaError(10_000))],
  ] as const)('%s: confirmando, sin cancelar la anterior ni empezar otra', async (_que, error, quedo, deP1) => {
    const { pasarela, vieja, p1, p2 } = await rechazadaYReintentada(error);
    expect((await pagosDe(vieja.saleId)).find((x) => x.id === p1)).toMatchObject({ status: 'vencido', gatewayState: quedo });
    contesta(pasarela, p1, deP1);
    const p = await pedido('12');
    expect(await empezarCompra(db, ana, p, now, { conductor: pasarela })).toEqual({ ok: false, motivo: 'confirmando', saleId: vieja.saleId });
    expect(pasarela.consultarCobro).toHaveBeenCalledWith({ referencia: 'ch_1', pagoId: p1 });
    expect(await ventaDe(vieja.saleId)).toMatchObject({ status: 'abierta' });
    expect((await pagosDe(vieja.saleId)).find((x) => x.id === p2.id)).toMatchObject({ status: 'pendiente' });
    expect(await ventaDe(p.ventaId)).toBeUndefined();
    expect(pasarela.cancelarCobro).toHaveBeenCalledTimes(1); // solo el de «Intentar otra vez»
  });

  it('la consulta dice que el pago vencido se pagó: ya_pagada, sin cancelarla', async () => {
    const { pasarela, vieja, p1 } = await rechazadaYReintentada(new CobroEnProcesoError('ch_1'));
    contesta(pasarela, p1, async () => cobroEs({ estado: 'pagado', referencia: 'ch_1', montoCents: vieja.totalCents, moneda: 'MXN', cobradoEn: now }));
    const p = await pedido('12');
    expect(await empezarCompra(db, ana, p, now, { conductor: pasarela })).toEqual({ ok: false, motivo: 'ya_pagada', saleId: vieja.saleId });
    expect((await ventaDe(vieja.saleId)).status).not.toBe('cancelada');
    expect(await ventaDe(p.ventaId)).toBeUndefined();
    expect(pasarela.cancelarCobro).toHaveBeenCalledTimes(1);
  });

  it('la consulta dice que no se pagó y su cobro sigue vivo: lo cancela en el paso 1, fuera de la transacción, y cancela la anterior', async () => {
    const { pasarela, vieja, p1, p2 } = await rechazadaYReintentada(new Error('la pasarela respondió 503'));
    contesta(pasarela, p1, async () => cobroEs({ estado: 'pendiente', referencia: 'ch_1' }));
    expect((await empezarCompra(db, ana, await pedido('12'), now, { conductor: pasarela })).ok).toBe(true);
    expect(await ventaDe(vieja.saleId)).toMatchObject({ status: 'cancelada' });
    expect(pasarela.cancelarCobro.mock.calls.map(([ref]) => ref).sort()).toEqual(['ch_1', 'ch_1', p2.providerRef].sort());
  });

  // Segunda vuelta de la revisión de K2 (BLOQUEANTE, decisión 15): la consulta borra la marca del vencido; si después la
  // compra no empieza, nadie más cancelaba su cobro vivo. Ahora se cancela en el paso 1, antes de salir.
  it('el vencido vivo y el pendiente en proceso: confirmando, y el cobro vencido ya se pidió cancelar', async () => {
    const { pasarela, vieja, p1, p2 } = await rechazadaYReintentada(new Error('la pasarela respondió 503'));
    pasarela.consultarCobro.mockImplementation(async (q) =>
      q.pagoId === p1 ? cobroEs({ estado: 'pendiente', referencia: 'ch_1' }) : cobroEs({ estado: 'en_proceso', referencia: q.referencia ?? null }),
    );
    const p = await pedido('12');
    expect(await empezarCompra(db, ana, p, now, { conductor: pasarela })).toEqual({ ok: false, motivo: 'confirmando', saleId: vieja.saleId });
    expect(pasarela.cancelarCobro.mock.calls.map(([ref]) => ref)).toEqual(['ch_1', 'ch_1']);
    expect((await pagosDe(vieja.saleId)).find((x) => x.id === p1)).toMatchObject({ status: 'vencido', gatewayState: 'no_pagado' });
    expect((await pagosDe(vieja.saleId)).find((x) => x.id === p2.id)).toMatchObject({ status: 'pendiente', gatewayState: 'en_proceso' });
    expect(await ventaDe(vieja.saleId)).toMatchObject({ status: 'abierta' });
    expect(await ventaDe(p.ventaId)).toBeUndefined();
  });

  it('el vencido ya muerto allá (fallido): no pide cancelarlo, la marca se va y la compra sigue', async () => {
    const { pasarela, vieja, p1, p2 } = await rechazadaYReintentada(new Error('la pasarela respondió 503'));
    contesta(pasarela, p1, async () => cobroEs({ estado: 'fallido', codigoFallo: 'fondos', referencia: 'ch_1' }));
    const p = await pedido('12');
    expect(await empezarCompra(db, ana, p, now, { conductor: pasarela })).toEqual({ ok: true, saleId: p.ventaId, abierta: true });
    expect(await ventaDe(vieja.saleId)).toMatchObject({ status: 'cancelada' });
    expect((await pagosDe(vieja.saleId)).find((x) => x.id === p1)).toMatchObject({ status: 'vencido', gatewayState: 'rechazado' });
    // Solo el de «Intentar otra vez» (que falló) y el del pago 2, el pendiente que se venció al cancelar la anterior.
    expect(pasarela.cancelarCobro.mock.calls.map(([ref]) => ref)).toEqual(['ch_1', p2.providerRef]);
  });

  // Tercera vuelta de la revisión de K2 (decisión 16): el pendiente vence mientras el paso 1 pregunta por él y su
  // cancelación no se confirma. La consulta ya no le borra la marca: bajo candado sale como dudoso, se repite el paso 1 y
  // `consultarVencido` lo cancela (o dice confirmando). Antes, la marca se iba y nadie cancelaba ese cobro vivo.
  it.each([
    ['confirma', true, { ok: true }, 'no_pagado', 'cancelada'],
    ['no confirma', false, { ok: false, motivo: 'confirmando' }, 'sin_respuesta', 'abierta'],
  ] as const)('el pendiente vence a media pregunta y la pasarela %s su cancelación en el paso 1 repetido', async (_que, cancela, sale_, quedo, vieja_) => {
    const pasarela = nuevoConductorFalso();
    const vieja = await compraDePrueba(db, { studentId: ana, typeKey: '3', now: new Date(now.getTime() - MIN), pendiente: { referencia: 'ch_vieja' } });
    pasarela.consultarCobro
      .mockImplementationOnce(async () => {
        await db.update(payment).set({ status: 'vencido', closedAt: now, gatewayState: 'sin_respuesta' }).where(eq(payment.id, vieja.paymentId!));
        return cobroEs({ estado: 'pendiente', referencia: 'ch_vieja' });
      })
      .mockResolvedValue(cobroEs({ estado: 'pendiente', referencia: 'ch_vieja' }));
    pasarela.cancelarCobro.mockResolvedValue(cancela);
    expect(await empezarCompra(db, ana, await pedido('12'), now, { conductor: pasarela })).toMatchObject(sale_);
    expect(pasarela.cancelarCobro.mock.calls.map(([ref]) => ref)).toEqual(['ch_vieja']);
    expect(await pagosDe(vieja.saleId)).toEqual([expect.objectContaining({ status: 'vencido', gatewayState: quedo })]);
    expect(await ventaDe(vieja.saleId)).toMatchObject({ status: vieja_ });
  });

  it('el vencido vivo y su cancelación sin confirmar: confirmando, y queda marcado otra vez', async () => {
    const { pasarela, vieja, p1, p2 } = await rechazadaYReintentada(new Error('la pasarela respondió 503'));
    contesta(pasarela, p1, async () => cobroEs({ estado: 'pendiente', referencia: 'ch_1' }));
    pasarela.cancelarCobro.mockResolvedValueOnce(false);
    const p = await pedido('12');
    expect(await empezarCompra(db, ana, p, now, { conductor: pasarela })).toEqual({ ok: false, motivo: 'confirmando', saleId: vieja.saleId });
    expect((await pagosDe(vieja.saleId)).find((x) => x.id === p1)).toMatchObject({ status: 'vencido', gatewayState: 'sin_respuesta' });
    expect((await pagosDe(vieja.saleId)).find((x) => x.id === p2.id)).toMatchObject({ status: 'pendiente' });
    expect(await ventaDe(vieja.saleId)).toMatchObject({ status: 'abierta' });
    expect(await ventaDe(p.ventaId)).toBeUndefined();
    expect(pasarela.consultarCobro).toHaveBeenCalledTimes(1); // sale antes de preguntar por el pago 2
  });

  // El `confirmando` bajo candado: el paso 1 ya resolvió el vencido, y otro `cancelarCobroDe` lo vuelve a marcar antes de
  // la transacción. No se repite (ya se preguntó por él): no se sabe si se cobró y no se cancela la anterior.
  it('el vencido que el paso 1 resolvió vuelve a quedar sin confirmar antes del candado: confirmando', async () => {
    const { pasarela, vieja, p1 } = await rechazadaYReintentada(new Error('la pasarela respondió 503'));
    pasarela.consultarCobro.mockImplementation(async (q) => {
      if (q.pagoId === p1) return cobroEs({ estado: 'pendiente', referencia: 'ch_1' });
      await db.update(payment).set({ gatewayState: 'sin_respuesta' }).where(eq(payment.id, p1));
      return cobroEs({ estado: 'pendiente', referencia: q.referencia ?? null });
    });
    const p = await pedido('12');
    expect(await empezarCompra(db, ana, p, now, { conductor: pasarela })).toEqual({ ok: false, motivo: 'confirmando', saleId: vieja.saleId });
    expect(pasarela.consultarCobro).toHaveBeenCalledTimes(2); // una vuelta: sin Repetir
    expect(await ventaDe(vieja.saleId)).toMatchObject({ status: 'abierta' });
    expect(await ventaDe(p.ventaId)).toBeUndefined();
  });

  // Bajo candado: entre el paso 1 y la transacción, otro `cancelarCobroDe` anota que no se confirmó (como el de un
  // «Intentar otra vez» a la vez). La transacción lo ve, repite el paso 1, pregunta por él y no cancela.
  it('el pago vencido pasa a sin confirmar después del paso 1: se repite, se pregunta por él y sale confirmando', async () => {
    const { pasarela, vieja, p1 } = await rechazadaYReintentada(null);
    expect((await pagosDe(vieja.saleId)).find((x) => x.id === p1)).toMatchObject({ status: 'vencido', gatewayState: 'rechazado' });
    pasarela.consultarCobro.mockImplementation(async (q) => {
      if (q.pagoId === p1) return cobroEs({ estado: 'en_proceso', referencia: 'ch_1' });
      await db.update(payment).set({ gatewayState: 'sin_respuesta' }).where(eq(payment.id, p1));
      return cobroEs({ estado: 'pendiente', referencia: q.referencia ?? null });
    });
    expect(await empezarCompra(db, ana, await pedido('12'), now, { conductor: pasarela })).toEqual({ ok: false, motivo: 'confirmando', saleId: vieja.saleId });
    expect(await ventaDe(vieja.saleId)).toMatchObject({ status: 'abierta' });
  });

  // Defensa barata (revisión de K2): con un pago ya pagado (aquí, uno de más) no se cancela la compra.
  it('la anterior tiene un pago pagado: ya_pagada, sin cancelarla', async () => {
    const pasarela = sinPagar();
    const vieja = await compraDePrueba(db, { studentId: ana, typeKey: '3', now: new Date(now.getTime() - MIN), pendiente: { referencia: 'ch_vieja' } });
    await db.insert(payment).values({ saleId: vieja.saleId, method: 'en_linea', amountCents: 100, status: 'pagado', provider: 'simulado', providerRef: 'ch_mas', excess: true, paidAt: now, createdAt: now });
    const p = await pedido('12');
    expect(await empezarCompra(db, ana, p, now, { conductor: pasarela })).toEqual({ ok: false, motivo: 'ya_pagada', saleId: vieja.saleId });
    expect(await ventaDe(vieja.saleId)).toMatchObject({ status: 'abierta' });
    expect(await ventaDe(p.ventaId)).toBeUndefined();
    expect(pasarela.cancelarCobro).not.toHaveBeenCalled();
  });
});

// Fable 3 (F1), respuesta del usuario del 2026-12-20: con la compra anterior ya cerrada y un pago suyo `vencido` marcado
// (el banco verifica o la pasarela calla), no empieza otra: la lleva a la que se confirma, como el caso 4. Mientras dure el
// seguimiento de ese pago (24 h desde la hora de su venta); pagado → ya_pagada; muerto o cancelado confirmado → sigue.
describe('empezarCompra: la anterior cerrada con un pago vencido todavía confirmándose (Fable 3, caso 4)', () => {
  /** Una compra que venció (o se canceló) hace `haceMin` minutos desde su creación, con su pago vencido y marcado `quedo`. */
  async function cerradaConfirmandose(quedo: 'en_proceso' | 'sin_respuesta' | 'no_pagado' | null, o: { haceMin?: number; status?: 'vencida' | 'cancelada' } = {}) {
    const antes = new Date(now.getTime() - (o.haceMin ?? 40) * MIN);
    const vieja = await compraDePrueba(db, { studentId: ana, typeKey: '3', now: antes, status: o.status ?? 'vencida', pendiente: { referencia: 'ch_v' } });
    await db.update(payment).set({ status: 'vencido', closedAt: vieja.expiresAt, gatewayState: quedo }).where(eq(payment.id, vieja.paymentId));
    return vieja;
  }

  it.each([
    ['en_proceso', 'la pasarela sigue diciendo en proceso', async () => cobroEs({ estado: 'en_proceso', referencia: 'ch_v' })],
    ['sin_respuesta', 'la pasarela no contesta', async () => Promise.reject(new PasarelaLentaError(10_000))],
  ] as const)('marcado %s y %s: confirmando con la anterior, y no nace otra', async (quedo, _que, contesta) => {
    const vieja = await cerradaConfirmandose(quedo);
    const pasarela = nuevoConductorFalso();
    pasarela.consultarCobro.mockImplementation(contesta);
    const p = await pedido('12');
    expect(await empezarCompra(db, ana, p, now, { conductor: pasarela })).toEqual({ ok: false, motivo: 'confirmando', saleId: vieja.saleId });
    expect(pasarela.consultarCobro).toHaveBeenCalledWith({ referencia: 'ch_v', pagoId: vieja.paymentId });
    expect(await ventaDe(p.ventaId)).toBeUndefined();
    expect(pasarela.crearCobro).not.toHaveBeenCalled();
    expect(pasarela.cancelarCobro).not.toHaveBeenCalled();
    expect(await pagosDe(vieja.saleId)).toEqual([expect.objectContaining({ status: 'vencido', gatewayState: quedo })]);
  });

  it('también con la anterior cancelada (su cancelación sin confirmar al empezar la siguiente)', async () => {
    const vieja = await cerradaConfirmandose('sin_respuesta', { status: 'cancelada', haceMin: 5 });
    const pasarela = nuevoConductorFalso();
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'en_proceso', referencia: 'ch_v' }));
    const p = await pedido('12');
    expect(await empezarCompra(db, ana, p, now, { conductor: pasarela })).toEqual({ ok: false, motivo: 'confirmando', saleId: vieja.saleId });
    expect(await ventaDe(p.ventaId)).toBeUndefined();
  });

  it('la consulta lo da pagado: lo aplica y ya_pagada con la anterior, sin empezar otra', async () => {
    const vieja = await cerradaConfirmandose('en_proceso');
    const pasarela = nuevoConductorFalso();
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'pagado', referencia: 'ch_v', montoCents: vieja.totalCents, moneda: 'MXN', cobradoEn: now }));
    const p = await pedido('12');
    expect(await empezarCompra(db, ana, p, now, { conductor: pasarela })).toEqual({ ok: false, motivo: 'ya_pagada', saleId: vieja.saleId });
    expect(await pagosDe(vieja.saleId)).toEqual([expect.objectContaining({ status: 'pagado' })]);
    expect(await ventaDe(p.ventaId)).toBeUndefined();
  });

  it('vivo y la pasarela confirma su cancelación: la marca se va y ya empieza la nueva', async () => {
    const vieja = await cerradaConfirmandose('sin_respuesta');
    const pasarela = nuevoConductorFalso();
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'pendiente', referencia: 'ch_v' }));
    const p = await pedido('12');
    expect(await empezarCompra(db, ana, p, now, { conductor: pasarela })).toEqual({ ok: true, saleId: p.ventaId, abierta: true });
    expect(pasarela.cancelarCobro.mock.calls.map(([ref]) => ref)).toEqual(['ch_v']);
    expect(await pagosDe(vieja.saleId)).toEqual([expect.objectContaining({ status: 'vencido', gatewayState: 'no_pagado' })]);
  });

  it('vivo y su cancelación sin confirmar: confirmando, queda marcado y no nace otra', async () => {
    const vieja = await cerradaConfirmandose('sin_respuesta');
    const pasarela = nuevoConductorFalso();
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'pendiente', referencia: 'ch_v' }));
    pasarela.cancelarCobro.mockResolvedValue(false);
    const p = await pedido('12');
    expect(await empezarCompra(db, ana, p, now, { conductor: pasarela })).toEqual({ ok: false, motivo: 'confirmando', saleId: vieja.saleId });
    expect(await pagosDe(vieja.saleId)).toEqual([expect.objectContaining({ status: 'vencido', gatewayState: 'sin_respuesta' })]);
    expect(await ventaDe(p.ventaId)).toBeUndefined();
  });

  it('ya muerto allá: no pide cancelarlo, la marca se va y ya empieza la nueva', async () => {
    const vieja = await cerradaConfirmandose('en_proceso');
    const pasarela = nuevoConductorFalso();
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'fallido', codigoFallo: 'fondos', referencia: 'ch_v' }));
    const p = await pedido('12');
    expect((await empezarCompra(db, ana, p, now, { conductor: pasarela })).ok).toBe(true);
    expect(pasarela.cancelarCobro).not.toHaveBeenCalled();
    expect(await pagosDe(vieja.saleId)).toEqual([expect.objectContaining({ status: 'vencido', gatewayState: 'rechazado' })]);
  });

  it('pasadas las 24 horas de su seguimiento ya no cuenta: no pregunta y empieza la nueva', async () => {
    const vieja = await cerradaConfirmandose('sin_respuesta', { haceMin: 30 + 24 * 60 + 1 });
    const pasarela = nuevoConductorFalso();
    const p = await pedido('12');
    expect(await empezarCompra(db, ana, p, now, { conductor: pasarela })).toEqual({ ok: true, saleId: p.ventaId, abierta: true });
    expect(pasarela.consultarCobro).not.toHaveBeenCalled();
    expect(await pagosDe(vieja.saleId)).toEqual([expect.objectContaining({ status: 'vencido', gatewayState: 'sin_respuesta' })]);
  });

  it('un vencido sin marca (su cancelación confirmada) no cuenta: no pregunta y empieza la nueva', async () => {
    await cerradaConfirmandose('no_pagado');
    const pasarela = nuevoConductorFalso();
    const p = await pedido('12');
    expect((await empezarCompra(db, ana, p, now, { conductor: pasarela })).ok).toBe(true);
    expect(pasarela.consultarCobro).not.toHaveBeenCalled();
  });

  // Bajo candado (como la decisión 14): entre el paso 1 y la transacción, el pago de la vencida queda marcado (su
  // `cancelarCobroDe` no se confirmó). La transacción lo ve, repite el paso 1, pregunta por él y no empieza otra.
  it('queda marcado después del paso 1: se repite, pregunta por él y sale confirmando', async () => {
    const vieja = await cerradaConfirmandose(null);
    const abierta = await compraDePrueba(db, { studentId: ana, typeKey: 'ilimitado', now: new Date(now.getTime() - MIN), pendiente: { referencia: 'ch_a' } });
    const pasarela = nuevoConductorFalso();
    pasarela.consultarCobro.mockImplementation(async (q) => {
      if (q.pagoId === vieja.paymentId) return cobroEs({ estado: 'en_proceso', referencia: 'ch_v' });
      await db.update(payment).set({ gatewayState: 'sin_respuesta' }).where(eq(payment.id, vieja.paymentId));
      return cobroEs({ estado: 'pendiente', referencia: 'ch_a' });
    });
    const p = await pedido('12');
    expect(await empezarCompra(db, ana, p, now, { conductor: pasarela })).toEqual({ ok: false, motivo: 'confirmando', saleId: vieja.saleId });
    expect(await ventaDe(p.ventaId)).toBeUndefined();
    expect(await ventaDe(abierta.saleId)).toMatchObject({ status: 'abierta' });
  });

  // El paso 1 ya lo resolvió (cancelado allá) y vuelve a quedar marcado antes del candado: no se repite (ya se preguntó
  // por él), no se sabe si se cobró y no empieza otra.
  it('el paso 1 lo resolvió y vuelve a quedar marcado antes del candado: confirmando', async () => {
    const vieja = await cerradaConfirmandose('sin_respuesta');
    const abierta = await compraDePrueba(db, { studentId: ana, typeKey: 'ilimitado', now: new Date(now.getTime() - MIN), pendiente: { referencia: 'ch_a' } });
    const pasarela = nuevoConductorFalso();
    pasarela.consultarCobro.mockImplementation(async (q) => {
      if (q.pagoId === vieja.paymentId) return cobroEs({ estado: 'pendiente', referencia: 'ch_v' });
      await db.update(payment).set({ gatewayState: 'sin_respuesta' }).where(eq(payment.id, vieja.paymentId));
      return cobroEs({ estado: 'pendiente', referencia: 'ch_a' });
    });
    const p = await pedido('12');
    expect(await empezarCompra(db, ana, p, now, { conductor: pasarela })).toEqual({ ok: false, motivo: 'confirmando', saleId: vieja.saleId });
    expect(pasarela.consultarCobro).toHaveBeenCalledTimes(2); // una vuelta: sin Repetir
    expect(await ventaDe(p.ventaId)).toBeUndefined();
    expect(await ventaDe(abierta.saleId)).toMatchObject({ status: 'abierta' });
  });

  it('otra compra abierta igual y con tiempo sigue siendo esa misma (no empieza otra)', async () => {
    await cerradaConfirmandose('sin_respuesta');
    const pasarela = nuevoConductorFalso();
    const misma = await compraDePrueba(db, { studentId: ana, typeKey: '12', now: new Date(now.getTime() - MIN), pendiente: { referencia: 'ch_a' } });
    expect(await empezarCompra(db, ana, await pedido('12'), now, { conductor: pasarela })).toEqual({ ok: true, saleId: misma.saleId, abierta: true });
    expect(pasarela.consultarCobro).not.toHaveBeenCalled();
  });
});

// Hallazgo de Fable (F1): un pago que vence con un cobro que pudo abrirse queda marcado `sin_respuesta` en la misma
// transacción que lo vence, y la marca se va solo con la cancelación confirmada (el true de `cancelarCobroDe`). Antes vencía
// sin marca y su cobro se cancelaba después: mientras eso tardaba, o si el proceso moría ahí, Fable 3 leía «sin marca» como
// «cancelación confirmada» y dejaba nacer otra compra con los dos cobros vivos.
describe('empezarCompra: el pago que vence queda marcado hasta que su cancelación se confirma (Fable, F1)', () => {
  const mudo = () => {
    const c = nuevoConductorFalso();
    c.consultarCobro.mockRejectedValue(new PasarelaLentaError(10_000));
    return c;
  };

  it('dos aparatos: mientras S2 cancela el cobro de S1, otro aparato no empieza S3 (confirmando con S1); confirmada, ya puede', async () => {
    const s1 = await compraDePrueba(db, { studentId: ana, typeKey: '3', now: new Date(now.getTime() - MIN), pendiente: { referencia: 'ch_s1' } });
    const pasarela = sinPagar();
    let marcaDurante: string | null | undefined;
    let durante: unknown;
    pasarela.cancelarCobro.mockImplementationOnce(async () => {
      marcaDurante = (await pagosDe(s1.saleId))[0].gatewayState;
      durante = await empezarCompra(db, ana, await pedido('ilimitado'), now, { conductor: mudo() });
      return true;
    });
    const s2 = await pedido('12');
    expect(await empezarCompra(db, ana, s2, now, { conductor: pasarela })).toEqual({ ok: true, saleId: s2.ventaId, abierta: true });
    expect(marcaDurante).toBe('sin_respuesta');
    expect(durante).toEqual({ ok: false, motivo: 'confirmando', saleId: s1.saleId });
    expect((await ventasDe(ana)).filter((v) => v.status === 'abierta').map((v) => v.id)).toEqual([s2.ventaId]);
    expect(await pagosDe(s1.saleId)).toEqual([expect.objectContaining({ status: 'vencido', gatewayState: 'no_pagado' })]);
    // Ya confirmada su cancelación: otra compra pregunta por S2 y empieza.
    const s3 = await pedido('ilimitado');
    expect(await empezarCompra(db, ana, s3, now, { conductor: sinPagar() })).toEqual({ ok: true, saleId: s3.ventaId, abierta: true });
  });

  it('si el proceso muere tras cancelar la anterior (antes de oír a la pasarela): su pago queda marcado y otra compra dice confirmando', async () => {
    const s1 = await compraDePrueba(db, { studentId: ana, typeKey: '3', now: new Date(now.getTime() - MIN), pendiente: { referencia: 'ch_s1' } });
    estado.cancelarLanza = true; // `cancelarCobroDe` no llega a la pasarela ni anota nada
    const s2 = await pedido('12');
    expect(await empezarCompra(db, ana, s2, now, { conductor: sinPagar() })).toEqual({ ok: false, motivo: 'confirmando', saleId: s1.saleId });
    expect(await pagosDe(s1.saleId)).toEqual([expect.objectContaining({ status: 'vencido', gatewayState: 'sin_respuesta' })]);
    estado.cancelarLanza = false;
    expect(await empezarCompra(db, ana, await pedido('ilimitado'), now, { conductor: mudo() })).toEqual({ ok: false, motivo: 'confirmando', saleId: s1.saleId });
    // La pasarela lo halla vivo y confirma su cancelación: la marca se va y ya empieza.
    const pasarela = sinPagar();
    const s3 = await pedido('ilimitado');
    expect(await empezarCompra(db, ana, s3, now, { conductor: pasarela })).toEqual({ ok: true, saleId: s3.ventaId, abierta: true });
    expect(pasarela.cancelarCobro.mock.calls.map(([ref]) => ref)).toContain('ch_s1');
    expect(await pagosDe(s1.saleId)).toEqual([expect.objectContaining({ status: 'vencido', gatewayState: 'no_pagado' })]);
  });

  it('la anterior sin referencia (nunca enseñó la pieza) se cancela sin marca: no detiene la siguiente', async () => {
    const s1 = await compraDePrueba(db, { studentId: ana, typeKey: '3', now: new Date(now.getTime() - MIN), pendiente: {} });
    const pasarela = nuevoConductorFalso(); // por nuestro id: no existe
    expect((await empezarCompra(db, ana, await pedido('12'), now, { conductor: pasarela })).ok).toBe(true);
    expect(await pagosDe(s1.saleId)).toEqual([expect.objectContaining({ status: 'vencido', gatewayState: 'no_pagado' })]);
  });

  it('«Intentar otra vez»: el pago anterior vence marcado y la marca se va al confirmarse su cancelación', async () => {
    const pasarela = nuevoConductorFalso();
    const c = await compraDePrueba(db, { studentId: ana, typeKey: '12', now, pendiente: { referencia: 'ch_ana' } });
    await db.update(payment).set({ failureCode: 'fondos' }).where(eq(payment.id, c.paymentId!));
    await intentoDePrueba(db, { paymentId: c.paymentId!, studentId: ana, failureCode: 'fondos', createdAt: now });
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'pendiente', referencia: 'ch_ana', codigoFallo: 'fondos' }));
    let marcaDurante: string | null | undefined;
    pasarela.cancelarCobro.mockImplementationOnce(async () => {
      marcaDurante = (await db.select().from(payment).where(eq(payment.id, c.paymentId!)))[0].gatewayState;
      return true;
    });
    expect(await reintentarCobro(db, ana, c.saleId, now, { conductor: pasarela })).toEqual({ abierta: true });
    expect(marcaDurante).toBe('sin_respuesta');
    expect((await db.select().from(payment).where(eq(payment.id, c.paymentId!)))[0]).toMatchObject({ status: 'vencido', gatewayState: 'rechazado' });
  });

  it('«Intentar otra vez» y la cancelación no vuelve (el proceso muere): el anterior queda marcado y otra compra dice confirmando', async () => {
    const pasarela = nuevoConductorFalso();
    const c = await compraDePrueba(db, { studentId: ana, typeKey: '12', now, pendiente: { referencia: 'ch_ana' } });
    await db.update(payment).set({ failureCode: 'fondos' }).where(eq(payment.id, c.paymentId!));
    await intentoDePrueba(db, { paymentId: c.paymentId!, studentId: ana, failureCode: 'fondos', createdAt: now });
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'pendiente', referencia: 'ch_ana', codigoFallo: 'fondos' }));
    estado.cancelarLanza = true;
    expect(await reintentarCobro(db, ana, c.saleId, now, { conductor: pasarela })).toEqual({ abierta: false });
    expect(pasarela.crearCobro).not.toHaveBeenCalled();
    estado.cancelarLanza = false;
    expect((await db.select().from(payment).where(eq(payment.id, c.paymentId!)))[0]).toMatchObject({ status: 'vencido', gatewayState: 'sin_respuesta' });
    expect(await empezarCompra(db, ana, await pedido('ilimitado'), now, { conductor: mudo() })).toEqual({ ok: false, motivo: 'confirmando', saleId: c.saleId });
  });
});

describe('empezarCompra: lo que sumó la revisión de K2', () => {
  it.each(['cancelada', 'vencida'] as const)('el ventaId de una compra %s: la misma, con abierta false y sin pedir cobro', async (status) => {
    const pasarela = nuevoConductorFalso();
    const vieja = await compraDePrueba(db, { studentId: ana, typeKey: '12', now: new Date(now.getTime() - MIN), status, lugar: null });
    expect(await empezarCompra(db, ana, await pedido('12', { ventaId: vieja.saleId }), now, { conductor: pasarela })).toEqual({ ok: true, saleId: vieja.saleId, abierta: false });
    expect(pasarela.crearCobro).not.toHaveBeenCalled();
  });

  it('un reformerId que es uuid pero no existe: algo_cambio, y no se crea nada', async () => {
    expect(await empezarCompra(db, ana, await pedido('12', { classId: cls, reformerId: randomUUID() }), now)).toEqual({ ok: false, motivo: 'algo_cambio' });
    expect(await ventasDe(ana)).toEqual([]);
  });

  it('una oferta de la lista que ya pasó de su hora no aparta su reformer: se vence y el lugar se puede apartar', async () => {
    for (let i = 0; i < 4; i++) {
      const s = await makeStudent(db, `Llena ${i}`);
      await grantPackage(db, SISTEMA, { studentId: s, typeKey: '12' }, now);
      await book(db, alumna(s), { studentId: s, classId: cls, reformerId: r(i) }, now);
    }
    const bea = await makeStudent(db, 'Bea');
    await db.insert(waitlistEntry).values({ classId: cls, studentId: bea, status: 'ofrecida', reformerId: r(4), offeredAt: new Date(now.getTime() - 60 * MIN), offerExpiresAt: new Date(now.getTime() - MIN) });
    const p = await pedido('12', { classId: cls, reformerId: r(4) });
    expect((await empezarCompra(db, ana, p, now)).ok).toBe(true);
    expect(await lugaresDe(ana)).toEqual([expect.objectContaining({ saleId: p.ventaId, reformerId: r(4), status: 'apartado' })]);
    expect((await db.select({ status: waitlistEntry.status }).from(waitlistEntry).where(eq(waitlistEntry.studentId, bea)))[0].status).not.toBe('ofrecida');
  });

  it('su lugar apartado en un reformer que salió de uso no cuenta como suyo: la compra nueva aparta otro', async () => {
    const c = sinPagar();
    await empezarCompra(db, ana, await pedido('12', { classId: cls, reformerId: r(0) }), now, { conductor: c });
    await db.update(reformer).set({ inUse: false }).where(eq(reformer.id, r(0)));
    const b = await pedido('3', { classId: cls });
    expect((await empezarCompra(db, ana, b, new Date(now.getTime() + MIN), { conductor: c })).ok).toBe(true);
    const apartados = (await lugaresDe(ana)).filter((l) => l.status === 'apartado');
    expect(apartados).toEqual([expect.objectContaining({ saleId: b.ventaId, classId: cls })]);
    expect(apartados[0].reformerId).not.toBe(r(0));
  });
});

describe('reintentarCobro (spec 3b §3, paso 3; §4 «No pasó»)', () => {
  it('de otra alumna, cerrada o un id que no es uuid: null', async () => {
    const bea = await makeStudent(db, 'Bea');
    const suya = await compraDePrueba(db, { studentId: bea, typeKey: '12', now, pendiente: {} });
    expect(await reintentarCobro(db, ana, suya.saleId, now)).toBeNull();
    const cerrada = await compraDePrueba(db, { studentId: ana, typeKey: '12', now, status: 'vencida' });
    expect(await reintentarCobro(db, ana, cerrada.saleId, now)).toBeNull();
    expect(await reintentarCobro(db, ana, 'no-es-uuid', now)).toBeNull();
  });

  it('abierto y sin rechazo: nada que pedir', async () => {
    const pasarela = nuevoConductorFalso();
    const c = await compraDePrueba(db, { studentId: ana, typeKey: '12', now, pendiente: { referencia: 'ch_ana' } });
    expect(await reintentarCobro(db, ana, c.saleId, now, { conductor: pasarela })).toEqual({ abierta: true });
    expect(pasarela.crearCobro).not.toHaveBeenCalled();
  });

  it('rechazado con una pasarela que no reintenta en el mismo cobro: pago nuevo, y el cobro anterior se cancela', async () => {
    const pasarela = nuevoConductorFalso();
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'pendiente', referencia: 'ch_ana', codigoFallo: 'fondos' }));
    const c = await compraDePrueba(db, { studentId: ana, typeKey: '12', now, pendiente: { referencia: 'ch_ana' } });
    await db.update(payment).set({ failureCode: 'fondos' }).where(eq(payment.id, c.paymentId!));
    await intentoDePrueba(db, { paymentId: c.paymentId!, studentId: ana, failureCode: 'fondos', createdAt: now });
    expect(await reintentarCobro(db, ana, c.saleId, now, { conductor: pasarela })).toEqual({ abierta: true });
    expect((await pagosDe(c.saleId)).map((x) => x.status).sort()).toEqual(['pendiente', 'vencido']);
    expect(pasarela.cancelarCobro).toHaveBeenCalledWith('ch_ana');
  });

  // R34: el pago nuevo queda guardado, pero su cobro no se pide mientras no se sepa del anterior.
  it('si cancelar el cobro anterior lanza: el pago nuevo sigue guardado, sin abrir, y reintentarCobro no lanza', async () => {
    const pasarela = nuevoConductorFalso();
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'pendiente', referencia: 'ch_ana', codigoFallo: 'fondos' }));
    const c = await compraDePrueba(db, { studentId: ana, typeKey: '12', now, pendiente: { referencia: 'ch_ana' } });
    await db.update(payment).set({ failureCode: 'fondos' }).where(eq(payment.id, c.paymentId!));
    await intentoDePrueba(db, { paymentId: c.paymentId!, studentId: ana, failureCode: 'fondos', createdAt: now });
    estado.cancelarLanza = true;
    expect(await reintentarCobro(db, ana, c.saleId, now, { conductor: pasarela })).toEqual({ abierta: false });
    expect((await pagosDe(c.saleId)).map((x) => x.status).sort()).toEqual(['pendiente', 'vencido']);
    expect(pasarela.crearCobro).not.toHaveBeenCalled();
  });

  it('con 5 rechazos en la última hora: null (caso 43)', async () => {
    const pasarela = nuevoConductorFalso();
    const c = await compraDePrueba(db, { studentId: ana, typeKey: '12', now, pendiente: { referencia: 'ch_ana' } });
    await db.update(payment).set({ failureCode: 'banco' }).where(eq(payment.id, c.paymentId!));
    for (let i = 0; i < 5; i++) await intentoDePrueba(db, { paymentId: c.paymentId!, studentId: ana, failureCode: 'banco', createdAt: new Date(now.getTime() - i * MIN) });
    expect(await reintentarCobro(db, ana, c.saleId, now, { conductor: pasarela })).toBeNull();
    expect(await db.select().from(payment).where(and(eq(payment.saleId, c.saleId), eq(payment.status, 'pendiente')))).toHaveLength(1);
  });

  // Caso 44: con la compra ya pagada no se puede pagar otra vez, ni por «Intentar otra vez» ni con el mismo ventaId.
  it('caso 44: una compra ya pagada no abre otro cobro', async () => {
    const pasarela = nuevoConductorFalso();
    const p = await pedido('12');
    await empezarCompra(db, ana, p, now, { conductor: pasarela });
    const [pago] = await db.select().from(payment).where(eq(payment.saleId, p.ventaId));
    await pagoEnLineaPagadoDePrueba(db, { paymentId: pago.id, referencia: pago.providerRef!, now });
    pasarela.crearCobro.mockClear();
    expect(await reintentarCobro(db, ana, p.ventaId, now, { conductor: pasarela })).toBeNull();
    expect(await empezarCompra(db, ana, p, now, { conductor: pasarela })).toEqual({ ok: false, motivo: 'ya_pagada', saleId: p.ventaId });
    expect(pasarela.crearCobro).not.toHaveBeenCalled();
    expect(await db.select().from(payment).where(eq(payment.saleId, p.ventaId))).toHaveLength(1);
  });
});
