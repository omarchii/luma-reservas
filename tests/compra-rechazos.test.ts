import { and, eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import type { Db } from '@/db';
import { payment, paymentAttempt } from '@/db/schema';
import { consultarPago } from '@/lib/compra/consultar';
import { reintentarCobro } from '@/lib/compra/empezar';
import { TOPE_RECHAZOS_HORA as TOPE } from '@/lib/compra/estado';
import { recibirAviso } from '@/lib/pagos/aviso';
import type * as Conductores from '@/lib/pagos/conductores';
import type { AvisoNormalizado } from '@/lib/pagos/tipos';
import { at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { avisoDe, cobroEs } from './helpers/avisos';
import { compraDePrueba } from './helpers/compra';
import { createTestDb } from './helpers/db';
import { intentoDePrueba } from './helpers/dinero-filas';
import { nuevoConductorFalso, type ConductorFalso } from './helpers/pagos-falso';

/*
 * Caso 43 (spec 3b §11.7; F1, Fable 1 y spec 1): un rechazo cuenta una vez, lo vea primero la consulta o el aviso, y el
 * quinto de la hora hace lo mismo venga de donde venga. Con la pasarela falsa: la consulta, «Intentar otra vez» y el aviso
 * toman `conductorDe` de su módulo, así que el mock les llega.
 */
const h = vi.hoisted(() => ({ conductor: null as unknown }));
vi.mock('@/lib/pagos/conductores', async (importOriginal) => {
  const real = await importOriginal<typeof Conductores>();
  return {
    ...real,
    conductorDe: vi.fn((_db: unknown, proveedor: string) => (proveedor === 'simulado' ? h.conductor : null)),
    conductorParaCobrar: vi.fn(() => h.conductor),
  };
});
vi.mock('@/lib/compra/encender', () => ({ cobrarEnLineaActivo: async () => true }));

const NOW = at('2026-11-23', '10:00');
const min = (n: number) => new Date(NOW.getTime() + n * 60_000);
let db: Db;
let studio: Studio;
let ana: string;
let clase: string;
let pasarela: ConductorFalso;
let consola: MockInstance;
beforeEach(async () => {
  vi.stubEnv('PAYMENTS_PROVIDER', 'simulado');
  vi.stubEnv('PAGOS_SIMULADO_LLAVE', 'k'.repeat(32));
  db = await createTestDb();
  studio = await makeStudio(db);
  ana = await makeStudent(db, 'Ana');
  clase = await makeClass(db, studio, '2026-11-24', '08:00');
  pasarela = nuevoConductorFalso();
  h.conductor = pasarela;
  consola = vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  consola.mockRestore();
});

const compra = () => compraDePrueba(db, { studentId: ana, classId: clase, reformerId: studio.reformers[0].id, now: NOW });
const recibir = (aviso: AvisoNormalizado, now: Date) => recibirAviso(db, { proveedor: 'simulado', cuerpo: JSON.stringify(aviso), encabezados: new Headers() }, now);
const rechazo = (p: { id: string; providerRef: string | null }, intento: string) =>
  avisoDe({ tipo: 'cobro.rechazado', referencia: p.providerRef, pagoId: p.id, codigoFallo: 'fondos', intento });
const cuantos = async () => (await db.select({ id: paymentAttempt.id }).from(paymentAttempt).where(eq(paymentAttempt.studentId, ana))).length;
const pendienteDe = async (saleId: string) => (await db.select().from(payment).where(and(eq(payment.saleId, saleId), eq(payment.status, 'pendiente'))))[0];
const pagoDe = async (id: string) => (await db.select().from(payment).where(eq(payment.id, id)))[0];

describe('caso 43: rechazos que la consulta ve y su aviso llega tarde (F1, Fable 1)', () => {
  it(`consulta → «Intentar otra vez», ${TOPE} veces: el quinto vence el pago y cancela su cobro, «Intentar otra vez» ya no abre otro y los avisos tardíos no cuentan de nuevo`, async () => {
    const c = await compra();
    const vistos: { id: string; providerRef: string | null }[] = [];
    for (let i = 1; i <= TOPE; i++) {
      const p = await pendienteDe(c.saleId);
      vistos.push(p);
      pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'pendiente', referencia: p.providerRef, codigoFallo: 'fondos', intento: `cargo_${i}` }));
      const r = await consultarPago(db, p.id, min(i), { conductor: pasarela });
      expect(await cuantos()).toBe(i);
      if (i < TOPE) {
        expect(r).toEqual({ tipo: 'no_pagado', rechazo: 'fondos', vivo: true });
        expect(await reintentarCobro(db, ana, c.saleId, min(i), { conductor: pasarela })).toEqual({ abierta: true });
      } else {
        expect(r).toEqual({ tipo: 'no_pagado', rechazo: 'fondos', vivo: false });
        expect(await pagoDe(p.id)).toMatchObject({ status: 'vencido', failureCode: 'fondos', gatewayState: 'rechazado' });
        expect(pasarela.cancelarCobro).toHaveBeenLastCalledWith(p.providerRef);
      }
    }
    expect(await reintentarCobro(db, ana, c.saleId, min(TOPE), { conductor: pasarela })).toBeNull();
    // Los avisos de esos cinco rechazos llegan después, ya con sus pagos vencidos: siguen siendo cinco.
    for (const [i, p] of vistos.entries()) expect(await recibir(rechazo(p, `cargo_${i + 1}`), min(TOPE + 1))).toEqual({ status: 200 });
    expect(await cuantos()).toBe(TOPE);
  });

  it('el quinto sin confirmar la cancelación: el pago queda vencido y marcado sin_respuesta para seguimiento', async () => {
    const c = await compra();
    for (let i = 0; i < TOPE - 1; i++) await intentoDePrueba(db, { paymentId: c.paymentId, studentId: ana, createdAt: NOW });
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'pendiente', referencia: c.referencia, codigoFallo: 'banco', intento: 'cargo_5' }));
    pasarela.cancelarCobro.mockResolvedValue(false);
    expect(await consultarPago(db, c.paymentId, min(1), { conductor: pasarela })).toEqual({ tipo: 'no_pagado', rechazo: 'banco', vivo: false });
    expect(await pagoDe(c.paymentId)).toMatchObject({ status: 'vencido', failureCode: 'banco', gatewayState: 'sin_respuesta' });
  });
});

