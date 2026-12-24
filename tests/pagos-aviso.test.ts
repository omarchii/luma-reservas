import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { auditLog, gatewayEvent, moneyReview, payment, refund, sale, setting, studentPackage } from '@/db/schema';
import { dineroDeVenta } from '@/lib/dinero/disponible';
import { DEFAULT_REGLAS_DINERO, REGLAS_DINERO_KEY } from '@/lib/dinero/reglas';
import { porRevisar } from '@/lib/dinero/revisar';
import { CONCURRENT_CHANGE, UserFacingError } from '@/lib/errors';
import type * as Aplicar from '@/lib/pagos/aplicar';
import { NOTAS_AVISO } from '@/lib/pagos/aplicar';
import type * as Conductores from '@/lib/pagos/conductores';
import { conductorDe } from '@/lib/pagos/conductores';
import { ESPERAS_ERROR_MIN, aplicarConsulta, esPasajera, reaplicarAviso, recibirAviso, siguienteIntento, sinDatosDeClienta } from '@/lib/pagos/aviso';
import { conductorConekta, type ConfigConekta } from '@/lib/pagos/conekta';
import { PasarelaLentaError, type AvisoNormalizado, type EstadoCobro } from '@/lib/pagos/tipos';
import { at, makeStudent, makeStudio } from './helpers/booking';
import { avisoDe, cobroEs } from './helpers/avisos';
import { firmarComoConekta, llavesAvisoDePrueba } from './helpers/conekta-falso';
import { createTestDb } from './helpers/db';
import { avisoGuardadoDePrueba, pagoEnLineaPagadoDePrueba, pagoPendienteDePrueba, rehacerDePrueba, ventaAbiertaDePrueba } from './helpers/dinero';
import { makeEquipo } from './helpers/equipo';
import { FIRMA_MALA, nuevoConductorFalso, type ConductorFalso } from './helpers/pagos-falso';

/*
 * El aviso de la pasarela (spec del dinero, §7, pasos 1 a 5): leer, guardar, confirmar fuera de transacción, aplicar en
 * otra transacción que bloquea su fila, y las fallas (pasajeras: 500; del programa: `error` con espera creciente).
 */
const h = vi.hoisted(() => ({ conductor: null as unknown, conekta: null as unknown, fallas: { antes: [] as unknown[], despues: [] as unknown[], llamadas: 0 } }));
vi.mock('@/lib/pagos/conductores', async (importOriginal) => {
  const real = await importOriginal<typeof Conductores>();
  return { ...real, conductorDe: vi.fn((_db: unknown, proveedor: string) => (proveedor === 'simulado' ? h.conductor : proveedor === 'conekta' ? h.conekta : null)) };
});
vi.mock('@/lib/pagos/aplicar', async (importOriginal) => {
  const real = await importOriginal<typeof Aplicar>();
  return {
    ...real,
    aplicarAvisoTx: vi.fn(async (...args: Parameters<typeof real.aplicarAvisoTx>) => {
      h.fallas.llamadas++;
      const antes = h.fallas.antes.shift();
      if (antes) throw antes;
      const r = await real.aplicarAvisoTx(...args);
      const despues = h.fallas.despues.shift();
      if (despues) throw despues;
      return r;
    }),
  };
});

