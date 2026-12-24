import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/app/alumna/_acciones/compra', () => ({ revisarCompraAccion: vi.fn() }));
vi.mock('@/lib/compra/encender', () => ({ cobrarEnLineaActivo: async () => true }));

import { crearMotor } from '@/components/alumna/compra/use-revisar-compra';
import { payment } from '@/db/schema';
import type { CompraParaAlumna } from '@/lib/compra/leer';
import { revisarCompra } from '@/lib/compra/revisar';
import { PasarelaLentaError } from '@/lib/pagos/tipos';
import { cobroEs } from './helpers/avisos';
import { makeStudent, makeStudio } from './helpers/booking';
import { compraDePrueba } from './helpers/compra';
import { createTestDb } from './helpers/db';
import { nuevoConductorFalso } from './helpers/pagos-falso';

/*
 * R29 (respuesta del usuario, 2026-12-21; plan de las pantallas de la alumna): una consulta lenta mientras ella escribe su
 * tarjeta y aún no toca «Pagar» no quita la pieza; se vuelve a preguntar por detrás. Solo cambia lo que se enseña: el pago
 * sigue anotado `sin_respuesta` y nada más se mueve. Con cualquier señal de que pudo pagar, «Confirmando» como siempre.
 */
describe('el servidor: revisarCompra con la pieza abierta', () => {
  async function abierta() {
    const db = await createTestDb();
    await makeStudio(db);
    const ana = await makeStudent(db, 'Ana');
    const now = new Date();
    const c = await compraDePrueba(db, { studentId: ana, typeKey: '12', now: new Date(now.getTime() - 5 * 60_000), pendiente: { referencia: 'ch_ana' } });
    const pasarela = nuevoConductorFalso();
    pasarela.consultarCobro.mockRejectedValue(new PasarelaLentaError(10_000));
    const estado = async (opts: { escribiendo?: boolean; vuelveDePagar?: boolean }) => (await revisarCompra(db, ana, c.saleId, now, { conductor: pasarela, ...opts }))?.vista.estado;
    return { db, c, pasarela, estado };
  }
  beforeEach(() => {
    vi.stubEnv('PAYMENTS_PROVIDER', 'simulado');
    vi.stubEnv('PAGOS_SIMULADO_LLAVE', 'k'.repeat(32));
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('la pasarela no contesta: sigue por pagar, y el pago queda anotado sin respuesta', async () => {
    const { db, c, estado } = await abierta();
    expect(await estado({ escribiendo: true })).toBe('por_pagar_sin_lugar');
    expect((await db.select().from(payment).where(eq(payment.id, c.paymentId!)))[0]).toMatchObject({ status: 'pendiente', gatewayState: 'sin_respuesta' });
  });

  it('sin la pieza abierta, o si vuelve de pagar: «Confirmando»', async () => {
    const { estado } = await abierta();
    expect(await estado({})).toBe('confirmando');
    expect(await estado({ escribiendo: true, vuelveDePagar: true })).toBe('confirmando');
  });

  it('en proceso (pagó en otro aparato): «Confirmando», aunque tenga la pieza abierta', async () => {
    const { pasarela, estado } = await abierta();
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'en_proceso', referencia: 'ch_ana' }));
    expect(await estado({ escribiendo: true })).toBe('confirmando');
  });
});

describe('la página: cuándo dice que tiene la pieza abierta', () => {
  const T0 = Date.parse('2026-12-09T15:00:00.000Z');
  const MIN = 60_000;
  const compraDe = (estado: CompraParaAlumna['vista']['estado'], pantalla: unknown = { tipo: 'embebido', datos: { ref: 'sim_1' } }) =>
    ({ saleId: 's', vista: { estado, lugarHasta: null, revisandoLugar: false }, pantalla, pagoId: 'p1', lugar: null, vence: new Date(T0 + 25 * MIN) }) as unknown as CompraParaAlumna;
  const monta = (inicial: CompraParaAlumna, pedir: Parameters<typeof crearMotor>[1]['pedir'], volvio: { desde: number; vigente: boolean } | null = null) => {
    const m = crearMotor(
      { inicial, ahora: new Date(T0).toISOString(), volvio, piezaAbierta: true },
      { pedir, recargar: vi.fn(), haySenal: () => true, puedeRecargar: () => false, marcar: () => {} },
    );
    return { m, parar: m.montar() };
  };
  const contesta = (estado: CompraParaAlumna['vista']['estado']) => vi.fn<Parameters<typeof crearMotor>[1]['pedir']>(async () => ({ ok: true as const, data: compraDe(estado, null) }));
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(T0);
  });
  afterEach(() => vi.useRealTimers());

  it('escribiendo su tarjeta: lo dice, conserva la pieza y vuelve a preguntar a los 15 s', async () => {
    const pedir = contesta('por_pagar_sin_lugar');
    const { m, parar } = monta(compraDe('por_pagar_sin_lugar'), pedir);
    await vi.advanceTimersByTimeAsync(31_000);
    expect(pedir.mock.calls).toEqual([[false, true], [false, true]]);
    expect(m.leer().compra.pantalla).toEqual({ tipo: 'embebido', datos: { ref: 'sim_1' } });
    parar();
  });

  it('tras tocar «Pagar» ya no lo dice', async () => {
    const pedir = contesta('confirmando');
    const { m, parar } = monta(compraDe('por_pagar_sin_lugar'), pedir);
    await m.pagar(async () => 'enviado');
    expect(pedir.mock.calls[0]).toEqual([true, false]);
    await vi.advanceTimersByTimeAsync(5 * MIN);
    expect(pedir.mock.calls.every(([, escribiendo]) => !escribiendo)).toBe(true);
    parar();
  });

  it('si salió a pagar a la página de la pasarela, o vuelve de pagar, tampoco', async () => {
    const redirigida = contesta('por_pagar_sin_lugar');
    const uno = monta(compraDe('por_pagar_sin_lugar', { tipo: 'redirigir', url: 'https://pay.conekta.com/x' }), redirigida);
    await vi.advanceTimersByTimeAsync(16_000);
    expect(redirigida.mock.calls[0]).toEqual([false, false]);
    uno.parar();
    const devuelta = contesta('confirmando');
    const dos = monta(compraDe('confirmando', null), devuelta, { desde: Date.now() - 1000, vigente: true });
    await vi.advanceTimersByTimeAsync(3_000);
    expect(devuelta.mock.calls[0]).toEqual([true, false]);
    dos.parar();
  });
});
