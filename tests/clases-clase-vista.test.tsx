import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { PISTA_OPCION } from '@/components/kit/pista-estilos';
import { studioInstant } from '@/lib/booking/time';
import { acceso, type Equipo } from '@/lib/equipo/acceso';
import type { ClaseEquipo } from '@/lib/equipo/dia';
import { etiquetaDeLugares } from '@/lib/panel/clases/dia';
import { limitesDeLectura, tocaReleer } from '@/lib/panel/clases/reloj';
import { llegaron } from '@/lib/panel/lugares';
import type { PermissionKey } from '@/lib/permissions/catalog';

vi.mock('server-only', () => ({}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: () => {}, replace: () => {}, back: () => {}, refresh: () => {} }) }));
const { VistaClase } = await import('@/app/panel/clases/vista-clase');
const { FOCO_HIJA } = await import('@/components/shell/hija-abierta');
const { Contexto, Hojas } = await import('@/app/panel/clases/contexto');

const HOY = '2026-12-09';
const en = (hora: string) => studioInstant(HOY, hora);
const REGLAS = { listaAbreMinutos: 30, saludDiasAtras: 2, cierraMinutos: 60 };
const JOSE: Equipo = { id: 'u', name: 'José', permissions: new Set<PermissionKey>(['clases.ver_propias', 'lista.pasar', 'clases.nota']), coachId: 'jose', role: null };

/** Una clase de José a las 8:00 AM con Clara en el lugar 1, como la contesta el servidor a esa hora. */
function leida(hora: string, quien: Equipo = JOSE): ClaseEquipo {
  const fila = { coachId: 'jose', localDate: HOY, startsAt: en('08:00'), durationMinutes: 50, status: 'programada' as const, closedAt: null };
  return {
    id: 'c1', localDate: HOY, time: '08:00', startsAt: fila.startsAt, durationMinutes: 50, status: 'programada', terminada: en(hora) >= en('08:50'), cancelReason: null, cancelada: null,
    ofreceLugar: false, siSeCancela: null, abiertaSola: false, cerrable: false, movidaDe: null, coach: { id: 'jose', name: 'José', short: 'José', first: 'José', photo: null }, ocupados: 1, nota: null, fila: [],
    acceso: acceso(quien, fila, en(hora), REGLAS),
    lugares: Array.from({ length: 5 }, (_, i) => ({
      reformer: { id: `r${i}`, number: i + 1, label: `${i + 1}` },
      apartado: false,
      reserva: i > 0 ? null : { id: 'b1', alumna: { id: 's1', name: 'Clara', lastName: 'Clases' }, status: 'reservada', attendance: null, marcas: { sinClases: false, venceEseDia: false }, salud: null, notaAlumna: null },
    })),
  };
}

const ventana = { hoy: HOY, desde: '2026-11-09', vistaHasta: '2026-12-16', abiertosAntes: [], armadoHasta: '2026-12-23', descansa: [], descansosConClase: [], listaAbreMinutos: 30 };
const nada = () => {};
const html = (clase: ClaseEquipo | null, hora: string, ir: { yendo?: boolean; yendoAClase?: string; permisos?: ReadonlySet<PermissionKey> } = {}) =>
  renderToStaticMarkup(
    <Contexto value={{ permisos: ir.permisos ?? JOSE.permissions, ventana, dia: HOY, titulo: 'Mis clases', ir: nada, abrirClase: nada, cerrarClase: nada, yendo: ir.yendo ?? false, yendoA: null, yendoAClase: ir.yendoAClase ?? null, ahora: en(hora), ocupar: () => nada }}>
      <Hojas value={{ abrir: nada, cerrar: nada }}>
        <VistaClase clase={clase} error={null} alCerrar={nada} />
      </Hojas>
    </Contexto>,
  );

/** Solo lo que se lee: el punto de «Tu clase · 4 de 5 lugares» va en su propia pieza (`ConPunto`). */
const texto = (h: string) => h.replace(/<[^>]+>/g, '');

describe('una clase cancelada', () => {
  const cancelada = (sinEnterarse?: { name: string; lastName: string }[]): ClaseEquipo => ({ ...leida('07:00'), status: 'cancelada', cancelada: { origen: 'clase', por: 'Ximena', sinEnterarse } });
  const natalia = { name: 'Natalia', lastName: 'Clases' };

  it('bajo quién la canceló, quién no se ha enterado', () => {
    const h = texto(html(cancelada([natalia]), '07:00'));
    expect(h).toContain('La canceló Ximena');
    expect(h).toContain('Natalia no se ha enterado: está en Inicio.');
  });

  it('si todas se enteraron, si no lo puede ver o si la hora ya pasó, nada', () => {
    expect(html(cancelada([]), '07:00')).not.toContain('enterado');
    expect(html(cancelada(), '07:00')).not.toContain('enterado');
    expect(html(cancelada([natalia]), '08:00')).not.toContain('enterado');
  });
});

