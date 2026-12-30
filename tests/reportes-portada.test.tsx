import { eq } from 'drizzle-orm';
import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PORTADA } from '@/app/panel/muestrario/reportes/datos-portada';
import { PortadaVista, type PortadaVistaProps } from '@/app/panel/reportes/portada-vista';
import { partesDe } from '@/components/shell/nav-items';
import type { Db } from '@/db';
import { classSession, setting } from '@/db/schema';
import { BOOKING_RULES_KEY, DEFAULT_BOOKING_RULES } from '@/lib/booking/rules';
import { studioDate } from '@/lib/booking/time';
import { renglonSeCompleta } from '@/lib/panel/reportes/textos';
import type { Member } from '@/lib/member';
import type { PermissionKey } from '@/lib/permissions/catalog';
import type { PanelSession } from '@/lib/view-as';
import { makeClass, makeStudent, makeStudio } from './helpers/booking';
import { createTestDb } from './helpers/db';
import { makeEquipo } from './helpers/equipo';

vi.mock('server-only', () => ({}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }), useSearchParams: () => new URLSearchParams() }));
const state = vi.hoisted(() => ({ session: null as (PanelSession & { sessionId: string }) | null, db: null as unknown }));
vi.mock('@/db', () => ({
  get db() {
    return state.db;
  },
}));
vi.mock('@/lib/session', () => ({
  requirePanelSession: async () => state.session,
  getPanelSession: async () => state.session,
  requireMember: async () => state.session && (state.session.viewed ?? state.session.real),
}));
// Cada lectura de la página: su nombre, si falla, y cuántas van a la vez. Con `deVerdad`, lee la base de prueba.
const lecturas = vi.hoisted(() => ({ pedidas: [] as string[], fallan: [] as string[], ahora: 0, aLaVez: 0, deVerdad: false }));
vi.mock('@/lib/equipo/sesion', async (real) => {
  const sesion = await real<typeof import('@/lib/equipo/sesion')>();
  const runEquipoRead = async (fn: Parameters<typeof sesion.runEquipoRead>[0], nombre: string) => {
    if (lecturas.deVerdad) return sesion.runEquipoRead(fn, nombre);
    lecturas.pedidas.push(nombre);
    lecturas.aLaVez = Math.max(lecturas.aLaVez, ++lecturas.ahora);
    await new Promise((sigue) => setTimeout(sigue, 1));
    lecturas.ahora--;
    return lecturas.fallan.includes(nombre) ? { ok: false, message: 'Algo salió mal.' } : { ok: true, data: nombre };
  };
  return { ...sesion, runEquipoRead };
});
const { NoAccess } = await import('@/components/shell/no-access');
const { leerBajadas } = await import('@/app/panel/reportes/actions');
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
  it('casi nadie vino y se redondea a 0 %: «menos de 1», no «se llenaron 0»; con cero de verdad, 0', () => {
    const con = (vinieron: number) => pinta('portada', { clases: { total: { clases: 59, lugares: 295, vinieron, faltaron: 0, cancelaronTarde: 0, sinMarcar: 0 }, anterior: null } }).dice;
    expect(con(1)).toContain('0 % 1 de 295 Ocupación · este mes De cada 10 lugares, se llenó menos de 1.');
    expect(con(0)).toContain('0 % 0 de 295 Ocupación · este mes De cada 10 lugares, se llenaron 0.');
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
  beforeEach(() => Object.assign(lecturas, { pedidas: [], fallan: [], ahora: 0, aLaVez: 0, deVerdad: false }));

  it('sale en el menú si y solo si la página se abre, con cada combinación de sus tres permisos', async () => {
    const TRES: PermissionKey[] = ['reportes.ver', 'clases.ver_todas', 'alumnas.ver'];
    const abren: string[] = [];
    for (let n = 0; n < 8; n++) {
      const tiene = TRES.filter((_, i) => n & (1 << i));
      const abre = (await abrir(tiene)).type !== NoAccess;
      expect(partesDe(new Set(tiene)).some((p) => p.parte === 'reportes'), tiene.join(' + ')).toBe(abre);
      if (abre) abren.push(tiene.join(' + '));
    }
    expect(abren).toEqual(['reportes.ver + clases.ver_todas', 'reportes.ver + alumnas.ver', 'reportes.ver + clases.ver_todas + alumnas.ver']);
  });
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
  it('«Bajar todo» sale con sus permisos, y las últimas veces se leen al final, sin que la portada las espere', async () => {
    const DATOS: PermissionKey[] = ['reportes.ver', 'clases.ver_todas', 'alumnas.ver'];
    const boton = (p: ReactElement<{ children: ReactElement[] }>) => (p.props.children[0].props as { children: ReactElement<{ boton: string; bajadas: Promise<unknown> | null }> | null }).children?.props;
    expect(boton(await abrir(DATOS))).toBeUndefined();
    expect(boton(await abrir(['reportes.ver', 'reportes.exportar', 'alumnas.ver']))).toBeUndefined();
    lecturas.pedidas = [];
    lecturas.fallan = ['ultimasBajadas'];
    const b = boton(await abrir([...DATOS, 'reportes.exportar']))!;
    expect(b.boton).toBe('baja');
    expect(await b.bajadas).toBeNull(); // si no se leen, no truena: esa parte no sale
    expect(lecturas.pedidas).toEqual(['reporteClases', 'reporteAlumnas', 'reportePaquetes', 'ultimasBajadas']);
  });
  it('con «Ver como», «Bajar todo» sale apagado y no se leen las últimas veces', async () => {
    const TODOS: PermissionKey[] = ['reportes.ver', 'reportes.exportar', 'clases.ver_todas', 'alumnas.ver'];
    const p = await abrir(TODOS, TODOS);
    expect((p.props.children[0].props as { children: ReactElement }).children.props).toEqual({ boton: 'apagado', bajadas: null });
    expect(await leerBajadas()).toBeNull();
    state.session!.viewed = null;
    state.session!.viewAsEnded = true;
    expect(await leerBajadas()).toBeNull();
    expect(lecturas.pedidas).not.toContain('ultimasBajadas');
  });
  it('sin permiso no sale su tarjeta', () => {
    expect(pinta('portada-solo-clases').ligas).toEqual(['/panel/reportes/clases']);
    expect(pinta('portada-solo-alumnas').ligas).toEqual(['/panel/reportes/alumnas', '/panel/reportes/paquetes?mes=2027-01']);
  });
});

