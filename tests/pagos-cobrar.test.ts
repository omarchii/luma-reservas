import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { payment, sale, simulatedCharge, student } from '@/db/schema';
import { appBaseUrl } from '@/lib/email/assets';
import { CobroNoValeError, cancelarCobroDe, desmarcarVencido, nuevoPagoPendienteTx, pedirCobro, type MotivoCobroNoVale } from '@/lib/pagos/cobrar';
import { conductorDe } from '@/lib/pagos/conductores';
import { CobroEnProcesoError, PasarelaLentaError, type Conductor } from '@/lib/pagos/tipos';
import { makeStudent, makeStudio } from './helpers/booking';
import { createTestDb } from './helpers/db';
import { pagoEnLineaPagadoDePrueba, ventaAbiertaDePrueba } from './helpers/dinero';

const MIN = 60_000;
const HORA = 60 * MIN;
// La dirección de la compra la da quien llama (3b; el reloj, con direccionDeCompra de E5).
const VOLVER = 'https://alumna.prueba/compra/v-1';

let db: Db;
let ana: string;
beforeEach(async () => {
  // Inventada aquí: la llave del simulado nunca va en un archivo de configuración del repo.
  vi.stubEnv('PAYMENTS_PROVIDER', 'simulado');
  vi.stubEnv('PAGOS_SIMULADO_LLAVE', 'k'.repeat(32));
  db = await createTestDb();
  await makeStudio(db);
  ana = await makeStudent(db, 'Ana');
});
afterEach(() => vi.unstubAllEnvs());

const abrir = async (minutos = 30) => (await ventaAbiertaDePrueba(db, { studentId: ana, typeKey: '12', minutos })).saleId;
const nuevo = (saleId: string, now: Date, method: 'en_linea' | 'spei' = 'en_linea', proveedor: 'simulado' | 'conekta' = 'simulado') =>
  db.transaction((tx) => nuevoPagoPendienteTx(tx, { saleId, method, proveedor }, now));
const pagosDe = (saleId: string) => db.select().from(payment).where(eq(payment.saleId, saleId)).orderBy(payment.createdAt);
const pagoDe = async (id: string) => (await db.select().from(payment).where(eq(payment.id, id)))[0];
const ventaDe = async (id: string) => (await db.select().from(sale).where(eq(sale.id, id)))[0];
const simulado = () => conductorDe(db, 'simulado')!;
const porQue = (motivo: MotivoCobroNoVale) => (e: unknown) => e instanceof CobroNoValeError && e.motivo === motivo;

