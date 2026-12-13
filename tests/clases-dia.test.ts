import { describe, expect, it } from 'vitest';
import { studioInstant } from '@/lib/booking/time';
import {
  cerradoDesde, cierreVigente, clasesALaVista, diaCorto, diasDeLaTira, elDia, enEsperaDeClase, estadoDelDia, etiquetaDeLugares, fraseVacio, intermediosDe, juntar,
  laQueSigue, mesDe, nombreDeClase, nombreEnLaTira, porReabrir, puedeVerClases, quedanDeClase, quienCerro, rangoDeSemana, sePuedeAbrir, tituloDeClases, turnosDe,
} from '@/lib/panel/clases/dia';
import type { PermissionKey } from '@/lib/permissions/catalog';

const can = (origen: 'clase' | 'dia' | 'manana' | 'tarde' | 'horario', por: string | null = 'Ximena') => ({ cancelada: { origen, por } });
const vive = { cancelada: null };

describe('lo puro del día de Clases', () => {
  it('turnos: la mañana antes de las 14:00, sin turnos vacíos', () => {
    expect(turnosDe([{ time: '08:00' }, { time: '09:00' }, { time: '18:00' }])).toEqual([
      { turno: 'manana', clases: [{ time: '08:00' }, { time: '09:00' }] },
      { turno: 'tarde', clases: [{ time: '18:00' }] },
    ]);
    expect(turnosDe([{ time: '13:59' }]).map((t) => t.turno)).toEqual(['manana']);
    expect(turnosDe([{ time: '14:00' }]).map((t) => t.turno)).toEqual(['tarde']);
  });
  it('lo cerrado no se pinta como clase; la cancelada sola sí, tachada', () => {
    expect(clasesALaVista([vive, can('clase'), can('tarde'), can('horario')])).toEqual([vive, can('clase'), can('horario')]);
  });
  it('quién cerró esa parte', () => {
    expect(quienCerro([vive, can('tarde', 'Ximena')], 'tarde')).toBe('Ximena');
    expect(quienCerro([can('dia', null)], 'dia')).toBeNull();
  });
  it('el vacío, con sus textos exactos (abrir6)', () => {
    expect(fraseVacio({ pasado: false, esCoach: false, descansa: false, nombreDia: 'martes' })).toEqual({ titulo: 'No hay clases este día', texto: 'Elige otro día arriba.' });
    expect(fraseVacio({ pasado: true, esCoach: false, descansa: false, nombreDia: 'martes' }).titulo).toBe('No hubo clases este día');
    expect(fraseVacio({ pasado: false, esCoach: true, descansa: false, nombreDia: 'martes' }).titulo).toBe('No das clases este día');
    expect(fraseVacio({ pasado: true, esCoach: true, descansa: false, nombreDia: 'martes' }).titulo).toBe('No diste clases este día');
    expect(fraseVacio({ pasado: false, esCoach: false, descansa: true, nombreDia: 'domingo' }).texto).toBe('El domingo el estudio descansa.');
  });
  it('nombres y fechas en palabras', () => {
    expect(nombreDeClase({ localDate: '2026-12-08', time: '08:00' })).toBe('Martes 8 AM');
    expect(nombreDeClase({ localDate: '2026-12-08', time: '18:30' })).toBe('Martes 6:30 PM');
    expect(elDia('2026-12-17')).toBe('jueves 17');
    expect(mesDe('2026-11-30')).toBe('Noviembre 2026');
    expect(rangoDeSemana('2026-12-07')).toBe('7 – 13 de diciembre');
    expect(rangoDeSemana('2026-11-30')).toBe('30 de noviembre – 6 de diciembre');
    expect(juntar(['a'])).toBe('a');
    expect(juntar(['a', 'b'])).toBe('a y b');
    expect(juntar(['a', 'b', 'c'])).toBe('a, b y c');
  });
  it('cómo está un día', () => {
    const v = { hoy: '2026-12-09', vistaHasta: '2026-12-16', abiertosAntes: ['2026-12-19'] };
    expect(['2026-12-08', '2026-12-09', '2026-12-16', '2026-12-17', '2026-12-19'].map((f) => estadoDelDia(f, v))).toEqual(['pasado', 'hoy', 'abierto', 'sinAbrir', 'abierto']);
  });
  it('quién ve Clases', () => {
    expect(puedeVerClases(new Set<PermissionKey>(['clases.ver_propias']))).toBe(true);
    expect(puedeVerClases(new Set<PermissionKey>(['alumnas.ver']))).toBe(false);
    expect(tituloDeClases(new Set<PermissionKey>(['clases.ver_todas', 'clases.ver_propias']))).toBe('Clases');
    expect(tituloDeClases(new Set<PermissionKey>(['clases.ver_propias']))).toBe('Mis clases');
  });
  it('se puede abrir hasta lo armado, y no después (el servidor rechaza o salta esos días)', () => {
    const v = { armadoHasta: '2026-12-23' };
    expect(['2026-12-17', '2026-12-23', '2026-12-24'].map((f) => sePuedeAbrir(f, v))).toEqual([true, true, false]);
  });
});

