import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { agarra, arbol } from './helpers/arbol-html';

vi.mock('@/app/panel/clases/actions', () => ({
  abrirClaseAction: vi.fn(),
  cuadroAbrirAction: vi.fn(() => new Promise(() => {})),
  deshacerClaseExtraAction: vi.fn(),
  agregarAlHorarioAction: vi.fn(),
  choquesAgregarAlHorarioAction: vi.fn(() => new Promise(() => {})),
  deshacerAgregarAlHorarioAction: vi.fn(),
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
// La hoja sale en un portal, que sin navegador no se pinta: se pinta su título, si lleva ✕ y su renglón, y su cuerpo.
vi.mock('@/components/panel/hoja-d33', async (original) => {
  const d33 = await original<typeof import('@/components/panel/hoja-d33')>();
  return {
    ...d33,
    HojaD33: ({ titulo, sinSalida, bajoTitulo, centrado, icono, ...cuerpo }: Parameters<typeof d33.HojaD33>[0]) => (
      <>
        <h2 data-sin-salida={sinSalida || undefined} data-centrado={centrado || undefined} data-icono={icono ? '' : undefined}>
          {titulo}
        </h2>
        {bajoTitulo ? <p data-bajo="">{bajoTitulo}</p> : null}
        <d33.CuerpoHojaD33 {...cuerpo} />
      </>
    ),
    // Lo de adentro decide la ✕ (D-69; crítica 1, 2026-12-15): se marca dónde lo pide.
    CambiaEncabezado: ({ sinSalida, centrado, icono }: Parameters<typeof d33.CambiaEncabezado>[0]) => (
      <i data-equis={sinSalida ? 'si' : 'no'} data-centrado={centrado || undefined} data-icono={icono ? '' : undefined} />
    ),
  };
});

import { Contexto, type ContextoDeClases } from '@/app/panel/clases/contexto';
import { CuadroAgregar, HojaAgregar } from '@/app/panel/clases/hoja-agregar';
import { HORAS_PARA_ABRIR } from '@/lib/booking/huecos';
import type { CuadroAbrir } from '@/lib/equipo/cuadro-abrir';

const SIEMPRE = ['08:00', '09:00', '10:00', '18:00', '19:00', '20:00'];
const coach = (id: string, short: string, sinCuenta = false) => ({ id, name: short, short, first: short, photo: null, sinCuenta });
const cuadro = (ocupadas: string[], sinCuenta = false): CuadroAbrir => ({
  fecha: '2026-12-11',
  horas: HORAS_PARA_ABRIR.map((time) => ({ time, deSiempre: SIEMPRE.includes(time), libre: !ocupadas.includes(time), porque: ocupadas.includes(time) ? ('hay_clase' as const) : null })),
  manana: 'gaby',
  tarde: 'cami',
  coaches: [coach('cami', 'Cami', sinCuenta), coach('gaby', 'Gaby'), coach('ross', 'Ross')],
  delHorario: null,
  cupo: 5,
  loVen: false,
  durationMinutes: 50,
});
const sinEtiquetas = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const pintar = (c: CuadroAbrir, pedida?: string, conHorario = false) => {
  const html = renderToStaticMarkup(<CuadroAgregar cuadro={c} pedida={pedida} hoy="2026-12-09" alAgregar={vi.fn()} cerrar={vi.fn()} conHorario={conHorario} />);
  const tira = html.slice(html.indexOf('role="radiogroup" aria-label="A qué hora"'), html.indexOf('role="radiogroup" aria-label="Quién la da"'));
  return { html, texto: sinEtiquetas(html), tira, elegidas: [...tira.matchAll(/aria-checked="true"[^>]*data-hora="([\d:]+)"/g)].map((m) => m[1]) };
};

describe('«Agregar una clase» (bloque 8, punto 9)', () => {
  it('la hora va en la tira: sin «De siempre | Otra hora», sin rejilla y sin el renglón de las tachadas', () => {
    const { texto, tira } = pintar(cuadro(['08:00', '09:00', '10:00', '19:00', '20:00']));
    expect(tira.split('role="radio"')).toHaveLength(17);
    expect(texto).not.toContain('Otra hora');
    expect(texto).not.toContain('De siempre');
    expect(texto).not.toContain('tachadas');
    expect(texto).toContain('A qué hora');
  });

  it('abre en la primera hora de siempre libre, con el boleto de 30 arriba', () => {
    const { html, texto, elegidas } = pintar(cuadro(['08:00', '09:00', '10:00', '19:00', '20:00']));
    expect(elegidas).toEqual(['18:00']);
    expect(html).toContain('[&amp;_h3]:text-[1.875rem]');
    expect(texto).toMatch(/^C Viernes 11 6:00 PM , con Cami A qué hora/);
  });

  it('desde un hueco de la semana, abre en esa hora', () => {
    expect(pintar(cuadro([]), '07:00').elegidas).toEqual(['07:00']);
  });

  it('sin horas de siempre libres, sin hora elegida: «Elige la hora»', () => {
    const { texto, elegidas } = pintar(cuadro(SIEMPRE));
    expect(elegidas).toEqual([]);
    expect(texto).toMatch(/^C Viernes 11 Elige la hora/);
    expect(texto).toMatch(/Elige la hora$/);
    expect(texto).not.toContain('Es solo esta vez');
  });

  it('un solo renglón de apoyo: sin nada que decir, ninguno; si la coach no tiene cuenta, ese (crítica 1, F2·2)', () => {
    const manana = ['08:00', '09:00', '10:00'];
    const conCuenta = pintar(cuadro(manana)).texto;
    expect(conCuenta).not.toContain('Es solo esta vez');
    expect(conCuenta).not.toContain('no tiene cuenta');
    // Abre a las 6:00 PM, que da Cami.
    expect(pintar(cuadro(manana, true)).texto).toContain('Cami no tiene cuenta: avísale tú.');
  });

  it('en celular, el renglón de apoyo parte a 272 (c1-a.css:92): el tope agarra ese renglón y nada más', () => {
    const TOPE = 'max-ventana:[&>div>p>span]:max-w-[17rem]';
    const manana = ['08:00', '09:00', '10:00'];
    expect(agarra(arbol(pintar(cuadro(manana, true)).html), TOPE, ['div', 'p', 'span'])).toEqual(['Cami no tiene cuenta: avísale tú.']);
    expect(agarra(arbol(pintar(cuadro(manana)).html), TOPE, ['div', 'p', 'span'])).toEqual([]);
  });

  it('la coach que no da ese día dice «Libre hoy», aunque la clase sea otro día (decisión del usuario del 2026-12-11)', () => {
    // La clase es el viernes 11 y hoy es el miércoles 9: Ross no da ningún turno.
    const { html } = pintar(cuadro([]));
    const ross = html.slice(html.indexOf('aria-label="Ross, '), html.indexOf('</button>', html.indexOf('aria-label="Ross, ')));
    expect(ross).toContain('aria-label="Ross, libre hoy"');
    const dentro = sinEtiquetas(ross.slice(ross.indexOf('>') + 1));
    expect(dentro.match(/Libre hoy/g)).toHaveLength(2); // computadora y celular
    expect(dentro).not.toMatch(/Libre(?! hoy)/);
  });

  it('las coaches en un renglón (agregar8): cinco en celular y en computadora; seis, tres y tres en celular y las seis en computadora', () => {
    const con = (n: number) => ({ ...cuadro([]), coaches: ['Cami', 'Gaby', 'Ross', 'José', 'Andy', 'Vero'].slice(0, n).map((s) => coach(s.toLowerCase(), s)) });
    const quien = (html: string) => html.slice(html.indexOf('role="radiogroup" aria-label="Quién la da"'));
    expect(quien(pintar(con(5)).html)).toMatch(/style="--en-celular:5;--en-computadora:5"[^>]*class="grid grid-cols-\[repeat\(var\(--en-celular\),minmax\(0,1fr\)\)\][^"]*lg:grid-cols-\[repeat\(var\(--en-computadora\)/);
    expect(quien(pintar(con(6)).html)).toContain('--en-celular:3;--en-computadora:6');
    // Con seis en el renglón, la ventana se ensancha (`lg:has-[[data-columnas="6"]]`): cada tarjeta sigue de 88, como el dibujo.
    expect(quien(pintar(con(6)).html)).toMatch(/^role="radiogroup" aria-label="Quién la da" data-columnas="6"/);
    expect(quien(pintar(con(5)).html)).toMatch(/^role="radiogroup" aria-label="Quién la da" data-columnas="5"/);
  });

  it('la hoja va con ✕, sin «Mejor no» y sin el renglón bajo el título; mientras no guarda, también lo de adentro', () => {
    const ctx = { ventana: { hoy: '2026-12-09' }, permisos: new Set() } as unknown as ContextoDeClases;
    const html = renderToStaticMarkup(
      <Contexto value={ctx}>
        <HojaAgregar hoja={{ tipo: 'agregar', dia: '2026-12-11' }} open onOpenChange={vi.fn()} />
      </Contexto>,
    );
    // Con ✕ y sin «Mejor no» (D-69; crítica 1, 2026-12-15), también mientras carga.
    expect(html).toContain('<h2 data-sin-salida="true" data-centrado="true">Agregar una clase</h2>');
    expect(html).not.toContain('data-bajo');
    const { html: cuadroHtml, texto } = pintar(cuadro([]));
    expect(cuadroHtml).toContain('data-equis="si"');
    expect(cuadroHtml).toContain('data-centrado="true"');
    expect(cuadroHtml).not.toContain('data-icono');
    expect(texto).not.toContain('Mejor no');
  });

  it('con seis coaches la ventana se ensancha: el selector lleva el 6 entre comillas (sin ellas, Tailwind lo tira y a 1280 × 800 los botones tapan el renglón de apoyo)', () => {
    const ctx = { ventana: { hoy: '2026-12-09' }, permisos: new Set() } as unknown as ContextoDeClases;
    const html = renderToStaticMarkup(
      <Contexto value={ctx}>
        <HojaAgregar hoja={{ tipo: 'agregar', dia: '2026-12-11' }} open onOpenChange={vi.fn()} />
      </Contexto>,
    );
    expect(html).toContain('lg:has-[[data-columnas=&quot;6&quot;]]:w-[min(39.5rem,calc(100vw-2.5rem))]');
    expect(html).not.toContain('has-[[data-columnas=6]]');
  });

  it('sin hora de siempre libre, la tira abre en la primera que se puede: es la parada de Tab', () => {
    const { tira } = pintar({ ...cuadro(SIEMPRE), horas: cuadro(SIEMPRE).horas.map((h) => (h.time < '08:00' ? { ...h, libre: false, porque: 'paso' as const } : h)) });
    expect(tira).toMatch(/tabindex="0"[^>]*data-hora="11:00"|data-hora="11:00"[^>]*tabindex="0"/);
    expect(tira.match(/tabindex="0"/g)).toHaveLength(1);
  });

  it('«Cada cuándo»: solo con permiso de editar el horario, entre el boleto y la hora (F2·2)', () => {
    const manana = ['08:00', '09:00', '10:00'];
    expect(pintar(cuadro(manana)).html).not.toContain('Cada cuándo');
    const { html, texto } = pintar(cuadro(manana), undefined, true);
    expect(html).toContain('role="radiogroup" aria-label="Cada cuándo"');
    // Abre a las 6:00 PM, que da Cami; la pista va entre el boleto y «A qué hora».
    expect(texto).toMatch(/^C Viernes 11 6:00 PM , con Cami Solo esta semana Todos los viernes A qué hora/);
    // Empieza en «Solo esta semana».
    expect(html).toMatch(/role="radio" aria-checked="true"[^>]*>(?:<span[^>]*><\/span>)?<span[^>]*>Solo esta semana</);
  });

  describe('un día sin turno (el domingo para un evento): sin coach, como el dibujo (c1-a.js:268-269 y 281; 2026-12-16)', () => {
    // El domingo 13: sin horario de siempre y sin clases, nadie da ningún turno.
    const domingo = (): CuadroAbrir => ({ ...cuadro([]), fecha: '2026-12-13', horas: cuadro([]).horas.map((h) => ({ ...h, deSiempre: false })), manana: null, tarde: null, delHorario: { manana: null, tarde: null } });
    const boletoDe = (html: string) => html.slice(0, html.indexOf('A qué hora'));
    const principal = (html: string) => html.slice(html.lastIndexOf('<button'));

    it('abre sin coach: en el boleto, la silueta (ícono de 24 en gris) y ninguna coach elegida; sin hora, «Elige la hora» apagado', () => {
      const { html, texto } = pintar(domingo());
      const boleto = boletoDe(html);
      expect(boleto).toContain('lucide-user');
      // `.c1a-sinc` (c1-a.css:93-94): color `--t2` y el ícono de 24.
      expect(boleto).toMatch(/<span aria-hidden="true" class="[^"]*bg-arena[^"]*text-muted-ink[^"]*"><svg[^>]*class="lucide lucide-user size-6"/);
      expect(texto).toMatch(/^Domingo 13 Elige la hora A qué hora/);
      expect(html).not.toContain(', con ');
      const quien = html.slice(html.indexOf('role="radiogroup" aria-label="Quién la da"'));
      expect(quien).not.toContain('aria-checked="true"');
      expect(principal(html)).toMatch(/^<button[^>]*disabled=""[^>]*>Elige la hora<\/button>/);
    });

    it('con la hora puesta, el botón apagado dice «Elige quién la da»', () => {
      const { html } = pintar(domingo(), '11:00');
      expect(boletoDe(html)).toContain('lucide-user');
      expect(principal(html)).toMatch(/^<button[^>]*disabled=""[^>]*>Elige quién la da<\/button>/);
    });

    it('un día entre semana sin clases en pie trae a la coach del horario de siempre de ese turno (2026-12-16)', () => {
      const sinClases: CuadroAbrir = { ...cuadro([]), manana: null, tarde: null, delHorario: { manana: 'gaby', tarde: 'cami' } };
      expect(pintar(sinClases, '18:00').texto).toMatch(/^C Viernes 11 6:00 PM , con Cami /);
      expect(pintar(sinClases, '08:00').texto).toMatch(/^G Viernes 11 8:00 AM , con Gaby /);
      expect(boletoDe(pintar(sinClases, '18:00').html)).not.toContain('lucide-user');
    });

    it('un día con turno sigue con la coach del turno: su foto, sin silueta, y el botón encendido', () => {
      const { html, texto } = pintar(cuadro([]), '18:00');
      expect(boletoDe(html)).not.toContain('lucide-user');
      expect(texto).toMatch(/^C Viernes 11 6:00 PM , con Cami/);
      expect(principal(html)).not.toContain('disabled=""');
      expect(principal(html)).toContain('Agregar la clase con Cami');
    });
  });
});