const NOW = at('2026-11-23', '10:00');
const LUEGO = at('2026-11-23', '11:00');
const min = (n: number) => n * 60_000;
let db: Db;
let ana: string;
let pasarela: ConductorFalso;
beforeEach(async () => {
  db = await createTestDb();
  await makeStudio(db);
  ana = await makeStudent(db, 'Ana');
  pasarela = nuevoConductorFalso();
  h.conductor = pasarela;
  h.conekta = null;
  h.fallas = { antes: [], despues: [], llamadas: 0 };
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

type Cobro = { saleId: string; paymentId: string; totalCents: number };
async function abierta(): Promise<Cobro> {
  const v = await ventaAbiertaDePrueba(db, { studentId: ana, typeKey: '12', minutos: 30, now: NOW, pendiente: { referencia: 'ch_1' } });
  return { saleId: v.saleId, paymentId: v.paymentId!, totalCents: v.totalCents };
}
const pagado = (c: Cobro, extra: Partial<AvisoNormalizado> = {}) =>
  avisoDe({ eventoId: 'ev-1', tipo: 'cobro.pagado', referencia: 'ch_1', pagoId: c.paymentId, montoCents: c.totalCents, ...extra });
const confirma = (c: Cobro, extra: Partial<EstadoCobro> = {}) => cobroEs({ estado: 'pagado', referencia: 'ch_1', montoCents: c.totalCents, ...extra });
const recibir = (aviso: AvisoNormalizado, opts: { proveedor?: string; firma?: string; now?: Date } = {}) =>
  recibirAviso(
    db,
    { proveedor: opts.proveedor ?? 'simulado', cuerpo: JSON.stringify(aviso), encabezados: new Headers(opts.firma ? { 'x-firma': opts.firma } : {}) },
    opts.now ?? NOW,
  );
const avisos = async () => (await db.select().from(gatewayEvent)).sort((a, b) => a.eventId.localeCompare(b.eventId));
const ventas = () => db.select().from(sale);
const paquetes = () => db.select().from(studentPackage);

describe('siguienteIntento y esPasajera', () => {
  it('5 min, 30 min, 2 h y luego cada 6 h (spec §7, paso 5)', () => {
    expect(ESPERAS_ERROR_MIN).toEqual([5, 30, 120, 360]);
    expect([1, 2, 3, 4, 5, 9].map((i) => (siguienteIntento(i, NOW).getTime() - NOW.getTime()) / min(1))).toEqual([5, 30, 120, 360, 360, 360]);
  });

  it('pasajeras: la pasarela lenta, un choque que no se fue, la conexión; el programa no', () => {
    const pg = (code: string) => Object.assign(new Error(code), { code });
    for (const e of [new PasarelaLentaError(10_000), new UserFacingError(CONCURRENT_CHANGE), pg('08006'), pg('57P01'), pg('40P01'), pg('53300'), new Error('envuelta', { cause: pg('ECONNRESET') })]) {
      expect(esPasajera(e)).toBe(true);
    }
    for (const e of [new Error('se rompió'), new UserFacingError('Otra cosa'), pg('23505'), null, 'texto']) expect(esPasajera(e)).toBe(false);
  });
});

describe('recibirAviso: lo que no se lee', () => {
  it('una pasarela que no existe o sin conductor: 404 y no guarda nada', async () => {
    const a = avisoDe({ tipo: 'otro', mueveDinero: false });
    expect(await recibir(a, { proveedor: 'nadie' })).toEqual({ status: 404 });
    expect(await recibir(a, { proveedor: 'conekta' })).toEqual({ status: 404 });
    h.conductor = null;
    expect(await recibir(a)).toEqual({ status: 404 });
    expect(await avisos()).toEqual([]);
    // Cualquiera puede llamar a esta ruta: sin el cobro en línea encendido no se anota nada.
    expect(console.error).not.toHaveBeenCalled();
  });

  it('sin conductor y con el cobro en línea encendido: 404, y se anota (sus llaves se quitaron)', async () => {
    await db.insert(setting).values({ key: REGLAS_DINERO_KEY, value: { ...DEFAULT_REGLAS_DINERO, enLinea: { ...DEFAULT_REGLAS_DINERO.enLinea, activo: true } } });
    const a = avisoDe({ tipo: 'otro', mueveDinero: false });
    expect(await recibir(a, { proveedor: 'nadie' })).toEqual({ status: 404 });
    expect(await recibir(a, { proveedor: 'stripe' })).toEqual({ status: 404 });
    expect(console.error).not.toHaveBeenCalled();
    expect(await recibir(a, { proveedor: 'conekta' })).toEqual({ status: 404 });
    expect(vi.mocked(console.error).mock.calls).toEqual([['[pagos] llegó un aviso y no hay pasarela que lo lea, con el cobro en línea encendido']]);
  });

  it('el simulado en producción: 404 aunque tenga conductor (I9)', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    expect(await recibir(avisoDe({ tipo: 'otro', mueveDinero: false }))).toEqual({ status: 404 });
    expect(pasarela.leerAviso).not.toHaveBeenCalled();
  });

  it('firma mala: 400 y nada más', async () => {
    const c = await abierta();
    expect(await recibir(pagado(c), { firma: FIRMA_MALA })).toEqual({ status: 400 });
    expect(await avisos()).toEqual([]);
    expect(vi.mocked(console.error).mock.calls).toEqual([['[pagos] llegó un aviso con firma que no vale']]);
    expect(pasarela.consultarCobro).not.toHaveBeenCalled();
  });
});

describe('recibirAviso: guardar, confirmar y aplicar', () => {
  it('guarda el aviso como llegó, lo confirma con la pasarela, lo aplica y anota lo que pasó', async () => {
    const c = await abierta();
    pasarela.consultarCobro.mockResolvedValue(confirma(c));
    expect(await recibir(pagado(c))).toEqual({ status: 200 });
    expect(pasarela.consultarCobro).toHaveBeenCalledWith({ referencia: 'ch_1', pagoId: c.paymentId });
    const [g] = await avisos();
    expect(g).toMatchObject({
      provider: 'simulado', eventId: 'ev-1', type: 'cobro.pagado', receivedAt: NOW, processedAt: NOW, result: 'aplicado',
      paymentId: c.paymentId, refundId: null, note: null, attempts: 0, nextTryAt: null,
    });
    expect(g.raw).toEqual(JSON.parse(JSON.stringify(pagado(c))));
    expect(await ventas()).toMatchObject([{ status: 'pagada' }]);
  });

  it('el mismo aviso dos veces: se guarda y se aplica una vez', async () => {
    const c = await abierta();
    pasarela.consultarCobro.mockResolvedValue(confirma(c));
    expect(await recibir(pagado(c))).toEqual({ status: 200 });
    expect(await recibir(pagado(c), { now: LUEGO })).toEqual({ status: 200 });
    expect(await avisos()).toHaveLength(1);
    expect(h.fallas.llamadas).toBe(1);
    expect(pasarela.consultarCobro).toHaveBeenCalledTimes(1);
    expect(await paquetes()).toHaveLength(1);
  });

  it('lo que no mete dinero no se confirma con la pasarela', async () => {
    const c = await abierta();
    expect(await recibir(avisoDe({ eventoId: 'ev-2', tipo: 'cobro.fallido', referencia: 'ch_1', pagoId: c.paymentId, codigoFallo: 'banco' }))).toEqual({ status: 200 });
    expect(pasarela.consultarCobro).not.toHaveBeenCalled();
    expect(await avisos()).toMatchObject([{ result: 'aplicado', paymentId: c.paymentId }]);
    expect(await db.select().from(payment)).toMatchObject([{ status: 'fallido', failureCode: 'banco' }]);
  });

  it('la pasarela lo contradice: no cuadra, con su hora, a «Por revisar» y a la bitácora (I9)', async () => {
    const c = await abierta();
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'no_existe' }));
    expect(await recibir(pagado(c))).toEqual({ status: 200 });
    const [g] = await avisos();
    expect(g).toMatchObject({ processedAt: NOW, result: 'no_cuadra', note: NOTAS_AVISO.noConfirma, paymentId: c.paymentId });
    expect(await db.select({ kind: moneyReview.kind, gatewayEventId: moneyReview.gatewayEventId }).from(moneyReview)).toEqual([{ kind: 'aviso_no_cuadra', gatewayEventId: g.id }]);
    expect(await db.select({ actorId: auditLog.actorId, entity: auditLog.entity, entityId: auditLog.entityId, summary: auditLog.summary }).from(auditLog).where(eq(auditLog.action, 'pasarela.aviso_no_cuadra'))).toEqual([
      { actorId: null, entity: 'aviso_pasarela', entityId: g.id, summary: 'Llegó un aviso de la pasarela que no cuadra: La pasarela no confirma el pago.' },
    ]);
    expect(await ventas()).toMatchObject([{ status: 'abierta' }]);
  });

  it('la pasarela no contesta: 500 y el aviso queda guardado, sin aplicar ni marcar', async () => {
    const c = await abierta();
    pasarela.consultarCobro.mockRejectedValue(new PasarelaLentaError(10_000));
    expect(await recibir(pagado(c))).toEqual({ status: 500 });
    expect(await avisos()).toMatchObject([{ processedAt: null, result: null, attempts: 0 }]);
    expect(h.fallas.llamadas).toBe(0);
  });

  it('el cobro sigue en proceso: 500, sin aplicar ni marcar (plan del 3a, Ajustes S4)', async () => {
    const c = await abierta();
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'en_proceso', referencia: 'ch_1' }));
    expect(await recibir(pagado(c))).toEqual({ status: 500 });
    expect(await avisos()).toMatchObject([{ processedAt: null, result: null, attempts: 0 }]);
    expect(await db.select().from(moneyReview)).toEqual([]);
  });

  it('la consulta de la pasarela todavía dice pendiente: 500, sin aplicar ni marcar (revisión del dinero, 3)', async () => {
    const c = await abierta();
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'pendiente', referencia: 'ch_1' }));
    expect(await recibir(pagado(c))).toEqual({ status: 500 });
    expect(await avisos()).toMatchObject([{ processedAt: null, result: null, attempts: 0 }]);
    expect(await db.select().from(moneyReview)).toEqual([]);
  });

  it('si cancelar el cobro del reintento falla después de la transacción, el aviso queda aplicado (revisión del dinero, 8)', async () => {
    const c = await abierta();
    await db.update(payment).set({ status: 'vencido', closedAt: NOW }).where(eq(payment.id, c.paymentId));
    await pagoPendienteDePrueba(db, { saleId: c.saleId, amountCents: c.totalCents, referencia: 'ch_2', now: NOW });
    pasarela.consultarCobro.mockResolvedValue(confirma(c));
    // La primera vez, el conductor del aviso; la segunda, la de `cancelarCobroDe`, lanza (variables mal puestas).
    vi.mocked(conductorDe)
      .mockImplementationOnce(() => pasarela)
      .mockImplementationOnce(() => {
        throw new Error('PAYMENTS_PROVIDER no válido');
      });
    expect(await recibir(pagado(c))).toEqual({ status: 200 });
    expect(await avisos()).toMatchObject([{ result: 'aplicado' }]);
    expect(pasarela.cancelarCobro).not.toHaveBeenCalled();
  });

  it('al pagar, el cobro del reintento que este aviso venció se cancela después de la transacción', async () => {
    const c = await abierta();
    await db.update(payment).set({ status: 'vencido', closedAt: NOW }).where(eq(payment.id, c.paymentId));
    const nuevo = await pagoPendienteDePrueba(db, { saleId: c.saleId, amountCents: c.totalCents, referencia: 'ch_2', now: NOW });
    pasarela.consultarCobro.mockResolvedValue(confirma(c));
    expect(await recibir(pagado(c))).toEqual({ status: 200 });
    expect(pasarela.cancelarCobro).toHaveBeenCalledWith('ch_2');
    // Confirmada la cancelación, se le quita la marca que le dejó la transacción y vuelve a lo que tenía (K2).
    expect((await db.select().from(payment).where(eq(payment.id, nuevo)))[0]).toMatchObject({ status: 'vencido', gatewayState: null });
  });

  it.each([
    ['la pasarela no la confirma', () => pasarela.cancelarCobro.mockResolvedValue(false)],
    ['la cancelación lanza', () => pasarela.cancelarCobro.mockRejectedValue(new Error('se cayó'))],
  ])('el cobro del reintento que este aviso venció, si %s: queda marcado sin_respuesta para seguimiento (K2)', async (_, falla) => {
    const c = await abierta();
    await db.update(payment).set({ status: 'vencido', closedAt: NOW }).where(eq(payment.id, c.paymentId));
    const nuevo = await pagoPendienteDePrueba(db, { saleId: c.saleId, amountCents: c.totalCents, referencia: 'ch_2', now: NOW });
    pasarela.consultarCobro.mockResolvedValue(confirma(c));
    falla();
    expect(await recibir(pagado(c))).toEqual({ status: 200 });
    expect(pasarela.cancelarCobro).toHaveBeenCalledWith('ch_2');
    expect((await db.select().from(payment).where(eq(payment.id, nuevo)))[0]).toMatchObject({ status: 'vencido', gatewayState: 'sin_respuesta' });
  });

  it('el cobro del reintento que este aviso venció ya en proceso: con la cancelación confirmada, la marca se queda para seguimiento (K2)', async () => {
    const c = await abierta();
    await db.update(payment).set({ status: 'vencido', closedAt: NOW }).where(eq(payment.id, c.paymentId));
    const nuevo = await pagoPendienteDePrueba(db, { saleId: c.saleId, amountCents: c.totalCents, referencia: 'ch_2', now: NOW });
    await db.update(payment).set({ gatewayState: 'en_proceso' }).where(eq(payment.id, nuevo));
    pasarela.consultarCobro.mockResolvedValue(confirma(c));
    expect(await recibir(pagado(c))).toEqual({ status: 200 });
    expect(pasarela.cancelarCobro).toHaveBeenCalledWith('ch_2');
    expect((await db.select().from(payment).where(eq(payment.id, nuevo)))[0]).toMatchObject({ status: 'vencido', gatewayState: 'en_proceso' });
  });
});

