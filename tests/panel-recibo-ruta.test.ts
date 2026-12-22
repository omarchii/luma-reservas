import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { PDFParse } from 'pdf-parse';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { payment, receipt, sale, saleLine } from '@/db/schema';
import type { ReciboSnapshot } from '@/lib/dinero/recibo-esquema';
import type { PermissionKey } from '@/lib/permissions/catalog';
import type { PanelSession } from '@/lib/view-as';

/*
 * El recibo de una venta para el equipo (T8: «Ver la venta» en «Por revisar»): el mismo PDF que baja la alumna, en la
 * pestaña. Con la base de prueba y los recibos de verdad; de la sesión solo se arma quién entró y a quién ve.
 */

const state = vi.hoisted(() => ({ db: null as unknown, sesion: null as unknown }));
vi.mock('server-only', () => ({}));
vi.mock('@/db', () => ({
  get db() {
    return state.db;
  },
}));
vi.mock('@/lib/session', () => ({ getPanelSession: async () => state.sesion, requirePanelSession: async () => state.sesion }));

import { GET as deAlumna } from '@/app/api/alumna/recibos/[venta]/route';
import { GET } from '@/app/api/panel/recibos/[venta]/route';
import { reciboDeVenta } from '@/lib/compra/recibos';
import { cancelarReciboTx, emitirReciboPagoTx } from '@/lib/dinero/recibo';
import { at, makeStudent, makeStudio } from './helpers/booking';
import { createTestDb } from './helpers/db';
import { ventaDeCajaDePrueba } from './helpers/dinero';

const alumna = vi.hoisted(() => ({ id: null as string | null }));
vi.mock('@/lib/alumna/session', () => ({ getAlumna: async () => (alumna.id ? { id: alumna.id } : null) }));

const NOW = at('2026-11-23', '10:00');
let db: Db;
let ana: string;

const persona = (...permisos: PermissionKey[]) => ({ id: 'p1', name: 'Ximena', email: 'x@x.mx', role: 'duena', puestoNombre: 'Gerencia', permissions: new Set(permisos) });
const entra = (real: ReturnType<typeof persona>, viewed: ReturnType<typeof persona> | null = null) => {
  state.sesion = { real, viewed, viewAsEnded: false } as unknown as PanelSession;
};
const llamar = (venta: string) => GET(new Request(`http://x/api/panel/recibos/${venta}`), { params: Promise.resolve({ venta }) });
const deCaja = (extra: Partial<Parameters<typeof ventaDeCajaDePrueba>[1]> = {}) => ventaDeCajaDePrueba(db, { studentId: ana, typeKey: '12', conRecibo: true, now: NOW, ...extra });

async function textoDe(r: Response): Promise<string> {
  const p = new PDFParse({ data: new Uint8Array(await r.arrayBuffer()) });
  try {
    return (await p.getText()).text.replace(/\s/g, '').toLowerCase();
  } finally {
    await p.destroy();
  }
}

/** Sin recibo que enseñar: el código, sin cuerpo y sin guardarse. */
async function sinPdf(r: Response, status: number) {
  expect(r.status).toBe(status);
  expect(r.headers.get('cache-control')).toBe('no-store');
  expect(await r.text()).toBe('');
}

beforeEach(async () => {
  db = await createTestDb();
  state.db = db;
  await makeStudio(db);
  ana = await makeStudent(db, 'Ana');
  alumna.id = null;
  entra(persona('caja.ingresos'));
});

describe('GET /api/panel/recibos/[venta]: quién entra', () => {
  it('sin sesión del panel (o con la cuenta dada de baja: `getPanelSession` da null): 401', async () => {
    const v = await deCaja();
    state.sesion = null;
    await sinPdf(await llamar(v.saleId), 401);
  });

  it('sin `caja.ingresos`: 403, igual si la venta existe, si no existe o si el id no sirve', async () => {
    const v = await deCaja();
    entra(persona('caja.reembolsar', 'alumnas.ver'));
    await sinPdf(await llamar(v.saleId), 403);
    await sinPdf(await llamar(randomUUID()), 403);
    await sinPdf(await llamar('nada'), 403);
  });

  it('«Ver como»: manda lo que puede la persona vista, no la que entró', async () => {
    const v = await deCaja();
    entra(persona('caja.ingresos'), persona('alumnas.ver'));
    await sinPdf(await llamar(v.saleId), 403);
    entra(persona('alumnas.ver'), persona('caja.ingresos'));
    expect((await llamar(v.saleId)).status).toBe(200);
  });
});