describe('nuevoPagoPendienteTx: un solo pago pendiente por venta (spec §3.3, §8.5, B2)', () => {
  it('nace pendiente, sin referencia, con su pasarela y por lo que falta de la venta', async () => {
    const saleId = await abrir();
    const now = new Date();
    const r = await nuevo(saleId, now);
    expect(r.anterior).toBeNull();
    const v = await ventaDe(saleId);
    expect(v.totalCents).toBeGreaterThan(0);
    expect(await pagosDe(saleId)).toEqual([
      expect.objectContaining({ id: r.paymentId, method: 'en_linea', status: 'pendiente', provider: 'simulado', providerRef: null, amountCents: v.totalCents, excess: false, registeredBy: null, paidAt: null }),
    ]);
    expect((await pagoDe(r.paymentId)).createdAt.getTime()).toBe(now.getTime());
  });

  it('al reintentar, el anterior pasa a vencido y sale con su referencia para cancelar su cobro fuera de la transacción', async () => {
    const saleId = await abrir();
    const t1 = new Date();
    const t2 = new Date(t1.getTime() + MIN);
    const a = await nuevo(saleId, t1);
    const creado = await pedirCobro(db, a.paymentId, t1, { volverA: VOLVER });
    const b = await nuevo(saleId, t2);
    expect(b.anterior).toEqual({ paymentId: a.paymentId, referencia: creado!.referencia });
    expect((await pagosDe(saleId)).map((p) => ({ id: p.id, status: p.status }))).toEqual([
      { id: a.paymentId, status: 'vencido' },
      { id: b.paymentId, status: 'pendiente' },
    ]);
    expect((await pagoDe(a.paymentId)).closedAt?.getTime()).toBe(t2.getTime());
    // Hallazgo de Fable (F1): con referencia, vence marcado en la misma transacción (lo desmarca quien llama, con la
    // cancelación confirmada: `desmarcarVencido`).
    expect(await pagoDe(a.paymentId)).toMatchObject({ status: 'vencido', gatewayState: 'sin_respuesta' });
    expect(await cancelarCobroDe(db, a.paymentId)).toBe(true);
    expect(await simulado().consultarCobro({ referencia: creado!.referencia })).toMatchObject({ estado: 'vencido' });
    // Uno que aún espera no se cancela.
    expect(await cancelarCobroDe(db, b.paymentId)).toBe(false);
  });

  it('si el anterior no alcanzó a tener referencia, sale vacía y no hay cobro que cancelar', async () => {
    const saleId = await abrir();
    const t1 = new Date();
    const a = await nuevo(saleId, t1);
    const b = await nuevo(saleId, new Date(t1.getTime() + MIN));
    expect(b.anterior).toEqual({ paymentId: a.paymentId, referencia: null });
    // Sin referencia nunca enseñó la pieza (`leer.ts` la arma solo con `provider_ref`): vence sin marca.
    expect(await pagoDe(a.paymentId)).toMatchObject({ status: 'vencido', gatewayState: null });
    expect(await cancelarCobroDe(db, a.paymentId)).toBe(false);
  });

  it('una venta que ya no espera pago, o que no existe, no recibe pagos', async () => {
    const saleId = await abrir(30);
    await expect(nuevo(saleId, new Date(Date.now() + 31 * MIN))).rejects.toSatisfy(porQue('no_espera'));
    await db.update(sale).set({ status: 'vencida', closedAt: new Date() }).where(eq(sale.id, saleId));
    await expect(nuevo(saleId, new Date())).rejects.toSatisfy(porQue('no_espera'));
    await expect(nuevo(randomUUID(), new Date())).rejects.toSatisfy(porQue('no_existe'));
    await expect(nuevo('no-es-un-id', new Date())).rejects.toSatisfy(porQue('no_existe'));
    expect(await pagosDe(saleId)).toEqual([]);
  });

  it('sin conductor para esa pasarela no se crea el pago', async () => {
    const saleId = await abrir();
    await expect(nuevo(saleId, new Date(), 'en_linea', 'conekta')).rejects.toSatisfy(porQue('sin_pasarela'));
    vi.stubEnv('PAYMENTS_PROVIDER', '');
    vi.stubEnv('PAGOS_SIMULADO_LLAVE', '');
    await expect(nuevo(saleId, new Date())).rejects.toSatisfy(porQue('sin_pasarela'));
    expect(await pagosDe(saleId)).toEqual([]);
  });

  // Spec §6: PAYMENTS_PROVIDER «solo decide con cuál se crean los cobros nuevos». Con la llave, el simulado sigue
  // consultando y reembolsando lo suyo (I10), pero no abre cobros nuevos si no es el proveedor para cobrar.
  it('con la llave del simulado pero sin ser el proveedor para cobrar, no se crea el pago', async () => {
    const saleId = await abrir();
    vi.stubEnv('PAYMENTS_PROVIDER', '');
    expect(conductorDe(db, 'simulado')).not.toBeNull();
    await expect(nuevo(saleId, new Date())).rejects.toSatisfy(porQue('sin_pasarela'));
    expect(await pagosDe(saleId)).toEqual([]);
  });

  it('el id de la venta en mayúsculas es la misma venta', async () => {
    const saleId = await abrir();
    const r = await nuevo(saleId.toUpperCase(), new Date());
    expect(await pagosDe(saleId)).toEqual([expect.objectContaining({ id: r.paymentId, status: 'pendiente' })]);
  });
});