describe('una clase abierta', () => {
  it('si la coach la abre antes de tiempo, al abrir la lista se vuelve a leer y salen los círculos, sin recargar', () => {
    const antes = leida('07:20');
    expect(html(antes, '07:20')).not.toContain('Marcar a Clara C.');
    const limites = limitesDeLectura([antes], ventana);
    const leido = en('07:20').getTime();
    expect(tocaReleer({ limites, leido, ahora: en('07:29').getTime(), previo: null })).toBeNull();
    expect(tocaReleer({ limites, leido, ahora: en('07:30').getTime(), previo: null })).not.toBeNull();
    const despues = html(leida('07:30'), '07:30');
    expect(despues).toContain('aria-label="Marcar a Clara C.: llegó"');
    expect(despues).toContain('Sigue en 30 min');
  });

  it('al cerrarla se queda como está; «Cargando la lista…» solo al ir a otra clase', () => {
    const c = leida('08:05');
    expect(html(c, '08:05', { yendo: true })).not.toContain('Cargando la lista');
    expect(html(c, '08:05', { yendo: true })).toContain('Clara C.');
    expect(html(c, '08:05', { yendo: true, yendoAClase: 'c2' })).toContain('Cargando la lista');
  });
});

/** La clase de José con tres alumnas (Clara sin marcar, Diana «Llegó», Elsa «Faltó»), como la contesta el servidor. */
function conTres(hora: string, quien: Equipo = JOSE): ClaseEquipo {
  const c = leida(hora, quien);
  const clara = c.lugares[0].reserva!;
  c.lugares[1].reserva = { ...clara, id: 'b2', alumna: { id: 's2', name: 'Diana', lastName: 'Clases' }, attendance: 'llego' };
  c.lugares[2].reserva = { ...clara, id: 'b3', alumna: { id: 's3', name: 'Elsa', lastName: 'Clases' }, attendance: 'falta' };
  return { ...c, ocupados: 3 };
}
/** La opción marcada en la pista de esa alumna. */
const enSuPista = (h: string, nombre: string) =>
  h.split(`role="radiogroup" aria-label="Marca de ${nombre}"`)[1]?.split('</li>')[0].match(/role="radio" aria-checked="true".*?<span class="[^"]*">(Llegó|Faltó)<\/span>/)?.[1] ?? null;
const cuenta = (h: string) => h.match(/(\d+) de (\d+)<\/b>/)?.slice(1, 3).map(Number);

it('en una clase pasada, una alumna borrada sale completa: su nombre, su inicial en el círculo y su marca', () => {
  const c = conTres('08:50');
  c.lugares[1].reserva = { ...c.lugares[1].reserva!, alumna: { id: 's2', name: 'Alumna borrada', lastName: '' } };
  const renglon = html(c, '08:50').split('<li').find((x) => x.includes('Alumna borrada')) ?? '';
  expect(texto(`<li${renglon}`)).toMatch(/^AAlumna borradaLugar 2/);
  expect(renglon).toContain('aria-label="Marca de Alumna borrada"');
  expect(renglon).not.toMatch(/<img|href=/);
  expect(enSuPista(html(c, '08:50'), 'Alumna borrada')).toBe('Llegó');
});

