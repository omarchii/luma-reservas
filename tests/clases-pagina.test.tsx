import { describe, expect, it, vi } from 'vitest';
import type { Member } from '@/lib/member';
import type { PermissionKey } from '@/lib/permissions/catalog';
import type { PanelSession } from '@/lib/view-as';

// La página importa las acciones (y ellas `ventana.ts`, con `server-only`) y lee la sesión de Next: aquí se simulan.
vi.mock('server-only', () => ({}));
const state = vi.hoisted(() => ({ session: null as (PanelSession & { sessionId: string }) | null }));
vi.mock('@/lib/session', () => ({
  requirePanelSession: async () => state.session,
  getPanelSession: async () => state.session,
  requireMember: async () => state.session && (state.session.viewed ?? state.session.real),
}));
const { NoAccess } = await import('@/components/shell/no-access');
const { default: ClasesPage } = await import('@/app/panel/clases/page');

const m = (permissions: PermissionKey[]) => ({ id: 'x', name: 'x', email: 'x@x', role: null, puestoNombre: null, permissions: new Set(permissions) }) as Member;
const abrir = () => ClasesPage({ searchParams: Promise.resolve({}) });

describe('Clases sin permiso (spec 3, «Sin acceso»)', () => {
  it('sin ver clases sale «Sin acceso»', async () => {
    state.session = { real: m(['alumnas.ver', 'ajustes.ver']), viewed: null, viewAsEnded: false, sessionId: 's' };
    expect((await abrir()).type).toBe(NoAccess);
  });
  it('en «Ver como» mandan los permisos de la persona vista', async () => {
    state.session = { real: m(['clases.ver_todas']), viewed: m(['alumnas.ver']), viewAsEnded: false, sessionId: 's' };
    expect((await abrir()).type).toBe(NoAccess);
  });
});
