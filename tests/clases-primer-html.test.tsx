import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { studioInstant } from '@/lib/booking/time';
import type { ClaseEquipo } from '@/lib/equipo/dia';
import type { PermissionKey } from '@/lib/permissions/catalog';

vi.mock('server-only', () => ({}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: () => {}, replace: () => {}, back: () => {}, refresh: () => {} }) }));
const { ClasesVista } = await import('@/app/panel/clases/clases-vista');

const HOY = '2026-12-09';
const c = (time: string, extra: Partial<ClaseEquipo> = {}): ClaseEquipo => ({
  id: time, localDate: HOY, time, startsAt: studioInstant(HOY, time), durationMinutes: 50, status: 'programada', terminada: false, cancelReason: null,
  cancelada: null, ofreceLugar: false, siSeCancela: null, abiertaSola: false, cerrable: false, movidaDe: null, coach: { id: 'a', short: 'Andrea', first: 'Andrea', name: 'Andrea', photo: null } as unknown as ClaseEquipo['coach'],
  ocupados: 0, nota: null, fila: [], acceso: { esSuya: false } as ClaseEquipo['acceso'],
  lugares: Array.from({ length: 5 }, (_, i) => ({ reformer: { id: `${i}`, number: i + 1, label: `${i + 1}` }, reserva: null, apartado: false })),
  ...extra,
});
const html = (leido: string, o: { dia?: string; data?: ClaseEquipo[]; permisos?: PermissionKey[] } = {}) =>
  renderToStaticMarkup(
    <ClasesVista
      direccion={{ dia: o.dia ?? HOY, clase: null, vista: 'dia', semana: null }}
      ventana={{ hoy: HOY, desde: '2026-11-09', vistaHasta: '2026-12-16', abiertosAntes: [], armadoHasta: '2026-12-23', descansa: [], descansosConClase: [], listaAbreMinutos: 30 }}
      permisos={o.permisos ?? ['clases.ver_todas']}
      dia={{ ok: true, data: o.data ?? [c('08:00'), c('09:00'), c('10:00')] }}
      clase={null}
      semana={null}
      foto={null}
      leido={studioInstant(HOY, leido).getTime()}
    />,
  );

describe('el primer HTML de Clases lleva la hora del servidor', () => {
  // El reloj de quien pinta marca otra cosa: manda la hora que leyó el servidor.
  beforeEach(() => void vi.useFakeTimers({ now: studioInstant(HOY, '23:00') }));
  afterEach(() => void vi.useRealTimers());
  it('«La que sigue» ya sale arriba, una vez, y no se repite en la lista', () => {
    const h = html('08:52');
    expect(h).toContain('aria-label="La que sigue: 9:00 AM, con Andrea, Quedan 5 lugares, sigue en 8 min"');
    expect(h).toContain('Sigue en 8 min</span>'); // con su punto, en lugar de «La que sigue»
    expect(h).not.toContain('La que sigue</span>');
    expect(h.match(/clase=09:00/g)).toHaveLength(1);
    expect(h.match(/clase=(08|10):00/g)).toHaveLength(2);
  });
  it('a más de una hora de empezar dice «La que sigue», sin punto', () => {
    const h = html('06:30');
    expect(h).toContain('La que sigue</span>');
    expect(h).not.toContain('sigue en');
  });
  it('sin ninguna por empezar, no sale', () => {
    expect(html('10:00')).not.toContain('La que sigue');
  });
});

