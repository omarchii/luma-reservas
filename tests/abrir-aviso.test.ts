import { beforeEach, describe, expect, it, vi } from 'vitest';

/*
 * Tocar un aviso que lleva a la pantalla donde ya se está volvía a montar el panel y borraba lo escrito sin preguntar:
 * la acción hacía `redirect()` a la misma dirección y Next la monta otra vez. Ahora la acción solo marca y devuelve a
 * dónde ir; el cliente navega por `pedirSalir` («¿Salir sin guardar?» si hay algo escrito) y, si ya está ahí, no navega.
 */

const state = vi.hoisted(() => ({
  session: { real: { id: 'yo' }, viewed: null as { id: string } | null, viewAsEnded: false },
  revalidados: [] as unknown[][],
  redirigio: [] as string[],
  marco: [] as string[],
  href: '/panel/equipo/solicitudes/abc' as string | null,
}));
vi.mock('server-only', () => ({}));
vi.mock('@/db', () => ({ db: {} }));
vi.mock('@/lib/session', () => ({ requirePanelSession: async () => state.session }));
vi.mock('next/cache', () => ({ revalidatePath: (...a: unknown[]) => state.revalidados.push(a) }));
vi.mock('next/navigation', () => ({
  redirect: (to: string) => {
    state.redirigio.push(to);
    throw new Error('NEXT_REDIRECT');
  },
}));
vi.mock('@/lib/notifications/service', () => ({
  markRead: async (_db: unknown, quien: string) => {
    state.marco.push(quien);
    return state.href;
  },
  notificationHref: async () => state.href,
  markAllRead: async () => {},
  listNotifications: async () => [],
}));

const { openNotificationAction } = await import('@/app/panel/avisos/actions');
const { irAlAviso } = await import('@/app/panel/avisos/ir-al-aviso');

beforeEach(() => {
  state.session = { real: { id: 'yo' }, viewed: null, viewAsEnded: false };
  state.revalidados = [];
  state.redirigio = [];
  state.marco = [];
  state.href = '/panel/equipo/solicitudes/abc';
});

describe('openNotificationAction', () => {
  it('marca el aviso y devuelve a dónde lleva, sin redirigir', async () => {
    await expect(openNotificationAction('a1')).resolves.toBe('/panel/equipo/solicitudes/abc');
    expect(state.redirigio).toEqual([]);
    expect(state.marco).toEqual(['yo']);
    expect(state.revalidados).toEqual([['/panel', 'layout']]);
  });
  it('un aviso que ya no existe lleva a Avisos', async () => {
    state.href = null;
    await expect(openNotificationAction('a1')).resolves.toBe('/panel/avisos');
    expect(state.redirigio).toEqual([]);
  });
  it('fuera del panel no lleva: al Inicio del panel', async () => {
    state.href = 'https://otro.sitio/x';
    await expect(openNotificationAction('a1')).resolves.toBe('/panel');
  });
  it('en «Ver como» solo dice a dónde, sin marcar ni refrescar', async () => {
    state.session = { real: { id: 'yo' }, viewed: { id: 'ella' }, viewAsEnded: false };
    await expect(openNotificationAction('a1')).resolves.toBe('/panel/equipo/solicitudes/abc');
    expect(state.marco).toEqual([]);
    expect(state.revalidados).toEqual([]);
  });
  it('si «Ver como» terminó solo, no marca pero refresca: la pantalla deja de ser la de la otra persona aunque no se navegue', async () => {
    state.session = { real: { id: 'yo' }, viewed: null, viewAsEnded: true };
    state.href = null;
    await expect(openNotificationAction('a1')).resolves.toBe('/panel/avisos');
    expect(state.marco).toEqual([]);
    expect(state.revalidados).toEqual([['/panel', 'layout']]);
  });
});

describe('irAlAviso', () => {
  const aqui = 'http://localhost:3000/panel/equipo/solicitudes/abc';
  const pruebas = (pregunta: boolean) => {
    const llamadas: string[] = [];
    let salida: (() => void) | null = null;
    return {
      llamadas,
      salir: () => salida?.(),
      deps: {
        pedirSalir: (s: () => void) => {
          llamadas.push('pregunta');
          if (pregunta) salida = s;
          return pregunta;
        },
        ir: (to: string) => llamadas.push(`ir ${to}`),
      },
    };
  };

  it('si ya está ahí, no navega ni pregunta (no se vuelve a montar la pantalla)', () => {
    const p = pruebas(true);
    irAlAviso('/panel/equipo/solicitudes/abc', aqui, p.deps);
    irAlAviso('/panel/equipo/solicitudes/abc#x', aqui, p.deps);
    expect(p.llamadas).toEqual([]);
  });
  it('a otro lado, sin nada escrito, va directo', () => {
    const p = pruebas(false);
    irAlAviso('/panel/alumnas', aqui, p.deps);
    expect(p.llamadas).toEqual(['pregunta', 'ir /panel/alumnas']);
  });
  it('a otro lado, con algo escrito, pregunta y va solo si confirman', () => {
    const p = pruebas(true);
    irAlAviso('/panel/alumnas', aqui, p.deps);
    expect(p.llamadas).toEqual(['pregunta']);
    p.salir();
    expect(p.llamadas).toEqual(['pregunta', 'ir /panel/alumnas']);
  });
  it('la misma ruta con otra búsqueda cuenta como salir (como un enlace)', () => {
    const p = pruebas(true);
    irAlAviso('/panel/equipo/solicitudes/abc?ver=1', aqui, p.deps);
    expect(p.llamadas).toEqual(['pregunta']);
  });
});
