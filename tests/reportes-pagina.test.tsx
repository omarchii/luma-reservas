import type { ReactElement } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { ActionResult } from '@/lib/action-result';
import type { Member } from '@/lib/member';
import type { PermissionKey } from '@/lib/permissions/catalog';
import type { PanelSession } from '@/lib/view-as';

// La página lee la sesión de Next: aquí se simula. Sin permiso no debe leer ningún reporte.
vi.mock('server-only', () => ({}));
const state = vi.hoisted(() => ({ session: null as (PanelSession & { sessionId: string }) | null }));
vi.mock('@/lib/session', () => ({
  requirePanelSession: async () => state.session,
  getPanelSession: async () => state.session,
  requireMember: async () => state.session && (state.session.viewed ?? state.session.real),
}));
const lee = vi.hoisted(() => vi.fn<(fn: unknown, nombre: string) => Promise<ActionResult<unknown>>>(async () => ({ ok: true, data: [] })));
vi.mock('@/lib/equipo/sesion', async (real) => ({ ...(await real<typeof import('@/lib/equipo/sesion')>()), runEquipoRead: lee }));
const { NoAccess } = await import('@/components/shell/no-access');
const { CabezaDeClases } = await import('@/app/panel/reportes/clases/clases-vista');
const { leer } = await import('@/app/panel/reportes/leer');
const { default: ReporteClasesPage } = await import('@/app/panel/reportes/clases/page');

const conClases = (clases: number) => ({ total: { clases } });
const m = (permissions: PermissionKey[]) => ({ id: 'x', name: 'x', email: 'x@x', role: null, puestoNombre: null, permissions: new Set(permissions) }) as Member;
const pagina = async (real: PermissionKey[], viewed: PermissionKey[] | null = null, viewAsEnded = false) => {
  lee.mockClear();
  state.session = { real: m(real), viewed: viewed && m(viewed), viewAsEnded, sessionId: 's' };
  return ReporteClasesPage({ searchParams: Promise.resolve({}) });
};
const abrir = async (...a: Parameters<typeof pagina>) => (await pagina(...a)).type;

describe('leer una parte', () => {
  it('da lo leído; si no se pudo, truena con su mensaje (lo pinta `error.tsx`)', async () => {
    lee.mockResolvedValueOnce({ ok: true, data: ['a'] });
    await expect(leer(async () => ['a'], 'x')).resolves.toEqual(['a']);
    lee.mockResolvedValueOnce({ ok: false, message: 'Algo salió mal.' });
    await expect(leer(async () => ['a'], 'x')).rejects.toThrow('Algo salió mal.');
  });
});

describe('Reportes › Clases pide sus dos permisos', () => {
  it('con uno solo sale «Sin acceso», sin leer nada', async () => {
    expect(await abrir(['reportes.ver'])).toBe(NoAccess);
    expect(await abrir(['clases.ver_todas'])).toBe(NoAccess);
    expect(lee).not.toHaveBeenCalled();
  });
  it('en «Ver como» mandan los de la persona vista', async () => {
    expect(await abrir(['reportes.ver', 'clases.ver_todas'], ['reportes.ver'])).toBe(NoAccess);
    expect(lee).not.toHaveBeenCalled();
  });
  it('con los dos, entra y lee los meses y el reporte, una vez cada uno', async () => {
    lee.mockResolvedValue({ ok: true, data: conClases(1) });
    expect(await abrir(['reportes.ver', 'clases.ver_todas'])).not.toBe(NoAccess);
    expect(lee.mock.calls.map((c) => c[1])).toEqual(['mesesDeReportes', 'reporteClases']);
  });
});

describe('la cabeza de Clases sabe si hay qué bajar', () => {
  /** Lo que la página le pasa a la cabeza. */
  const cabeza = async (clases: number, ...a: Parameters<typeof pagina>) => {
    lee.mockResolvedValue({ ok: true, data: conClases(clases) });
    const hijos = ((await pagina(...a)) as ReactElement<{ children: ReactElement<{ children: ReactElement<Record<string, unknown>>[] }> }>).props.children.props.children;
    const { boton, hayClases } = hijos.find((h) => h.type === CabezaDeClases)!.props;
    return [boton, hayClases];
  };
  const TODOS: PermissionKey[] = ['reportes.ver', 'reportes.exportar', 'clases.ver_todas'];
  it('sin clases dadas no hay qué bajar; sin «Exportar a Excel» no hay botón', async () => {
    expect(await cabeza(3, TODOS)).toEqual(['baja', true]);
    expect(await cabeza(0, TODOS)).toEqual(['baja', false]);
    expect(await cabeza(3, ['reportes.ver', 'clases.ver_todas'])).toEqual(['no', true]);
  });
  it('con «Ver como», apagado: mandan los permisos de la persona vista; si ya venció, también', async () => {
    expect(await cabeza(3, TODOS, TODOS)).toEqual(['apagado', true]);
    expect(await cabeza(3, TODOS, ['reportes.ver', 'clases.ver_todas'])).toEqual(['no', true]);
    expect(await cabeza(3, TODOS, null, true)).toEqual(['apagado', true]);
  });
});
