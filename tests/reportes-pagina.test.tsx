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
const { CabezaDePaquetes } = await import('@/app/panel/reportes/paquetes/paquetes-reporte-vista');
const { default: ReportePaquetesPage } = await import('@/app/panel/reportes/paquetes/page');

const conClases = (clases: number) => ({ total: { clases } });
const m = (permissions: PermissionKey[]) => ({ id: 'x', name: 'x', email: 'x@x', role: null, puestoNombre: null, permissions: new Set(permissions) }) as Member;
const entra = (real: PermissionKey[], viewed: PermissionKey[] | null = null, viewAsEnded = false) => {
  lee.mockClear();
  state.session = { real: m(real), viewed: viewed && m(viewed), viewAsEnded, sessionId: 's' };
};
const pagina = async (...a: Parameters<typeof entra>) => {
  entra(...a);
  return ReporteClasesPage({ searchParams: Promise.resolve({}) });
};
type Hijos = ReactElement<{ children: ReactElement<{ children: ReactElement<Record<string, unknown>>[] }> }>;
/** Lo que una página le pasa a su cabeza. */
const deLaCabeza = (pagina: ReactElement, cabeza: unknown) => (pagina as Hijos).props.children.props.children.find((h) => h.type === cabeza)!.props;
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
  const cabeza = async (clases: number, ...a: Parameters<typeof pagina>) => {
    lee.mockResolvedValue({ ok: true, data: conClases(clases) });
    const { boton, hayClases } = deLaCabeza(await pagina(...a), CabezaDeClases);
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

describe('la cabeza de Paquetes pide sus permisos para bajar', () => {
  const boton = async (...a: Parameters<typeof entra>) => {
    entra(...a);
    lee.mockResolvedValue({ ok: true, data: [] });
    return deLaCabeza(await ReportePaquetesPage({ searchParams: Promise.resolve({}) }), CabezaDePaquetes).boton;
  };
  const TODOS: PermissionKey[] = ['reportes.ver', 'reportes.exportar', 'alumnas.ver'];
  it('con «Exportar a Excel» se baja; sin él no hay botón, y el permiso de Clases no hace falta', async () => {
    expect(await boton(TODOS)).toBe('baja');
    expect(await boton(['reportes.ver', 'alumnas.ver', 'clases.ver_todas'])).toBe('no');
  });
  it('con «Ver como», apagado: mandan los permisos de la persona vista; si ya venció, también', async () => {
    expect(await boton(TODOS, TODOS)).toBe('apagado');
    expect(await boton(TODOS, ['reportes.ver', 'alumnas.ver'])).toBe('no');
    expect(await boton(TODOS, null, true)).toBe('apagado');
  });
});
