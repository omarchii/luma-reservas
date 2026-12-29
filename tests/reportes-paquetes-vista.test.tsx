import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { PAQUETES } from '@/app/panel/muestrario/reportes/datos-paquetes';
import { PaquetesReporteVista } from '@/app/panel/reportes/paquetes/paquetes-reporte-vista';
import type { Member } from '@/lib/member';
import type { PermissionKey } from '@/lib/permissions/catalog';
import type { ReportePaquetes } from '@/lib/reportes/paquetes';
import type { PanelSession } from '@/lib/view-as';

vi.mock('server-only', () => ({}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }), useSearchParams: () => new URLSearchParams() }));
const state = vi.hoisted(() => ({ session: null as (PanelSession & { sessionId: string }) | null }));
vi.mock('@/lib/session', () => ({
  requirePanelSession: async () => state.session,
  getPanelSession: async () => state.session,
  requireMember: async () => state.session && (state.session.viewed ?? state.session.real),
}));
const lee = vi.hoisted(() => vi.fn(async () => ({ ok: true as const, data: [] as string[] })));
vi.mock('@/lib/equipo/sesion', async (real) => ({ ...(await real<typeof import('@/lib/equipo/sesion')>()), runEquipoRead: lee }));

const texto = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').replace(/ ([.,;])/g, '$1');
function pinta(estado: string, cambios: Partial<ReportePaquetes> = {}) {
  const { reporte, periodo, hoy } = PAQUETES[estado];
  const html = renderToStaticMarkup(<PaquetesReporteVista reporte={{ ...reporte, ...cambios }} periodo={periodo} hoy={hoy} />);
  return { html, dice: texto(html) };
}