describe('cómo va cada clase de hoy, en su tarjeta', () => {
  /** El enlace de esa clase, con sus dos formas (renglón y ficha). */
  const tarjeta = (h: string, hora: string) => h.match(new RegExp(`<a [^>]*clase=${hora}.*?</a>`))?.[0] ?? '';
  const veces = (s: string, t: string) => s.split(t).length - 1;

  it('la que ya empezó dice «En clase» en lugar de «Quedan 5 lugares»; «La que sigue», solo «Sigue en 8 min»', () => {
    const h = html('08:52', { data: [c('08:00', { durationMinutes: 60 }), c('09:00'), c('10:00')] });
    const ocho = tarjeta(h, '08:00');
    expect(ocho).toContain('aria-label="8:00 AM, con Andrea, 0 de 5, En clase"');
    expect(veces(ocho, 'En clase</span>')).toBe(2); // una por forma; a la vista hay una
    expect(ocho).not.toContain('Quedan');
    const nueve = tarjeta(h, '09:00');
    expect(nueve).toContain('Sigue en 8 min</span>');
    expect(nueve).not.toMatch(/En clase|Ya terminó/);
    const diez = tarjeta(h, '10:00');
    expect(diez).toContain('Quedan 5 lugares');
    expect(diez).not.toMatch(/En clase|Ya terminó|Sigue en/);
  });

  it('la que terminó, con su lista o sin ella: «5 de 5» y «Ya terminó», y su figura no da por llegada a quien no tiene marca', () => {
    const conMarcas = (marcas: ('llego' | null)[]) =>
      c('08:00', { terminada: true, ocupados: 5, lugares: c('08:00').lugares.map((l, i) => ({ ...l, reserva: { id: `b${i}`, alumna: { id: `s${i}`, name: 'Ana', lastName: 'X' }, status: 'tomada', attendance: marcas[i], marcas: { sinClases: false, venceEseDia: false }, salud: null, notaAlumna: null } })) });
    const falta = tarjeta(html('10:00', { data: [conMarcas(['llego', null, null, null, null])] }), '08:00');
    expect(falta).toContain('aria-label="8:00 AM, con Andrea, 5 de 5, Ya terminó"');
    expect(falta).toContain('Clase de las 8:00 AM: 1 llegó · 4 sin marcar');
    expect(falta).not.toMatch(/Llena|Llegaron/);
    const completa = tarjeta(html('10:00', { data: [conMarcas(['llego', 'llego', 'llego', 'llego', 'llego'])] }), '08:00');
    // Decisión del usuario del 2026-12-11: como el dibujo `ya8`, también con la lista completa, «5 de 5 · Ya terminó».
    expect(completa).toContain('aria-label="8:00 AM, con Andrea, 5 de 5, Ya terminó"');
    expect(completa).not.toMatch(/Llena|Llegaron/);
    expect(completa).toContain('Clase de las 8:00 AM: 5 llegaron');
    // A la coach, con la lista completa, sus alumnas y «5 de 5» junto a la figura.
    const coach = tarjeta(html('10:00', { data: [conMarcas(['llego', 'llego', 'llego', 'llego', 'llego'])], permisos: ['clases.ver_propias'] }), '08:00');
    expect(coach).toContain('aria-label="8:00 AM, 5 alumnas, Ya terminó"');
    expect(coach).toMatch(/<b class="[^"]*whitespace-nowrap[^"]*">5 de 5<\/b>/);
    expect(coach).not.toMatch(/Llena|Llegaron/);
  });

  it('la que terminó dice «Ya terminó» y, una vez por forma, cuántas llegaron', () => {
    const gerencia = tarjeta(html('10:00', { data: [c('08:00', { terminada: true })] }), '08:00');
    expect(veces(gerencia, 'Ya terminó</span>')).toBe(2);
    expect(veces(gerencia, 'Nadie reservó</b>')).toBe(2);
    const coach = tarjeta(html('10:00', { data: [c('08:00', { terminada: true })], permisos: ['clases.ver_propias'] }), '08:00');
    expect(veces(coach, 'Ya terminó</span>')).toBe(2);
    expect(veces(coach, 'Nadie reservó</')).toBe(2);
  });

  it('a la coach, la que terminó dice cuántas alumnas tuvo y, junto a la figura de la ficha, «5 de 5» (bloque 8, `fin8`)', () => {
    const reservas = (marcas: ('llego' | null)[]) =>
      c('08:00', { terminada: true, ocupados: 5, lugares: c('08:00').lugares.map((l, i) => ({ ...l, reserva: { id: `b${i}`, alumna: { id: `s${i}`, name: 'Ana', lastName: 'X' }, status: 'tomada', attendance: marcas[i], marcas: { sinClases: false, venceEseDia: false }, salud: null, notaAlumna: null } })) });
    const coach = tarjeta(html('10:00', { data: [reservas(['llego', null, null, null, null])], permisos: ['clases.ver_propias'] }), '08:00');
    expect(coach).toContain('aria-label="8:00 AM, 5 alumnas, Ya terminó"');
    expect(veces(coach, '5 alumnas</')).toBe(2); // bajo la hora, en renglón y en ficha
    expect(coach).toMatch(/<b class="[^"]*whitespace-nowrap[^"]*">5 de 5<\/b>/);
  });

  it('llena y con lista de espera: «Llena · 1 en espera» en la ficha y «Llena» junto a la figura; en renglón y al lector, solo «Llena» (`espera8`)', () => {
    const base = c('10:00');
    const llena = c('10:00', {
      ocupados: 5,
      lugares: base.lugares.map((l, i) => ({ ...l, reserva: { id: `b${i}`, alumna: { id: `s${i}`, name: 'Ana', lastName: 'X' }, status: 'reservada', attendance: null, marcas: { sinClases: false, venceEseDia: false }, salud: null, notaAlumna: null } })),
      fila: [{ alumna: { id: 'e1', name: 'Lola', lastName: 'X' }, status: 'esperando', venceOferta: null }],
    });
    const h = html('06:30', { data: [c('08:00'), llena] });
    // La de las 8 es «La que sigue»: la de las 10 va en su tarjeta.
    const diez = tarjeta(h, '10:00');
    // Al lector, «Llena» una vez y sin cuántas esperan (decisión del usuario del 2026-12-11); a la vista no cambia.
    expect(diez).toContain('aria-label="10:00 AM, con Andrea, Llena"');
    expect(diez).toContain('Llena · 1 en espera</span>');
    expect(diez).toMatch(/<b class="[^"]*whitespace-nowrap[^"]*">Llena<\/b>/);
    // En renglón, nada bajo la figura: no está en ningún dibujo (decisión del usuario del 2026-12-11).
    expect(diez).not.toContain('en espera</em>');
    expect(veces(diez, '1 en espera</')).toBe(1);
    // A la coach, que no oye sus lugares, «Llena» en lugar de cuántas esperan.
    const coach = tarjeta(html('06:30', { data: [c('08:00'), llena], permisos: ['clases.ver_propias'] }), '10:00');
    expect(coach).toContain('aria-label="10:00 AM, 5 alumnas, Llena"');
    // «La que sigue»: al lector, «Llena»; a la vista, con el punto medio.
    const sigue = html('09:30', { data: [llena] });
    expect(sigue).toContain('aria-label="La que sigue: 10:00 AM, con Andrea, Llena, ');
    expect(sigue).not.toMatch(/aria-label="La que sigue:[^"]*en espera/);
    expect(sigue).toContain('Llena · 1 en espera</b>');
  });

  it('cancelada, en un día que pasó o en uno sin abrir, no', () => {
    const cancelada = tarjeta(html('08:30', { data: [c('08:00', { status: 'cancelada', cancelada: { origen: 'clase', por: 'Ximena' } })] }), '08:00');
    expect(cancelada).toContain('Cancelada');
    const otro = (dia: string, terminada: boolean) => tarjeta(html('08:30', { dia, data: [c('08:00', { localDate: dia, startsAt: studioInstant(dia, '08:00'), terminada })] }), '08:00');
    for (const t of [cancelada, otro('2026-12-08', true), otro('2026-12-20', false)]) {
      expect(t).not.toBe('');
      expect(t).not.toMatch(/En clase|Ya terminó|Sigue en/);
    }
  });
});

