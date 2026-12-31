import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { moneyReview, payment, sale, studentPackage } from '@/db/schema';
import { AVISO_TARDA_MS } from '@/lib/compra/estado';
import { empezarCompra, reintentarCobro } from '@/lib/compra/empezar';
import { CONSULTA_CADA_MS, revisarCompra } from '@/lib/compra/revisar';
import { yaLoRevise } from '@/lib/dinero/revisar';
import { runPagosTick } from '@/lib/pagos/reloj';
import type * as Aplicar from '@/lib/pagos/aplicar';
import type * as Conductores from '@/lib/pagos/conductores';
import { CobroEnProcesoError, type EstadoCobro } from '@/lib/pagos/tipos';
import { makeStudent, makeStudio } from './helpers/booking';
import { cobroEs } from './helpers/avisos';
import { compraDePrueba, tipoDe } from './helpers/compra';
import { createTestDb } from './helpers/db';
import { makeEquipo } from './helpers/equipo';
import { nuevoConductorFalso, type ConductorFalso } from './helpers/pagos-falso';

/*
 * La pasarela dice «pagado» y aquí no se puede anotar: la base falla, el programa falla, el monto no cuadra o el dinero ya
 * salió. El pago se quedaba con el `no_pagado` del sondeo de antes: a los 2 minutos volvía «Pagar» sobre la misma orden, ya
 * cobrada. No se sabe si la pasarela aceptaría otro cargo ahí, así que no se le ofrece.
 */
const h = vi.hoisted(() => ({ conductor: null as unknown, fallaAplicar: null as unknown }));
vi.mock('@/lib/email', () => ({ sendEmail: vi.fn(async () => {}) }));
vi.mock('@/lib/compra/encender', () => ({ cobrarEnLineaActivo: async () => true }));
vi.mock('@/lib/pagos/conductores', async (importOriginal) => {
  const real = await importOriginal<typeof Conductores>();
  return { ...real, conductorDe: vi.fn(() => h.conductor), conductorParaCobrar: vi.fn(() => h.conductor) };
});
/* `h.fallaAplicar`: mientras esté puesta, `aplicarAvisoTx` lanza eso. */
vi.mock('@/lib/pagos/aplicar', async (importOriginal) => {
  const real = await importOriginal<typeof Aplicar>();
  return {
    ...real,
    aplicarAvisoTx: vi.fn(async (...args: Parameters<typeof real.aplicarAvisoTx>) => {
      if (h.fallaAplicar) throw h.fallaAplicar;
      return real.aplicarAvisoTx(...args);
    }),
  };
});

const MIN = 60_000;
let db: Db;
let ana: string;
let now: Date;
let pasarela: ConductorFalso;
const en = (ms: number) => new Date(now.getTime() + ms);

