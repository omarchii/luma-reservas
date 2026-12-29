import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ALUMNAS } from '@/app/panel/muestrario/reportes/datos-alumnas';
import { AlumnasReporteVista, CabezaDeAlumnas, aQueGrupo } from '@/app/panel/reportes/alumnas/alumnas-reporte-vista';
import type { Member } from '@/lib/member';
import type { PermissionKey } from '@/lib/permissions/catalog';
import type { PanelSession } from '@/lib/view-as';

vi.mock('server-only', () => ({}));
const state = vi.hoisted(() => ({ session: null as (PanelSession & { sessionId: string }) | null, q: '' }));
vi.mock('next/navigation', async (real) => ({ ...(await real<typeof import('next/navigation')>()), useRouter: () => ({ push: vi.fn() }), useSearchParams: () => new URLSearchParams(state.q) }));
vi.mock('@/lib/session', () => ({ requirePanelSession: async () => state.session }));
const lee = vi.hoisted(() => vi.fn());
vi.mock('@/lib/equipo/sesion', async (real) => ({ ...(await real<typeof import('@/lib/equipo/sesion')>()), runEquipoRead: lee }));
const { NoAccess } = await import('@/components/shell/no-access');
const { default: ReporteAlumnasPage } = await import('@/app/panel/reportes/alumnas/page');

const texto = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ');
function pinta(estado: string, cambios: Partial<(typeof ALUMNAS)[string]['reporte']> = {}) {
  const { hoy, reporte, inicial } = ALUMNAS[estado];
  const html = renderToStaticMarkup(<AlumnasReporteVista reporte={{ ...reporte, ...cambios }} hoy={hoy} inicial={inicial} />);
  return { html, dice: texto(html), renglones: html.match(/<li/g)?.length ?? 0 };
}
beforeEach(() => {
  state.q = '';
});

