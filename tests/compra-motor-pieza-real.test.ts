import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/app/alumna/_acciones/compra', () => ({ revisarCompraAccion: vi.fn() }));

import { crearMotor } from '@/components/alumna/compra/use-revisar-compra';
import type { CompraParaAlumna } from '@/lib/compra/leer';

/* Lo que la pieza real pide del motor de Pago: no quitársela a medio pago, y enterarse de un pago que no salió de nuestro botón. */

const T0 = Date.parse('2026-12-09T15:00:00.000Z');
const PIEZA = { tipo: 'embebido', datos: { checkoutRequestId: 'c', llavePublica: 'k', locale: 'es' } };
const compraDe = (estado: CompraParaAlumna['vista']['estado'], pantalla: unknown = null) =>
  ({ saleId: 's', vista: { estado, lugarHasta: null, revisandoLugar: false }, pantalla, pagoId: 'p1', lugar: null, vence: new Date(T0 + 25 * 60_000) }) as unknown as CompraParaAlumna;
type Pedir = Parameters<typeof crearMotor>[1]['pedir'];
function motor(pedir: Pedir, volvio: { desde: number; vigente: boolean } | null = null) {
  const marcar = vi.fn();
  const recargar = vi.fn();
  const m = crearMotor({ inicial: compraDe('por_pagar_sin_lugar', PIEZA), ahora: new Date(T0).toISOString(), volvio, piezaAbierta: true }, { pedir, recargar, haySenal: () => true, puedeRecargar: () => true, marcar });
  return { m, marcar, recargar, parar: m.montar() };
}
const bien = (c: CompraParaAlumna) => ({ ok: true as const, data: c });

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(T0);
});
afterEach(() => vi.useRealTimers());

describe('Mientras la pieza manda el pago', () => {
  it('«Confirmando» no se la quita (el banco puede estar verificando ahí dentro); al terminar, sí', async () => {
    const { m, parar } = motor(async () => bien(compraDe('confirmando')));
    let termina!: (v: 'enviado') => void;
    const pago = m.pagar(() => new Promise((r) => (termina = r)));
    await vi.advanceTimersByTimeAsync(45_000);
    expect(m.leer().compra.vista.estado).toBe('por_pagar_sin_lugar');
    expect(m.leer().compra.pantalla).toEqual(PIEZA);
    expect(m.leer().envio).toBe('mandando');
    termina('enviado');
    await pago;
    expect(m.leer().compra.vista.estado).toBe('confirmando');
    parar();
  });
  it('pagada: la página entera, sin esperar a la pieza', async () => {
    const { m, recargar, parar } = motor(async () => bien(compraDe('pagada_sin_clase')));
    void m.pagar(() => new Promise(() => undefined));
    await vi.advanceTimersByTimeAsync(15_000);
    expect(recargar).toHaveBeenCalledTimes(1);
    parar();
  });
});

describe('Un pago que no salió de nuestro botón', () => {
  it('se marca y se pregunta como vuelta de pagar, y «Pagar» no vuelve hasta saber', async () => {
    let contesta!: (v: never) => void;
    const pedir = vi.fn<Pedir>(() => new Promise((r) => (contesta = r as never)));
    const { m, marcar, parar } = motor(pedir);
    m.pagoSolo();
    expect(m.leer().envio).toBe('por_saber');
    expect(marcar).toHaveBeenLastCalledWith(T0);
    await vi.advanceTimersByTimeAsync(0);
    expect(pedir).toHaveBeenLastCalledWith(true, false);
    contesta(bien(compraDe('no_paso')) as never);
    await vi.advanceTimersByTimeAsync(0);
    expect(m.leer().envio).toBe('libre');
    parar();
  });
  it('mientras la pieza lo manda: no hace nada, ella dirá', async () => {
    const pedir = vi.fn<Pedir>(() => new Promise(() => undefined));
    const { m, parar } = motor(pedir);
    void m.pagar(() => new Promise(() => undefined));
    m.pagoSolo();
    await vi.advanceTimersByTimeAsync(0);
    expect(m.leer().envio).toBe('mandando');
    expect(pedir).not.toHaveBeenCalled();
    parar();
  });
  it('con otro por saber: la consulta que ya salió no lo cuenta, y se pregunta otra vez', async () => {
    const respuestas: ((v: never) => void)[] = [];
    const pedir = vi.fn<Pedir>(() => new Promise((r) => void respuestas.push(r as never)));
    const { m, parar } = motor(pedir);
    m.pagoSolo();
    m.pagoSolo();
    respuestas[0](bien(compraDe('no_paso')) as never);
    await vi.advanceTimersByTimeAsync(0);
    expect(m.leer().envio).toBe('por_saber');
    expect(pedir).toHaveBeenCalledTimes(2);
    respuestas[1](bien(compraDe('no_paso')) as never);
    await vi.advanceTimersByTimeAsync(0);
    expect(m.leer().envio).toBe('libre');
    parar();
  });
  it('durante «revisando»: la respuesta que ya venía en camino es de antes y no libera «Pagar»', async () => {
    const respuestas: ((v: never) => void)[] = [];
    const pedir = vi.fn<Pedir>(() => new Promise((r) => void respuestas.push(r as never)));
    const { m, parar } = motor(pedir, { desde: T0 - 200_000, vigente: false });
    await vi.advanceTimersByTimeAsync(0);
    expect(m.leer().envio).toBe('revisando');
    m.pagoSolo();
    respuestas[0](bien(compraDe('por_pagar_sin_lugar')) as never);
    await vi.advanceTimersByTimeAsync(0);
    expect(m.leer().envio).toBe('por_saber');
    respuestas[1](bien(compraDe('no_paso')) as never);
    await vi.advanceTimersByTimeAsync(0);
    expect(m.leer().envio).toBe('libre');
    parar();
  });
});