describe('lo que dice cada tarjeta de sus lugares (spec 6.2; `dias6`, `lug`)', () => {
  const c = (ocupados: number, extra: Partial<{ terminada: boolean; faltas: number; apartados: number }> = {}) => ({
    terminada: extra.terminada ?? false,
    status: 'programada' as const,
    lugares: Array.from({ length: 5 }, (_, i) => ({
      reformer: { id: `r${i}`, number: i + 1, label: `${i + 1}` },
      apartado: i >= ocupados && i < ocupados + (extra.apartados ?? 0),
      reserva: i < ocupados ? ({ status: i < (extra.faltas ?? 0) ? 'falta' : 'tomada', attendance: null } as never) : null,
    })),
  });
  /** La misma, con todas marcadas «Llegó». */
  const conLista = (x: ReturnType<typeof c>) => ({ ...x, lugares: x.lugares.map((l) => (l.reserva ? { ...l, reserva: { status: 'tomada', attendance: 'llego' } as never } : l)) });
  it('lo que viene: «n de 5» o «Llena»; un día sin abrir, «Sin abrir»', () => {
    expect(etiquetaDeLugares(c(3), 'hoy', false)).toBe('3 de 5');
    expect(etiquetaDeLugares(c(5), 'abierto', false)).toBe('Llena');
    expect(etiquetaDeLugares(c(0), 'sinAbrir', false)).toBe('Sin abrir');
  });
  it('lo que ya pasó: cuántas llegaron', () => {
    expect(etiquetaDeLugares(c(4, { terminada: true, faltas: 1 }), 'pasado', false)).toBe('Llegaron 3');
    expect(etiquetaDeLugares(c(1, { terminada: true }), 'pasado', false)).toBe('Llegó 1');
    expect(etiquetaDeLugares(c(0, { terminada: true }), 'pasado', false)).toBe('Nadie reservó');
    // Una de hoy que ya terminó, con su lista completa, no: decisión del usuario del 2026-12-11, como el dibujo `ya8`
    // («5 de 5 · Ya terminó»: los lugares que se reservaron). Cuántas llegaron lo dice la clase al abrirla.
    expect(etiquetaDeLugares(conLista(c(4, { terminada: true })), 'hoy', false)).toBe('4 de 5');
    expect(etiquetaDeLugares(conLista(c(5, { terminada: true })), 'hoy', false)).toBe('5 de 5');
    expect(etiquetaDeLugares(c(5, { terminada: true, faltas: 2 }), 'hoy', false)).toBe('5 de 5');
    expect(etiquetaDeLugares(conLista(c(4, { terminada: true })), 'pasado', false)).toBe('Llegaron 4');
  });
  it('una de hoy que ya terminó, con alguna sin marcar: sus lugares, nunca «Llena» ni «Llegaron»', () => {
    expect(etiquetaDeLugares(c(5, { terminada: true }), 'hoy', false)).toBe('5 de 5');
    for (const esCoach of [true, false]) {
      expect(etiquetaDeLugares(c(5, { terminada: true }), 'pasado', esCoach)).toBe('Llegaron 5');
      expect(etiquetaDeLugares(c(0, { terminada: true }), 'hoy', esCoach)).toBe('Nadie reservó');
    }
  });
  it('a la coach, la de hoy que ya terminó dice cuántas alumnas tuvo, con su lista o sin ella (bloque 8, `fin8`)', () => {
    expect(etiquetaDeLugares(c(5, { terminada: true }), 'hoy', true)).toBe('5 alumnas');
    expect(etiquetaDeLugares(conLista(c(4, { terminada: true })), 'hoy', true)).toBe('4 alumnas');
    expect(etiquetaDeLugares(c(1, { terminada: true }), 'hoy', true)).toBe('1 alumna');
    // La de un día que ya pasó sigue diciendo cuántas llegaron.
    expect(etiquetaDeLugares(conLista(c(4, { terminada: true })), 'pasado', true)).toBe('Llegaron 4');
  });
  it('a la coach: cuántas alumnas; un día sin abrir le dice también «Sin abrir» (spec 368; `libre-d.js:151`)', () => {
    expect(etiquetaDeLugares(c(1), 'hoy', true)).toBe('1 alumna');
    expect(etiquetaDeLugares(c(4), 'hoy', true)).toBe('4 alumnas');
    expect(etiquetaDeLugares(c(2), 'sinAbrir', true)).toBe('Sin abrir');
  });
  it('cuántos lugares quedan (la ficha ancha, `quedan`, p6-linea.js:20): no en lo que ya pasó ni en un día sin abrir', () => {
    expect(quedanDeClase(c(3), 'hoy')).toBe('Quedan 2 lugares');
    expect(quedanDeClase(c(4), 'abierto')).toBe('Queda 1 lugar');
    expect(quedanDeClase(c(5), 'abierto')).toBe('Llena');
    expect(quedanDeClase(c(2), 'sinAbrir')).toBeNull();
    expect(quedanDeClase(c(2, { terminada: true }), 'hoy')).toBeNull();
  });
  it('lo apartado para la lista de espera no está libre: 4 reservas y 1 apartado es «Llena»', () => {
    expect(etiquetaDeLugares(c(4, { apartados: 1 }), 'hoy', false)).toBe('Llena');
    expect(quedanDeClase(c(4, { apartados: 1 }), 'hoy')).toBe('Llena');
    // Con otro libre: lo ocupado son las reservas y queda uno (como `resumenLugares`, A3).
    expect(etiquetaDeLugares(c(3, { apartados: 1 }), 'hoy', false)).toBe('3 de 5');
    expect(quedanDeClase(c(3, { apartados: 1 }), 'hoy')).toBe('Queda 1 lugar');
  });
  it('llena y con lista de espera: «Llena · 1 en espera» (`quedan`, libre-d.js:35; espera8); junto a los puntos sigue «Llena»', () => {
    const esperan = (n: number) => Array.from({ length: n }, (_, i) => ({ alumna: { id: `e${i}`, name: 'E', lastName: '' }, status: 'esperando' as const, venceOferta: null }));
    const llena = (n: number, extra: Parameters<typeof c>[1] = {}) => ({ ...c(5, extra), fila: esperan(n) });
    expect(quedanDeClase(llena(1), 'hoy')).toBe('Llena · 1 en espera');
    expect(quedanDeClase(llena(2), 'abierto')).toBe('Llena · 2 en espera');
    expect(enEsperaDeClase(llena(2), 'hoy')).toBe(2);
    expect(etiquetaDeLugares(llena(1), 'hoy', false)).toBe('Llena');
    // La que tiene un lugar apartado para la primera de la fila también está llena.
    expect(quedanDeClase({ ...c(4, { apartados: 1 }), fila: esperan(1) }, 'hoy')).toBe('Llena · 1 en espera');
    // Sin nadie esperando, o con lugar libre, como antes.
    expect(quedanDeClase(llena(0), 'hoy')).toBe('Llena');
    expect(enEsperaDeClase(llena(0), 'hoy')).toBe(0);
    expect(quedanDeClase({ ...c(4), fila: esperan(1) }, 'hoy')).toBe('Queda 1 lugar');
    expect(enEsperaDeClase({ ...c(4), fila: esperan(1) }, 'hoy')).toBe(0);
    // Ya terminada o un día sin abrir, nadie espera.
    expect(enEsperaDeClase(llena(1, { terminada: true }), 'hoy')).toBe(0);
    expect(enEsperaDeClase(llena(1), 'sinAbrir')).toBe(0);
    expect(enEsperaDeClase(llena(1), 'pasado')).toBe(0);
  });
});