describe('spec 1: el quinto rechazo por aviso (F1)', () => {
  it(`con ${TOPE - 1} antes, el quinto por aviso vence el pago y su cobro se cancela`, async () => {
    const c = await compra();
    for (let i = 0; i < TOPE - 1; i++) await intentoDePrueba(db, { paymentId: c.paymentId, studentId: ana, createdAt: NOW });
    expect(await recibir(rechazo({ id: c.paymentId, providerRef: c.referencia }, 'cargo_5'), min(1))).toEqual({ status: 200 });
    expect(await pagoDe(c.paymentId)).toMatchObject({ status: 'vencido', gatewayState: 'rechazado' });
    expect(pasarela.cancelarCobro).toHaveBeenCalledWith(c.referencia);
  });

  it('el quinto por aviso sin confirmar la cancelación: vencido y marcado sin_respuesta para seguimiento, como el de la consulta', async () => {
    const c = await compra();
    for (let i = 0; i < TOPE - 1; i++) await intentoDePrueba(db, { paymentId: c.paymentId, studentId: ana, createdAt: NOW });
    pasarela.cancelarCobro.mockResolvedValue(false);
    expect(await recibir(rechazo({ id: c.paymentId, providerRef: c.referencia }, 'cargo_5'), min(1))).toEqual({ status: 200 });
    expect(await pagoDe(c.paymentId)).toMatchObject({ status: 'vencido', failureCode: 'fondos', gatewayState: 'sin_respuesta' });
  });

  it('el quinto, por aviso o por consulta: con la cancelación confirmada, un pago que ya no está marcado no se toca (un solo camino, `desmarcarVencido`; K2)', async () => {
    // Mientras se cancelaba, otro (la consulta de `seguimiento`) ya lo resolvió y le quitó la marca: no se le pisa.
    const resuelto = (id: string) => async () => {
      await db.update(payment).set({ gatewayState: 'no_pagado' }).where(eq(payment.id, id));
      return true;
    };
    const c = await compra();
    for (let i = 0; i < TOPE - 1; i++) await intentoDePrueba(db, { paymentId: c.paymentId, studentId: ana, createdAt: NOW });
    pasarela.cancelarCobro.mockImplementationOnce(resuelto(c.paymentId));
    expect(await recibir(rechazo({ id: c.paymentId, providerRef: c.referencia }, 'cargo_5'), min(1))).toEqual({ status: 200 });
    expect(await pagoDe(c.paymentId)).toMatchObject({ status: 'vencido', gatewayState: 'no_pagado' });

    const d = await compraDePrueba(db, { studentId: ana, classId: await makeClass(db, studio, '2026-11-25', '08:00'), reformerId: studio.reformers[0].id, now: NOW, lugar: null });
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'pendiente', referencia: d.referencia, codigoFallo: 'banco', intento: 'cargo_6' }));
    pasarela.cancelarCobro.mockImplementationOnce(resuelto(d.paymentId));
    expect(await consultarPago(db, d.paymentId, min(2), { conductor: pasarela })).toEqual({ tipo: 'no_pagado', rechazo: 'banco', vivo: false });
    expect(await pagoDe(d.paymentId)).toMatchObject({ status: 'vencido', gatewayState: 'no_pagado' });
  });

  it('el quinto por aviso: si la cancelación lanza, la marca sin_respuesta se queda', async () => {
    const c = await compra();
    for (let i = 0; i < TOPE - 1; i++) await intentoDePrueba(db, { paymentId: c.paymentId, studentId: ana, createdAt: NOW });
    pasarela.cancelarCobro.mockRejectedValue(new Error('se cayó'));
    expect(await recibir(rechazo({ id: c.paymentId, providerRef: c.referencia }, 'cargo_5'), min(1))).toEqual({ status: 200 });
    expect(await pagoDe(c.paymentId)).toMatchObject({ status: 'vencido', gatewayState: 'sin_respuesta' });
  });

  // Hallazgo de Fable (F1, menor; spec 3b §11.7, caso 43: se cierra a la quinta). Cuatro rechazos; «Intentar otra vez»
  // vence P1 con su cancelación sin confirmar y P2 tiene su pieza (a mano: desde R34 no se abre así); la quinta tarjeta se rechaza en la pieza vieja de P1.
  async function quintoEnLaPiezaVieja() {
    const c = await compra();
    for (let i = 0; i < TOPE - 1; i++) await intentoDePrueba(db, { paymentId: c.paymentId, studentId: ana, createdAt: NOW });
    await db.update(payment).set({ failureCode: 'fondos', gatewayState: 'rechazado' }).where(eq(payment.id, c.paymentId));
    pasarela.cancelarCobro.mockResolvedValueOnce(false);
    pasarela.consultarCobro.mockResolvedValueOnce(cobroEs({ estado: 'pendiente', referencia: c.referencia }));
    expect(await reintentarCobro(db, ana, c.saleId, min(1), { conductor: pasarela })).toEqual({ abierta: false });
    await db.update(payment).set({ providerRef: 'ch_p2' }).where(and(eq(payment.saleId, c.saleId), eq(payment.status, 'pendiente')));
    expect(await pagoDe(c.paymentId)).toMatchObject({ status: 'vencido', gatewayState: 'sin_respuesta' });
    const p2 = await pendienteDe(c.saleId);
    expect(p2.providerRef).not.toBeNull();
    return { c, p2 };
  }

  it('el quinto por aviso en la pieza vieja de un pago ya vencido cierra el pendiente nuevo, y no se abre un sexto', async () => {
    const { c, p2 } = await quintoEnLaPiezaVieja();
    expect(await recibir(rechazo({ id: c.paymentId, providerRef: c.referencia }, 'cargo_5'), min(2))).toEqual({ status: 200 });
    expect(await cuantos()).toBe(TOPE);
    expect(await pagoDe(p2.id)).toMatchObject({ status: 'vencido', closedAt: min(2), gatewayState: p2.gatewayState });
    expect(pasarela.cancelarCobro).toHaveBeenLastCalledWith(p2.providerRef);
    expect(await pendienteDe(c.saleId)).toBeUndefined();
    expect(await reintentarCobro(db, ana, c.saleId, min(2), { conductor: pasarela })).toBeNull();
  });

  it('el quinto por consulta en la pieza vieja de un pago ya vencido cierra el pendiente nuevo; sin confirmar su cancelación, queda marcado', async () => {
    const { c, p2 } = await quintoEnLaPiezaVieja();
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'pendiente', referencia: c.referencia, codigoFallo: 'fondos', intento: 'cargo_5' }));
    pasarela.cancelarCobro.mockResolvedValue(false);
    expect(await consultarPago(db, c.paymentId, min(2), { conductor: pasarela })).toEqual({ tipo: 'no_pagado', rechazo: 'fondos', vivo: true });
    expect(await cuantos()).toBe(TOPE);
    expect(await pagoDe(p2.id)).toMatchObject({ status: 'vencido', closedAt: min(2), gatewayState: 'sin_respuesta' });
    expect(pasarela.cancelarCobro).toHaveBeenLastCalledWith(p2.providerRef);
    expect(await pendienteDe(c.saleId)).toBeUndefined();
    // Los dos siguen sin aclararse: antes que el tope, no se abre nada mientras no se sepa (R34).
    expect(await reintentarCobro(db, ana, c.saleId, min(2), { conductor: pasarela })).toEqual({ abierta: false });
    expect(pasarela.crearCobro).not.toHaveBeenCalled();
  });

  it(`con ${TOPE - 1} en total, sigue pendiente y no se cancela nada`, async () => {
    const c = await compra();
    for (let i = 0; i < TOPE - 2; i++) await intentoDePrueba(db, { paymentId: c.paymentId, studentId: ana, createdAt: NOW });
    expect(await recibir(rechazo({ id: c.paymentId, providerRef: c.referencia }, 'cargo_4'), min(1))).toEqual({ status: 200 });
    expect(await pagoDe(c.paymentId)).toMatchObject({ status: 'pendiente', gatewayState: 'rechazado' });
    expect(pasarela.cancelarCobro).not.toHaveBeenCalled();
  });
});
