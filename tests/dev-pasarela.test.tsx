import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const conductor = vi.hoisted(() => ({ value: {} as unknown }));
const cargo = vi.hoisted(() => ({ value: null as unknown }));
vi.mock('server-only', () => ({}));
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND');
  },
  useRouter: () => ({ refresh: () => {} }),
}));
vi.mock('@/db', () => ({ db: {} }));
vi.mock('@/lib/pagos/conductores', () => ({ conductorDe: () => conductor.value }));
vi.mock('@/app/dev/pasarela/[ref]/leer', () => ({ cargoSimulado: async () => cargo.value }));

import { CON_MOTIVO, ETIQUETAS, datosDe, leerMonto, mandarAccion } from '@/app/dev/pasarela/[ref]/botones';
import Page from '@/app/dev/pasarela/[ref]/page';
import { MOTIVOS_RECHAZO } from '@/db/schema';
import { ACCIONES_SIMULADO } from '@/lib/pagos/simulado';

const UN_COBRO = {
  ref: 'sim_1',
  kind: 'cobro',
  amountCents: 210000,
  status: 'pendiente',
  paymentId: 'p1',
  refundId: null,
  estadoPago: 'pendiente',
  estadoReembolso: null,
  updatedAt: new Date('2026-12-16T15:00:00Z'),
};
const abrir = (ref = 'sim_1') => Page({ params: Promise.resolve({ ref }) });

// E6: la página de prueba del simulado (spec del dinero §6 e I9).
describe('/dev/pasarela/[ref]', () => {
  beforeEach(() => {
    conductor.value = {};
    cargo.value = UN_COBRO;
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('en producción no existe, aunque el simulado esté configurado (I9)', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    await expect(abrir()).rejects.toThrow('NEXT_NOT_FOUND');
  });

  it('sin el conductor simulado no existe', async () => {
    conductor.value = null;
    await expect(abrir()).rejects.toThrow('NEXT_NOT_FOUND');
  });

  it('una referencia que no existe: 404', async () => {
    cargo.value = null;
    await expect(abrir('sim_no')).rejects.toThrow('NEXT_NOT_FOUND');
  });

  it('enseña el cargo, el selector de motivo y un botón por cada acción del simulado, sin piezas del kit', async () => {
    const html = renderToStaticMarkup(await abrir());
    expect(html).toContain('Pasarela simulada');
    expect(html).toContain('sim_1');
    expect(html).toContain('$2,100');
    expect(html).toContain('210000 centavos');
    expect(html).toContain('pendiente');
    for (const a of ACCIONES_SIMULADO) expect(html).toContain(`>${ETIQUETAS[a]}</button>`);
    expect(html.match(/<button/g) ?? []).toHaveLength(ACCIONES_SIMULADO.length);
    expect(html).toContain('Motivo del rechazo (solo para los dos rechazos)');
    for (const m of MOTIVOS_RECHAZO) expect(html).toContain(`<option value="${m}">${m}</option>`);
    expect(html).not.toContain('data-slot');
  });

  it('una etiqueta por acción, ni una más', () => {
    expect(Object.keys(ETIQUETAS).sort()).toEqual([...ACCIONES_SIMULADO].sort());
  });
});

describe('los botones de la página de prueba', () => {
  it('mandan la acción a la ruta del simulado, con el monto y el motivo solo si los llevan', async () => {
    const f = vi.fn(async () => new Response('{"avisos":[200]}', { status: 200 }));
    expect(await mandarAccion('sim 1', 'otro_monto', { montoCents: 150000 }, f as unknown as typeof fetch)).toEqual({ status: 200, texto: '{"avisos":[200]}' });
    expect(f).toHaveBeenCalledWith('/api/pagos/simulado/sim%201', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ accion: 'otro_monto', montoCents: 150000 }),
    });
    await mandarAccion('sim_1', 'pagar', {}, f as unknown as typeof fetch);
    expect(f).toHaveBeenLastCalledWith('/api/pagos/simulado/sim_1', expect.objectContaining({ body: JSON.stringify({ accion: 'pagar' }) }));
    await mandarAccion('sim_1', 'rechazar', { motivo: 'fondos' }, f as unknown as typeof fetch);
    expect(f).toHaveBeenLastCalledWith('/api/pagos/simulado/sim_1', expect.objectContaining({ body: JSON.stringify({ accion: 'rechazar', motivo: 'fondos' }) }));
  });

  it('el motivo solo viaja con los dos rechazos; el monto, con la acción que sea', () => {
    expect(CON_MOTIVO).toEqual(['rechazar_intento', 'rechazar']);
    expect(datosDe('rechazar', null, 'fondos')).toEqual({ motivo: 'fondos' });
    expect(datosDe('rechazar_intento', 5000, 'banco')).toEqual({ montoCents: 5000, motivo: 'banco' });
    expect(datosDe('pagar', null, 'fondos')).toEqual({});
    expect(datosDe('otro_monto', 150000, null)).toEqual({ montoCents: 150000 });
    expect(datosDe('rechazar', null, null)).toEqual({});
  });

  it('enseñan lo que contestó la ruta, aunque sea un error', async () => {
    const f = vi.fn(async () => new Response('', { status: 404 }));
    expect(await mandarAccion('sim_1', 'pagar', {}, f as unknown as typeof fetch)).toEqual({ status: 404, texto: '' });
  });

  it('el monto va en centavos enteros; vacío es «sin monto»', () => {
    expect(leerMonto('')).toEqual({ montoCents: null, mal: false });
    expect(leerMonto(' 150000 ')).toEqual({ montoCents: 150000, mal: false });
    expect(leerMonto('1500.50')).toEqual({ montoCents: null, mal: true });
    expect(leerMonto('0')).toEqual({ montoCents: null, mal: true });
    expect(leerMonto('abc')).toEqual({ montoCents: null, mal: true });
  });
});