describe('recibirAviso: un contracargo sobre dinero que ya pasó a otra venta (spec §18; decisión 5 del plan)', () => {
  /*
   * Anotar el contracargo es del 3d (decisión 5): en el 3a nunca mueve dinero solo. Aquí, una venta de $2,100 pagada en
   * línea que se rehízo a una de $600: $600 pasaron por traspaso a la nueva y $1,500 van de vuelta a la tarjeta.
   */
  it.each([
    ['lo que pasó a la venta nueva', 60000],
    ['más de lo que queda en cualquier venta (ya no cabe)', 210000],
  ])('de %s: no cuadra con su pago, sale en «Por revisar» y no toca el dinero', async (_, montoCents) => {
    const c = await abierta();
    await pagoEnLineaPagadoDePrueba(db, { paymentId: c.paymentId, now: NOW });
    const nueva = await rehacerDePrueba(db, { saleId: c.saleId, typeKey: '3', now: NOW });
    const dinero = async () => ({
      pagos: (await db.select().from(payment)).sort((a, b) => a.id.localeCompare(b.id)),
      reembolsos: (await db.select().from(refund)).sort((a, b) => a.id.localeCompare(b.id)),
      vieja: await dineroDeVenta(db, c.saleId),
      nueva: await dineroDeVenta(db, nueva.saleId),
    });
    const antes = await dinero();
    expect(antes.vieja.disponibleCents).toBe(0);
    expect(antes.nueva.disponibleCents).toBe(60000);

    expect(await recibir(avisoDe({ eventoId: 'ev-cb', tipo: 'contracargo', referencia: 'cb_1', pagoId: c.paymentId, montoCents }))).toEqual({ status: 200 });
    expect(pasarela.consultarCobro).not.toHaveBeenCalled();
    const [g] = await avisos();
    expect(g).toMatchObject({ processedAt: NOW, result: 'no_cuadra', note: NOTAS_AVISO.contracargo, paymentId: c.paymentId, refundId: null });
    expect(await dinero()).toEqual(antes);
    const [cosa, ...otras] = await porRevisar(db, await makeEquipo(db, 'duena'));
    expect(otras).toEqual([]);
    expect(cosa).toMatchObject({
      kind: 'aviso_no_cuadra',
      aviso: { id: g.id, tipo: 'contracargo', result: 'no_cuadra', nota: NOTAS_AVISO.contracargo },
      pago: { id: c.paymentId, status: 'pagado', montoCents: 210000 },
      venta: { id: c.saleId, status: 'anulada', disponibleCents: 0 },
    });
  });
});