describe('pedirCobro: primero guardar, luego llamar, luego anotar (spec §7)', () => {
  it('pide el cobro con el id del pago como clave y anota la referencia; repetirlo da el mismo cobro', async () => {
    const saleId = await abrir();
    const now = new Date();
    const { paymentId } = await nuevo(saleId, now);
    const ref = `sim-tarjeta-${paymentId}`;
    const c1 = await pedirCobro(db, paymentId, now, { volverA: VOLVER });
    expect(c1).toEqual({ referencia: ref, pantalla: { tipo: 'redirigir', url: `${appBaseUrl()}/dev/pasarela/${ref}?volver=${encodeURIComponent(VOLVER)}` } });
    expect((await pagoDe(paymentId)).providerRef).toBe(ref);
    expect(await pedirCobro(db, paymentId, now, { volverA: VOLVER })).toEqual(c1);
    expect(await db.select().from(simulatedCharge).where(eq(simulatedCharge.paymentId, paymentId))).toHaveLength(1);
  });

  it('le manda a la pasarela lo que dice la venta (monto, alumna con su celular, descripción, vencimiento y forma) y a dónde volver', async () => {
    // Guardado como lo guarda la app («+52 …» con espacios, `src/lib/alumna/profile.ts`); a la pasarela va en E.164.
    await db.update(student).set({ phone: '+52 55 5555 5555' }).where(eq(student.id, ana));
    const saleId = await abrir();
    const now = new Date();
    const { paymentId } = await nuevo(saleId, now, 'spei');
    const sim = simulado();
    const crear = vi.spyOn(sim, 'crearCobro');
    const v = await ventaDe(saleId);
    const c = await pedirCobro(db, paymentId, now, { volverA: VOLVER, conductor: sim });
    expect(crear).toHaveBeenCalledWith({
      pagoId: paymentId,
      montoCents: v.totalCents,
      alumna: { id: ana, nombre: 'Ana', correo: `${ana}@prueba.mx`, telefono: '+525555555555' },
      descripcion: '12 clases',
      vence: v.expiresAt,
      forma: 'spei',
      volverA: VOLVER,
    });
    expect(c?.referencia).toBe(`sim-spei-${paymentId}`);
  });

  it('sin celular, o con uno que no se puede leer: telefono null (Conekta no llama sin él; el simulado no lo lee)', async () => {
    const saleId = await abrir();
    const t1 = new Date();
    const sim = simulado();
    const crear = vi.spyOn(sim, 'crearCobro');
    await pedirCobro(db, (await nuevo(saleId, t1)).paymentId, t1, { volverA: VOLVER, conductor: sim });
    await db.update(student).set({ phone: '12' }).where(eq(student.id, ana));
    const t2 = new Date(t1.getTime() + MIN);
    await pedirCobro(db, (await nuevo(saleId, t2)).paymentId, t2, { volverA: VOLVER, conductor: sim });
    expect(crear.mock.calls.map(([p]) => p.alumna)).toEqual([
      { id: ana, nombre: 'Ana', correo: `${ana}@prueba.mx`, telefono: null },
      { id: ana, nombre: 'Ana', correo: `${ana}@prueba.mx`, telefono: null },
    ]);
  });

  it('un pago que ya no está pendiente, o de una venta que ya no espera, no se pide (M5)', async () => {
    const saleId = await abrir(30);
    const t1 = new Date();
    const a = await nuevo(saleId, t1);
    const b = await nuevo(saleId, new Date(t1.getTime() + MIN));
    expect(await pedirCobro(db, a.paymentId, t1, { volverA: VOLVER })).toBeNull();
    expect(await pedirCobro(db, b.paymentId, new Date(Date.now() + 31 * MIN), { volverA: VOLVER })).toBeNull();
    expect(await db.select().from(simulatedCharge)).toEqual([]);
    await expect(pedirCobro(db, randomUUID(), t1, { volverA: VOLVER })).rejects.toSatisfy(porQue('no_existe'));
  });

  it('si la pasarela falla o no responde a tiempo, el pago se queda pendiente y sin referencia (lo reintenta el reloj)', async () => {
    const saleId = await abrir();
    const now = new Date();
    const { paymentId } = await nuevo(saleId, now);
    const sim = simulado();
    const lenta: Conductor = { ...sim, crearCobro: () => new Promise(() => {}) };
    await expect(pedirCobro(db, paymentId, now, { volverA: VOLVER, conductor: lenta, topeMs: 20 })).rejects.toBeInstanceOf(PasarelaLentaError);
    const caida: Conductor = {
      ...sim,
      crearCobro: async () => {
        throw new Error('la pasarela respondió 503');
      },
    };
    await expect(pedirCobro(db, paymentId, now, { volverA: VOLVER, conductor: caida })).rejects.toThrow('503');
    expect(await pagoDe(paymentId)).toMatchObject({ status: 'pendiente', providerRef: null });
  });

  it('si el pago venció mientras se pedía (otro intento), anota la referencia y cancela ese cobro', async () => {
    const saleId = await abrir();
    const t1 = new Date();
    const a = await nuevo(saleId, t1);
    const sim = simulado();
    let marcaAlCancelar: string | null | undefined;
    const conOtroIntento: Conductor = {
      ...sim,
      crearCobro: async (p) => {
        const r = await sim.crearCobro(p);
        await nuevo(saleId, new Date(t1.getTime() + MIN));
        return r;
      },
      // Hallazgo de Fable (F1): al anotar la referencia de un pago ya vencido, queda marcado hasta que se confirme la cancelación.
      cancelarCobro: async (ref) => {
        marcaAlCancelar = (await pagoDe(a.paymentId)).gatewayState;
        return sim.cancelarCobro(ref);
      },
    };
    expect(await pedirCobro(db, a.paymentId, t1, { volverA: VOLVER, conductor: conOtroIntento })).toBeNull();
    expect(marcaAlCancelar).toBe('sin_respuesta');
    // Confirmada la cancelación, vuelve a lo que tenía antes de anotar (nada).
    expect(await pagoDe(a.paymentId)).toMatchObject({ status: 'vencido', providerRef: `sim-tarjeta-${a.paymentId}`, gatewayState: null });
    expect(await sim.consultarCobro({ pagoId: a.paymentId })).toMatchObject({ estado: 'vencido' });
  });

  it.each(['pendiente', 'en_proceso'] as const)('pasada la ventana de la clave, primero busca el cobro por el id del pago: si ya existe (%s), no lo pide otra vez (spec §6, I10)', async (status) => {
    const saleId = await abrir(48 * 60);
    const t0 = new Date();
    const { paymentId } = await nuevo(saleId, t0);
    // La pasarela ya lo tiene: el servidor se cayó antes de anotar la referencia.
    const ref = `sim-tarjeta-${paymentId}`;
    const { amountCents } = await pagoDe(paymentId);
    await db.insert(simulatedCharge).values({ ref, kind: 'cobro', paymentId, refundId: null, amountCents, status, createdAt: t0, updatedAt: t0 });
    const sim = simulado();
    const crear = vi.spyOn(sim, 'crearCobro');
    expect(await pedirCobro(db, paymentId, new Date(t0.getTime() + 25 * HORA), { volverA: VOLVER, conductor: sim })).toBeNull();
    expect(crear).not.toHaveBeenCalled();
    expect((await pagoDe(paymentId)).providerRef).toBe(ref);
  });

  it('pasada la ventana y sin cobro en la pasarela, lo pide', async () => {
    const saleId = await abrir(48 * 60);
    const t0 = new Date();
    const { paymentId } = await nuevo(saleId, t0);
    const c = await pedirCobro(db, paymentId, new Date(t0.getTime() + 25 * HORA), { volverA: VOLVER });
    expect(c?.referencia).toBe(`sim-tarjeta-${paymentId}`);
    expect((await pagoDe(paymentId)).providerRef).toBe(c?.referencia);
  });

  // Dos pedirCobro a la vez pasada la ventana: los dos ven «no existe» y cada uno pide el suyo. El que anota segundo
  // encuentra la referencia del otro: su cobro es de más y nadie lo va a ver, así que se cancela y se relanza el error.
  describe('pasada la ventana, si otro ya anotó otra referencia', () => {
    const OTRA = 'sim-tarjeta-del-otro-intento';
    const conOtroQueAnota = (sim: Conductor): Conductor => ({
      ...sim,
      crearCobro: async (p) => {
        const r = await sim.crearCobro(p);
        await db.update(payment).set({ providerRef: OTRA }).where(eq(payment.id, p.pagoId));
        return r;
      },
    });

    it('cancela el cobro de más en la pasarela y relanza el error', async () => {
      const saleId = await abrir(48 * 60);
      const t0 = new Date();
      const { paymentId } = await nuevo(saleId, t0);
      const sim = simulado();
      const cancelar = vi.spyOn(sim, 'cancelarCobro');
      const t1 = new Date(t0.getTime() + 25 * HORA);
      await expect(pedirCobro(db, paymentId, t1, { volverA: VOLVER, conductor: conOtroQueAnota(sim) })).rejects.toThrow(`ya tiene la referencia ${OTRA}`);
      expect(cancelar).toHaveBeenCalledWith(`sim-tarjeta-${paymentId}`);
      expect(await sim.consultarCobro({ referencia: `sim-tarjeta-${paymentId}` })).toMatchObject({ estado: 'vencido' });
      expect(await pagoDe(paymentId)).toMatchObject({ status: 'pendiente', providerRef: OTRA });
    });

    it('si la pasarela tampoco deja cancelar, el error que sale es el de la referencia', async () => {
      const saleId = await abrir(48 * 60);
      const t0 = new Date();
      const { paymentId } = await nuevo(saleId, t0);
      const sim = simulado();
      const conductor: Conductor = {
        ...conOtroQueAnota(sim),
        cancelarCobro: async () => {
          throw new Error('la pasarela respondió 503');
        },
      };
      const t1 = new Date(t0.getTime() + 25 * HORA);
      await expect(pedirCobro(db, paymentId, t1, { volverA: VOLVER, conductor })).rejects.toThrow(`ya tiene la referencia ${OTRA}`);
    });

    it('después de esa carrera, otro pedirCobro busca por la referencia anotada: da null sin lanzar y no cierra el pago', async () => {
      const saleId = await abrir(48 * 60);
      const t0 = new Date();
      const { paymentId } = await nuevo(saleId, t0);
      const { amountCents } = await pagoDe(paymentId);
      const sim = simulado();
      const otro = conOtroQueAnota(sim);
      // El otro intento también dejó su cobro en la pasarela, más viejo que el de más (el que el simulado da por el id del pago).
      const conCobroDelOtro: Conductor = {
        ...otro,
        crearCobro: async (p) => {
          const antes = new Date(Date.now() - MIN);
          await db.insert(simulatedCharge).values({ ref: OTRA, kind: 'cobro', paymentId: p.pagoId, refundId: null, amountCents, status: 'pendiente', createdAt: antes, updatedAt: antes });
          return otro.crearCobro(p);
        },
      };
      const t1 = new Date(t0.getTime() + 25 * HORA);
      await expect(pedirCobro(db, paymentId, t1, { volverA: VOLVER, conductor: conCobroDelOtro })).rejects.toThrow(`ya tiene la referencia ${OTRA}`);
      expect(await sim.consultarCobro({ pagoId: paymentId })).toMatchObject({ estado: 'vencido', referencia: `sim-tarjeta-${paymentId}` });
      expect(await pedirCobro(db, paymentId, new Date(t1.getTime() + MIN), { volverA: VOLVER, conductor: sim })).toBeNull();
      expect(await pagoDe(paymentId)).toMatchObject({ status: 'pendiente', providerRef: OTRA });
    });
  });

  // Revisión del dinero, hallazgo 12: con la misma clave no se puede pedir otro cobro, y un pendiente con un cobro
  // muerto ya no lo ve «Pagos sin referencia» ni se puede pagar.
  it.each([
    ['fallido', { motivo: 'fondos' }, { status: 'fallido', failureCode: 'fondos' }],
    ['vencido', {}, { status: 'vencido', failureCode: null }],
  ] as const)('pasada la ventana, un cobro muerto (%s): anota su referencia, cierra el pago como su aviso y no pide ni cancela', async (status, extra, cierre) => {
    const saleId = await abrir(48 * 60);
    const t0 = new Date();
    const { paymentId } = await nuevo(saleId, t0);
    const ref = `sim-tarjeta-${paymentId}`;
    const { amountCents } = await pagoDe(paymentId);
    await db.insert(simulatedCharge).values({ ref, kind: 'cobro', paymentId, refundId: null, amountCents, status, extra, createdAt: t0, updatedAt: t0 });
    const sim = simulado();
    const crear = vi.spyOn(sim, 'crearCobro');
    const cancelar = vi.spyOn(sim, 'cancelarCobro');
    const t1 = new Date(t0.getTime() + 25 * HORA);
    expect(await pedirCobro(db, paymentId, t1, { volverA: VOLVER, conductor: sim })).toBeNull();
    expect(crear).not.toHaveBeenCalled();
    expect(cancelar).not.toHaveBeenCalled();
    expect(await pagoDe(paymentId)).toMatchObject({ ...cierre, providerRef: ref, closedAt: t1 });
    // La venta sigue esperando, sin un pendiente que estorbe: el siguiente intento no vence a nadie.
    expect((await ventaDe(saleId)).status).toBe('abierta');
    expect((await nuevo(saleId, new Date(t1.getTime() + MIN))).anterior).toBeNull();
  });
});

