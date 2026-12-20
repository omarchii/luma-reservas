import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { AHORA, HOY, PERMISOS_GERENCIA, claseDeLasNueve } from '@/app/panel/muestrario/salon-pago/datos';
import type { ClaseDeLaSemana } from '@/lib/equipo/semana';
import { etiquetaDeLugares, quedanDeClase } from '@/lib/panel/clases/dia';
import { etiquetaDeClase, resumenDeSemana } from '@/lib/panel/clases/semana';
import { vozDeClase } from '@/lib/panel/inicio-cancelar';
import { TEXTO_LUGAR, elegible, lugaresDeClase, lugaresDeSemana, resumenLugares, tomadosDe } from '@/lib/panel/lugares';
import { hayLugarLibre, pasoTrasClase, textoLugares } from '@/lib/panel/reservar';
import type { PermissionKey } from '@/lib/permissions/catalog';

vi.mock('server-only', () => ({}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: () => {}, replace: () => {}, back: () => {}, refresh: () => {} }) }));
const { VistaClase } = await import('@/app/panel/clases/vista-clase');
const { Contexto, Hojas } = await import('@/app/panel/clases/contexto');
const { ClasesHoy } = await import('@/app/panel/inicio/clases-hoy');
const { FiguraLugares } = await import('@/components/panel/figura-lugares');

/*
 * H8 (T6): el lugar «Apartado mientras paga» en el salón (DIBUJO-q.md §4.12). Cuenta como ocupado en toda la pantalla
 * («4 de 5 lugares», «Queda 1 lugar», «llena» si era el último) pero no entre las que vienen («Vienen 3 alumnas.»).
 * «Reservar por una alumna» sigue como hoy, también con la clase llena (respuesta 4 del usuario, 2026-12-20).
 */

const libre = claseDeLasNueve('libre');
const ultimo = claseDeLasNueve('ultimo');
const sin = claseDeLasNueve('sin');

describe('las cuentas', () => {
  it('el lugar en pago no está libre ni se puede elegir; con otro libre queda 1 lugar', () => {
    expect(hayLugarLibre(libre)).toBe(true);
    expect(textoLugares(libre)).toBe('Queda 1 lugar');
    expect(tomadosDe(libre)).toBe(4);
    expect(libre.ocupados).toBe(3); // las reservas: el lugar en pago no es una
    const ls = lugaresDeClase(libre);
    expect(ls.map((l) => l.estado)).toEqual(['ocupado', 'ocupado', 'ocupado', 'pago', 'libre']);
    expect(elegible(ls[3])).toBe(false);
  });

  it('si era el último, la clase está llena', () => {
    expect(hayLugarLibre(ultimo)).toBe(false);
    expect(textoLugares(ultimo)).toBe('Llena');
    expect(pasoTrasClase(ultimo)).toBe('llena');
    expect(tomadosDe(ultimo)).toBe(5);
  });

  it('la tarjeta del día y el renglón de cuántos quedan lo cuentan; a la coach, sus alumnas', () => {
    expect(etiquetaDeLugares(libre, 'hoy', false)).toBe('4 de 5');
    expect(etiquetaDeLugares(ultimo, 'hoy', false)).toBe('Llena');
    expect(etiquetaDeLugares(sin, 'hoy', false)).toBe('3 de 5');
    expect(etiquetaDeLugares(libre, 'hoy', true)).toBe('3 alumnas');
    expect(quedanDeClase(libre, 'hoy')).toBe('Queda 1 lugar');
    expect(quedanDeClase(ultimo, 'hoy')).toBe('Llena');
  });

  it('el renglón del lector al cancelar desde el Inicio lo cuenta', () => {
    expect(vozDeClase(libre, HOY)).toBe('Hoy, miércoles 9, 9:00 AM, con José, 4 de 5');
  });

  it('el lector dice «Apartado mientras paga», del dibujo', () => {
    expect(TEXTO_LUGAR.pago).toBe('Apartado mientras paga');
    expect(resumenLugares(lugaresDeClase(libre))).toBe('4 de 5 lugares ocupados · 1 apartado mientras paga');
    expect(resumenLugares(lugaresDeClase(sin))).toBe('3 de 5 lugares ocupados');
  });
});

describe('la semana', () => {
  const semana = (ocupados: number, enPago: number): ClaseDeLaSemana =>
    ({ id: 'c', time: '09:00', durationMinutes: 50, coach: libre.coach, ocupados, enPago, faltaron: null, sinMarcar: 0, cupo: 5, status: 'programada', terminada: false, extra: false, ajustada: false, cancelada: null, abiertaSola: false, cerrable: false }) as ClaseDeLaSemana;

  it('cuenta el lugar en pago en sus círculos, en «queda» y en «llenas»', () => {
    expect(lugaresDeSemana(semana(3, 1)).map((l) => l.estado)).toEqual(['ocupado', 'ocupado', 'ocupado', 'pago', 'libre']);
    expect(etiquetaDeClase(semana(3, 1))).toMatch(/queda 1 lugar$/);
    expect(etiquetaDeClase(semana(4, 1))).toMatch(/llena$/);
    expect(resumenDeSemana([{ clases: [semana(4, 1)] }], { esCoach: false, pasada: false })).toBe('1 clase · van 5 de 5 lugares · 1 llena');
  });
});