describe('la lista al terminar la clase', () => {
  const corrige: Equipo = { ...JOSE, permissions: new Set<PermissionKey>([...JOSE.permissions, 'lista.corregir']) };
  const gerencia: Equipo = { id: 'g', name: 'Ximena', permissions: new Set<PermissionKey>(['clases.ver_todas', 'lista.corregir']), coachId: null, role: null };

  it('durante la clase, el círculo; al terminar, la coach marca con «Llegó | Faltó»', () => {
    const durante = html(conTres('08:30'), '08:30');
    expect(durante).toContain('aria-label="Marcar a Clara C.: llegó"');
    expect(durante).not.toContain('role="radiogroup"');
    const fin = html(conTres('08:50'), '08:50');
    expect(fin).not.toContain('Marcar a ');
    expect([enSuPista(fin, 'Clara C.'), enSuPista(fin, 'Diana C.'), enSuPista(fin, 'Elsa C.')]).toEqual([null, 'Llegó', 'Faltó']); // a Clara le falta su marca
  });

  it('en «Llegó | Faltó» la elegida va en negrita (600) y la otra se queda en 500 (decisión del usuario del 2026-12-11)', () => {
    const fin = html(conTres('08:50'), '08:50');
    const grupo = fin.split('role="radiogroup" aria-label="Marca de Diana C."')[1]?.split('>')[0] ?? '';
    expect(grupo).toMatch(/aria-checked=true\]\]:font-semibold/);
    // Solo aquí: la pista del kit sigue en 500 para todas.
    expect(PISTA_OPCION).toContain('font-medium');
    expect(PISTA_OPCION).not.toContain('font-semibold');
  });

  it('con alguna sin marcar cuenta solo las marcadas y no cambia cuando el reloj la cierra; su tarjeta dice sus lugares', () => {
    expect(cuenta(html(conTres('08:30'), '08:30'))).toEqual([1, 3]);
    for (const quien of [JOSE, gerencia]) {
      const c = conTres('08:50', quien);
      const cerrada = { ...c, lugares: c.lugares.map((l) => (l.reserva && l.reserva.attendance !== 'falta' ? { ...l, reserva: { ...l.reserva, status: 'tomada' as const } } : l)) };
      for (const x of [c, cerrada]) {
        expect(cuenta(html(x, '08:50', { permisos: quien.permissions }))).toEqual([1, 3]);
        expect(etiquetaDeLugares(x, 'hoy', false)).toBe('3 de 5');
      }
      // Marcada la que faltaba, la clase dice cuántas llegaron; su tarjeta, los lugares que se reservaron (decisión del usuario
      // del 2026-12-11: como el dibujo `ya8`, «5 de 5 · Ya terminó»).
      const completa = { ...c, lugares: c.lugares.map((l) => (l.reserva?.attendance === null ? { ...l, reserva: { ...l.reserva, attendance: 'llego' as const } } : l)) };
      expect(cuenta(html(completa, '08:50', { permisos: quien.permissions }))).toEqual([2, 3]);
      expect(etiquetaDeLugares(completa, 'hoy', false)).toBe('3 de 5');
      expect(llegaron(completa)).toBe(2);
    }
    // A quien solo la ve, en el renglón también.
    const h = html(conTres('08:50', gerencia), '08:50', { permisos: gerencia.permissions });
    expect(h.split('<li ')[1]).toContain('Clara C.');
    expect(h.split('<li ')[1]).toContain('Aún no</span>');
  });

  it('terminada y sin nadie marcada, la cuenta no se ve (su lugar se queda); con la primera marca, sí', () => {
    const p = (h: string) => h.match(/<p class="([^"]*)"><b[^>]*>(\d+) de \d+<\/b>/);
    const nadie = p(html(leida('08:50'), '08:50'));
    expect(nadie?.[1].split(' ')).toContain('invisible');
    expect(p(html(conTres('08:50'), '08:50'))?.[1].split(' ')).not.toContain('invisible');
    // Durante la clase se queda como estaba: «0 de 1 llegaron».
    expect(p(html(leida('08:30'), '08:30'))?.[1].split(' ')).not.toContain('invisible');
  });

  it('llena y ya terminada, la cabecera no dice «llena»', () => {
    const c = leida('08:50');
    c.lugares = c.lugares.map((l, i) => ({ ...l, reserva: { ...c.lugares[0].reserva!, id: `b${i}` } }));
    c.ocupados = 5;
    expect(texto(html(c, '08:50'))).toContain('Tu clase · 5\u00a0de\u00a05\u00a0lugares');
  });

  it('con «Pasar lista» y «Corregir» a la vez, un solo camino: la pista, sin «Corregir la lista»', () => {
    const h = html(conTres('08:50', corrige), '08:50', { permisos: corrige.permissions });
    expect(h.match(/role="radiogroup"/g)).toHaveLength(3);
    expect(h).not.toContain('Corregir la lista');
    const soloCorrige = html(conTres('08:50', gerencia), '08:50', { permisos: gerencia.permissions });
    expect(soloCorrige).not.toContain('role="radiogroup"');
    expect(soloCorrige).toContain('Corregir la lista');
  });

  it('con el reloj del aparato atrás, la cabecera dice «Ya terminó», como la lista', () => {
    const h = html(conTres('08:50'), '08:40');
    expect(h).toContain('Ya terminó');
    expect(h).not.toMatch(/En clase|Empezó hace/);
  });
});

