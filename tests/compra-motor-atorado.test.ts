import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/app/alumna/_acciones/compra', () => ({ revisarCompraAccion: vi.fn() }));

import { crearMotor } from '@/components/alumna/compra/use-revisar-compra';
import type { CompraParaAlumna } from '@/lib/compra/leer';
import { ACEPTA_LOS_TEXTOS, COMPLETA_TUS_DATOS, SESSION_CLOSED } from '@/lib/messages';

/* F1 (revisión de Fable): Pago con la sesión cerrada a medio pago, y con una consulta colgada. */

const T0 = Date.parse('2026-12-09T15:00:00.000Z');
const MIN = 60_000;
const compraDe = (estado: CompraParaAlumna['vista']['estado']) =>
  ({
    saleId: 's',
    vista: { estado, lugarHasta: null, revisandoLugar: false },
    pantalla: { tipo: 'embebido', datos: { ref: 'sim_1' } },
    pagoId: 'p1',
    lugar: null,
    vence: new Date(T0 + 25 * MIN),
  }) as unknown as CompraParaAlumna;
function motor(pedir: Parameters<typeof crearMotor>[1]['pedir'], x: { estado?: CompraParaAlumna['vista']['estado']; puede?: () => boolean } = {}) {
  const recargar = vi.fn();
  const m = crearMotor(
    { inicial: compraDe(x.estado ?? 'por_pagar_sin_lugar'), ahora: new Date(T0).toISOString(), volvio: null, piezaAbierta: true },
    { pedir, recargar, haySenal: () => true, puedeRecargar: x.puede ?? (() => true), marcar: () => {} },
  );
  return { m, recargar, parar: m.montar() };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(T0);
});
afterEach(() => vi.useRealTimers());

describe('la sesión se cerró, o le falta un paso, a medio pago', () => {
  it.each([SESSION_CLOSED, COMPLETA_TUS_DATOS, ACEPTA_LOS_TEXTOS])('«%s» tras mandar el pago: la página entera, una vez', async (message) => {
    const pedir = vi.fn(async () => ({ ok: false as const, message }));
    const { m, recargar, parar } = motor(pedir);
    await m.pagar(async () => 'enviado' as never);
    await vi.advanceTimersByTimeAsync(10 * MIN);
    expect(recargar).toHaveBeenCalledTimes(1);
    expect(m.leer().recargando).toBe(true);
    expect(pedir).toHaveBeenCalledTimes(1);
    parar();
  });

  it('en «Confirmando»: también', async () => {
    const { recargar, parar } = motor(async () => ({ ok: false as const, message: SESSION_CLOSED }), { estado: 'confirmando' });
    await vi.advanceTimersByTimeAsync(5000);
    expect(recargar).toHaveBeenCalledTimes(1);
    parar();
  });

  it('nunca mientras se manda el pago: espera a que la pieza termine', async () => {
    let termina!: (v: never) => void;
    const { m, recargar, parar } = motor(async () => ({ ok: false as const, message: SESSION_CLOSED }));
    const pago = m.pagar(() => new Promise((r) => (termina = r)));
    await vi.advanceTimersByTimeAsync(2 * MIN);
    expect(m.leer().envio).toBe('mandando');
    expect(recargar).not.toHaveBeenCalled();
    termina('enviado' as never);
    await pago;
    expect(recargar).toHaveBeenCalledTimes(1);
    parar();
  });

  it('si ya se recargó hace poco: no otra vez seguida; cuando se puede, sí', async () => {
    let puede = false;
    const { m, recargar, parar } = motor(async () => ({ ok: false as const, message: SESSION_CLOSED }), { puede: () => puede });
    await m.pagar(async () => 'enviado' as never);
    await vi.advanceTimersByTimeAsync(MIN);
    expect(recargar).not.toHaveBeenCalled();
    puede = true;
    await vi.advanceTimersByTimeAsync(6000);
    expect(recargar).toHaveBeenCalledTimes(1);
    parar();
  });

  it('sin mandar nada: no se le quita la tarjeta que escribe; otro error a medio pago tampoco recarga', async () => {
    const libre = motor(async () => ({ ok: false as const, message: SESSION_CLOSED }));
    await vi.advanceTimersByTimeAsync(10 * MIN);
    expect(libre.recargar).not.toHaveBeenCalled();
    libre.parar();
    const otro = motor(async () => ({ ok: false as const, message: 'Algo salió mal.' }));
    await otro.m.pagar(async () => 'enviado' as never);
    await vi.advanceTimersByTimeAsync(MIN);
    expect(otro.recargar).not.toHaveBeenCalled();
    otro.parar();
  });
});

describe('una consulta colgada', () => {
  it('sin pago mandado: no recarga y no apila otra detrás; al contestar, vuelve a preguntar', async () => {
    let contesta!: (v: never) => void;
    const pedir = vi.fn(() => new Promise<never>((r) => (contesta = r as (v: never) => void)));
    const { m, recargar, parar } = motor(pedir);
    await vi.advanceTimersByTimeAsync(20 * MIN);
    expect(pedir).toHaveBeenCalledTimes(1);
    expect(recargar).not.toHaveBeenCalled();
    contesta({ ok: true, data: compraDe('por_pagar_sin_lugar') } as never);
    await vi.advanceTimersByTimeAsync(20_000);
    expect(pedir).toHaveBeenCalledTimes(2);
    expect(m.leer().envio).toBe('libre');
    parar();
  });

  it('con un pago mandado mientras sigue colgada: la página entera, que es la única que puede preguntar', async () => {
    const pedir = vi.fn(() => new Promise<never>(() => {}));
    const { m, recargar, parar } = motor(pedir);
    await vi.advanceTimersByTimeAsync(MIN);
    await m.pagar(async () => 'enviado' as never);
    expect(recargar).toHaveBeenCalledTimes(1);
    expect(pedir).toHaveBeenCalledTimes(1);
    parar();
  });
});