beforeEach(async () => {
  vi.stubEnv('PAYMENTS_PROVIDER', 'simulado');
  vi.stubEnv('PAGOS_SIMULADO_LLAVE', 'k'.repeat(32));
  vi.spyOn(console, 'error').mockImplementation(() => {});
  db = await createTestDb();
  await makeStudio(db);
  ana = await makeStudent(db, 'Ana');
  now = new Date();
  pasarela = nuevoConductorFalso();
  h.conductor = pasarela;
  h.fallaAplicar = null;
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

type Compra = { saleId: string; paymentId: string; totalCents: number };
const nueva = (): Promise<Compra> => compraDePrueba(db, { studentId: ana, typeKey: '12', now, pendiente: { referencia: 'ord_ana' } });
const pagoDe = async (id: string) => (await db.select().from(payment).where(eq(payment.id, id)))[0];
const dice = (e: Partial<EstadoCobro> & Pick<EstadoCobro, 'estado'>) => pasarela.consultarCobro.mockResolvedValue(cobroEs({ referencia: 'ord_ana', ...e }));
const revisa = (c: Compra, ms: number, opts: { vuelveDePagar?: boolean; escribiendo?: boolean; conPieza?: boolean } = {}) => revisarCompra(db, ana, c.saleId, en(ms), opts);
/** El sondeo con la pieza abierta, antes de que ella pague: anota `no_pagado`. */
async function abreLaPieza(c: Compra) {
  dice({ estado: 'pendiente' });
  expect((await revisa(c, 0, { conPieza: true }))?.vista.estado).toBe('por_pagar_sin_lugar');
  expect((await pagoDe(c.paymentId)).gatewayState).toBe('no_pagado');
}

type Caso = [string, (c: Compra) => void];
const SIN_ANOTAR: Caso[] = [
  ['la base falla un momento', (c) => {
    h.fallaAplicar = Object.assign(new Error('se cayó la conexión'), { code: '08006' });
    dice({ estado: 'pagado', montoCents: c.totalCents, cobradoEn: en(MIN) });
  }],
  ['falla el programa', (c) => {
    h.fallaAplicar = new Error('se rompió');
    dice({ estado: 'pagado', montoCents: c.totalCents, cobradoEn: en(MIN) });
  }],
  ['el monto no cuadra', (c) => void dice({ estado: 'pagado', montoCents: c.totalCents + 100, cobradoEn: en(MIN) })],
  ['ese dinero ya salió', (c) => void dice({ estado: 'pagado', montoCents: c.totalCents, cobradoEn: en(MIN), yaSalio: true })],
];

describe('pagado allá y sin anotar aquí: «Pagar» no vuelve', () => {
  it.each(SIN_ANOTAR)('%s: sigue «Confirmando», también pasados los 2 minutos y al recargar', async (_, preparar) => {
    const c = await nueva();
    await abreLaPieza(c);
    preparar(c);
    expect((await revisa(c, MIN, { vuelveDePagar: true }))?.vista.estado).toBe('confirmando');
    expect(await pagoDe(c.paymentId)).toMatchObject({ status: 'pendiente', gatewayState: 'en_proceso', checkedAt: en(MIN) });

    // Entre una pregunta y otra contesta con lo guardado.
    const guardado = await revisa(c, MIN + CONSULTA_CADA_MS - 1, { conPieza: true });
    expect(guardado).toMatchObject({ sinTurno: true, pantalla: null, vista: { estado: 'confirmando' } });
    const recarga = await revisa(c, MIN + AVISO_TARDA_MS + 1, { conPieza: true });
    expect(recarga).toMatchObject({ pantalla: null, vista: { estado: 'confirmando' } });
    expect(pasarela.pantallaDeCobro).toHaveBeenCalledTimes(1); // solo la de `abreLaPieza`
    expect(await db.select().from(studentPackage)).toEqual([]);
  });

  it.each(SIN_ANOTAR)('%s: a su otro aparato, con la tarjeta a medio escribir, también le sale «Confirmando»', async (_, preparar) => {
    const c = await nueva();
    await abreLaPieza(c);
    preparar(c);
    expect((await revisa(c, MIN, { escribiendo: true }))?.vista.estado).toBe('confirmando');
  });

  it.each(SIN_ANOTAR)('%s: «Intentar otra vez» y volver a empezar no traen la pieza ni piden otro cobro', async (_, preparar) => {
    const c = await nueva();
    await abreLaPieza(c);
    preparar(c);
    await revisa(c, MIN);
    pasarela.pantallaDeCobro.mockClear();

    await reintentarCobro(db, ana, c.saleId, en(MIN + AVISO_TARDA_MS));
    expect(await revisa(c, MIN + AVISO_TARDA_MS, { conPieza: true })).toMatchObject({ pantalla: null, vista: { estado: 'confirmando' } });

    const t = await tipoDe(db, '3');
    const otra = await empezarCompra(db, ana, { ventaId: randomUUID(), typeId: t.id, vio: { priceCents: t.priceCents, classes: t.classes, validityDays: t.validityDays } }, en(4 * MIN));
    expect(otra).toEqual({ ok: false, motivo: 'confirmando', saleId: c.saleId });

    expect(pasarela.pantallaDeCobro).not.toHaveBeenCalled();
    expect(pasarela.crearCobro).not.toHaveBeenCalled();
    expect(pasarela.cancelarCobro).not.toHaveBeenCalled();
    expect(await db.select().from(payment)).toHaveLength(1);
  });

  it('con un rechazo anotado antes: ni «No pasó» ni otro cobro', async () => {
    const c = await nueva();
    dice({ estado: 'pendiente', codigoFallo: 'fondos', intento: 'chr_1' });
    expect((await revisa(c, 0))?.vista.estado).toBe('no_paso');
    dice({ estado: 'pagado', montoCents: c.totalCents + 100, cobradoEn: en(MIN) });
    expect((await revisa(c, MIN))?.vista.estado).toBe('confirmando');
    expect(await reintentarCobro(db, ana, c.saleId, en(2 * MIN))).toEqual({ abierta: false });
    expect(await db.select().from(payment)).toHaveLength(1);
  });
});

describe('y se destraba solo cuando se puede', () => {
  it('la falla se va: el reloj lo anota, se entrega una vez y ella ve su paquete', async () => {
    const c = await nueva();
    await abreLaPieza(c);
    h.fallaAplicar = new Error('se rompió');
    dice({ estado: 'pagado', montoCents: c.totalCents, cobradoEn: en(MIN) });
    await revisa(c, MIN);
    h.fallaAplicar = null;
    await runPagosTick(db, en(7 * MIN));
    expect(await pagoDe(c.paymentId)).toMatchObject({ status: 'pagado' });
    expect(await db.select().from(studentPackage)).toHaveLength(1);
    expect((await revisa(c, 8 * MIN))?.vista.estado).toBe('pagada_sin_clase');
  });

  it('si después la pasarela dice otra cosa, manda lo último que dijo', async () => {
    const c = await nueva();
    dice({ estado: 'pagado', montoCents: c.totalCents + 100, cobradoEn: en(MIN) });
    await revisa(c, MIN);
    dice({ estado: 'pendiente', codigoFallo: 'fondos', intento: 'chr_1' });
    expect((await revisa(c, 2 * MIN))?.vista.estado).toBe('no_paso');
  });

  it('el monto no cuadra y la compra vence: una sola cosa en «Por revisar», y nunca «cerrada»', async () => {
    const c = await nueva();
    await abreLaPieza(c);
    dice({ estado: 'pagado', montoCents: c.totalCents + 100, cobradoEn: en(MIN) });
    await revisa(c, MIN);
    pasarela.cancelarCobro.mockRejectedValue(new CobroEnProcesoError('ord_ana')); // así contesta el de Conekta con una orden pagada
    expect((await runPagosTick(db, en(32 * MIN))).vencer).toBe(1);
    expect((await db.select({ status: sale.status }).from(sale).where(eq(sale.id, c.saleId)))[0].status).toBe('vencida');
    expect(await pagoDe(c.paymentId)).toMatchObject({ status: 'vencido', gatewayState: 'en_proceso' });
    expect((await revisa(c, 33 * MIN))?.vista.estado).toBe('confirmando');
    expect(await db.select({ kind: moneyReview.kind }).from(moneyReview)).toEqual([{ kind: 'aviso_no_cuadra' }]);
  });

  // Hoy no hay una pantalla para «ya lo resolvió Gerencia» (falta su dibujo): se queda en «Confirmando», también con la compra
  // ya vencida. Lo que nunca dice es que no se le cobró.
  it('Gerencia ya lo revisó: sigue «Confirmando», con la compra abierta y ya vencida', async () => {
    const c = await nueva();
    dice({ estado: 'pagado', montoCents: c.totalCents + 100, cobradoEn: en(MIN) });
    await revisa(c, MIN);
    const [cosa] = await db.select().from(moneyReview);
    await yaLoRevise(db, await makeEquipo(db, 'duena'), { id: cosa.id, nota: 'Se le dio su paquete a mano' }, en(2 * MIN));
    pasarela.cancelarCobro.mockRejectedValue(new CobroEnProcesoError('ord_ana'));
    const visto = [(await revisa(c, 5 * MIN))?.vista.estado];
    await runPagosTick(db, en(33 * MIN));
    for (const horas of [1, 30, 30 * 24]) visto.push((await revisa(c, horas * 60 * MIN))?.vista.estado);
    expect(visto).toEqual(['confirmando', 'confirmando', 'confirmando', 'confirmando']);
    expect(await db.select().from(moneyReview)).toHaveLength(1);
    expect(await db.select().from(studentPackage)).toEqual([]);
  });
});
