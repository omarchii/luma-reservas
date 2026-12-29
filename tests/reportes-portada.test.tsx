import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PORTADA } from '@/app/panel/muestrario/reportes/datos-portada';
import { PortadaVista, type PortadaVistaProps } from '@/app/panel/reportes/portada-vista';
import type { Member } from '@/lib/member';
import type { PermissionKey } from '@/lib/permissions/catalog';
import type { PanelSession } from '@/lib/view-as';

vi.mock('server-only', () => ({}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }), useSearchParams: () => new URLSearchParams() }));
const state = vi.hoisted(() => ({ session: null as (PanelSession & { sessionId: string }) | null }));
vi.mock('@/lib/session', () => ({
  requirePanelSession: async () => state.session,
  getPanelSession: async () => state.session,
  requireMember: async () => state.session && (state.session.viewed ?? state.session.real),
}));
// Cada lectura de la página: su nombre, si falla, y cuántas van a la vez.
const lecturas = vi.hoisted(() => ({ pedidas: [] as string[], fallan: [] as string[], ahora: 0, aLaVez: 0 }));
vi.mock('@/lib/equipo/sesion', async (real) => ({
  ...(await real<typeof import('@/lib/equipo/sesion')>()),
  runEquipoRead: async (_fn: unknown, nombre: string) => {
    lecturas.pedidas.push(nombre);
    lecturas.aLaVez = Math.max(lecturas.aLaVez, ++lecturas.ahora);
    await new Promise((sigue) => setTimeout(sigue, 1));
    lecturas.ahora--;
    return lecturas.fallan.includes(nombre) ? { ok: false, message: 'Algo salió mal.' } : { ok: true, data: nombre };
  },
}));
const { NoAccess } = await import('@/components/shell/no-access');
const { default: ReportesPage } = await import('@/app/panel/reportes/page');

const texto = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').replace(/ ([.,;])/g, '$1');
function pinta(estado: string, cambios: Partial<PortadaVistaProps> = {}) {
  const html = renderToStaticMarkup(<PortadaVista {...PORTADA[estado]} {...cambios} />);
  return { html, dice: texto(html), ligas: [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]) };
}

describe('la portada de Reportes, como el dibujo', () => {
  it('un número por parte, cada uno con su liga; la renovación va al mes que dice', () => {
    const { dice, ligas } = pinta('portada');
    expect(dice).toContain('79 % 232 de 295 Ocupación · este mes De cada 10 lugares, se llenaron casi 8. En febrero, 75 % Ver clases');
    expect(dice).toContain('Alumnas · hoy 7 sin venir 12 no han vuelto Ver alumnas');
    expect(dice).toContain('60 % Renovación · enero 12 de 20 paquetes Ver paquetes');
    expect(ligas).toEqual(['/panel/reportes/clases', '/panel/reportes/alumnas', '/panel/reportes/paquetes?mes=2027-01']);
  });
  it('la renovación se compara con el mes anterior al suyo; sin número de ese mes, no', () => {
    expect(pinta('portada-mayo').dice).toContain('64 % Renovación · marzo 16 de 25 paquetes En febrero, 61 %');
    expect(pinta('p2-ant').dice).toContain('16 de 25 paquetes Ver paquetes');
  });
  it('lo de otro año, con su año', () => {
    expect(pinta('p5-portada').dice).toContain('Renovación · noviembre de 2027 15 de 24 paquetes En octubre de 2027, 61 %');
  });
  it('sin clases dadas en el mes: la raya y por qué, nunca «0 %», y sin comparación', () => {
    const { dice, html } = pinta('p1-portada');
    expect(dice).toContain('— Ocupación · este mes Todavía no hay clases dadas. Ver clases');
    expect(dice).not.toContain('0 %');
    expect(dice).not.toContain('En febrero');
    expect(html).toContain('aria-label="Sin número"');
  });
  it('recién abierto: cuántos siguen a tiempo y cuándo se completa el mes; con cero, un cero de verdad', () => {
    expect(pinta('portada-nuevo').dice).toContain('3 Renovación 3 paquetes todavía a tiempo Enero se completa el 3 de marzo. Ver paquetes');
    expect(pinta('p2-cero').dice).toContain('0 Renovación Ningún paquete todavía a tiempo Enero se completa el 3 de marzo.');
    expect(pinta('portada-nuevo').ligas).toContain('/panel/reportes/paquetes');
  });
  it('sin ninguna clase cerrada no dice cuándo se completa', () => {
    expect(pinta('p8').dice).toContain('4 paquetes todavía a tiempo Ver paquetes');
    expect(pinta('p8-cero').dice).toContain('Ningún paquete todavía a tiempo Ver paquetes');
  });
  it('un mes completo sin paquetes acabados: la raya y la frase de Paquetes', () => {
    const { dice } = pinta('p2-sin');
    expect(dice).toContain('— Renovación · enero Ningún paquete se acabó en enero. Ver paquetes');
    expect(dice).not.toContain('0 de 0');
  });
  it('con un solo paquete, en singular', () => {
    const uno = { si: 1, aTiempo: 0, no: 0, de: 1, pct: 100 };
    const paquetes = { ...(PORTADA.portada.paquetes as object), ultimoMes: { mes: { desde: '2027-01-01', hasta: '2027-01-31' }, renovacion: uno, anterior: null } } as PortadaVistaProps['paquetes'];
    expect(pinta('portada', { paquetes }).dice).toContain('1 de 1 paquete Ver');
  });
  it('ningún estado dice «null», «NaN» ni «undefined»', () => {
    for (const estado of Object.keys(PORTADA)) expect(pinta(estado).dice, estado).not.toMatch(/null|NaN|undefined/);
  });
});

