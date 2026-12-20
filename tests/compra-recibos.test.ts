import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { payment } from '@/db/schema';
import { mandarRecibosPendientes, ESPERAS_CORREO_MIN, type ArmarCorreoRecibo } from '@/lib/compra/correo-recibo';
import { recibosDeAlumna, reciboDeAlumna } from '@/lib/compra/recibos';
import { AlreadySentError } from '@/lib/email/drivers';
import { at, makeStudent, makeStudio } from './helpers/booking';
import { compraDePrueba, pagarCompraDePrueba } from './helpers/compra';
import { createTestDb } from './helpers/db';
import { ventaDeCajaDePrueba } from './helpers/dinero';

const NOW = at('2026-11-23', '10:00');
const min = (n: number) => new Date(NOW.getTime() + n * 60_000);
let db: Db;
let ana: string;
let bea: string;
beforeEach(async () => {
  db = await createTestDb();
  await makeStudio(db);
  ana = await makeStudent(db, 'Ana');
  bea = await makeStudent(db, 'Bea');
});

/** Venta en línea pagada y entregada, con su recibo, por el camino real: el aviso `cobro.pagado` confirmado. */
async function pagadaEnLinea(studentId: string, cuando = NOW, base: Db = db) {
  const c = await compraDePrueba(base, { studentId, typeKey: '12', now: cuando });
  expect(await pagarCompraDePrueba(base, c, cuando)).toMatchObject({ result: 'aplicado' });
  return c;
}
const armar: ArmarCorreoRecibo = ({ snapshot, liga, correo }) => ({ to: correo, subject: snapshot.folio, text: liga, html: liga });

describe('recibosDeAlumna y reciboDeAlumna (spec 3b, §8)', () => {
  it('solo los suyos, con el estado de su paquete', async () => {
    const v = await pagadaEnLinea(ana);
    await pagadaEnLinea(bea);
    expect(await recibosDeAlumna(db, ana, min(5))).toEqual([
      expect.objectContaining({ saleId: v.saleId, estado: 'vigente', quedanClases: 12, devueltoCents: 0, folio: expect.any(String) }),
    ]);
  });
  it('una compra cerrada con el cobro en el aire sale «confirmando», sin folio y hasta arriba aunque haya una más nueva', async () => {
    const c = await compraDePrueba(db, { studentId: ana, now: NOW, status: 'vencida', pendiente: { referencia: 'ch_x' } });
    await db.update(payment).set({ status: 'vencido', gatewayState: 'en_proceso', checkedAt: min(10) }).where(eq(payment.id, c.paymentId));
    const nueva = await pagadaEnLinea(ana, min(5));
    expect((await recibosDeAlumna(db, ana, min(30))).map((r) => [r.saleId, r.estado, r.folio])).toEqual([
      [c.saleId, 'confirmando', null],
      [nueva.saleId, 'vigente', expect.any(String)],
    ]);
  });
  it('una compra cerrada sin nada en el aire no sale (no tiene recibo ni se está confirmando)', async () => {
    await compraDePrueba(db, { studentId: ana, now: NOW, status: 'vencida', pendiente: { referencia: 'ch_y' } });
    expect(await recibosDeAlumna(db, ana, min(30))).toEqual([]);
  });
  it('el recibo de otra alumna no existe para ella; el suyo trae su foto', async () => {
    const v = await pagadaEnLinea(bea);
    expect(await reciboDeAlumna(db, ana, v.saleId)).toBeNull();
    expect(await reciboDeAlumna(db, bea, v.saleId)).toMatchObject({
      estado: 'vigente',
      snapshot: expect.objectContaining({ folio: expect.any(String) }),
      sustituidoPor: null,
      devoluciones: [],
    });
  });
});

describe('mandarRecibosPendientes (spec 3b, §8)', () => {
  it('lo manda una vez, a su correo, con su liga y su clave', async () => {
    const v = await pagadaEnLinea(ana);
    const enviar = vi.fn(async () => {});
    expect(await mandarRecibosPendientes(db, min(1), { armar, enviar })).toEqual({ mandados: 1, fallidos: 0 });
    expect(enviar).toHaveBeenCalledWith(
      expect.objectContaining({ to: `${ana}@prueba.mx`, text: expect.stringContaining(`/cuenta/pagos/${v.saleId}`), idempotencyKey: expect.stringMatching(/^recibo:/) }),
    );
    expect(await mandarRecibosPendientes(db, min(2), { armar, enviar })).toEqual({ mandados: 0, fallidos: 0 });
  });
  it('las ventas de caja no mandan correo', async () => {
    // Con su recibo: la venta de caja sí lo tiene, y aun así no sale por correo.
    await ventaDeCajaDePrueba(db, { studentId: ana, typeKey: '12', conRecibo: true, now: NOW });
    expect(await mandarRecibosPendientes(db, min(1), { armar, enviar: vi.fn() })).toEqual({ mandados: 0, fallidos: 0 });
  });
  it('si falla, se reintenta a los 30 min, a las 3 h y a las 12 h; después ya no (caso 31)', async () => {
    await pagadaEnLinea(ana);
    const enviar = vi.fn(async () => {
      throw new Error('caído');
    });
    const callar = vi.spyOn(console, 'error').mockImplementation(() => {});
    let t = min(1);
    expect(await mandarRecibosPendientes(db, t, { armar, enviar })).toEqual({ mandados: 0, fallidos: 1 });
    for (const espera of ESPERAS_CORREO_MIN) {
      t = new Date(t.getTime() + espera * 60_000);
      expect(await mandarRecibosPendientes(db, new Date(t.getTime() - 1), { armar, enviar })).toEqual({ mandados: 0, fallidos: 0 });
      expect(await mandarRecibosPendientes(db, t, { armar, enviar })).toEqual({ mandados: 0, fallidos: 1 });
    }
    expect(await mandarRecibosPendientes(db, new Date(t.getTime() + 86_400_000), { armar, enviar })).toEqual({ mandados: 0, fallidos: 0 });
    expect(enviar).toHaveBeenCalledTimes(4);
    callar.mockRestore();
  });
  it('«ya se mandó» del proveedor cuenta como mandado', async () => {
    await pagadaEnLinea(ana);
    const enviar = vi.fn(async () => {
      throw new AlreadySentError();
    });
    expect(await mandarRecibosPendientes(db, min(1), { armar, enviar })).toEqual({ mandados: 1, fallidos: 0 });
    expect(await mandarRecibosPendientes(db, min(2), { armar, enviar })).toEqual({ mandados: 0, fallidos: 0 });
  });
});