describe('la que sigue (`sigueH`, libre-d.js:137)', () => {
  const k = (time: string, extra: Partial<{ status: 'programada' | 'cancelada'; terminada: boolean }> = {}) => ({
    id: time, status: 'programada' as 'programada' | 'cancelada', terminada: false, startsAt: studioInstant('2026-12-09', time), ...extra,
  });
  const hoy = [k('08:00'), k('09:00', { status: 'cancelada' }), k('10:00'), k('18:00')];
  it('la primera que no ha empezado ni se canceló', () => {
    expect(laQueSigue(hoy, studioInstant('2026-12-09', '07:00'))?.id).toBe('08:00');
    expect(laQueSigue(hoy, studioInstant('2026-12-09', '08:30'))?.id).toBe('10:00');
    expect(laQueSigue(hoy, studioInstant('2026-12-09', '19:00'))).toBeNull();
  });
  it('a la hora en punto ya empezó: pasa a la otra', () => {
    expect(laQueSigue(hoy, studioInstant('2026-12-09', '08:00'))?.id).toBe('10:00');
  });
});

describe('un día cerrado con una clase ya empezada (duda 19; p1-linea.js:347-350)', () => {
  const k = (time: string, cancelada: { origen: 'clase' | 'dia' | 'manana' | 'tarde'; por: string | null } | null = null) => ({
    time, cancelada, status: cancelada ? ('cancelada' as const) : ('programada' as const),
  });
  const cierre = (origen: 'dia' | 'manana' | 'tarde') => ({ origen, por: 'Ximena' });
  it('la hora de la primera que se canceló con el cierre, si antes hay una que se queda', () => {
    expect(cerradoDesde([k('08:00'), k('09:00', cierre('dia')), k('18:00', cierre('dia'))])).toBe('09:00');
    // La mañana y la tarde, cerradas por separado, también son el día (`cierreVigente`).
    expect(cerradoDesde([k('08:00'), k('09:00', cierre('manana')), k('18:00', cierre('tarde'))])).toBe('09:00');
    // Grupo I del 2B (2026-12-12): la mañana y la tarde cerradas, cada una con la suya en pie: desde después de la última.
    expect(cerradoDesde([k('08:00'), k('09:00', cierre('manana')), k('18:00'), k('19:00', cierre('tarde'))])).toBe('19:00');
  });
  it('todo el día cancelado, o la que sigue en pie va después: sin hora', () => {
    expect(cerradoDesde([k('08:00', cierre('dia')), k('09:00', cierre('dia'))])).toBeNull();
    expect(cerradoDesde([k('08:00', { origen: 'clase', por: null }), k('09:00', cierre('dia'))])).toBeNull();
    expect(cerradoDesde([k('08:00', cierre('dia')), k('12:00')])).toBeNull();
    // El grupo H del 2B en Clases: la mañana cerrada antes y la de las 6:00 PM en pie siguen siendo «Hoy está cerrado.».
    const h = [k('08:00', cierre('manana')), k('09:00', cierre('manana')), k('10:00', cierre('manana')), k('18:00'), k('19:00', cierre('tarde')), k('20:00', cierre('tarde'))];
    expect(cerradoDesde(h)).toBeNull();
    // Una en pie después de la última cerrada: sin hora, como el Inicio (`desdeLaQueQuedo`).
    expect(cerradoDesde([k('08:00'), k('09:00', cierre('manana')), k('18:00')])).toBeNull();
  });
});