describe('recibirAviso: las fallas (spec §7, paso 5)', () => {
  it('una falla del programa: 200, `error` con su espera, a «Por revisar» y una frase', async () => {
    const c = await abierta();
    pasarela.consultarCobro.mockResolvedValue(confirma(c));
    h.fallas.antes.push(new Error('se rompió'));
    expect(await recibir(pagado(c))).toEqual({ status: 200 });
    const [g] = await avisos();
    // Con su pago anotado: «Por revisar» dice de quién y de cuánto, y E2 no vuelve a entregar si Gerencia lo cierra a mano.
    expect(g).toMatchObject({ processedAt: null, result: 'error', attempts: 1, nextTryAt: new Date(NOW.getTime() + min(5)), note: 'Falla del programa: se rompió', paymentId: c.paymentId });
    expect(await db.select({ kind: moneyReview.kind, gatewayEventId: moneyReview.gatewayEventId }).from(moneyReview)).toEqual([{ kind: 'aviso_error', gatewayEventId: g.id }]);
    expect(await db.select({ entity: auditLog.entity, entityId: auditLog.entityId, summary: auditLog.summary }).from(auditLog).where(eq(auditLog.action, 'pasarela.aviso_error'))).toEqual([
      { entity: 'aviso_pasarela', entityId: g.id, summary: 'Un aviso de la pasarela no se pudo aplicar: se vuelve a intentar solo' },
    ]);
    expect(await ventas()).toMatchObject([{ status: 'abierta' }]);
  });

  it('la nota de la falla se corta a 280 letras', async () => {
    const c = await abierta();
    pasarela.consultarCobro.mockResolvedValue(confirma(c));
    h.fallas.antes.push(new Error('x'.repeat(400)));
    await recibir(pagado(c));
    expect([...(await avisos())[0].note!].length).toBe(280);
  });

  it('B4: si falla después de aplicar, se deshace todo; el reintento de la pasarela entrega una vez', async () => {
    const c = await abierta();
    pasarela.consultarCobro.mockResolvedValue(confirma(c));
    h.fallas.despues.push(new Error('a medias'));
    expect(await recibir(pagado(c))).toEqual({ status: 200 });
    expect(await avisos()).toMatchObject([{ result: 'error', processedAt: null }]);
    expect(await ventas()).toMatchObject([{ status: 'abierta' }]);
    expect(await paquetes()).toEqual([]);
    expect(await recibir(pagado(c), { now: LUEGO })).toEqual({ status: 200 });
    expect(await avisos()).toMatchObject([{ result: 'aplicado', processedAt: LUEGO, attempts: 1, note: null }]);
    expect(await paquetes()).toHaveLength(1);
  });

  it('un interbloqueo que no se va: 500 sin marcar error, después de tres intentos', async () => {
    const c = await abierta();
    pasarela.consultarCobro.mockResolvedValue(confirma(c));
    const atorado = () => Object.assign(new Error('deadlock detected'), { code: '40P01' });
    h.fallas.antes.push(atorado(), atorado(), atorado());
    expect(await recibir(pagado(c))).toEqual({ status: 500 });
    expect(h.fallas.llamadas).toBe(3);
    expect(await avisos()).toMatchObject([{ result: null, attempts: 0, processedAt: null }]);
    expect(vi.mocked(console.error).mock.calls).toEqual([['[pagos] un aviso no se aplicó por una falla pasajera: la pasarela lo vuelve a mandar']]);
  });
});

