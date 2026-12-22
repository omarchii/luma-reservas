import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { AHORA, HOY, PERMISOS_GERENCIA, a, claseDeLasNueve } from '@/app/panel/muestrario/salon-pago/datos';
import type { ClaseEquipo } from '@/lib/equipo/dia';
import type { ClaseDeLaSemana, DiaDeLaSemana } from '@/lib/equipo/semana';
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
const { VistaSemana } = await import('@/app/panel/clases/vista-semana');

/*
 * H8 (T6): el lugar «Apartado mientras paga» en el salón (DIBUJO-q.md §4.12). Cuenta como ocupado en toda la pantalla
 * («4 de 5 lugares», «Queda 1 lugar», «llena» si era el último) pero no entre las que vienen («Vienen 3 alumnas.»).
 * «Reservar por una alumna» sigue como hoy, también con la clase llena (respuesta 4 del usuario, 2026-12-20).
 */

const libre = claseDeLasNueve('libre');
/** Dos alumnas pagando: Sofía en el 4 y Andrea en el 5, los dos últimos lugares. */
const ANDREA = { alumna: { id: 'andrea', nombre: 'Andrea Díaz' }, hasta: a('09:01') };
const dos: ClaseEquipo = { ...libre, lugares: libre.lugares.map((l) => (l.reformer.number === 5 ? { ...l, enPago: ANDREA } : l)) };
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

  it('el lector dice «apartado mientras paga» en minúscula, como los demás estados', () => {
    expect(TEXTO_LUGAR.pago).toBe('apartado mientras paga');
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
const html = (clase = libre, permisos: PermissionKey[] = PERMISOS_GERENCIA) =>
  renderToStaticMarkup(
    <Contexto value={{ permisos: new Set<PermissionKey>(permisos), ventana, dia: HOY, titulo: 'Clases', ir: nada, abrirClase: nada, cerrarClase: nada, yendo: false, yendoA: null, yendoAClase: null, ahora: AHORA, ocupar: () => nada }}>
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

describe('solo el lugar apartado, sin reservas (comparación de Fable del panel, 2026-12-20)', () => {
  const solo = claseDeLasNueve('solo');
  /** La coach con la lista abierta: ve solo las suyas y pasa lista; no reserva. */
  const deCoach: ClaseEquipo = { ...solo, acceso: { ...solo.acceso, esSuya: true, pasarLista: true, reservar: false, cancelar: false, mover: false, cambiarCoach: false } };
  const vacia: ClaseEquipo = { ...solo, lugares: solo.lugares.map((l) => ({ ...l, enPago: undefined })) };

  it('arriba, 1 de 5 lugares; en vez de «Nadie ha reservado esta clase.», el renglón de Sofía', () => {
    const h = html(solo);
    const t = texto(h);
    expect(t).toContain('1\u00a0de\u00a05\u00a0lugares');
    expect(t).not.toContain('Nadie ha reservado esta clase.');
    expect(texto(renglon(h) ?? '')).toBe('Sofía MartínezApartado mientras pagahasta las9:02 AM');
    expect(t).toContain('Reservar por una alumna');
  });

  it('su círculo en la fila, y junto a los círculos nada que diga 0 (no hay texto del dibujo para eso)', () => {
    const h = html(solo);
    const circulos = /<span aria-hidden="true" class="flex flex-wrap[^"]*">(.*?)<\/span>/.exec(h)![1];
    expect(circulos.match(/<i [^>]*>.*?<\/i>/g)![0]).toMatch(/data-lugar="pago"/);
    expect(texto(h)).not.toMatch(/Vienen 0|0 de 0/);
  });

  it('a la coach, igual: el renglón y sin «0 de 0 llegaron»', () => {
    const h = html(deCoach, ['clases.ver_propias', 'clases.nota']);
    expect(texto(h)).not.toContain('Nadie ha reservado esta clase.');
    expect(renglon(h)).not.toBeNull();
    expect(texto(h)).not.toMatch(/0 de 0|Vienen 0/);
  });

  it('sin reservas ni apartados, el vacío de siempre', () => {
    const h = html(vacia);
    expect(texto(h)).toContain('Nadie ha reservado esta clase.');
    expect(renglon(h)).toBeNull();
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
    expect(grande).toContain('disabled="" aria-label="Lugar 4, apartado mientras paga"');
    expect(grande).not.toContain('lucide-timer');
  });
});

describe('dos alumnas pagando (revisión de T6)', () => {
  it('cuentan las dos: 5 de 5, «Llena» porque eran los dos últimos, y el lector dice «2 apartados mientras pagan»', () => {
    expect(tomadosDe(dos)).toBe(5);
    expect(dos.ocupados).toBe(3);
    expect(hayLugarLibre(dos)).toBe(false);
    expect(textoLugares(dos)).toBe('Llena');
    expect(etiquetaDeLugares(dos, 'hoy', false)).toBe('Llena');
    expect(lugaresDeClase(dos).map((l) => l.estado)).toEqual(['ocupado', 'ocupado', 'ocupado', 'pago', 'pago']);
    expect(resumenLugares(lugaresDeClase(dos))).toBe('5 de 5 lugares ocupados · 2 apartados mientras pagan');
  });

  it('dos renglones al final de la lista, en el orden de sus reformers; vienen 3 alumnas', () => {
    const h = html(dos);
    const rs = [...h.matchAll(/<li[^>]*data-lugar="pago"[^>]*>.*?<\/li>/g)].map(([r]) => texto(r));
    expect(rs).toEqual(['Sofía MartínezApartado mientras pagahasta las9:02 AM', 'Andrea DíazApartado mientras pagahasta las9:01 AM']);
    expect(texto(h)).toContain('Vienen 3 alumnas.');
    expect(texto(h)).toMatch(/con José.*llena/);
  });
});

describe('el pie del día en la semana (revisión de T6)', () => {
  const clase = (ocupados: number, enPago: number): ClaseDeLaSemana =>
    ({ id: `c${ocupados}${enPago}`, time: '09:00', durationMinutes: 50, coach: libre.coach, ocupados, enPago, faltaron: null, sinMarcar: 0, cupo: 5, status: 'programada', terminada: false, extra: false, ajustada: false, cancelada: null, abiertaSola: false, cerrable: false }) as ClaseDeLaSemana;
  const dia = (fecha: string, clases: ClaseDeLaSemana[]): DiaDeLaSemana => ({ fecha, pasado: fecha < HOY, abierto: true, abreEl: null, abiertoAntes: false, clases });
  const pies = (clases: ClaseDeLaSemana[]) => {
    const dias = ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12'].map((f) => dia(f, f === '2026-12-10' ? clases : []));
    const h = renderToStaticMarkup(
      <Contexto value={{ permisos: new Set<PermissionKey>(PERMISOS_GERENCIA), ventana, dia: HOY, titulo: 'Clases', ir: nada, abrirClase: nada, cerrarClase: nada, yendo: false, yendoA: null, yendoAClase: null, ahora: AHORA, ocupar: () => nada }}>
        <Hojas value={{ abrir: nada, cerrar: nada }}>
          <VistaSemana semana={{ lunes: '2026-12-07', vistaHasta: '2026-12-16', dias }} error={null} lunes="2026-12-07" dia={HOY} foto={null} />
        </Hojas>
      </Contexto>,
    );
    return [...h.matchAll(/<footer[^>]*>(.*?)<\/footer>/g)].map(([, f]) => texto(f));
  };

  it('los lugares libres no cuentan el apartado mientras pagan', () => {
    expect(pies([clase(3, 1)])).toContain('1 lugar libre');
    expect(pies([clase(2, 1)])).toContain('2 lugares libres');
  });

  it('si el apartado era el último, «Todo lleno»', () => {
    expect(pies([clase(4, 1)])).toContain('Todo lleno');
  });
});
