import { beforeEach, describe, expect, it, vi } from 'vitest';
import { montar } from './helpers/ganchos';

/*
 * «Cerrar sesión» de la alumna: los toques de antes de que React tome la página se repiten seguidos, sin pintar en medio, así
 * que `leaving` todavía no lo sabe el segundo (revisión de los arreglos de U4). Solo sale una petición.
 */
const state = vi.hoisted(() => ({ salir: vi.fn() }));
vi.mock('react', async (o) => ({ ...(await o<typeof import('react')>()), ...(await import('./helpers/ganchos')).ganchos }));
vi.mock('@/lib/alumna-auth-client', () => ({ alumnaAuthClient: { signOut: state.salir } }));
vi.mock('@/components/alumna/avisos/push-cliente', () => ({ setBadge: vi.fn() }));

const { useAlumnaSignOut } = await import('@/components/alumna/use-sign-out');
type Salida = ReturnType<typeof useAlumnaSignOut>;

const ir = vi.fn();
beforeEach(() => {
  state.salir.mockReset();
  ir.mockReset();
  vi.stubGlobal('window', { location: { replace: ir } });
});

describe('useAlumnaSignOut', () => {
  it('dos toques seguidos sin pintar en medio: una sola salida', async () => {
    state.salir.mockResolvedValue({ error: null });
    const v = montar(() => useAlumnaSignOut());
    const { signOut } = v.arbol as Salida;
    await Promise.all([signOut(), signOut()]);
    expect(state.salir).toHaveBeenCalledTimes(1);
    expect(ir).toHaveBeenCalledExactlyOnceWith('/');
    v.quitar();
  });

  it('si falla, se puede volver a intentar', async () => {
    state.salir.mockRejectedValueOnce(new Error('sin red')).mockResolvedValueOnce({ error: null });
    const v = montar(() => useAlumnaSignOut());
    await (v.arbol as Salida).signOut();
    await Promise.resolve();
    expect(v.arbol).toMatchObject({ leaving: false, failed: 'red' });
    await (v.arbol as Salida).signOut();
    expect(state.salir).toHaveBeenCalledTimes(2);
    expect(ir).toHaveBeenCalledTimes(1);
    v.quitar();
  });
});