describe('reaplicarAviso (lo usa el reloj, E5)', () => {
  it('después de que la pasarela no contestó, lo aplica desde `raw`', async () => {
    const c = await abierta();
    pasarela.consultarCobro.mockRejectedValueOnce(new PasarelaLentaError(10_000)).mockResolvedValue(confirma(c));
    expect(await recibir(pagado(c))).toEqual({ status: 500 });
    const [g] = await avisos();
    await reaplicarAviso(db, g.id, LUEGO);
    expect(await avisos()).toMatchObject([{ processedAt: LUEGO, result: 'aplicado', attempts: 0 }]);
    expect(pasarela.traducirAviso).toHaveBeenCalledTimes(1);
    expect(pasarela.consultarCobro).toHaveBeenCalledTimes(2);
    expect(await paquetes()).toHaveLength(1);
    // Sin `cobradoEn`, `paid_at` es la hora del aviso (spec 3b §6.2), no la del reintento.
    expect(await db.select({ paidAt: payment.paidAt }).from(payment)).toEqual([{ paidAt: NOW }]);
  });

  it('la pasarela lo vuelve a mandar después de una pasajera: `paid_at` es la hora en que llegó el primero', async () => {
    const c = await abierta();
    pasarela.consultarCobro.mockRejectedValueOnce(new PasarelaLentaError(10_000)).mockResolvedValue(confirma(c));
    expect(await recibir(pagado(c))).toEqual({ status: 500 });
    expect(await recibir(pagado(c), { now: LUEGO })).toEqual({ status: 200 });
    expect(await avisos()).toMatchObject([{ processedAt: LUEGO, result: 'aplicado', receivedAt: NOW }]);
    expect(await db.select({ paidAt: payment.paidAt }).from(payment)).toEqual([{ paidAt: NOW }]);
  });

  it('con espera creciente; al arreglarse queda aplicado, con «Por revisar» y la frase una sola vez', async () => {
    const c = await abierta();
    pasarela.consultarCobro.mockResolvedValue(confirma(c));
    h.fallas.antes.push(...Array.from({ length: 5 }, () => new Error('se rompió')));
    await recibir(pagado(c));
    let [g] = await avisos();
    const esperas = [(g.nextTryAt!.getTime() - NOW.getTime()) / min(1)];
    for (let i = 0; i < 4; i++) {
      const t = g.nextTryAt!;
      await reaplicarAviso(db, g.id, t);
      [g] = await avisos();
      esperas.push((g.nextTryAt!.getTime() - t.getTime()) / min(1));
    }
    expect(esperas).toEqual([5, 30, 120, 360, 360]);
    await reaplicarAviso(db, g.id, LUEGO);
    expect(await avisos()).toMatchObject([{ result: 'aplicado', processedAt: LUEGO, attempts: 5, note: null }]);
    expect(await db.select().from(moneyReview)).toHaveLength(1);
    expect(await db.select().from(auditLog).where(eq(auditLog.action, 'pasarela.aviso_error'))).toHaveLength(1);
  });

  it('ya pagado por otro aviso mientras estaba en error: queda `aplicado`, no `ignorado` (spec §3.8)', async () => {
    const c = await abierta();
    pasarela.consultarCobro.mockResolvedValue(confirma(c));
    h.fallas.antes.push(new Error('se rompió'));
    await recibir(pagado(c));
    await recibir(pagado(c, { eventoId: 'ev-2' }));
    const [uno] = await avisos();
    await reaplicarAviso(db, uno.id, LUEGO);
    expect((await avisos())[0]).toMatchObject({ eventId: 'ev-1', result: 'aplicado', note: NOTAS_AVISO.yaPagado, processedAt: LUEGO });
  });

  it('el cobro sigue en proceso: no lo marca como error', async () => {
    const c = await abierta();
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'en_proceso', referencia: 'ch_1' }));
    await recibir(pagado(c));
    const [g] = await avisos();
    await reaplicarAviso(db, g.id, LUEGO);
    expect(await avisos()).toMatchObject([{ processedAt: null, result: null, attempts: 0 }]);
    expect(await db.select().from(moneyReview)).toEqual([]);
  });

  it('24 h después de llegar, si la pasarela sigue sin confirmarlo: ya no espera, no cuadra y va a «Por revisar»', async () => {
    const c = await abierta();
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'en_proceso', referencia: 'ch_1' }));
    await recibir(pagado(c));
    const [g] = await avisos();
    await reaplicarAviso(db, g.id, new Date(NOW.getTime() + 24 * 60 * min(1) - 1));
    expect(await avisos()).toMatchObject([{ processedAt: null, result: null }]);
    const tarde = new Date(NOW.getTime() + 24 * 60 * min(1));
    await reaplicarAviso(db, g.id, tarde);
    expect(await avisos()).toMatchObject([{ processedAt: tarde, result: 'no_cuadra', note: NOTAS_AVISO.noConfirma }]);
    expect(await db.select({ kind: moneyReview.kind }).from(moneyReview)).toEqual([{ kind: 'aviso_no_cuadra' }]);
    expect(await paquetes()).toEqual([]);
  });

  it('la pasarela sigue sin contestar: si es pasajera la lanza (el reloj deja la vuelta); si no, queda en error', async () => {
    const c = await abierta();
    pasarela.consultarCobro.mockRejectedValue(new PasarelaLentaError(10_000));
    await recibir(pagado(c));
    const [g] = await avisos();
    await expect(reaplicarAviso(db, g.id, LUEGO)).rejects.toBeInstanceOf(PasarelaLentaError);
    expect(await avisos()).toMatchObject([{ result: null, attempts: 0 }]);
    pasarela.consultarCobro.mockRejectedValue(new Error('La pasarela respondió 401'));
    await reaplicarAviso(db, g.id, LUEGO);
    expect(await avisos()).toMatchObject([{ result: 'error', attempts: 1, note: 'La pasarela no contestó: La pasarela respondió 401' }]);
  });

  it('un aviso que ya no se puede leer, o sin conductor: queda en error con su motivo', async () => {
    const c = await abierta();
    pasarela.consultarCobro.mockRejectedValue(new PasarelaLentaError(10_000));
    await recibir(pagado(c));
    await recibir(pagado(c, { eventoId: 'ev-2' }));
    const [uno, dos] = await avisos();
    pasarela.traducirAviso.mockImplementationOnce(() => {
      throw new Error('formato viejo');
    });
    await reaplicarAviso(db, uno.id, LUEGO);
    h.conductor = null;
    await reaplicarAviso(db, dos.id, LUEGO);
    expect(await avisos()).toMatchObject([
      { result: 'error', note: 'Falla del programa: formato viejo' },
      { result: 'error', note: 'Falla del programa: No hay conductor para simulado.' },
    ]);
  });

  it('un aviso de la pasarela que trae una llave `lumaConsulta` se lee con su conductor, no como consulta', async () => {
    const c = await abierta();
    pasarela.consultarCobro.mockRejectedValueOnce(new PasarelaLentaError(10_000)).mockResolvedValue(confirma(c));
    const conLlave = { ...pagado(c), lumaConsulta: { ...pagado(c), montoCents: 1, cobradoEn: null } } as AvisoNormalizado;
    expect(await recibir(conLlave)).toEqual({ status: 500 });
    const [g] = await avisos();
    await reaplicarAviso(db, g.id, LUEGO);
    expect(pasarela.traducirAviso).toHaveBeenCalledTimes(1);
    expect(await avisos()).toMatchObject([{ eventId: 'ev-1', processedAt: LUEGO, result: 'aplicado' }]);
  });

  it('un aviso ya cerrado no se toca', async () => {
    const id = await avisoGuardadoDePrueba(db, { result: 'no_cuadra', processedAt: NOW });
    await reaplicarAviso(db, id, LUEGO);
    expect(pasarela.traducirAviso).not.toHaveBeenCalled();
  });
});