// Revisión del dinero, segunda parte, hallazgo 9: lo que el «Quién» de esta tarea pide revisar, con su prueba.
describe('un pago pagado nunca se cancela (spec §4)', () => {
  it('cancelarCobroDe sobre un pago pagado da false, sin llamar a la pasarela: su cobro sigue como estaba', async () => {
    const saleId = await abrir();
    const now = new Date();
    const { paymentId } = await nuevo(saleId, now);
    const c = await pedirCobro(db, paymentId, now, { volverA: VOLVER });
    await pagoEnLineaPagadoDePrueba(db, { paymentId, referencia: c!.referencia, now });
    const sim = simulado();
    const cancelar = vi.spyOn(sim, 'cancelarCobro');
    expect(await cancelarCobroDe(db, paymentId, { conductor: sim })).toBe(false);
    expect(cancelar).not.toHaveBeenCalled();
    expect(await sim.consultarCobro({ referencia: c!.referencia })).toMatchObject({ estado: 'pendiente' });
  });

  it('si el aviso del pago llega antes de anotar la referencia, pedirCobro da null y no cancela', async () => {
    const saleId = await abrir();
    const now = new Date();
    const { paymentId } = await nuevo(saleId, now);
    const sim = simulado();
    const avisoPrimero: Conductor = {
      ...sim,
      crearCobro: async (p) => {
        const r = await sim.crearCobro(p);
        await pagoEnLineaPagadoDePrueba(db, { paymentId: p.pagoId, referencia: r.referencia, now });
        return r;
      },
    };
    const cancelar = vi.spyOn(avisoPrimero, 'cancelarCobro');
    expect(await pedirCobro(db, paymentId, now, { volverA: VOLVER, conductor: avisoPrimero })).toBeNull();
    expect(cancelar).not.toHaveBeenCalled();
    expect(await pagoDe(paymentId)).toMatchObject({ status: 'pagado', providerRef: `sim-tarjeta-${paymentId}` });
    expect(await sim.consultarCobro({ pagoId: paymentId })).toMatchObject({ estado: 'pendiente' });
  });
});