describe('Reportes, Paquetes', () => {
  it('con alguna a tiempo: «11 de 18» y su pedazo en tierra, sin por ciento ni comparación', () => {
    const { html, dice } = pinta('paq-feb', { anterior: { si: 12, aTiempo: 0, no: 8, de: 20, pct: 60 } });
    expect(dice).toContain('11 de 18 renovaron Renovación Renovaron 11 Todavía a tiempo 3 No renovaron 4');
    expect(dice).toContain('5 de 9 compraron De muestra a paquete Compraron 5 Todavía a tiempo 2 No compraron 2');
    expect(dice).not.toMatch(/%|En enero/);
    expect(html.match(/stroke-em/g)).toHaveLength(2);
  });
  it('ya resueltas: el por ciento con sus dos números, sin tierra ni su renglón', () => {
    const { html, dice } = pinta('paq-ene');
    expect(dice).toContain('60 % 12 de 20 Renovación Renovaron 12 No renovaron 8');
    expect(dice).toContain('64 % 9 de 14 De muestra a paquete Compraron 9 No compraron 5');
    expect(html).not.toMatch(/stroke-em|data-flecha/);
  });
  it('se compara con el periodo anterior; si ese no tuvo número, no', () => {
    const { dice, html } = pinta('paq-mar');
    expect(dice).toContain('No renovaron 9 En febrero, 61 %');
    expect(dice).toContain('No compraron 4 En febrero, 56 %');
    expect(html.match(/data-flecha="sube"/g)).toHaveLength(2);
    expect(pinta('paq-mar', { anterior: { si: 3, aTiempo: 1, no: 0, de: 4, pct: null } }).dice).not.toContain('En febrero, 61');
  });
  it('resueltas y ninguna renovó: es un 0 % de verdad', () => {
    const { dice, html } = pinta('paq-vac', { renovacion: { si: 0, aTiempo: 0, no: 2, de: 2, pct: 0 } });
    expect(dice).toContain('0 % 0 de 2 Renovación');
    expect(html).not.toContain('stroke-ink');
  });
  it('«Todavía a tiempo» es de hoy; «No renovaron», del periodo, sin las que sí renovaron', () => {
    const { dice } = pinta('paq-feb');
    expect(dice).toMatch(/Todavía a tiempo · hoy, 9 \S+ Karla Sosa 8 clases · se le acabó el 9 de marzo/);
    expect(dice).toContain('Ver las 9');
    expect(dice).toContain('No renovaron · febrero, 4');
    expect(dice).toContain('Paola Rivero Ilimitado · se le acabó el 1 de febrero');
    expect(dice).not.toContain('Renovó 1');
  });
  it('con teléfono, llamar y WhatsApp y su ficha; desactivada, solo su nombre', () => {
    const { html, dice } = pinta('paq-ene');
    expect(html).toContain('aria-label="Llamarle a Andrea"');
    expect(html).toContain('href="/panel/alumnas?alumna=no_renovo-0"');
    expect(dice).toContain('Fabiola Itzá Cuenta desactivada');
    expect(html).not.toMatch(/Llamarle a Fabiola|alumna=no_renovo-3/);
  });
  it('sin ninguna que no renovara: «por ahora» si alguna sigue a tiempo', () => {
    expect(pinta('paq-mes').dice).toMatch(/No renovaron · este mes Nadie por ahora: siguen a tiempo\.\s*$/);
    expect(pinta('paq-vac').dice).toMatch(/No renovaron · esas fechas Nadie\.\s*$/);
  });
  it('sin nadie a tiempo hoy, la lista lo dice y no cuenta el cero', () => {
    expect(pinta('paq-nadie').dice).toContain('Todavía a tiempo · hoy Nadie. No renovaron · enero, 8');
  });
  it('sin paquetes en esas fechas, un renglón en lugar de la rueda; la lista de hoy sigue', () => {
    const { dice, html } = pinta('paq-vac');
    expect(dice).toContain('Renovación Ningún paquete se acabó en esas fechas.');
    expect(dice).toContain('De muestra a paquete Nadie tomó su clase muestra en esas fechas.');
    expect(dice).toContain('Todavía a tiempo · hoy, 9');
    expect(html).not.toContain('<circle');
  });
  it('un solo día dice «ese día»; el año pasado lleva su año', () => {
    expect(pinta('p6-paq').dice).toContain('0 de 1 renovaron');
    expect(pinta('p6-paq').dice).toContain('No renovaron · ese día Nadie por ahora');
    const { dice } = pinta('p5-paq');
    expect(dice).toContain('No renovaron · diciembre de 2027, 4');
    expect(dice).toContain('se le acabó el 11 de enero ');
    expect(dice).toContain('se le acabó el 29 de diciembre de 2027');
  });
  it('en ningún estado sale «null», «NaN» ni «undefined»', () => {
    for (const e of Object.keys(PAQUETES)) expect(pinta(e).html, e).not.toMatch(/null|NaN|undefined/);
  });
});

describe('la página pide sus dos permisos', async () => {
  const { NoAccess } = await import('@/components/shell/no-access');
  const { default: ReportePaquetesPage } = await import('@/app/panel/reportes/paquetes/page');
  const m = (permissions: PermissionKey[]) => ({ id: 'x', name: 'x', email: 'x@x', role: null, puestoNombre: null, permissions: new Set(permissions) }) as Member;
  const abrir = async (real: PermissionKey[], viewed: PermissionKey[] | null = null) => {
    lee.mockClear();
    state.session = { real: m(real), viewed: viewed && m(viewed), viewAsEnded: false, sessionId: 's' };
    return (await ReportePaquetesPage({ searchParams: Promise.resolve({}) })).type;
  };
  it('con uno solo sale «Sin acceso», sin leer nada; en «Ver como» mandan los de la persona vista', async () => {
    expect(await abrir(['reportes.ver'])).toBe(NoAccess);
    expect(await abrir(['alumnas.ver'])).toBe(NoAccess);
    expect(await abrir(['reportes.ver', 'alumnas.ver'], ['reportes.ver', 'clases.ver_todas'])).toBe(NoAccess);
    expect(lee).not.toHaveBeenCalled();
  });
  it('con los dos, entra y lee los meses', async () => {
    expect(await abrir(['reportes.ver', 'alumnas.ver'])).not.toBe(NoAccess);
    expect(lee).toHaveBeenCalledTimes(1);
  });
});