describe('la tira de días y lo que se abre de más (spec 6.2)', () => {
  const v = { hoy: '2026-12-09', desde: '2026-11-09', vistaHasta: '2026-12-16', abiertosAntes: ['2026-12-18'], armadoHasta: '2026-12-23', descansa: [6], descansosConClase: [] as string[] };
  it('de 30 días atrás hasta lo armado; si la dirección pide uno de fuera, también ese', () => {
    const t = diasDeLaTira(v, '2026-12-09');
    expect([t[0], t.at(-1), t.length]).toEqual(['2026-11-09', '2026-12-23', 45]);
    expect(diasDeLaTira(v, '2026-10-01')[0]).toBe('2026-10-01');
    expect(diasDeLaTira(v, '2027-01-04').at(-1)).toBe('2027-01-04');
  });
  it('uno muy lejos no llena la pantalla de días: solo los de alrededor', () => {
    for (const [dia, primero, ultimo] of [['2001-03-10', '2001-03-03', '2001-03-17'], ['2399-01-10', '2399-01-03', '2399-01-17']]) {
      const t = diasDeLaTira(v, dia);
      expect([t[0], t.at(-1), t.length]).toEqual([primero, ultimo, 15]);
      expect(t).toContain(dia);
    }
  });
  it('el nombre de cada día para el lector: el de otro mes lo dice, y lo que en pantalla dice su ropa', () => {
    expect(nombreEnLaTira('2026-12-09', v)).toBe('miércoles 9, hoy');
    expect(nombreEnLaTira('2026-12-08', v)).toBe('martes 8, ya pasó');
    expect(nombreEnLaTira('2026-11-09', v)).toBe('lunes 9 de noviembre, ya pasó');
    expect(nombreEnLaTira('2026-12-10', v)).toBe('jueves 10');
    expect(nombreEnLaTira('2026-12-18', v)).toBe('viernes 18');
    expect(nombreEnLaTira('2026-12-17', v)).toBe('jueves 17, las alumnas aún no lo ven');
  });
  it('abrir el 20 también abre el 17 y el 19 (el 18 ya está abierto); el domingo de descanso no se nombra (p6-linea.js:140)', () => {
    expect(intermediosDe('2026-12-20', v)).toEqual(['2026-12-17', '2026-12-19']);
    expect(intermediosDe('2026-12-21', v)).toEqual(['2026-12-17', '2026-12-19']);
    expect(intermediosDe('2026-12-17', v)).toEqual([]);
  });
  it('un domingo de descanso con una clase agregada sí se nombra: también se abre, y no se puede volver a cerrar', () => {
    expect(intermediosDe('2026-12-21', { ...v, descansosConClase: ['2026-12-20'] })).toEqual(['2026-12-17', '2026-12-19', '2026-12-20']);
    expect(intermediosDe('2026-12-28', { ...v, descansosConClase: ['2026-12-20'] })).not.toContain('2026-12-27');
  });
  it('sin horario guardado no se sabe qué días descansa: se nombran todos, que es lo que abre el servidor', () => {
    expect(intermediosDe('2026-12-21', { ...v, descansa: [] })).toEqual(['2026-12-17', '2026-12-19', '2026-12-20']);
  });
  it('el día en corto del boleto: «Mié 16», «Mié 16 y Jue 17» (`dc6`, p6-linea.js:13)', () => {
    expect(diaCorto('2026-12-16')).toBe('Mié 16');
    expect(diaCorto('2026-12-19')).toBe('Sáb 19');
    expect(juntar(['2026-12-16', '2026-12-17'].map(diaCorto))).toBe('Mié 16 y Jue 17');
  });
});