// Pregunta 7 del plan del 3b (investigación, parte 4): un cobro que la pasarela no confirmó cancelado nunca cuenta como cancelado.
describe('cancelarCobroDe: lo que la pasarela no confirma se sigue', () => {
  async function vencidoConCobro() {
    const saleId = await abrir();
    const t1 = new Date();
    const a = await nuevo(saleId, t1);
    await pedirCobro(db, a.paymentId, t1, { volverA: VOLVER });
    await nuevo(saleId, new Date(t1.getTime() + MIN)); // vence a
    return a.paymentId;
  }

  it('con un cargo en curso (CobroEnProcesoError): false, y el pago vencido queda en_proceso', async () => {
    const id = await vencidoConCobro();
    const sim = simulado();
    vi.spyOn(sim, 'cancelarCobro').mockRejectedValueOnce(new CobroEnProcesoError('ref'));
    expect(await cancelarCobroDe(db, id, { conductor: sim })).toBe(false);
    expect(await pagoDe(id)).toMatchObject({ status: 'vencido', gatewayState: 'en_proceso' });
  });

  it('sin respuesta o con un error: false, y el pago vencido queda sin_respuesta', async () => {
    const id = await vencidoConCobro();
    const sim = simulado();
    vi.spyOn(sim, 'cancelarCobro').mockRejectedValueOnce(new PasarelaLentaError(10_000));
    expect(await cancelarCobroDe(db, id, { conductor: sim })).toBe(false);
    expect(await pagoDe(id)).toMatchObject({ status: 'vencido', gatewayState: 'sin_respuesta' });
  });

  // Revisión de K2, decisión 13: un `false` sin excepción tampoco es una cancelación confirmada (el simulado lo da con el
  // cobro ya pagado).
  it('la pasarela contesta false sin lanzar: false, y el pago vencido queda sin_respuesta', async () => {
    const id = await vencidoConCobro();
    const sim = simulado();
    vi.spyOn(sim, 'cancelarCobro').mockResolvedValueOnce(false);
    expect(await cancelarCobroDe(db, id, { conductor: sim })).toBe(false);
    expect(await pagoDe(id)).toMatchObject({ status: 'vencido', gatewayState: 'sin_respuesta' });
  });

  it('el simulado con el cobro ya pagado da false: queda sin_respuesta para que seguimiento lo consulte', async () => {
    const id = await vencidoConCobro();
    const sim = simulado();
    await db.update(simulatedCharge).set({ status: 'pagado' }).where(eq(simulatedCharge.paymentId, id));
    expect(await cancelarCobroDe(db, id, { conductor: sim })).toBe(false);
    expect(await pagoDe(id)).toMatchObject({ status: 'vencido', gatewayState: 'sin_respuesta' });
  });

  // Segunda vuelta de la revisión de K2: el reloj (`vencer`) y el aviso la llaman sin conductor; sin él tampoco se canceló.
  it('sin conductor para su pasarela: false, y el pago vencido queda sin_respuesta', async () => {
    const id = await vencidoConCobro();
    vi.stubEnv('PAYMENTS_PROVIDER', '');
    vi.stubEnv('PAGOS_SIMULADO_LLAVE', '');
    expect(conductorDe(db, 'simulado')).toBeNull();
    expect(await cancelarCobroDe(db, id)).toBe(false);
    expect(await pagoDe(id)).toMatchObject({ status: 'vencido', gatewayState: 'sin_respuesta' });
  });

  it('sin conductor y sin referencia: false, sin anotar (nadie pudo pagar ese cobro)', async () => {
    const saleId = await abrir();
    const t1 = new Date();
    const a = await nuevo(saleId, t1);
    await nuevo(saleId, new Date(t1.getTime() + MIN));
    vi.stubEnv('PAYMENTS_PROVIDER', '');
    vi.stubEnv('PAGOS_SIMULADO_LLAVE', '');
    expect(await cancelarCobroDe(db, a.paymentId)).toBe(false);
    expect(await pagoDe(a.paymentId)).toMatchObject({ status: 'vencido', gatewayState: null });
  });

  // Hallazgo de Fable (F1): `vencidoConCobro` lo vence con referencia y queda marcado `sin_respuesta`; `cancelarCobroDe`
  // confirmada no toca nada (antes: «no anota nada», con el pago sin marca). La marca la quita quien lo venció.
  it('confirmada: true, y no anota nada (la marca de quien lo venció se queda hasta `desmarcarVencido`)', async () => {
    const id = await vencidoConCobro();
    expect(await pagoDe(id)).toMatchObject({ status: 'vencido', gatewayState: 'sin_respuesta' });
    expect(await cancelarCobroDe(db, id, { conductor: simulado() })).toBe(true);
    expect(await pagoDe(id)).toMatchObject({ status: 'vencido', gatewayState: 'sin_respuesta' });
  });
});