describe('aplicarConsulta (spec §7, «Ventas abiertas vencidas»)', () => {
  it('aplica lo que dijo la consulta una sola vez; el aviso que llega después se ignora', async () => {
    const c = await abierta();
    const estado = confirma(c, { cobradoEn: at('2026-11-23', '09:59') });
    expect(await aplicarConsulta(db, { conductor: pasarela, pagoId: c.paymentId, estado }, NOW)).toEqual({ status: 200 });
    expect(await aplicarConsulta(db, { conductor: pasarela, pagoId: c.paymentId, estado }, LUEGO)).toEqual({ status: 200 });
    expect(await avisos()).toMatchObject([{ eventId: `consulta:${c.paymentId}`, type: 'cobro.pagado', result: 'aplicado', processedAt: NOW }]);
    expect(pasarela.consultarCobro).not.toHaveBeenCalled();
    expect(await db.select().from(payment)).toMatchObject([{ status: 'pagado', paidAt: at('2026-11-23', '09:59') }]);
    pasarela.consultarCobro.mockResolvedValue(confirma(c));
    expect(await recibir(pagado(c), { now: LUEGO })).toEqual({ status: 200 });
    expect((await avisos()).find((g) => g.eventId === 'ev-1')).toMatchObject({ result: 'ignorado', note: NOTAS_AVISO.yaPagado });
  });

  it('si falla, el reloj la reintenta: vuelve a confirmar y guarda la hora del cobro', async () => {
    const c = await abierta();
    h.fallas.antes.push(Object.assign(new Error('se cayó la conexión'), { code: '08006' }));
    expect(await aplicarConsulta(db, { conductor: pasarela, pagoId: c.paymentId, estado: confirma(c, { cobradoEn: at('2026-11-23', '09:59') }) }, NOW)).toEqual({ status: 500 });
    const [g] = await avisos();
    expect(g).toMatchObject({ result: null, processedAt: null });
    pasarela.consultarCobro.mockResolvedValue(confirma(c));
    await reaplicarAviso(db, g.id, LUEGO);
    expect(pasarela.consultarCobro).toHaveBeenCalledWith({ referencia: 'ch_1', pagoId: c.paymentId });
    expect(pasarela.traducirAviso).not.toHaveBeenCalled();
    expect(await db.select().from(payment)).toMatchObject([{ status: 'pagado', paidAt: at('2026-11-23', '09:59') }]);
  });
});

