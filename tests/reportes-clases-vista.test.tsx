import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { CLASES } from '@/app/panel/muestrario/reportes/datos';
import { ClasesVista } from '@/app/panel/reportes/clases/clases-vista';
import { Aro, porCiento } from '@/components/panel/reportes/aro';
import { Comparacion } from '@/components/panel/reportes/comparacion';
import { FilaAlumna } from '@/components/panel/reportes/fila-alumna';
import { ListaCorta } from '@/components/panel/reportes/lista-corta';
import type { ReporteClases } from '@/lib/reportes/clases';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }), useSearchParams: () => new URLSearchParams() }));

const texto = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').replace(/ ([.,;])/g, '$1');
function pinta(estado: string, cambios: Partial<ReporteClases> = {}) {
  const { reporte, periodo, hoy, abre } = CLASES[estado];
  const html = renderToStaticMarkup(<ClasesVista reporte={{ ...reporte, ...cambios }} periodo={periodo} hoy={hoy} abre={abre} />);
  return { html, dice: texto(html) };
}

describe('Reportes, Clases', () => {
  it('los números del dibujo: cada por ciento con sus dos números y con qué se compara', () => {
    const { dice } = pinta('clases');
    expect(dice).toContain('79 % Ocupación 232 de 295 lugares En febrero, 75 %');
    expect(dice).toContain('83 % Reservado 246 de 295');
    expect(dice).toContain('Faltas 6 de cada 100 reservas · 14 faltaron En febrero, 8 de cada 100');
    expect(dice).toContain('Cancelaron tarde 9 reservas');
  });
  it('sube o baja: la flecha de cada número', () => {
    expect([...pinta('clases').html.matchAll(/data-flecha="(\w+)"/g)].map((m) => m[1])).toEqual(['sube', 'baja']);
  });
  it('sin periodo anterior, ninguna comparación', () => {
    const { html, dice } = pinta('per-ene');
    expect(html).not.toContain('data-flecha');
    expect(dice).not.toContain('En diciembre');
  });
  it('abre en la hora más llena; puesta otra, dice todo lo de esa', () => {
    expect(pinta('clases').dice).toContain('Lunes, 8:00 AM 100 % · 10 de 10 · 2 clases · Mary Tere · sin faltas');
    expect(pinta('p4-dos').dice).toContain('Lunes, 7:00 PM 100 % · 10 de 10 · 2 clases · Andy y José · sin faltas');
    expect(pinta('p4-tres').dice).toContain('Miércoles, 6:00 PM 75 % · 15 de 20 · 4 clases · 3 coaches · sin faltas');
  });
  it('la rejilla: cada disco dice su día, su hora, su por ciento y sus números; uno solo entra con Tab', () => {
    const { html } = pinta('clases');
    expect(html).toContain('aria-label="Jueves, 10:00 AM: 40 por ciento, 4 de 10"');
    expect(html).toContain('aria-label="Sábado, 6:00 PM: sin clase"');
    expect(html.match(/data-celda="[^"]+"[^>]*tabindex="0"/g)).toHaveLength(1);
    expect(html.match(/data-celda=/g)).toHaveLength(32);
  });
  it('las coaches van por nombre, no por ocupación; abierta, solo sus horas con los números de sus clases', () => {
    const { dice, html } = pinta('coach-abierta');
    const lugar = ['Andy', 'Cami', 'José', 'Mary Tere', 'Ross'].map((n) => dice.indexOf(`${n} `, dice.indexOf('Por coach')));
    expect(lugar).toEqual([...lugar].sort((a, b) => a - b));
    expect(dice).toContain('78 78 por ciento de ocupación, Mary Tere 18 clases · 7 faltas 70 de 90');
    const suyas = html.slice(html.indexOf('aria-label="Las horas de Mary Tere"'));
    expect(suyas.match(/: \d+ por ciento/g)).toHaveLength(9);
    expect(suyas).not.toContain('data-celda');
    expect(suyas).not.toContain('sin clase');
  });
  it('una hora que dieron dos lleva, en cada coach, solo los números de la suya', () => {
    const { reporte } = CLASES.clases;
    const andy = reporte.porCoach.map((c) => (c.nombre === 'Andy' ? { ...c, horas: c.horas.map((h) => (h.diaSemana === 0 ? { ...h, clases: 1, vinieron: 4, lugares: 5 } : h)) } : c));
    const { periodo, hoy } = CLASES.clases;
    const html = renderToStaticMarkup(<ClasesVista reporte={{ ...reporte, porCoach: andy }} periodo={periodo} hoy={hoy} abre={{ coach: 'Andy' }} />);
    expect(html).toContain('Lunes, 7:00 PM: 100 por ciento, 10 de 10');
    expect(html).toContain('Lunes, 7:00 PM: 80 por ciento, 4 de 5');
  });
  it('quién repite lleva a su ficha; sin permiso de verla, solo su nombre', () => {
    expect(pinta('clases').html).toContain('href="/panel/alumnas?alumna=muestra-0"');
    const { html, dice } = pinta('solo-clases');
    expect(dice).toContain('Daniela Uc 2 faltas · 1 cancelación tarde');
    expect(html).not.toContain('/panel/alumnas');
  });
  it('salen cinco y «Ver las 7»; nadie, en un renglón', () => {
    const { dice } = pinta('per-feb');
    expect(dice).toContain('Ver las 7');
    expect(dice).not.toContain('Elena Koh');
    expect(pinta('per-sem').dice).toContain('Quién repite Nadie faltó ni canceló tarde 2 veces.');
  });
  it('los avisos: el que está en cero no sale, y uno solo va en singular', () => {
    expect(pinta('per-ene').dice).toContain('En 14 lugares nadie marcó si llegó; cuentan como que vinieron. En 31 clases los lugares son aproximados. El estudio canceló 3 clases.');
    expect(pinta('p6-mes').dice).toContain('En 1 lugar nadie marcó si llegó; cuenta como que vino.');
    expect(pinta('clases', { canceladasPorEstudio: 1 }).dice).toContain('El estudio canceló 1 clase.');
    expect(pinta('per-sem').dice).not.toMatch(/nadie marcó|aproximados|canceló \d/);
  });
  it('hubo clases y nadie reservó: la ocupación es 0 %; las faltas no tienen número ni comparación', () => {
    const { dice, html } = pinta('p3');
    expect(dice).toContain('0 % Ocupación 0 de 15 lugares Del 4 al 5 de marzo, 78 %');
    expect(dice).toContain('Faltas — Nadie reservó Cancelaron tarde');
    expect(html.match(/data-flecha/g)).toHaveLength(1);
  });
  it('sin clases: todavía no, si el periodo va en curso; no hubo, si ya pasó', () => {
    expect(pinta('p1-clases').dice.trim()).toBe('Todavía no hay clases dadas.');
    expect(pinta('vac-clases').dice.trim()).toBe('No hubo clases en estas fechas.');
  });
  it('si el estudio canceló las que había, lo dice debajo, también con el periodo en curso', () => {
    expect(pinta('vac-canceladas').dice.trim()).toBe('No hubo clases en estas fechas. El estudio canceló 12 clases.');
    expect(pinta('vac-clases', { canceladasPorEstudio: 1 }).dice.trim()).toBe('No hubo clases en estas fechas. El estudio canceló 1 clase.');
    expect(pinta('p1-canceladas').dice.trim()).toBe('Todavía no hay clases dadas. El estudio canceló 3 clases.');
  });
  it('en ningún estado sale «null», «NaN» ni «undefined»', () => {
    for (const e of Object.keys(CLASES)) expect(pinta(e).html, e).not.toMatch(/null|NaN|undefined/);
  });
});

describe('las piezas que comparten las partes', () => {
  it('el aro sin número lleva la raya y no se cierra; con cero de verdad, dice 0 %', () => {
    const sin = renderToStaticMarkup(<Aro tamano="medio" pct={null} valor={porCiento(null)} />);
    expect(sin).toContain('aria-label="Sin número"');
    expect(sin).not.toContain('stroke-ink');
    const cero = renderToStaticMarkup(<Aro tamano="medio" pct={0} valor={porCiento(0)} />);
    expect(texto(cero)).toContain('0 %');
    expect(cero).not.toContain('stroke-ink');
  });
  it('el tierra sigue donde acaba el carbón', () => {
    const html = renderToStaticMarkup(<Aro tamano="paquetes" pct={50} tierra={25} valor="9 de 18" debajo="renovaron" />);
    expect(html).toMatch(/rotate\(90 50 50\)" class="[^"]*stroke-em/);
  });
  it('la comparación no parte el número de su unidad, y falta si falta un lado', () => {
    expect(renderToStaticMarkup(<Comparacion con="En febrero" antes={75} ahora={79} />)).toContain('inline-block whitespace-nowrap">75 %</span>');
    expect(renderToStaticMarkup(<Comparacion con="En febrero" antes={null} ahora={79} />)).toBe('');
    expect(renderToStaticMarkup(<Comparacion con="En febrero" antes={75} ahora={null} />)).toBe('');
    expect(renderToStaticMarkup(<Comparacion con="En febrero" antes={0} ahora={0} />)).not.toContain('data-flecha');
  });
  it('un renglón con teléfono lleva llamar y WhatsApp; desactivada, solo el nombre', () => {
    const con = renderToStaticMarkup(<FilaAlumna nombre="Karla Sosa" detalle="8 clases" href="/x" telefono="+529983017782" />);
    expect(con).toContain('aria-label="Llamarle a Karla"');
    expect(con).toContain('por WhatsApp');
    const baja = renderToStaticMarkup(<FilaAlumna nombre="Karla Sosa" detalle="8 clases" href="/x" telefono="+529983017782" desactivada />);
    expect(texto(baja)).toContain('Cuenta desactivada');
    expect(baja).not.toMatch(/href|tel:|8 clases/);
  });
  it('la lista corta: con cinco justas no hay «Ver las»', () => {
    const lista = (n: number) => texto(renderToStaticMarkup(<ListaCorta nadie="Nadie.">{Array.from({ length: n }, (_, i) => <p key={i}>r{i}</p>)}</ListaCorta>));
    expect(lista(0).trim()).toBe('Nadie.');
    expect(lista(5)).not.toContain('Ver las');
    expect(lista(6)).toContain('Ver las 6');
  });
});