describe('GET /api/panel/recibos/[venta]: qué recibo', () => {
  it('un id que no es uuid, o una venta que no existe: 404', async () => {
    await sinPdf(await llamar('nada'), 404);
    await sinPdf(await llamar(randomUUID()), 404);
  });

  it('una venta sin recibo (una cortesía): 404', async () => {
    const v = await deCaja({ cortesia: true });
    await sinPdf(await llamar(v.saleId), 404);
  });

  it('con el recibo cancelado: 404', async () => {
    const v = await deCaja();
    await db.transaction((tx) => cancelarReciboTx(tx, v.recibo!.receiptId));
    await sinPdf(await llamar(v.saleId), 404);
  });

  it('con el recibo sustituido por el de otra venta: 404 la vieja; la nueva, su PDF', async () => {
    const vieja = await deCaja();
    const nueva = await deCaja();
    await db.update(receipt).set({ status: 'sustituido', replacedBy: nueva.recibo!.receiptId }).where(eq(receipt.id, vieja.recibo!.receiptId));
    await sinPdf(await llamar(vieja.saleId), 404);
    const r = await llamar(nueva.saleId);
    expect(r.status).toBe(200);
    expect(await textoDe(r)).toContain(nueva.recibo!.folio.toLowerCase());
    expect(await reciboDeVenta(db, nueva.saleId)).toMatchObject({ reemplazaA: vieja.recibo!.folio });
  });

  it('dos recibos de la misma venta (corregir formas): el vigente, aunque se hayan emitido a la misma hora', async () => {
    const v = await deCaja();
    // Como lo dejará corregir formas (spec §10): uno nuevo de la misma venta y el viejo sustituido por él.
    const [viejo] = await db.select().from(receipt).where(eq(receipt.id, v.recibo!.receiptId));
    const snapshot = { ...(viejo.snapshot as ReciboSnapshot), folio: 'L-0900' };
    await db.transaction(async (tx) => {
      const [r] = await tx.insert(receipt).values({ kind: 'pago', prefix: 'L-', number: 900, saleId: v.saleId, issuedAt: NOW, snapshot, status: 'vigente' }).returning({ id: receipt.id });
      await tx.update(receipt).set({ status: 'sustituido', replacedBy: r.id }).where(eq(receipt.id, viejo.id));
    });
    const r = await llamar(v.saleId);
    expect(r.status).toBe(200);
    expect(r.headers.get('content-disposition')).toBe(`inline; filename="recibo-L-0900.pdf"`);
    expect(await textoDe(r)).toContain('l-0900');
  });

  it('una de caja: 200, el PDF en la pestaña, sin guardarse y con el folio en el nombre', async () => {
    const v = await deCaja();
    const r = await llamar(v.saleId);
    expect(r.status).toBe(200);
    expect(r.headers.get('content-type')).toBe('application/pdf');
    expect(r.headers.get('cache-control')).toBe('no-store');
    expect(r.headers.get('content-disposition')).toBe(`inline; filename="recibo-${v.recibo!.folio}.pdf"`);
    const t = await textoDe(r);
    expect(t).toContain(v.recibo!.folio.toLowerCase());
    expect(t).toContain('paquetede12clases');
    expect(t).toContain('10:00am');
  });

  it('dice lo mismo que el que baja la alumna', async () => {
    const v = await deCaja();
    alumna.id = ana;
    const suyo = await deAlumna(new Request('http://x'), { params: Promise.resolve({ venta: v.saleId }) });
    expect(suyo.headers.get('content-disposition')).toMatch(/^attachment; /);
    expect(await textoDe(await llamar(v.saleId))).toBe(await textoDe(suyo));
    // Y la de la alumna sigue pidiendo que sea suya.
    alumna.id = await makeStudent(db, 'Bea');
    expect((await deAlumna(new Request('http://x'), { params: Promise.resolve({ venta: v.saleId }) })).status).toBe(404);
  });

  it('una venta sin alumna (solo el nombre de quien compró): también', async () => {
    // La venta no se edita (la base no deja): se copia una de caja, sin alumna.
    const de = await deCaja();
    const saleId = randomUUID();
    const recibo = await db.transaction(async (tx) => {
      const [v] = await tx.select().from(sale).where(eq(sale.id, de.saleId));
      const [l] = await tx.select().from(saleLine).where(eq(saleLine.saleId, de.saleId));
      const [p] = await tx.select().from(payment).where(eq(payment.saleId, de.saleId));
      await tx.insert(sale).values({ ...v, id: saleId, studentId: null, buyerName: 'Visitante Uno' });
      await tx.insert(saleLine).values({ ...l, id: randomUUID(), saleId, packageId: null });
      await tx.insert(payment).values({ ...p, id: randomUUID(), saleId });
      return emitirReciboPagoTx(tx, saleId, NOW);
    });
    const r = await llamar(saleId);
    expect(r.status).toBe(200);
    const t = await textoDe(r);
    expect(t).toContain(recibo!.folio.toLowerCase());
    expect(t).toContain('visitanteuno');
  });

  it('si el recibo no se puede leer: 500, también sin guardarse', async () => {
    const v = await deCaja({ conRecibo: false });
    await db.insert(receipt).values({ kind: 'pago', prefix: 'L-', number: 900, saleId: v.saleId, issuedAt: NOW, snapshot: { v: 9 }, status: 'vigente' });
    const queja = vi.spyOn(console, 'error').mockImplementation(() => {});
    await sinPdf(await llamar(v.saleId), 500);
    expect(queja).toHaveBeenCalled();
    queja.mockRestore();
  });
});