describe('lo que sigue cerrado y lo que se puede volver a abrir', () => {
  const D = '2026-12-09';
  const k = (time: string, origen?: 'clase' | 'dia' | 'manana' | 'tarde', sinCoach = false) => ({
    time, startsAt: studioInstant(D, time), durationMinutes: 50, status: origen ? ('cancelada' as const) : ('programada' as const), cancelada: origen ? { origen, por: null, sinCoach } : null,
  });
  /** A esas horas del día 9 y, al final, la mañana siguiente. */
  const alPasar = (clases: ReturnType<typeof k>[], horas: string[]) => [...horas.map(a), studioInstant('2026-12-10', '09:00')].map((t) => cierreVigente(clases, t));
  const a = (t: string) => studioInstant(D, t);
  const horas = (cs: { time: string }[]) => cs.map((c) => c.time);

  it('se vuelve a abrir lo cerrado de esa parte que no ha empezado y tiene su hora libre; nunca una cancelada sola', () => {
    const dia = [k('08:00', 'dia'), k('09:00', 'dia'), k('10:00', 'clase'), k('18:00', 'dia'), k('18:00'), k('19:00', 'dia')];
    expect(horas(porReabrir(dia, 'dia', a('07:00')))).toEqual(['08:00', '09:00', '19:00']);
    expect(horas(porReabrir(dia, 'dia', a('08:00')))).toEqual(['09:00', '19:00']);
    expect(horas(porReabrir(dia, 'tarde', a('07:00')))).toEqual(['19:00']);
    expect(porReabrir(dia, 'manana', a('12:00'))).toEqual([]);
  });

  it('sigue cerrado: el día, también hoy con una que ya había empezado o con una clase agregada después', () => {
    const TODO = ['07:00', '08:30', '12:00', '18:30', '19:00', '22:00'];
    const dia = Array(TODO.length + 1).fill('dia');
    expect(alPasar([k('08:00', 'dia'), k('18:00', 'dia')], TODO)).toEqual(dia);
    expect(alPasar([k('08:00'), k('09:00', 'dia'), k('18:00', 'dia')], TODO)).toEqual(dia);
    expect(alPasar([k('08:00', 'manana'), k('18:00', 'tarde')], TODO)).toEqual(dia);
    expect(cierreVigente([k('08:00', 'dia'), k('12:00'), k('18:00', 'dia')], a('07:00'))).toBe('dia');
  });
  it('un solo turno cerrado; sin clases en el otro, el día solo si se cerró el día (la coach no ve las de las demás)', () => {
    expect(alPasar([k('08:00', 'manana'), k('18:00')], ['07:00', '12:00', '19:00'])).toEqual(Array(4).fill('manana'));
    expect(alPasar([k('18:00', 'tarde')], ['07:00', '19:00'])).toEqual(Array(3).fill('tarde'));
    expect(alPasar([k('18:00', 'dia')], ['07:00', '19:00'])).toEqual(Array(3).fill('dia'));
    expect(cierreVigente([k('08:00', 'clase'), k('18:00')], a('07:00'))).toBeNull();
  });

  it('hoy, cerrado temprano y vuelto a abrir a mediodía: solo la mañana, también en la noche y al día siguiente', () => {
    const HORAS = ['12:00', '18:30', '19:00', '22:00'];
    expect(alPasar([k('08:00', 'dia'), k('09:00', 'dia'), k('18:00'), k('19:00')], HORAS)).toEqual(Array(5).fill('manana'));
    // La de las 8:00 sí se dio; la mañana se quedó cerrada desde la siguiente.
    expect(alPasar([k('08:00'), k('09:00', 'dia'), k('18:00')], HORAS)).toEqual(Array(5).fill('manana'));
  });

  it('un turno que se volvió a abrir ya empezado no sigue cerrado: vuelven las que faltaban, no la que ya había empezado', () => {
    expect(alPasar([k('08:00'), k('18:00', 'tarde'), k('19:00')], ['18:10', '19:30', '22:00'])).toEqual(Array(4).fill(null));
    expect(alPasar([k('08:00', 'manana'), k('09:00'), k('18:00')], ['08:30', '10:00', '22:00'])).toEqual(Array(4).fill(null));
  });

  it('la que no volvió porque su coach ya no da clases no cuenta como por abrir ni cierra su turno', () => {
    const dia = [k('08:00'), k('09:00', 'dia', true), k('18:00'), k('19:00')];
    expect(alPasar(dia, ['07:00', '12:00', '22:00'])).toEqual(Array(4).fill(null));
    expect(porReabrir(dia, 'dia', a('07:00'))).toEqual([]);
    // Sin ninguna en pie, el día sí está cerrado, aunque no haya cuál abrir.
    expect(cierreVigente([k('08:00', 'dia', true), k('18:00', 'dia', true)], a('07:00'))).toBe('dia');
  });

  it('la coach de la tarde cerrada ya no da clases: la tarde sigue cerrada, hoy y después, aunque la mañana se haya dado', () => {
    const dia = [k('08:00'), k('09:00'), k('18:00', 'tarde', true), k('19:00', 'tarde', true)];
    for (const ahora of [a('07:00'), a('12:00'), a('22:00'), studioInstant('2026-12-11', '10:00')]) {
      expect(cierreVigente(dia, ahora)).toBe('tarde');
      expect(porReabrir(dia, 'tarde', ahora)).toEqual([]);
    }
  });

  it('la que no se volvió a abrir porque su hora ya la tiene otra no deja cerrado el día ni su parte', () => {
    expect(cierreVigente([k('08:00', 'dia'), k('08:00'), k('18:00')], a('07:00'))).toBeNull();
    expect(cierreVigente([k('08:00', 'manana'), k('08:30'), k('18:00')], a('07:00'))).toBeNull();
  });
});