const ventana = { hoy: HOY, desde: '2026-11-09', vistaHasta: '2026-12-16', abiertosAntes: [], armadoHasta: '2026-12-23', descansa: [], descansosConClase: [], listaAbreMinutos: 30 };
const nada = () => {};
const html = (clase = libre) =>
  renderToStaticMarkup(
    <Contexto value={{ permisos: new Set<PermissionKey>(PERMISOS_GERENCIA), ventana, dia: HOY, titulo: 'Clases', ir: nada, abrirClase: nada, cerrarClase: nada, yendo: false, yendoA: null, yendoAClase: null, ahora: AHORA, ocupar: () => nada }}>
      <Hojas value={{ abrir: nada, cerrar: nada }}>
        <VistaClase clase={clase} error={null} alCerrar={nada} />
      </Hojas>
    </Contexto>,
  );
const texto = (h: string) => h.replace(/<[^>]+>/g, '');
/** El renglón del lugar apartado: el último `<li>` de la lista. */
const renglon = (h: string) => /<li[^>]*data-lugar="pago"[^>]*>.*?<\/li>/.exec(h)?.[0] ?? null;

describe('la clase', () => {
  it('arriba, 4 de 5 lugares; junto a los círculos, vienen 3 alumnas', () => {
    const t = texto(html());
    expect(t).toContain('4\u00a0de\u00a05\u00a0lugares');
    expect(t).toContain('Vienen 3 alumnas.');
  });

  it('al final de la lista, su renglón: nombre, «Apartado mientras paga» y hasta qué hora; no se toca', () => {
    const r = renglon(html());
    expect(r).not.toBeNull();
    expect(texto(r!)).toBe('Sofía MartínezApartado mientras pagahasta las9:02 AM');
    expect(r).not.toMatch(/<button|<a |role="button"|tabindex/);
    // Va después de las alumnas.
    const h = html();
    expect(h.indexOf('Lucía P.')).toBeLessThan(h.indexOf('Sofía Martínez'));
  });

  it('en la fila de círculos, el suyo: punteado y con el cronómetro, en el lugar de su reformer', () => {
    const circulos = /<span aria-hidden="true" class="flex flex-wrap[^"]*">(.*?)<\/span>/.exec(html())![1];
    const is = circulos.match(/<i [^>]*>.*?<\/i>/g)!;
    expect(is).toHaveLength(5);
    expect(is[3]).toMatch(/data-lugar="pago"/);
    expect(is[3]).toMatch(/border-dashed/);
    expect(is[3]).toMatch(/lucide-timer/);
  });

  it('si era el último, la clase dice «llena»; «Reservar por una alumna» sigue como hoy', () => {
    const t = texto(html(ultimo));
    expect(t).toMatch(/con José.*llena/);
    expect(t).toContain('Vienen 4 alumnas.');
    expect(t).toContain('Reservar por una alumna');
  });

  it('sin apartado, como hoy', () => {
    const h = html(sin);
    expect(renglon(h)).toBeNull();
    expect(h).not.toContain('Apartado mientras paga');
    expect(texto(h)).toContain('3\u00a0de\u00a05\u00a0lugares');
  });
});

describe('las clases de hoy del Inicio', () => {
  it('cuentan el lugar en pago: 4 de 5, y «Llena» si era el último', () => {
    const nombres = (c: typeof libre) =>
      [...renderToStaticMarkup(<ClasesHoy datos={{ clases: [c], cierre: null }} quien="estudio" permisos={[]} ahora={AHORA} />).matchAll(/<li[^>]*>.*?<\/li>/g)].map(([li]) => /aria-label="([^"]*)"/.exec(li)![1]);
    expect(nombres(libre)[0]).toMatch(/^9:00 AM, con José, 4 de 5/);
    expect(nombres(ultimo)[0]).toMatch(/^9:00 AM, con José, Llena/);
  });
});

describe('la figura de lugares', () => {
  it('en la chica y en la grande, como un lugar tomado, sin pieza nueva', () => {
    const chica = renderToStaticMarkup(<FiguraLugares lugares={lugaresDeClase(libre)} etiqueta="Clase de las 9:00 AM" />);
    expect(chica).toContain('aria-label="Clase de las 9:00 AM: 4 de 5 lugares ocupados · 1 apartado mientras paga"');
    expect(chica).not.toContain('lucide-timer');
    const grande = renderToStaticMarkup(<FiguraLugares lugares={lugaresDeClase(libre)} tamano="grande" alElegir={() => {}} etiqueta="Los cinco lugares" />);
    expect(grande).toContain('disabled="" aria-label="Lugar 4, Apartado mientras paga"');
    expect(grande).not.toContain('lucide-timer');
  });
});
