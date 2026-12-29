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
const lee = vi.hoisted(() => vi.fn(async (): Promise<ActionResult<string[]>> => ({ ok: true, data: [] })));
vi.mock('@/lib/equipo/sesion', async (real) => ({ ...(await real<typeof import('@/lib/equipo/sesion')>()), runEquipoRead: lee }));
const { NoAccess } = await import('@/components/shell/no-access');
const { leer } = await import('@/app/panel/reportes/leer');
const { default: ReporteClasesPage } = await import('@/app/panel/reportes/clases/page');

const m = (permissions: PermissionKey[]) => ({ id: 'x', name: 'x', email: 'x@x', role: null, puestoNombre: null, permissions: new Set(permissions) }) as Member;
const abrir = async (real: PermissionKey[], viewed: PermissionKey[] | null = null) => {
  lee.mockClear();
  state.session = { real: m(real), viewed: viewed && m(viewed), viewAsEnded: false, sessionId: 's' };
  return (await ReporteClasesPage({ searchParams: Promise.resolve({}) })).type;
};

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
  it('con los dos, entra y lee los meses', async () => {
    expect(await abrir(['reportes.ver', 'clases.ver_todas'])).not.toBe(NoAccess);
    expect(lee).toHaveBeenCalledTimes(1);
  });
});