describe('«Cerrar este día»: solo si queda una clase por empezar (el servidor contesta «ya no tiene clases por cancelar»)', () => {
  const permisos: PermissionKey[] = ['clases.ver_todas', 'clases.cancelar'];
  it('hoy, con una por empezar, sale; cuando la última ya empezó, no', () => {
    expect(html('09:59', { permisos })).toContain('Cerrar este día');
    expect(html('10:00', { permisos })).not.toContain('Cerrar este día');
    expect(html('08:30', { permisos, data: [c('08:00'), c('09:00', { status: 'cancelada', cancelada: { origen: 'clase', por: 'Ximena' } })] })).not.toContain('Cerrar este día');
  });
  it('otro día que no ha llegado, sí', () => {
    const dia = '2026-12-12';
    expect(html('22:00', { permisos, dia, data: [c('08:00', { localDate: dia, startsAt: studioInstant(dia, '08:00') })] })).toContain('Cerrar este día');
  });
});

describe('un día cerrado', () => {
  const permisos: PermissionKey[] = ['clases.ver_todas', 'clases.abrir', 'clases.cancelar'];
  const cerrada = (time: string, origen: 'dia' | 'tarde' = 'dia', sinCoach = false) => c(time, { status: 'cancelada', cancelada: { origen, por: 'Ximena', sinCoach } });

  it('mientras quede algo que abrir, «Volver a abrir el día»; si no, «Agregar una clase»: no se ofrece lo que el servidor rechaza', () => {
    const antes = html('08:30', { permisos, data: [cerrada('08:00'), cerrada('18:00')] });
    expect(antes).toContain('Volver a abrir el día');
    expect(antes).not.toContain('Agregar una clase');
    for (const h of [html('18:30', { permisos, data: [cerrada('08:00'), cerrada('18:00')] }), html('08:30', { permisos, data: [cerrada('18:00', 'dia', true)] })]) {
      expect(h).toContain('Hoy el estudio está cerrado');
      expect(h).not.toContain('Volver a abrir');
      expect(h).toContain('Agregar una clase');
    }
  });
  it('la tarde que se volvió a abrir ya empezada no dice «cerrada», y lo que queda se puede volver a cerrar', () => {
    const h = html('18:10', { permisos, data: [c('08:00', { terminada: true }), cerrada('18:00', 'tarde'), c('19:00')] });
    expect(h).not.toMatch(/está cerrada|Volver a abrir/);
    expect(h).toContain('Cerrar este día');
  });
});

