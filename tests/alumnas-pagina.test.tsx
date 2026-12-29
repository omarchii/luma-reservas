import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Member } from '@/lib/member';
import type { PermissionKey } from '@/lib/permissions/catalog';
import type { PanelSession } from '@/lib/view-as';

vi.mock('server-only', () => ({}));
const state = vi.hoisted(() => ({
  session: null as (PanelSession & { sessionId: string }) | null,
  lista: [] as unknown[],
  ficha: [] as unknown[],
  e2e: undefined as string | undefined,
}));
vi.mock('@/lib/session', () => ({
  requirePanelSession: async () => state.session,
  getPanelSession: async () => state.session,
  requireMember: async () => state.session && (state.session.viewed ?? state.session.real),
}));
// Las lecturas se simulan: aquí solo se mira qué les pide la página y qué le pasa a la vista.
vi.mock('@/app/panel/alumnas/actions', () => ({
  listaAlumnasAction: async (input: unknown) => {
    state.lista.push(input);
    return { ok: true, data: { cuentas: {}, alumnas: [], dias: { venceAvisoDias: 7, sinVenirDias: 30, renuevaDias: 30 } } };
  },
  fichaAlumnaAction: async (id: string) => {
    state.ficha.push(id);
    return id === 'NoExiste' ? { ok: false, message: 'No encontramos a esa alumna.' } : { ok: true, data: { alumna: { id, name: 'Sofía' } } };
  },
}));
const { NoAccess } = await import('@/components/shell/no-access');
const { AlumnasVista } = await import('@/app/panel/alumnas/alumnas-vista');
const { default: AlumnasPage } = await import('@/app/panel/alumnas/page');

const m = (permissions: PermissionKey[]) => ({ id: 'x', name: 'x', email: 'x@x', role: null, puestoNombre: null, permissions: new Set(permissions) }) as Member;
const abrir = (sp: Record<string, string> = {}) => AlumnasPage({ searchParams: Promise.resolve(sp) });
const ID = 'V1StGXR8Z5jdHi6BmyT9qLwE0aKcPn2f';

beforeEach(() => {
  state.lista = [];
  state.ficha = [];
  vi.unstubAllEnvs();
});

describe('Alumnas sin permiso (spec 3, «Sin acceso»; spec 7: la coach no la ve)', () => {
  it('sin «Ver las alumnas» sale «Sin acceso» y no se lee nada', async () => {
    state.session = { real: m(['clases.ver_propias', 'lista.pasar']), viewed: null, viewAsEnded: false, sessionId: 's' };
    expect((await abrir({ alumna: ID })).type).toBe(NoAccess);
    expect(state.lista).toEqual([]);
    expect(state.ficha).toEqual([]);
  });
  it('en «Ver como» mandan los permisos de la persona vista', async () => {
    state.session = { real: m(['alumnas.ver']), viewed: m(['clases.ver_propias']), viewAsEnded: false, sessionId: 's' };
    expect((await abrir()).type).toBe(NoAccess);
  });
});

describe('Alumnas con permiso: la dirección manda', () => {
  beforeEach(() => {
    state.session = { real: m(['alumnas.ver']), viewed: null, viewAsEnded: false, sessionId: 's' };
  });
  it('pide la lista con el filtro y la búsqueda de la dirección; un filtro que no existe es «Todas»', async () => {
    const el = await abrir({ filtro: 'nada', q: '  kar  ' });
    expect(el.type).toBe(AlumnasVista);
    expect(state.lista).toEqual([{ filtro: 'todas', q: 'kar' }]);
    expect(el.props.direccion).toEqual({ filtro: 'todas', q: 'kar', alumna: null });
    expect(el.props.ficha).toBeNull();
  });
  it('con &alumna= lee su ficha; una que no es alumna deja solo la lista, como sin ficha', async () => {
    const con = await abrir({ filtro: 'sin_venir', alumna: ID });
    expect(con.props.ficha).toEqual({ ok: true, data: { alumna: { id: ID, name: 'Sofía' } } });
    expect(con.props.direccion.alumna).toBe(ID);
    const noEs = await abrir({ filtro: 'sin_venir', alumna: 'NoExiste' });
    expect(noEs.props.ficha).toBeNull();
    expect(noEs.props.direccion).toEqual({ filtro: 'sin_venir', q: '', alumna: null }); // la lista no la toma por abierta
    expect(state.ficha).toEqual([ID, 'NoExiste']);
  });
  it('un id raro no llega al servidor', async () => {
    await abrir({ alumna: '1 or 1=1' });
    expect(state.ficha).toEqual([]);
  });
  it('&fallar= solo en pruebas (E2E=1), nunca fuera', async () => {
    expect((await abrir({ fallar: 'lista' })).props.lista.ok).toBe(true);
    vi.stubEnv('E2E', '1');
    expect((await abrir({ fallar: 'lista' })).props.lista).toEqual({ ok: false, error: 'No pudimos cargar esto.' });
    expect((await abrir({ fallar: 'ficha', alumna: ID })).props.ficha).toEqual({ ok: false, error: 'No pudimos cargar esto.' });
  });
});