describe('lo que se guarda no dice quién pagó (borrar una alumna, caso 1)', () => {
  const DE_ELLA = ['Xiomara', 'xiomara@ejemplo.mx', '9987654321'];
  const clienta = { object: 'customer_info', customer_id: 'cus_2x', name: 'Xiomara Zarzuela', email: 'xiomara@ejemplo.mx', phone: '+529987654321' };

  it('quita nombre, correo y celular de `customer_info`; ids, montos, metadatos y lo demás se quedan', () => {
    const raw = {
      id: 'evt_1', type: 'order.paid', name: 'se queda',
      data: {
        object: {
          id: 'ord_1', object: 'order', amount: 210000, customer_info: clienta, metadata: { pago_id: 'p-1', name: 'es nuestro' },
          line_items: { data: [{ name: '12 clases', unit_price: 210000 }] }, charges: { data: [{ id: 'chr_1', customer_info: clienta }] },
        },
        previous_attributes: { customer_info: clienta },
      },
    };
    const antes = structuredClone(raw);
    const sola = { object: 'customer_info', customer_id: 'cus_2x' };
    expect(sinDatosDeClienta(raw)).toEqual({
      ...raw,
      data: {
        object: { ...raw.data.object, customer_info: sola, charges: { data: [{ id: 'chr_1', customer_info: sola }] } },
        previous_attributes: { customer_info: sola },
      },
    });
    expect(raw).toEqual(antes); // no cambia lo que recibe
    for (const v of ['texto', 7, null]) expect(sinDatosDeClienta(v)).toBe(v);
  });

  it('en un aviso de un `customer`, sus campos y los que tenía antes', () => {
    const raw = {
      id: 'evt_2', type: 'customer.updated',
      data: { object: { id: 'cus_2x', object: 'customer', created_at: 1797800000, name: 'Xiomara', email: 'xiomara@ejemplo.mx', phone: '+529987654321' }, previous_attributes: { name: 'Xiomara Vieja', phone: '9987654321' } },
    };
    expect(sinDatosDeClienta(raw)).toEqual({ id: 'evt_2', type: 'customer.updated', data: { object: { id: 'cus_2x', object: 'customer', created_at: 1797800000 }, previous_attributes: {} } });
  });

  /**
   * Un pago de Conekta de principio a fin en una base nueva, con quien pagó dentro del aviso o sin ella. `desdeRaw`: al llegar,
   * Conekta no contesta y el aviso queda sin aplicar; lo aplica después el reloj desde lo guardado.
   */
  async function aplicado(conDatos: boolean, desdeRaw = false) {
    db = await createTestDb();
    await makeStudio(db);
    ana = await makeStudent(db, 'Ana');
    const v = await ventaAbiertaDePrueba(db, { studentId: ana, typeKey: '12', minutos: 30, now: NOW });
    const orden = 'ord_1aplica';
    const paymentId = await pagoPendienteDePrueba(db, { saleId: v.saleId, amountCents: v.totalCents, proveedor: 'conekta', referencia: orden, now: NOW });
    const llaves = llavesAvisoDePrueba();
    const objeto = {
      id: orden, object: 'order', livemode: false, amount: v.totalCents, currency: 'MXN', payment_status: 'paid', metadata: { pago_id: paymentId },
      charges: { object: 'list', has_more: false, data: [{ id: 'chr_1', status: 'paid', paid_at: Math.floor(NOW.getTime() / 1000), payment_method: { brand: 'visa', last4: '4242' } }] },
      ...(conDatos ? { customer_info: clienta } : {}),
    };
    const cfg: ConfigConekta = { llavePrivada: 'key_privada_de_mentira', llavePublica: 'key_publica_de_mentira', llaveAviso: llaves.publica, modo: 'prueba', pantalla: 'embebido' };
    let caida = desdeRaw;
    const consulta = (async () => {
      if (caida) throw new DOMException('The operation was aborted due to timeout', 'TimeoutError');
      return new Response(JSON.stringify(objeto), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }) as unknown as typeof fetch;
    h.conekta = conductorConekta(cfg, { fetch: consulta, ahora: () => NOW });
    const cuerpo = JSON.stringify({ id: 'evt_1', object: 'event', type: 'order.paid', livemode: false, data: { object: objeto, previous_attributes: {} } });
    // La firma va sobre el cuerpo como llegó, con sus datos dentro.
    const respuesta = await recibirAviso(db, { proveedor: 'conekta', cuerpo, encabezados: new Headers({ digest: firmarComoConekta(cuerpo, llaves.privada) }) }, NOW);
    if (desdeRaw) {
      caida = false;
      const [guardado] = await avisos();
      expect([respuesta.status, guardado.processedAt]).toEqual([500, null]);
      await reaplicarAviso(db, guardado.id, NOW);
    }
    const [g] = await avisos();
    const [p] = await db.select().from(payment);
    const [s] = await ventas();
    const [k] = await paquetes();
    expect([g.paymentId, p.saleId, p.id]).toEqual([paymentId, v.saleId, paymentId]);
    return {
      raw: JSON.stringify(g.raw),
      lo: {
        respuesta, aviso: { result: g.result, note: g.note, processedAt: g.processedAt, attempts: g.attempts, type: g.type },
        pago: { status: p.status, amountCents: p.amountCents, paidAt: p.paidAt, detail: p.detail, excess: p.excess, providerRef: p.providerRef },
        venta: { status: s.status, totalCents: s.totalCents, paidAt: s.paidAt }, paquete: { classes: k.classes, expiresOn: k.expiresOn },
        revisar: (await db.select().from(moneyReview)).length, bitacora: (await db.select().from(auditLog)).map((a) => [a.action, a.summary]),
      },
    };
  }

  it('el mismo aviso se aplica igual con esos datos que sin ellos, y lo guardado no los trae', async () => {
    const con = await aplicado(true);
    const sin = await aplicado(false);
    expect(con.lo).toEqual(sin.lo);
    expect(con.lo).toMatchObject({ respuesta: { status: 200 }, aviso: { result: 'aplicado' }, pago: { status: 'pagado' }, venta: { status: 'pagada' } });
    for (const d of DE_ELLA) expect(con.raw).not.toContain(d);
    for (const d of ['cus_2x', 'ord_1aplica', 'pago_id', '4242']) expect(con.raw).toContain(d);
  });

  it('y se aplica igual si llegó con Conekta caída y el reloj lo toma después de lo guardado', async () => {
    const { lo, raw } = await aplicado(true, true);
    expect({ ...lo, respuesta: { status: 200 } }).toEqual((await aplicado(true)).lo);
    for (const d of DE_ELLA) expect(raw).not.toContain(d);
  });
});
