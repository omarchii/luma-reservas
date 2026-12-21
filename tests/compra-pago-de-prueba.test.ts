import { describe, expect, it, vi } from 'vitest';
import { leerPedidoDePrueba, muestraPiezaDePrueba, pagoDePrueba, type DepsDePrueba } from '@/lib/compra/pago-de-prueba';
import { AccionSimuladaError } from '@/lib/pagos/simulado';

/*
 * La pieza de prueba del simulado dentro de Pago (T3 paso 5, respuesta 2 del usuario): falla cerrada y nunca dice cómo
 * quedó la compra (eso lo pregunta la pantalla al servidor).
 */

const deps = (x: Partial<DepsDePrueba> = {}): DepsDePrueba => ({
  produccion: false,
  simuladoPrendido: true,
  refDe: vi.fn(async () => 'sim_1'),
  mover: vi.fn(async () => ({ avisos: [200] })),
  ...x,
});

describe('leerPedidoDePrueba', () => {
  it('solo pagar, no pasa (con motivo) y que venza', () => {
    expect(leerPedidoDePrueba({ accion: 'pagar' })).toEqual({ accion: 'pagar' });
    expect(leerPedidoDePrueba({ accion: 'vencer' })).toEqual({ accion: 'vencer' });
    expect(leerPedidoDePrueba({ accion: 'rechazar_intento', motivo: 'fondos' })).toEqual({ accion: 'rechazar_intento', motivo: 'fondos' });
    expect(leerPedidoDePrueba({ accion: 'reembolso_hecho' })).toBeNull();
    expect(leerPedidoDePrueba({ accion: 'pagar', motivo: 'fondos' })).toBeNull();
    expect(leerPedidoDePrueba({ accion: 'rechazar_intento', motivo: 'inventado' })).toBeNull();
    expect(leerPedidoDePrueba('pagar')).toBeNull();
  });
});

describe('pagoDePrueba', () => {
  it('mueve el simulado del pago de su compra', async () => {
    const d = deps();
    expect(await pagoDePrueba(d, { accion: 'rechazar_intento', motivo: 'fondos' })).toBe(true);
    expect(d.mover).toHaveBeenCalledWith('sim_1', { accion: 'rechazar_intento', motivo: 'fondos' });
  });
  it('en producción no hace nada, ni pregunta por la compra', async () => {
    const d = deps({ produccion: true });
    expect(await pagoDePrueba(d, { accion: 'pagar' })).toBe(false);
    expect(d.refDe).not.toHaveBeenCalled();
    expect(d.mover).not.toHaveBeenCalled();
  });
  it('sin el simulado prendido, nada', async () => {
    const d = deps({ simuladoPrendido: false });
    expect(await pagoDePrueba(d, { accion: 'pagar' })).toBe(false);
    expect(d.mover).not.toHaveBeenCalled();
  });
  it('con una compra ajena o sin pago pendiente, nada', async () => {
    const d = deps({ refDe: async () => null });
    expect(await pagoDePrueba(d, { accion: 'pagar' })).toBe(false);
    expect(d.mover).not.toHaveBeenCalled();
  });
  it('si el simulado no la deja (antes de mover nada), false', async () => {
    const d = deps({ mover: async () => Promise.reject(new AccionSimuladaError('no va', 409)) });
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(await pagoDePrueba(d, { accion: 'pagar' })).toBe(false);
  });
  it('otro error pudo venir después de moverlo: se lanza, no dice que no salió', async () => {
    const d = deps({ mover: async () => Promise.reject(new Error('se cayó al mandar el aviso')) });
    await expect(pagoDePrueba(d, { accion: 'pagar' })).rejects.toThrow('se cayó');
  });
});

describe('muestraPiezaDePrueba (M4)', () => {
  it('solo fuera de producción, con el simulado prendido y con el pago pendiente del simulado', () => {
    expect(muestraPiezaDePrueba({ produccion: false, simuladoPrendido: true, proveedorPendiente: 'simulado' })).toBe(true);
    expect(muestraPiezaDePrueba({ produccion: true, simuladoPrendido: true, proveedorPendiente: 'simulado' })).toBe(false);
    expect(muestraPiezaDePrueba({ produccion: false, simuladoPrendido: false, proveedorPendiente: 'simulado' })).toBe(false);
    expect(muestraPiezaDePrueba({ produccion: false, simuladoPrendido: true, proveedorPendiente: 'conekta' })).toBe(false);
    expect(muestraPiezaDePrueba({ produccion: false, simuladoPrendido: true, proveedorPendiente: null })).toBe(false);
  });
});
