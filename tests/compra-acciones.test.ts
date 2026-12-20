import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { sale } from '@/db/schema';
import { SESSION_CLOSED } from '@/lib/messages';
import { makeStudent, makeStudio } from './helpers/booking';
import { compraDePrueba, tipoDe } from './helpers/compra';
import { createTestDb } from './helpers/db';

const state = vi.hoisted(() => ({ alumna: null as null | { id: string; profileComplete: boolean } }));
vi.mock('server-only', () => ({}));
vi.mock('@/lib/alumna/session', () => ({ getAlumna: async () => state.alumna }));
vi.mock('@/lib/compra/encender', () => ({ cobrarEnLineaActivo: async () => true }));

const g = globalThis as unknown as { __lumaDb?: Db };
const acciones = await import('@/app/alumna/_acciones/compra');

let db: Db;
let ana: string;
let bea: string;
beforeEach(async () => {
  vi.stubEnv('PAYMENTS_PROVIDER', 'simulado');
  vi.stubEnv('PAGOS_SIMULADO_LLAVE', 'k'.repeat(32));
  db = await createTestDb();
  g.__lumaDb = db;
  await makeStudio(db);
  ana = await makeStudent(db, 'Ana');
  bea = await makeStudent(db, 'Bea');
  state.alumna = { id: ana, profileComplete: true };
});
afterEach(() => vi.unstubAllEnvs());

async function pedido(key: string) {
  const t = await tipoDe(db, key);
  return { ventaId: randomUUID(), typeId: t.id, vio: { priceCents: t.priceCents, classes: t.classes, validityDays: t.validityDays } };
}

describe('acciones de la compra: siempre por la alumna de la sesión, sin texto (spec 3b §11)', () => {
  it('sin sesión: el mensaje de siempre', async () => {
    state.alumna = null;
    expect(await acciones.empezarCompraAccion(await pedido('12'))).toEqual({ ok: false, message: SESSION_CLOSED });
    expect(await acciones.revisarCompraAccion(randomUUID(), false)).toEqual({ ok: false, message: SESSION_CLOSED });
  });

  it('empezar: la compra es de ella aunque el navegador mande otra alumna u otro total (caso 39)', async () => {
    const p = await pedido('12');
    expect(await acciones.empezarCompraAccion({ ...p, studentId: bea, totalCents: 100 })).toEqual({ ok: true, data: { ok: true, saleId: p.ventaId, abierta: true } });
    expect((await db.select().from(sale).where(eq(sale.id, p.ventaId)))[0]).toMatchObject({ studentId: ana, totalCents: 210000 });
  });

  it('empezar con un pedido mal armado: la clave algo_cambio, sin texto', async () => {
    for (const raw of [null, 'x', {}, { ventaId: 'no-es-uuid' }]) {
      expect(await acciones.empezarCompraAccion(raw)).toEqual({ ok: true, data: { ok: false, motivo: 'algo_cambio' } });
    }
  });

  it('revisar: la suya a la vista; la de otra o un id raro, null (la pantalla da 404; caso 40)', async () => {
    const p = await pedido('12');
    await acciones.empezarCompraAccion(p);
    const suya = await acciones.revisarCompraAccion(p.ventaId, false);
    // Sin la pieza: la revisión de cada pocos segundos no la vuelve a pedir (revisión, hallazgo 10).
    expect(suya).toMatchObject({ ok: true, data: { saleId: p.ventaId, totalCents: 210000, pantalla: null } });
    const deBea = await compraDePrueba(db, { studentId: bea, typeKey: '12', now: new Date(), pendiente: { referencia: 'ch_bea' } });
    expect(await acciones.revisarCompraAccion(deBea.saleId, false)).toEqual({ ok: true, data: null });
    expect(await acciones.revisarCompraAccion({ id: p.ventaId }, 'sí')).toEqual({ ok: true, data: null });
  });

  it('reintentar la de otra: null', async () => {
    const deBea = await compraDePrueba(db, { studentId: bea, typeKey: '12', now: new Date(), pendiente: {} });
    expect(await acciones.reintentarCobroAccion(deBea.saleId)).toEqual({ ok: true, data: null });
  });

  it('opciones: lo que vende Paquetes sin la muestra; una clase rara se lee sin clase', async () => {
    const r = await acciones.opcionesDeCompraAccion({ classId: 'no-es-uuid' });
    expect(r.ok && r.data.map((o) => [o.name, o.sirveParaClase])).toEqual([
      ['12 clases', null],
      ['3 clases', null],
      ['Ilimitado', null],
    ]);
    expect((await acciones.opcionesDeCompraAccion(undefined)).ok).toBe(true);
  });
});