describe('Reportes, Alumnas', () => {
  it('es de hoy: lo dice bajo el título, sin periodo', () => {
    expect(texto(renderToStaticMarkup(<CabezaDeAlumnas hoy="2027-03-12" />))).toContain('Alumnas Hoy, viernes 12 de marzo');
  });
  it('los tres números, y abajo la lista de «Sin venir»', () => {
    const { html, dice, renglones } = pinta('alumnas');
    expect(dice).toContain('7 Sin venir 12 No han vuelto 5 Vencen pronto Sin venir · 30 días o más sin clase Ver en Alumnas');
    expect(dice).toContain('Fernanda May Desde el 8 de febrero · 16 clases, le quedan 9');
    expect(dice).toContain('Lucía Peraza Desde el 1 de febrero · Ilimitado');
    expect(renglones).toBe(7);
    expect(html).toContain('href="/panel/alumnas?filtro=sin_venir"');
    expect(html).toContain('href="/panel/alumnas?alumna=muestra-0"');
  });
  it('son pestañas: una elegida y solo ella entra con Tab', () => {
    const { html } = pinta('alumnas-nv');
    expect(html.match(/role="tab"/g)).toHaveLength(3);
    expect(html).toMatch(/id="grupo-no_han_vuelto" aria-selected="true" aria-controls="grupo-lista" tabindex="0"/);
    expect(html.match(/aria-selected="false" aria-controls="grupo-lista" tabindex="-1"/g)).toHaveLength(2);
    expect(html).toMatch(/role="tabpanel" id="grupo-lista" aria-label="No han vuelto"/);
  });
  it('las flechas, Inicio y Fin cambian de número; con Alt, ⌘, Ctrl o Mayúsculas son del navegador, y ↑ y ↓ no mueven', () => {
    const sola = { altKey: false, ctrlKey: false, metaKey: false, shiftKey: false };
    const va = (key: string, i: number, con = {}) => aQueGrupo({ key, ...sola, ...con }, i);
    expect([va('ArrowRight', 0), va('ArrowRight', 2), va('ArrowLeft', 0), va('Home', 2), va('End', 0)]).toEqual([1, 0, 2, 0, 2]);
    expect([va('ArrowUp', 1), va('ArrowDown', 1), va('Tab', 1)]).toEqual([null, null, null]);
    for (const tecla of ['altKey', 'ctrlKey', 'metaKey', 'shiftKey']) expect(va('ArrowLeft', 1, { [tecla]: true }), tecla).toBeNull();
  });
  it('«No han vuelto»: salen ocho y «Ver las 12»', () => {
    const { html, dice, renglones } = pinta('alumnas-nv');
    expect(renglones).toBe(8);
    expect(dice).toContain('No han vuelto · se les acabó hace 30 días o más');
    expect(dice).toContain('Regina Canul Desde el 10 de febrero · tuvo 8 clases');
    expect(dice).toContain('Ver las 12');
    expect(html).toContain('href="/panel/alumnas?filtro=no_han_vuelto"');
  });
  it('«Vencen pronto»: hoy, mañana y con su día', () => {
    const { dice, html } = pinta('alumnas-vp');
    expect(dice).toContain('Vencen pronto · les quedan 5 días o menos');
    expect(dice).toContain('Karla Sosa Vence hoy · 8 clases, le quedan 2');
    expect(dice).toContain('Camila Novelo Vence mañana · 12 clases, le quedan 5');
    expect(dice).toContain('Mónica Vera Vence el 16 de marzo · 12 clases, le queda 1');
    expect(dice).not.toContain('Ver las');
    expect(html).toContain('href="/panel/alumnas?filtro=vencen_pronto"');
  });
  it('quién entra lleva los días de las reglas del estudio', () => {
    const dias = { venceAvisoDias: 1, sinVenirDias: 45, renuevaDias: 60 };
    expect(pinta('alumnas', { dias }).dice).toContain('· 45 días o más sin clase');
    expect(pinta('alumnas-nv', { dias }).dice).toContain('· se les acabó hace 60 días o más');
    expect(pinta('alumnas-vp', { dias }).dice).toContain('· les quedan 1 día o menos');
  });
  it('las fechas del año pasado llevan su año', () => {
    expect(pinta('p5-alumnas').dice).toContain('Desde el 8 de diciembre de 2027 · 16 clases, le quedan 9');
    expect(pinta('p5-alumnas-nv').dice).toContain('Desde el 10 de diciembre de 2027 · tuvo 8 clases');
  });
  it('con teléfono, llamar y WhatsApp; sin él, nada de eso y la flecha', () => {
    const { html } = pinta('alumnas');
    expect(html.match(/aria-label="Llamarle a /g)).toHaveLength(6);
    expect(html).toContain('aria-label="Escribirle a Fernanda por WhatsApp"');
    const regina = html.slice(html.lastIndexOf('<li'));
    expect(regina).toContain('Regina Canul');
    expect(regina).toContain('lucide-chevron-right');
    expect(regina).not.toContain('tel:');
  });
  it('un grupo sin nadie: su nombre, «Nadie por aquí» y ninguna liga', () => {
    const { html, dice } = pinta('alumnas-nadie');
    expect(dice).toContain('0 Sin venir 0 No han vuelto 0 Vencen pronto Sin venir · 30 días o más sin clase Nadie por aquí Ahora no hay ninguna alumna en este grupo.');
    expect(html).not.toContain('<a ');
  });
  it('el grupo de la dirección manda; uno que no se entiende es «Sin venir»', () => {
    state.q = 'grupo=vencen_pronto';
    expect(pinta('alumnas').html).toContain('role="tabpanel" id="grupo-lista" aria-label="Vencen pronto"');
    state.q = 'grupo=todas';
    expect(pinta('alumnas').html).toContain('role="tabpanel" id="grupo-lista" aria-label="Sin venir"');
  });
});

describe('Reportes › Alumnas pide sus dos permisos', () => {
  const m = (permissions: PermissionKey[]) => ({ id: 'x', name: 'x', email: 'x@x', role: null, puestoNombre: null, permissions: new Set(permissions) }) as Member;
  const abrir = async (real: PermissionKey[], viewed: PermissionKey[] | null = null) => {
    lee.mockReset().mockResolvedValue({ ok: true, data: ALUMNAS.alumnas.reporte });
    state.session = { real: m(real), viewed: viewed && m(viewed), viewAsEnded: false, sessionId: 's' };
    return (await ReporteAlumnasPage({ searchParams: Promise.resolve({}) })).type;
  };
  it('con uno solo sale «Sin acceso», sin leer nada', async () => {
    expect(await abrir(['reportes.ver', 'clases.ver_todas'])).toBe(NoAccess);
    expect(await abrir(['alumnas.ver'])).toBe(NoAccess);
    expect(lee).not.toHaveBeenCalled();
  });
  it('en «Ver como» mandan los de la persona vista', async () => {
    expect(await abrir(['reportes.ver', 'alumnas.ver'], ['reportes.ver'])).toBe(NoAccess);
    expect(lee).not.toHaveBeenCalled();
  });
  it('con los dos, entra y lee una vez', async () => {
    expect(await abrir(['reportes.ver', 'alumnas.ver'])).not.toBe(NoAccess);
    expect(lee).toHaveBeenCalledTimes(1);
  });
});