describe('la página, con la base de prueba', () => {
  let db: Db;
  beforeEach(async () => {
    lecturas.deVerdad = true;
    state.db = db = await createTestDb();
    const estudio = await makeStudio(db);
    await db.insert(setting).values({ key: BOOKING_RULES_KEY, value: { ...DEFAULT_BOOKING_RULES, renuevaDias: 45 } });
    await db.update(classSession).set({ closedAt: new Date(), cupo: 5 }).where(eq(classSession.id, await makeClass(db, estudio, studioDate(new Date()), '08:00')));
    await makeStudent(db, 'Ana');
  });
  afterEach(() => void (lecturas.deVerdad = false));

  async function vistaDe(...permissions: PermissionKey[]) {
    const e = await makeEquipo(db, 'recepcion', { permissions });
    state.session = { real: { id: e.id, name: e.name, role: e.role, permissions: e.permissions } as Member, viewed: null, viewAsEnded: false, sessionId: 's' };
    const props = alaVista((await ReportesPage({ searchParams: Promise.resolve({}) })) as ReactElement<{ children: ReactElement[] }>);
    return { props, dice: texto(renderToStaticMarkup(<PortadaVista {...props} />)) };
  }

  it('lee los tres reportes y los pinta; el plazo para renovar es el de las reglas', async () => {
    const { props, dice } = await vistaDe('reportes.ver', 'clases.ver_todas', 'alumnas.ver');
    expect(props.clases).toMatchObject({ total: { clases: 1, lugares: 5, vinieron: 0 } });
    expect(props.alumnas).toMatchObject({ sinVenir: [], noHanVuelto: [] });
    expect(props.paquetes).toMatchObject({ ultimoMes: null, aTiempoHoy: [], primeraClase: studioDate(new Date()), renuevaDias: 45 });
    expect(dice).toContain('0 de 5 Ocupación · este mes');
    expect(dice).toContain('0 sin venir 0 no han vuelto');
    expect(dice).toContain(`Ningún paquete todavía a tiempo ${renglonSeCompleta(studioDate(new Date()), 45, studioDate(new Date()))}`);
  });
  it('sin «Ver las alumnas», solo Clases', async () => {
    const { props } = await vistaDe('reportes.ver', 'clases.ver_todas');
    expect(props.clases).toMatchObject({ total: { clases: 1 } });
    expect([props.alumnas, props.paquetes]).toEqual([undefined, undefined]);
  });
});