describe('quién puede abrir (`puedeAbrir` del servidor: «Agregar clases» y «Ver todas las clases»)', () => {
  const sinAbrir = '2026-12-20';
  const dia = (permisos: PermissionKey[], o: { dia?: string; data?: ClaseEquipo[] } = {}) =>
    html('08:30', { dia: sinAbrir, data: [c('08:00', { localDate: sinAbrir, startsAt: studioInstant(sinAbrir, '08:00') })], permisos, ...o });

  it('con los dos, «Abrir ya» y «Agregar una clase»', () => {
    const h = dia(['clases.ver_todas', 'clases.abrir']);
    expect(h).toContain('Abrir ya');
    expect(h).toContain('Agregar una clase');
  });
  it('con uno solo, nada: el servidor lo rechazaría', () => {
    for (const permisos of [['clases.ver_propias', 'clases.abrir'], ['clases.ver_todas']] as PermissionKey[][])
      for (const h of [dia(permisos), dia(permisos, { data: [] }), dia(permisos, { data: [c('08:00', { status: 'cancelada', cancelada: { origen: 'dia', por: 'Ximena' } })] })])
        expect(h).not.toMatch(/Abrir ya|Agregar una clase|Volver a abrir/);
  });
});

describe('mañana y tarde, y la rejilla del día (crítica 1, F4)', () => {
  beforeEach(() => void vi.useFakeTimers({ now: studioInstant(HOY, '23:00') }));
  afterEach(() => void vi.useRealTimers());
  const dia = [c('08:00'), c('09:00'), c('18:00'), c('19:00')];
  const conClase = (leido: string, enDia = HOY) =>
    renderToStaticMarkup(
      <ClasesVista
        direccion={{ dia: enDia, clase: '18:00', vista: 'dia', semana: null }}
        ventana={{ hoy: HOY, desde: '2026-11-09', vistaHasta: '2026-12-16', abiertosAntes: [], armadoHasta: '2026-12-23', descansa: [], descansosConClase: [], listaAbreMinutos: 30 }}
        permisos={['clases.ver_todas']}
        dia={{ ok: true, data: dia }}
        clase={{ ok: true, data: dia[2]! }}
        semana={null}
        foto={null}
        leido={studioInstant(HOY, leido).getTime()}
      />,
    );

  it('cada turno lleva su título también en computadora, con el sol o la luna (solo desde lg), y ya no una sola rejilla', () => {
    const h = html('07:00', { data: dia });
    expect(h).toMatch(/<h2 class="[^"]*inline-flex[^"]*"><svg[^>]*lucide-sun[^>]*hidden[^>]*lg:block[^>]*>.*?<\/svg>Mañana<\/h2>/);
    expect(h).toMatch(/<svg[^>]*lucide-moon[^>]*>.*?<\/svg>Tarde<\/h2>/);
    expect(h).not.toContain('lg:contents');
    // El renglón del título ya no se esconde en computadora: ni `lg:hidden` en la clase de su `<header>`, en ningún orden.
    const turnos = [...h.matchAll(/<section aria-label="(Mañana|Tarde)" class="([^"]*)"><header class="([^"]*)"/g)];
    expect(turnos.map((m) => m[1])).toEqual(['Mañana', 'Tarde']);
    for (const [, turno, seccion, cabeza] of turnos) {
      expect(cabeza.split(' '), turno).not.toContain('lg:hidden');
      // 12 entre el título y sus clases en todos los anchos, como el dibujo (`.c1a-tu`, c1-a.css:8).
      expect(seccion.split(' '), turno).toContain('gap-3');
      expect(seccion, turno).not.toMatch(/(^| )gap-4( |$)|lg:gap-/);
    }
  });

  it('sin la clase a un lado: fichas de tres desde 34rem y de cuatro desde 1100', () => {
    const h = html('07:00', { data: dia });
    expect(h).toContain('@min-[34rem]/dia:grid-cols-3 @min-[34rem]/dia:gap-3 @min-[68.75rem]/dia:grid-cols-4');
    expect(h).not.toContain('@min-[23.75rem]/dia:grid-cols-2');
  });

  it('con la clase a un lado: siempre en fichas, de tres, dos (520 o menos) o una (380 o menos); los siete días dejan «Sin abrir»', () => {
    const h = conClase('07:00');
    expect(h).toContain('grid grid-cols-1 gap-3 @min-[23.75rem]/dia:grid-cols-2 @min-[32.5rem]/dia:grid-cols-3');
    expect(h).not.toContain('@min-[34rem]/dia:hidden'); // ni el renglón ni «Agregar una clase» al pie dependen del ancho
    expect(h).not.toContain('hidden @min-[34rem]/dia:flex');
    expect(h).toContain('@container/vista');
    expect(h).not.toContain('@max-[32.5rem]/vista:hidden'); // esta semana ya la ven entera
    // La semana que sigue: del jueves 17 al domingo 20, aún no; sin lugar, su «Sin abrir» se va.
    expect(conClase('07:00', '2026-12-14').match(/@max-\[32.5rem\]\/vista:hidden/g)).toHaveLength(4);
  });
});
