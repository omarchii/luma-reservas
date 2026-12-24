import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ActionResult } from '@/lib/action-result';

/*
 * «Ya lo revisé» (T4): guardado, o ya la revisó otra persona (`conflict`), la página vuelve a pedir sus datos para que la
 * cosa salga en «Ya revisado» (revisión de T4, 4). Lo demás (un error, «Ver como») no cambia nada: no se refresca.
 */

const state = vi.hoisted(() => ({ revalidados: [] as string[], respuesta: { ok: true, data: undefined } as ActionResult<unknown> }));
vi.mock('server-only', () => ({}));
vi.mock('@/db', () => ({ db: {} }));
vi.mock('next/cache', () => ({ revalidatePath: (p: string) => state.revalidados.push(p) }));
vi.mock('@/lib/dinero/revisar', () => ({ porRevisar: vi.fn(), yaRevisadas: vi.fn(), yaLoRevise: vi.fn() }));
vi.mock('@/lib/dinero/devuelto-fuera', () => ({ anotarDevueltoFuera: vi.fn() }));
vi.mock('@/lib/equipo/sesion', async (original) => ({
  ...(await original<typeof import('@/lib/equipo/sesion')>()),
  runEquipoAction: async () => state.respuesta,
}));

const { anotarDevueltoAccion, yaLoReviseAccion } = await import('@/app/panel/por-revisar/actions');

beforeEach(() => {
  state.revalidados = [];
});

describe('«Ya lo revisé» refresca la página', () => {
  it('guardado: «Por revisar» y el Inicio', async () => {
    state.respuesta = { ok: true, data: undefined };
    await yaLoReviseAccion({ id: 'c1', nota: 'x' });
    expect(state.revalidados).toEqual(['/panel/por-revisar', '/panel']);
  });

  it('ya la revisó otra persona: también, para que salga en «Ya revisado»', async () => {
    state.respuesta = { ok: false, message: 'Ximena ya lo revisó.', code: 'conflict' };
    expect(await yaLoReviseAccion({ id: 'c1', nota: 'x' })).toEqual(state.respuesta);
    expect(state.revalidados).toEqual(['/panel/por-revisar', '/panel']);
  });

  it('otro error: no', async () => {
    state.respuesta = { ok: false, message: 'Estás viendo como otra persona.' };
    await yaLoReviseAccion({ id: 'c1', nota: 'x' });
    expect(state.revalidados).toEqual([]);
  });
});

describe('anotar lo ya devuelto refresca la página', () => {
  const REFRESCA = ['/panel/por-revisar', '/panel'];
  it.each<[string, ActionResult<unknown>, string[]]>([
    ['anotado todo', { ok: true, data: { tipo: 'anotado', anotadoCents: 5, devueltoCents: 5, faltaCents: 0, folios: ['D-0001'] } }, REFRESCA],
    ['anotada una parte', { ok: true, data: { tipo: 'anotado', anotadoCents: 5, devueltoCents: 5, faltaCents: 5, folios: ['D-0001'] } }, REFRESCA],
    ['ya la revisó otra persona', { ok: false, message: 'Ximena ya lo revisó.', code: 'conflict' }, REFRESCA],
    ['la pasarela no la tiene', { ok: true, data: { tipo: 'sin_devolver' } }, []],
    ['no cuadra: entró un contracargo', { ok: true, data: { tipo: 'no_cuadra', motivo: 'contracargo' } }, REFRESCA],
    ['no cuadra: una se regresó', { ok: true, data: { tipo: 'no_cuadra', motivo: 'revertido' } }, REFRESCA],
    ['no cuadra el monto', { ok: true, data: { tipo: 'no_cuadra', motivo: 'monto' } }, []],
    ['no contestó', { ok: true, data: { tipo: 'sin_respuesta' } }, []],
    ['otro error', { ok: false, message: 'Estás viendo como otra persona.' }, []],
  ])('%s', async (_caso, respuesta, esperado) => {
    state.respuesta = respuesta;
    expect(await anotarDevueltoAccion({ id: 'c1' })).toEqual(respuesta);
    expect(state.revalidados).toEqual(esperado);
  });
});