describe('desmarcarVencido: con la cancelación confirmada, la marca del vencido se va (hallazgo de Fable, F1)', () => {
  async function marcado() {
    const saleId = await abrir();
    const t1 = new Date();
    const a = await nuevo(saleId, t1);
    await pedirCobro(db, a.paymentId, t1, { volverA: VOLVER });
    await nuevo(saleId, new Date(t1.getTime() + MIN)); // vence a, marcado
    return a.paymentId;
  }

  it.each([null, 'no_pagado', 'rechazado'] as const)('vuelve a lo que tenía antes de vencer (%s)', async (antes) => {
    const id = await marcado();
    await desmarcarVencido(db, id, antes);
    expect(await pagoDe(id)).toMatchObject({ status: 'vencido', gatewayState: antes });
  });

  it.each(['en_proceso', 'sin_respuesta'] as const)('si ya estaba marcado antes de vencer (%s), la marca se queda para seguimiento', async (antes) => {
    const id = await marcado();
    await desmarcarVencido(db, id, antes);
    expect(await pagoDe(id)).toMatchObject({ status: 'vencido', gatewayState: 'sin_respuesta' });
  });

  it('uno que ya no está marcado (lo resolvió una consulta) no se toca', async () => {
    const id = await marcado();
    await db.update(payment).set({ gatewayState: 'rechazado' }).where(eq(payment.id, id));
    await desmarcarVencido(db, id, null);
    expect(await pagoDe(id)).toMatchObject({ status: 'vencido', gatewayState: 'rechazado' });
  });
});
