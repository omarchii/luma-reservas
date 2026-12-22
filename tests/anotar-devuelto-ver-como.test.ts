import { describe, expect, it, vi } from 'vitest';

/* Anotar lo ya devuelto guarda dinero: en «Ver como» no llega al servicio, ni con un id raro (`runEquipoAction`). */
const state = vi.hoisted(() => ({ viendo: true, servicio: vi.fn(async () => ({ tipo: 'sin_devolver' as const })) }));
vi.mock('server-only', () => ({}));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/db', () => ({ db: {} }));
vi.mock('@/lib/dinero/devuelto-fuera', () => ({ anotarDevueltoFuera: state.servicio }));
vi.mock('@/lib/session', () => ({
  requirePanelSession: async () => {
    const real = { id: 'g', name: 'Gerencia', role: 'duena', permissions: new Set(['caja.reembolsar', 'caja.ingresos']) };
    return { real, viewed: state.viendo ? { ...real, id: 'r', name: 'Recepción' } : null };
  },
}));
vi.mock('@/lib/equipo/acceso', async (original) => ({
  ...(await original<typeof import('@/lib/equipo/acceso')>()),
  comoEquipo: async (_db: unknown, m: object) => ({ ...m, coachId: null }),
}));

const { anotarDevueltoAccion } = await import('@/app/panel/por-revisar/actions');
const ID = '00000000-0000-4000-8000-000000000a01';

describe('anotarDevueltoAccion', () => {
  it('en «Ver como» se niega sin llegar al servicio', async () => {
    state.viendo = true;
    expect(await anotarDevueltoAccion({ id: ID })).toMatchObject({ ok: false });
    expect(state.servicio).not.toHaveBeenCalled();
  });

  it('con la cuenta propia llega con el id; un id raro, no', async () => {
    state.viendo = false;
    expect(await anotarDevueltoAccion({ id: 'x' })).toMatchObject({ ok: false });
    expect(state.servicio).not.toHaveBeenCalled();
    expect(await anotarDevueltoAccion({ id: ID })).toEqual({ ok: true, data: { tipo: 'sin_devolver' } });
    expect(state.servicio).toHaveBeenCalledWith({}, expect.objectContaining({ id: 'g' }), { id: ID }, expect.any(Date));
  });
});