describe('lo demás de la clase', () => {
  it('el nombre de la coach, completo como la nombra el estudio: «con Mary Tere»', () => {
    const c = { ...leida('07:00'), coach: { id: 'mt', name: 'Mary Tere Prueba', short: 'Mary Tere', first: 'Mary', photo: null } };
    expect(texto(html(c, '07:00', { permisos: new Set<PermissionKey>(['clases.ver_todas']) }))).toContain('con Mary Tere · 1\u00a0de\u00a05\u00a0lugares');
  });


  it('la salud: «Algo que cuidar», sin escribir qué; si solo dejó a quién llamar, nada', () => {
    const c = conTres('08:30');
    c.lugares[0].reserva!.salud = { lesion: 'Rodilla derecha', embarazo: true, emergencia: null };
    c.lugares[1].reserva!.salud = { lesion: null, embarazo: false, emergencia: { nombre: 'Luis', telefono: '+52 998 000 0000' } };
    const h = html(c, '08:30');
    expect(h.match(/Algo que cuidar/g)).toHaveLength(1);
    expect(h).not.toMatch(/Rodilla|Embarazo|Luis/);
  });

  it('con lo que queda apartado para la espera está llena, como en su tarjeta', () => {
    const c = leida('07:00');
    c.lugares = c.lugares.map((l, i) => (i < 4 ? { ...l, reserva: { ...c.lugares[0].reserva!, id: `b${i}` } } : { ...l, apartado: true }));
    c.ocupados = 4;
    expect(texto(html(c, '07:00'))).toContain('Tu clase · llena');
    expect(etiquetaDeLugares(c, 'hoy', false)).toBe('Llena');
    c.lugares[4].apartado = false;
    expect(texto(html(c, '07:00'))).toContain('Tu clase · 4\u00a0de\u00a05\u00a0lugares');
  });

  it('«En espera» sale aunque nadie tenga reserva', () => {
    const c = leida('07:00');
    c.lugares[0].reserva = null;
    c.ocupados = 0;
    c.fila = [{ alumna: { id: 's9', name: 'Lola', lastName: 'Clases' }, status: 'esperando', venceOferta: null }];
    const h = html(c, '07:00');
    expect(h).toContain('Nadie ha reservado esta clase.');
    expect(h).toContain('En espera');
    expect(h).toContain('Lola Clases');
  });

  it('«En espera» va después de las alumnas, con su número y el nombre completo (bloque 1, `d-esp`; ELECCIONES-P8 F)', () => {
    const c = leida('07:00');
    c.fila = [
      { alumna: { id: 's8', name: 'Ana Lucía', lastName: 'Pech' }, status: 'esperando', venceOferta: null },
      { alumna: { id: 's9', name: 'Ivonne', lastName: '' }, status: 'esperando', venceOferta: null },
    ];
    const h = html(c, '07:00');
    const espera = h.slice(h.indexOf('aria-label="En espera"'));
    expect(h.indexOf('aria-label="En espera"')).toBeGreaterThan(h.lastIndexOf('</ul>'));
    expect(texto(espera)).toMatch(/>En espera\s*1\s*Ana Lucía Pech\s*2\s*Ivonne/);
  });

  it('antes de la primera marca, junto a los círculos: «Vienen N alumnas.» (espera8, coach8); a quien pasa lista, su cuenta', () => {
    const gerencia = new Set<PermissionKey>(['clases.ver_todas']);
    const c = leida('07:00');
    expect(texto(html(c, '07:00', { permisos: gerencia }))).toContain('Viene 1 alumna.');
    const tres = { ...c, lugares: c.lugares.map((l, i) => (i < 3 ? { ...l, reserva: { ...c.lugares[0].reserva!, id: `b${i}` } } : l)), ocupados: 3 };
    expect(texto(html(tres, '07:00', { permisos: gerencia }))).toContain('Vienen 3 alumnas.');
    // La coach antes de abrir su lista, también; abierta, la cuenta desde «0 de 1 llegaron», sin «Vienen».
    expect(texto(html(c, '07:00'))).toContain('Viene 1 alumna.');
    const abierta = html(leida('07:30'), '07:30');
    expect(cuenta(abierta)).toEqual([0, 1]);
    expect(abierta).not.toMatch(/Vienen? 1 alumna/);
    // Con alguna marca o ya terminada, ya no.
    expect(html(conTres('08:30'), '08:30')).not.toMatch(/Vienen? \d alumnas?\./);
    expect(html(leida('08:50'), '08:50', { permisos: gerencia })).not.toMatch(/Vienen? \d alumnas?\./);
  });

  it('su hora recibe el foco al abrirla en el lugar del día', () => {
    expect(html(leida('07:00'), '07:00')).toMatch(new RegExp(`<h2 [^>]*${FOCO_HIJA}="true"[^>]*>8:00 AM`));
  });
});