describe('una parte que no cargó', () => {
  it.each([
    ['clases', 'Ocupación', ['alumnas', 'paquetes']],
    ['alumnas', 'Alumnas', ['clases', 'paquetes']],
    ['paquetes', 'Renovación', ['clases', 'alumnas']],
  ])('%s: lo dice en su tarjeta, sin liga, y las otras siguen', (parte, titulo, otras) => {
    const { dice, ligas } = pinta('portada', { [parte]: 'mal' });
    expect(dice).toContain(`${titulo} Esta parte no cargó. Intentar de nuevo`);
    expect(ligas.map((l) => l.split('/')[3].split('?')[0])).toEqual(otras);
  });
});

const m = (permissions: PermissionKey[]) => ({ id: 'x', name: 'x', email: 'x@x', role: null, puestoNombre: null, permissions: new Set(permissions) }) as Member;
async function abrir(real: PermissionKey[], viewed: PermissionKey[] | null = null) {
  state.session = { real: m(real), viewed: viewed && m(viewed), viewAsEnded: false, sessionId: 's' };
  return (await ReportesPage({ searchParams: Promise.resolve({}) })) as ReactElement<{ children: ReactElement[] }>;
}
/** Lo que la página le pasa a la vista. */
const alaVista = (pagina: ReactElement<{ children: ReactElement[] }>) => pagina.props.children.find((h) => h.type === PortadaVista)!.props as PortadaVistaProps;

describe('la página pide sus permisos y lee por partes', () => {
  beforeEach(() => Object.assign(lecturas, { pedidas: [], fallan: [], ahora: 0, aLaVez: 0 }));

  it('sin `reportes.ver`, o sin ninguno de los dos datos, «Sin acceso» y sin leer', async () => {
    expect((await abrir(['clases.ver_todas', 'alumnas.ver'])).type).toBe(NoAccess);
    expect((await abrir(['reportes.ver'])).type).toBe(NoAccess);
    expect((await abrir(['reportes.ver', 'clases.ver_propias'])).type).toBe(NoAccess);
    expect((await abrir(['reportes.ver', 'clases.ver_todas', 'alumnas.ver'], ['alumnas.ver'])).type).toBe(NoAccess);
    expect(lecturas.pedidas).toEqual([]);
  });
  it('con los tres, lee las tres partes, una tras otra', async () => {
    const v = alaVista(await abrir(['reportes.ver', 'clases.ver_todas', 'alumnas.ver']));
    expect(lecturas.pedidas).toEqual(['reporteClases', 'reporteAlumnas', 'reportePaquetes']);
    expect(lecturas.aLaVez).toBe(1);
    expect([v.clases, v.alumnas, v.paquetes]).toEqual(['reporteClases', 'reporteAlumnas', 'reportePaquetes']);
  });
  it('sin un permiso, ni lee ni enseña esa parte', async () => {
    const soloClases = alaVista(await abrir(['reportes.ver', 'clases.ver_todas']));
    expect([soloClases.alumnas, soloClases.paquetes]).toEqual([undefined, undefined]);
    expect(lecturas.pedidas).toEqual(['reporteClases']);
    lecturas.pedidas = [];
    expect(alaVista(await abrir(['reportes.ver', 'alumnas.ver'])).clases).toBeUndefined();
    expect(lecturas.pedidas).toEqual(['reporteAlumnas', 'reportePaquetes']);
  });
  it('si una falla, las otras llegan', async () => {
    lecturas.fallan = ['reporteAlumnas'];
    const v = alaVista(await abrir(['reportes.ver', 'clases.ver_todas', 'alumnas.ver']));
    expect([v.clases, v.alumnas, v.paquetes]).toEqual(['reporteClases', 'mal', 'reportePaquetes']);
  });
  it('sin permiso no sale su tarjeta', () => {
    expect(pinta('portada-solo-clases').ligas).toEqual(['/panel/reportes/clases']);
    expect(pinta('portada-solo-alumnas').ligas).toEqual(['/panel/reportes/alumnas', '/panel/reportes/paquetes?mes=2027-01']);
  });
});
