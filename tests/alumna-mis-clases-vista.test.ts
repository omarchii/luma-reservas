import { describe, expect, it } from 'vitest';
import type { Pausa } from '@/lib/alumna/congelar';
import type { MiPaquete, MisClases } from '@/lib/alumna/mis-clases';
import { CANCEL_YA_TARDE, hastaAntes } from '@/lib/alumna/mis-clases-textos';
import {
  siguienteLibre,
  CANCELAR_FALLA,
  cancelarVista,
  claseEstado,
  claseDe,
  diaCorto,
  diaLargo,
  enPausaHoy,
  reservaDesde,
  reservaFuera,
  fallaDelServidor,
  lugarFalla,
  lugarGanado,
  notaCambia,
  notaTuClase,
  paquetesVista,
  pausaAQuitar,
  quitarPausaDe,
  tocaPara,
  tuClaseTarde,
  vacio,
} from '@/lib/alumna/mis-clases-vista';

const HOY = '2026-11-30'; // lunes
const paq = (o: Partial<MiPaquete> = {}): MiPaquete => ({
  id: 'p1',
  name: 'Paquete 8 clases',
  classes: 8,
  quedan: 6,
  startsOn: '2026-11-15',
  expiresOn: '2026-12-30',
  pausa: null,
  pausaUsada: null,
  enFila: false,
  followsId: null,
  porVencer: null,
  puedeCongelar: true,
  ...o,
});
const reglas = { ilimitadoPorDia: 1 };
const uno = (o: Partial<MiPaquete> = {}) => paquetesVista({ paquetes: [paq(o)], reglas }, HOY)[0];
const revision: Pausa = { estado: 'revision', requestId: 'r1', from: '2026-12-02', to: '2026-12-08', dias: 7, motivo: 'viaje', motivoTexto: null, venceria: '2027-01-06', reservas: [] };
const enPausa: Pausa = { estado: 'pausa', requestId: 'r2', from: '2026-11-28', to: '2026-12-05', vence: '2027-01-07', reservas: [], sigue: '2026-12-06', venceSiQuita: '2027-01-03' };
const no = (nota: string | null): Pausa => ({ estado: 'no', requestId: 'r3', from: '2026-12-02', to: '2026-12-08', nota });

describe('los días de Mis clases', () => {
  it('«Hoy, lunes 30», «Mañana, martes 1» y el día de la semana, como el dibujo', () => {
    expect(diaLargo(HOY, HOY)).toBe('Hoy, lunes 30');
    expect(diaLargo('2026-12-01', HOY)).toBe('Mañana, martes 1');
    expect(diaLargo('2026-12-02', HOY)).toBe('Miércoles 2');
    expect(diaCorto('2026-12-01', HOY)).toBe('Mar 1');
    expect(diaCorto('2026-12-02', HOY)).toBe('Mié 2');
    expect(diaCorto('2026-12-05', HOY)).toBe('Sáb 5');
    expect(diaCorto(HOY, HOY)).toBe('Hoy 30');
  });
});

describe('la pastilla de cada clase', () => {
  it('a tiempo no lleva; tarde, en tierra; empezada, «Ya empezó»', () => {
    expect(claseEstado({ puede: { cambiarLugar: true, cambiarClase: true, cancelar: 'a_tiempo' } }, 6)).toBeNull();
    expect(claseEstado({ puede: { cambiarLugar: true, cambiarClase: false, cancelar: 'tarde' } }, 6)).toEqual({ texto: 'Faltan menos de 6 horas', tierra: true });
    expect(claseEstado({ puede: { cambiarLugar: true, cambiarClase: false, cancelar: 'tarde' } }, 1)).toEqual({ texto: 'Faltan menos de 1 hora', tierra: true });
    expect(claseEstado({ puede: { cambiarLugar: false, cambiarClase: false, cancelar: null } }, 6)).toEqual({ texto: 'Ya empezó', tierra: false });
  });

  it('los textos de «Tu clase» y de la columna', () => {
    expect(tuClaseTarde(6)).toBe('Faltan menos de 6 horas. Ya no se puede cambiar a otra clase, pero sí de lugar.');
    expect(notaCambia(6)).toBe('Cambia o cancela sin costo hasta 6 horas antes.');
    expect(notaCambia(0)).toBe('Cambia o cancela sin costo hasta que empiece.');
    expect(notaCambia(1)).toBe('Cambia o cancela sin costo hasta 1 hora antes.');
    // Lo mismo en «Si no puedes ir» del horario (2c): sin «1 horas» ni «0 horas antes».
    expect([hastaAntes(6), hastaAntes(1), hastaAntes(0)]).toEqual(['hasta 6 horas antes', 'hasta 1 hora antes', 'hasta que empiece']);
    expect(lugarGanado(5, 3)).toBe('Alguien acaba de tomar el lugar 5. Sigues en el 3; puedes elegir otro.');
    expect(lugarFalla(3)).toBe('No pudimos cambiar tu lugar. Sigues en el 3. Inténtalo de nuevo.');
  });

  it('la nota de «Tu clase»: a tiempo no lleva; tarde, las horas; marcada como que llegó, ese porqué (no las horas, 2026-12-08)', () => {
    const p = (cambiarClase: boolean, cancelar: 'a_tiempo' | 'tarde' | null) => ({ cambiarLugar: true, cambiarClase, cancelar });
    expect(notaTuClase({ llego: false, puede: p(true, 'a_tiempo') }, 6)).toBeNull();
    expect(notaTuClase({ llego: false, puede: p(false, 'tarde') }, 6)).toBe(tuClaseTarde(6));
    expect(notaTuClase({ llego: true, puede: p(false, null) }, 0)).toBe('Ya te marcaron como que llegaste: esta clase ya no se puede cancelar ni cambiar a otra, pero sí de lugar.');
    // El estudio movió la clase: se cambia, pero no se cancela.
    expect(notaTuClase({ llego: true, puede: p(true, null) }, 6)).toBe('Ya te marcaron como que llegaste: esta clase ya no se puede cancelar.');
  });

  it('la liga de «Tu próxima clase» en celular: marcada como que llegó, sin cancelar (re-revisión de la tarea 10)', () => {
    const p = (cambiarClase: boolean, cancelar: 'a_tiempo' | 'tarde' | null) => ({ cambiarLugar: true, cambiarClase, cancelar });
    expect(tocaPara(p(true, 'a_tiempo'))).toBe('Toca para cambiarla o cancelarla');
    expect(tocaPara(p(false, 'tarde'))).toBe('Toca para cambiarla o cancelarla');
    expect(tocaPara(p(false, null))).toBe('Toca para cambiar de lugar');
    // El estudio movió la clase: se cambia de clase, pero no se cancela.
    expect(tocaPara(p(true, null))).toBe('Toca para cambiarla');
  });
});

describe('el paquete en Mis clases (H4)', () => {
  it('le quedan 6 de 8: el número, sus fichas y el copo', () => {
    expect(uno()).toEqual({
      id: 'p1',
      num: 6,
      a: 'clases te quedan',
      de: 'de 8',
      nombre: 'Paquete 8 clases',
      fecha: 'Vence el 30 dic',
      copo: false,
      urge: null,
      verPaquetes: false,
      fichas: { de: 8, llenas: 6 },
      pausa: null,
      renglon: null,
      vence: 'Vence el 30 dic',
      acciones: [],
      congelar: true,
      congelarHref: '/congelar?paquete=p1',
      despues: [],
    });
    expect(uno({ quedan: 1 }).a).toBe('clase te queda');
  });

  it('Ilimitado: ∞, «una clase por día» y sin fichas', () => {
    expect(uno({ classes: null, quedan: 0, name: 'Ilimitado' })).toMatchObject({ num: null, a: 'una clase por día', de: null, nombre: 'Ilimitado', fecha: 'Vence el 30 dic', copo: false, fichas: null, verPaquetes: false });
    expect(paquetesVista({ paquetes: [paq({ classes: null, quedan: 0 })], reglas: { ilimitadoPorDia: 2 } }, HOY)[0].a).toBe('2 clases por día');
  });

  it('por vencer o sin clases: el renglón de abajo y «Ver paquetes» (sin «Renovar»)', () => {
    expect(uno({ quedan: 2, porVencer: 2 })).toMatchObject({ urge: 'Vence en 2 días', verPaquetes: true, de: 'de 8', fecha: 'Vence el miércoles 30' });
    expect(uno({ porVencer: 1 }).urge).toBe('Vence mañana');
    expect(uno({ porVencer: 0 }).urge).toBe('Vence hoy');
    expect(uno({ quedan: 0, puedeCongelar: false })).toMatchObject({ num: 0, urge: null, verPaquetes: true, congelar: false });
  });

  it('el nombre, en computadora: con «Paquete» delante si empieza con número y sin repetir cuántas son; «de 8 · Verano» si no lo dice (B3)', () => {
    expect(uno({ name: '8 clases' }).nombre).toBe('Paquete 8 clases');
    // Como lo escribió el estudio: la mayúscula se respeta.
    expect(uno({ name: '8 Clases' }).nombre).toBe('Paquete 8 Clases');
    expect(uno({ name: 'Paquete 8 clases' }).nombre).toBe('Paquete 8 clases');
    expect(uno({ name: 'Verano' }).nombre).toBe('de 8 · Verano');
    // Un número que no es el de sus clases no las dice.
    expect(uno({ name: 'Verano 2026' }).nombre).toBe('de 8 · Verano 2026');
    // Tampoco si va al principio.
    expect(uno({ name: '2x1 Navidad' }).nombre).toBe('de 8 · Paquete 2x1 Navidad');
    expect(uno({ name: '30 días de Reformer' }).nombre).toBe('de 8 · Paquete 30 días de Reformer');
    expect(uno({ name: '12 clases para toda la familia', classes: 12 }).nombre).toBe('Paquete 12 clases para toda la familia');
    expect(uno({ name: 'Ilimitado', classes: null, quedan: 0 }).nombre).toBe('Ilimitado');
  });

  it('todavía no empieza: «clases te esperan» y cuándo empieza, en el lugar de «Vence el…»', () => {
    expect(uno({ startsOn: '2026-12-07', quedan: 8, puedeCongelar: false })).toMatchObject({ a: 'clases te esperan', de: 'de 8', fecha: 'Empieza el lunes 7', copo: false, pausa: null });
    expect(uno({ startsOn: '2026-12-07', quedan: 1 }).a).toBe('clase te espera');
    expect(uno({ startsOn: '2026-12-01' }).fecha).toBe('Empieza mañana');
    // A más de dos semanas, el día de la semana y el número ya no dicen de qué mes.
    expect(uno({ startsOn: '2027-01-07', expiresOn: '2027-02-06' }).fecha).toBe('Empieza el 7 ene');
    // El Ilimitado sigue diciendo qué da: no hay clases que esperen.
    expect(uno({ startsOn: '2026-12-07', classes: null, quedan: 0 })).toMatchObject({ a: 'una clase por día', fecha: 'Empieza el lunes 7' });
  });

  it('en revisión: solo «En revisión» donde iba «Vence el…», con «Ver mi solicitud» y «Retirar solicitud» (D-63)', () => {
    const v = uno({ pausa: revision, puedeCongelar: false });
    expect(v).toMatchObject({ de: 'de 8', fecha: 'En revisión', copo: true, pausa: null });
    expect(v.renglon).toBeNull();
    expect(v.acciones).toEqual([
      { id: 'solicitud', label: 'Ver mi solicitud', href: '/congelar?paquete=p1' },
      { id: 'retirar', label: 'Retirar solicitud', requestId: 'r1' },
    ]);
    expect(v.congelar).toBe(false);
  });

  it('en pausa: «Sigue el…» y «Quitar la pausa», que abre su ventana aquí mismo', () => {
    const v = uno({ pausa: enPausa, puedeCongelar: false });
    expect(v).toMatchObject({ de: 'de 8', fecha: 'En pausa', copo: true });
    expect(v.pausa).toEqual({ icono: null, estado: null, texto: 'Sigue el domingo 6 de diciembre.' });
    // C9 (crítica 1): en celular, un renglón con «Quitar»; arriba se queda la fecha del paquete (respuesta al choque 3).
    expect(v.renglon).toEqual({ antes: 'En pausa. ', fechas: 'Sigue el 6 dic' });
    expect(v.vence).toBe('Vence el 30 dic');
    expect(v.acciones).toEqual([{ id: 'quitar', label: 'Quitar la pausa', href: '/mis-clases?quitar=pausa&paquete=p1' }]);
  });

  it('Ilimitado en pausa: «En pausa» solo, sin «de…»', () => {
    expect(uno({ classes: null, quedan: 0, name: 'Ilimitado', pausa: enPausa, puedeCongelar: false })).toMatchObject({ num: null, a: 'una clase por día', de: null, nombre: 'Ilimitado', fecha: 'En pausa', copo: true, fichas: null, pausa: { texto: 'Sigue el domingo 6 de diciembre.' } });
  });

  it('uno en pausa, otro en revisión y otro que corre: cada tarjeta dice lo suyo', () => {
    const ps = [paq({ pausa: enPausa, puedeCongelar: false }), paq({ id: 'p2', pausa: revision, puedeCongelar: false }), paq({ id: 'p3' })];
    expect(paquetesVista({ paquetes: ps, reglas }, HOY).map((v) => [v.fecha, v.copo, v.pausa?.texto ?? null, v.acciones.map((a) => a.id).join()])).toEqual([
      ['En pausa', true, 'Sigue el domingo 6 de diciembre.', 'quitar'],
      ['En revisión', true, null, 'solicitud,retirar'],
      ['Vence el 30 dic', false, null, ''],
    ]);
  });

  it('aceptada y todavía sin empezar: «Pausa aceptada» con sus fechas, y también se puede quitar (revisión C3)', () => {
    const v = uno({ pausa: { ...enPausa, from: '2026-12-08', to: '2026-12-12', sigue: '2026-12-13' }, puedeCongelar: false });
    // Hoy sus días sí corren: la fecha se queda.
    expect(v).toMatchObject({ fecha: 'Vence el 30 dic', copo: false });
    expect(v.pausa).toEqual({ icono: 'copo', estado: 'Pausa aceptada', texto: 'Del 8 al 12 de diciembre.' });
    // C9 (crítica 1): en celular, «Pausa del 8 al 12 dic» en un renglón con «Quitar».
    expect(v.renglon).toEqual({ antes: 'Pausa ', fechas: 'del 8 al 12 dic' });
    expect(v.vence).toBe('Vence el 30 dic');
    expect(v.acciones).toEqual([{ id: 'quitar', label: 'Quitar la pausa', href: '/mis-clases?quitar=pausa&paquete=p1' }]);
  });

  it('no se pudo: con la nota del equipo o sin ella; «Entendido» y «Escríbenos»', () => {
    const con = uno({ pausa: no('Esas fechas ya están muy cerca. Pide otras y con gusto.') });
    expect(con.pausa).toEqual({ icono: 'info', estado: 'No se pudo congelar tu paquete', texto: 'El equipo te escribió: «Esas fechas ya están muy cerca. Pide otras y con gusto.»' });
    expect(con.acciones).toEqual([
      { id: 'entendido', label: 'Entendido', requestId: 'r3' },
      { id: 'escribenos', label: 'Escríbenos', href: '/cuenta/escribenos' },
    ]);
    expect(uno({ pausa: no(null) }).pausa?.texto).toBe('El equipo no pudo aceptar tu solicitud. Tu paquete sigue igual.');
    expect(con.renglon).toBeNull();
    // Como el dibujo: «Congelar» y el copo esperan a «Entendido» (después, la pausa ya no llega y vuelven).
    expect(con.congelar).toBe(false);
    expect(uno({ pausa: null, puedeCongelar: true }).congelar).toBe(true);
  });

  it('ya la usó: una sola frase, sin botones ni copo para congelar', () => {
    const v = uno({ pausaUsada: { from: '2026-11-10', to: '2026-11-16', quitada: false }, puedeCongelar: false });
    expect(v.pausa).toEqual({ icono: 'copo', estado: null, texto: 'Ya usaste la pausa de este paquete.' });
    expect(v.acciones).toEqual([]);
    expect(v.congelar).toBe(false);
  });

  it('con uno en fila: una sola tarjeta, con «Después: …» y su frase', () => {
    const fila = paq({ id: 'p2', name: 'Paquete 12 clases', classes: 12, quedan: 12, startsOn: '2026-12-31', expiresOn: '2027-02-14', enFila: true, puedeCongelar: false });
    const vs = paquetesVista({ paquetes: [paq(), fila], reglas }, HOY);
    expect(vs).toHaveLength(1);
    // `filaTexto` de la tarea 24 (revisión B2): el título y su frase, que solo va en Mis clases (decisión 7).
    expect(vs[0].despues).toEqual([{ titulo: 'Después: Paquete 12 clases', detalle: 'Empieza cuando se acabe este. Sus días cuentan desde entonces.' }]);
  });

  it('con dos que corren a la vez: cada tarjeta lleva a Congelar con su paquete', () => {
    // El primero en revisión y el segundo (dado con fecha fija) ya corre: «Ver mi solicitud» abre el primero y
    // «Congelar» de la segunda tarjeta, el segundo (sin `?paquete=`, Congelar abriría siempre el primero).
    const otro = paq({ id: 'p2', name: 'Paquete 12 clases', classes: 12, quedan: 12, startsOn: '2026-11-20', expiresOn: '2026-12-20' });
    const vs = paquetesVista({ paquetes: [paq({ pausa: revision, puedeCongelar: false }), otro], reglas }, HOY);
    expect(vs.map((v) => v.id)).toEqual(['p1', 'p2']);
    expect(vs[0].acciones[0]).toEqual({ id: 'solicitud', label: 'Ver mi solicitud', href: '/congelar?paquete=p1' });
    expect(vs[1]).toMatchObject({ congelar: true, congelarHref: '/congelar?paquete=p2' });
  });
});

describe('la fila y «Quitar la pausa» con varios paquetes (casos de Fable del 2d, 2026-12-05)', () => {
  const a = paq({ id: 'a', startsOn: '2026-11-01', expiresOn: '2026-12-20' });
  const b = paq({ id: 'b', name: 'Paquete 12 clases', classes: 12, quedan: 12, startsOn: '2026-11-25', expiresOn: '2026-12-25' });
  const enFila = (o: Partial<MiPaquete>) => paq({ enFila: true, puedeCongelar: false, ...o });

  it('«Después: …» va bajo la tarjeta del paquete al que espera, en el orden en que empiezan, sin los que ya no tienen clases', () => {
    const c = enFila({ id: 'c', name: 'Paquete 3 clases', classes: 3, quedan: 3, followsId: 'b', startsOn: '2026-12-26', expiresOn: '2027-01-25' });
    expect(paquetesVista({ paquetes: [a, b, c], reglas }, HOY).map((v) => v.despues.map((d) => d.titulo))).toEqual([[], ['Después: Paquete 3 clases']]);
    // Tres en fila detrás de `a`: el de en medio ya reservó todo (no se dice) y el último cuelga de `a` a través de él.
    const gastado = enFila({ id: 'g', name: 'Paquete 3 clases', classes: 3, quedan: 0, followsId: 'a', startsOn: '2026-12-21', expiresOn: '2027-01-20' });
    const ocho = enFila({ id: 'o', name: 'Paquete 8 clases', quedan: 8, followsId: 'g', startsOn: '2026-12-21', expiresOn: '2027-01-20' });
    const doce = enFila({ id: 'd', name: 'Paquete 12 clases', classes: 12, quedan: 12, followsId: 'o', startsOn: '2027-01-21', expiresOn: '2027-02-20' });
    expect(paquetesVista({ paquetes: [a, doce, ocho, gastado], reglas }, HOY)[0].despues.map((d) => d.titulo)).toEqual(['Después: Paquete 8 clases', 'Después: Paquete 12 clases']);
  });

  it('cada tarjeta en pausa abre la suya; la página abre la del paquete que dice, o ninguna si ese no tiene una', () => {
    const conPausa = (p: MiPaquete, requestId: string): MiPaquete => ({ ...p, pausa: { ...enPausa, requestId }, puedeCongelar: false });
    const ps = [conPausa(a, 'ra'), conPausa(b, 'rb')];
    expect(paquetesVista({ paquetes: ps, reglas }, HOY).map((v) => v.acciones)).toEqual([
      [{ id: 'quitar', label: 'Quitar la pausa', href: '/mis-clases?quitar=pausa&paquete=a' }],
      [{ id: 'quitar', label: 'Quitar la pausa', href: '/mis-clases?quitar=pausa&paquete=b' }],
    ]);
    expect(quitarPausaDe('b')).toBe('/mis-clases?quitar=pausa&paquete=b');
    expect(pausaAQuitar(ps, 'pausa', 'b')?.requestId).toBe('rb');
    expect(pausaAQuitar(ps, 'pausa', 'a')?.requestId).toBe('ra');
    // Sin `paquete` (una dirección de antes), la primera, como con una sola pausa.
    expect(pausaAQuitar(ps, 'pausa', undefined)?.requestId).toBe('ra');
    // Un paquete sin pausa, uno que no es suyo o la dirección repetida: no se abre la de otro.
    expect(pausaAQuitar([conPausa(a, 'ra'), b], 'pausa', 'b')).toBeNull();
    expect(pausaAQuitar(ps, 'pausa', 'otro')).toBeNull();
    expect(pausaAQuitar(ps, 'pausa', ['a', 'b'])).toBeNull();
    expect(pausaAQuitar(ps, undefined, 'a')).toBeNull();
  });

  it('hoy en pausa: solo si todos los que le sirven hoy lo están', () => {
    expect(enPausaHoy([{ ...a, pausa: enPausa }, b], HOY)).toBe(false);
    expect(enPausaHoy([{ ...a, pausa: enPausa }, { ...b, pausa: enPausa }], HOY)).toBe(true);
    // El otro ya no tiene clases, o espera en fila: no le sirve hoy.
    expect(enPausaHoy([{ ...a, pausa: enPausa }, { ...b, quedan: 0 }], HOY)).toBe(true);
    expect(enPausaHoy([{ ...a, pausa: enPausa }, { ...b, enFila: true, startsOn: '2026-12-21' }], HOY)).toBe(true);
    // Solo uno, sin clases y en pausa: como siempre.
    expect(enPausaHoy([{ ...a, quedan: 0, pausa: enPausa }], HOY)).toBe(true);
  });
});

describe('sin clases reservadas', () => {
  const mis = (o: Partial<Pick<MisClases, 'sinPaquete' | 'vencio' | 'paquetes'>>) => ({ sinPaquete: null, vencio: null, paquetes: [paq()], ...o });
  it('con paquete, en pausa, sin paquete y vencido', () => {
    expect(vacio(mis({}), HOY)).toEqual({ texto: 'Aún no tienes clases reservadas.', icono: 'cal', accion: { label: 'Ver el horario', href: '/' } });
    // En pausa ya puede reservar los días de después: el día y «Ver el horario» (decidido por el usuario el 2026-12-05).
    expect(vacio(mis({ paquetes: [paq({ pausa: enPausa })] }), HOY)).toEqual({ texto: 'No tienes clases reservadas. Puedes reservar desde el domingo 6.', icono: 'cal', accion: { label: 'Ver el horario', href: '/' } });
    expect(vacio(mis({ sinPaquete: 'nunca', paquetes: [] }), HOY)).toEqual({ texto: 'Todavía no tienes paquete ni clases reservadas.', icono: 'boleto', accion: { label: 'Ver paquetes', href: '/paquetes?de=mis-clases' } });
    expect(vacio(mis({ sinPaquete: 'vencido', vencio: '2026-11-30', paquetes: [] }), HOY)).toEqual({ texto: 'Tu paquete venció el 30 de noviembre.', icono: 'boleto', accion: { label: 'Ver paquetes', href: '/paquetes?de=mis-clases' } });
  });

  it('en pausa: «desde mañana, …» si vuelve mañana; con dos en pausa, el que vuelve primero; sin clases, lo de siempre', () => {
    const manana = { ...enPausa, to: HOY, sigue: '2026-12-01' };
    expect(vacio(mis({ paquetes: [paq({ pausa: manana })] }), HOY).texto).toBe('No tienes clases reservadas. Puedes reservar desde mañana, martes 1.');
    const dos = [paq({ id: 'a', pausa: enPausa }), paq({ id: 'b', pausa: { ...enPausa, to: '2026-12-02', sigue: '2026-12-03' } })];
    expect(reservaDesde(dos, HOY)).toBe('2026-12-03');
    expect(vacio(mis({ paquetes: dos }), HOY).texto).toBe('No tienes clases reservadas. Puedes reservar desde el jueves 3.');
    // Uno en pausa y otro que corre: hoy reserva con el otro.
    expect(reservaDesde([paq({ id: 'a', pausa: enPausa }), paq({ id: 'b' })], HOY)).toBeNull();
    // Un paquete con fecha de inicio por venir (sin fila) que empieza antes: esa fecha, como el boleto (revisión M2).
    expect(reservaDesde([paq({ id: 'a', pausa: enPausa }), paq({ id: 'b', startsOn: '2026-12-03' })], HOY)).toBe('2026-12-03');
    expect(reservaDesde([paq({ id: 'a', pausa: enPausa }), paq({ id: 'b', startsOn: '2026-12-20' })], HOY)).toBe('2026-12-06');
    expect(reservaDesde([paq({ id: 'a', pausa: enPausa }), paq({ id: 'b', startsOn: '2026-12-03', enFila: true })], HOY)).toBe('2026-12-06');
    // En pausa y sin clases: no hay con qué reservar después; lo de siempre.
    expect(reservaDesde([paq({ quedan: 0, pausa: enPausa })], HOY)).toBeNull();
    expect(vacio(mis({ paquetes: [paq({ quedan: 0, pausa: enPausa })] }), HOY).texto).toBe('Aún no tienes clases reservadas.');
  });

  it('«Ver el horario» en pausa abre en el día «desde» si ya está abierto (M1); si cae más lejos, sin botón (I2, opción a)', () => {
    const conReglas = (abreDias: number) => ({ ...mis({ paquetes: [paq({ pausa: enPausa })] }), reglas: { abreDias } });
    expect(vacio(conReglas(7), HOY).accion).toEqual({ label: 'Ver el horario', href: '/?dia=2026-12-06' });
    expect(vacio(conReglas(6), HOY).accion).toEqual({ label: 'Ver el horario', href: '/?dia=2026-12-06' });
    expect(reservaFuera(conReglas(6), HOY)).toBe(false);
    // El 6 cae más allá de hoy + 5: solo el texto, sin botón; y sin «Reservar otra clase» (`reservaFuera`).
    expect(vacio(conReglas(5), HOY)).toEqual({ texto: 'No tienes clases reservadas. Puedes reservar desde el domingo 6.', icono: 'cal', accion: null });
    expect(reservaFuera(conReglas(5), HOY)).toBe(true);
    // Sin pausa o sin reglas, nunca «fuera».
    expect(reservaFuera({ ...mis({}), reglas: { abreDias: 0 } }, HOY)).toBe(false);
    expect(reservaFuera(mis({ paquetes: [paq({ pausa: enPausa })] }), HOY)).toBe(false);
    // Sin pausa, siempre en hoy.
    expect(vacio({ ...mis({}), reglas: { abreDias: 7 } }, HOY).accion).toEqual({ label: 'Ver el horario', href: '/' });
  });

  it('en pausa, con un día abierto antes de cuando vuelve: «Ver el horario» abre en ese día (plan de la 2b, tarea 3)', () => {
    const conAbiertos = (abiertos: string[]) => ({ ...mis({ paquetes: [paq({ pausa: enPausa })] }), reglas: { abreDias: 5 }, abiertos });
    // Vuelve el 6 y se abre solo hasta el 5: el 8, abierto antes, ya lo ve.
    expect(reservaFuera(conAbiertos(['2026-12-08']), HOY)).toBe(false);
    expect(vacio(conAbiertos(['2026-12-08']), HOY).accion).toEqual({ label: 'Ver el horario', href: '/?dia=2026-12-08' });
    // Uno abierto antes de que vuelva no le sirve: sin botón, como antes.
    expect(reservaFuera(conAbiertos(['2026-12-04']), HOY)).toBe(true);
    expect(vacio(conAbiertos(['2026-12-04']), HOY).accion).toBeNull();
  });

  it('una pausa aceptada que todavía no empieza no cuenta como «en pausa»', () => {
    expect(enPausaHoy([paq({ pausa: { ...enPausa, from: '2026-12-08', to: '2026-12-15' } })], HOY)).toBe(false);
    expect(enPausaHoy([paq({ pausa: enPausa })], HOY)).toBe(true);
  });
});

describe('la ventana de cancelar (H9, `CAN` de mas-2d.js)', () => {
  const clase = (ilimitado: boolean) => ({ ilimitado, date: HOY });
  const pide = (kind: 'a_tiempo' | 'tarde', ilimitado = false, o: { yaTarde?: boolean; tardeGasta?: boolean } = {}) =>
    cancelarVista(clase(ilimitado), kind, o.yaTarde ?? false, o.tardeGasta ?? true, 6, HOY);

  it('a tiempo: «Estás a tiempo», el boleto y «Sí, cancelar» primero', () => {
    expect(pide('a_tiempo')).toEqual({
      eyebrow: 'Estás a tiempo',
      title: '¿Cancelar tu clase?',
      renglon: 'La clase regresa a tu paquete.',
      icono: 'boleto',
      tierra: false,
      confirm: 'Sí, cancelar',
      keep: 'Mejor me quedo',
      primero: 'confirm',
    });
    expect(pide('a_tiempo', true)).toMatchObject({ renglon: 'Puedes reservar otra clase ese día.', icono: 'cal', tierra: false });
  });

  it('tarde: sin renglón arriba, el reloj en tierra y «Mejor sí voy» primero', () => {
    expect(pide('tarde')).toEqual({
      eyebrow: null,
      title: '¿Quieres cancelarla?',
      renglon: 'Faltan menos de 6 horas: sí se usa de tu paquete.',
      icono: 'reloj',
      tierra: true,
      confirm: 'Sí, cancelarla',
      keep: 'Mejor sí voy',
      primero: 'keep',
    });
  });

  it('tarde con Ilimitado: con el ajuste encendido gasta el día; apagado, el calendario sin tierra', () => {
    expect(pide('tarde', true)).toMatchObject({ renglon: 'Faltan menos de 6 horas: cuenta como tu clase de hoy.', icono: 'reloj', tierra: true });
    expect(pide('tarde', true, { tardeGasta: false })).toMatchObject({ renglon: 'Puedes reservar otra clase para hoy.', icono: 'cal', tierra: false });
  });

  it('se hizo tarde mientras leía: con paquete de clases, «Mientras lo pensabas…» con el reloj en tierra', () => {
    expect(pide('tarde', false, { yaTarde: true })).toMatchObject({ eyebrow: null, title: '¿Quieres cancelarla?', renglon: CANCEL_YA_TARDE, icono: 'reloj', tierra: true, primero: 'keep' });
  });

  it('se hizo tarde mientras leía con Ilimitado: el renglón de tarde de siempre (duda B1), con el ajuste o sin él', () => {
    expect(pide('tarde', true, { yaTarde: true })).toMatchObject({ renglon: 'Faltan menos de 6 horas: cuenta como tu clase de hoy.', icono: 'reloj', tierra: true });
    expect(pide('tarde', true, { yaTarde: true, tardeGasta: false })).toMatchObject({ renglon: 'Puedes reservar otra clase para hoy.', icono: 'cal', tierra: false });
  });

  it('el aviso de la falla, como el dibujo', () => {
    expect(CANCELAR_FALLA).toBe('No pudimos cancelar tu clase. Inténtalo de nuevo.');
  });

  it('si el servidor dice por qué, se ve su mensaje; si no, el de la pantalla (decidido el 2026-12-05)', () => {
    expect(fallaDelServidor('Esta clase ya empezó.', CANCELAR_FALLA)).toBe('Esta clase ya empezó.');
    expect(fallaDelServidor('Esa pausa ya no está en curso.', 'No pudimos quitar la pausa. Inténtalo de nuevo.')).toBe('Esa pausa ya no está en curso.');
    expect(fallaDelServidor('Algo salió mal. Intenta de nuevo en un momento.', CANCELAR_FALLA)).toBe(CANCELAR_FALLA);
    expect(fallaDelServidor('Algo falló de nuestro lado. Intenta de nuevo en un momento.', CANCELAR_FALLA)).toBe(CANCELAR_FALLA);
    expect(fallaDelServidor('', CANCELAR_FALLA)).toBe(CANCELAR_FALLA);
    expect(fallaDelServidor('  ', CANCELAR_FALLA)).toBe(CANCELAR_FALLA);
    expect(fallaDelServidor(undefined, CANCELAR_FALLA)).toBe(CANCELAR_FALLA);
  });
});

// A9 del C8 (m4 de la revisión): lo que la liga de la próxima clase le dice al lector.
describe('claseDe', () => {
  // 2026-12-08 es martes.
  it('«de hoy» y «de mañana»; los demás días, «del»', () => {
    expect(claseDe('2026-12-08', '2026-12-08', '07:00')).toBe('tu clase de hoy, martes 8 a las 7:00 AM');
    expect(claseDe('2026-12-09', '2026-12-08', '18:30')).toBe('tu clase de mañana, miércoles 9 a las 6:30 PM');
    expect(claseDe('2026-12-10', '2026-12-08', '13:00')).toBe('tu clase del jueves 10 a la 1:00 PM');
  });
});

describe('Paquetes desde Mis clases (B9)', () => {
  it('la liga lleva de dónde viene, para que Paquetes enseñe la flecha que regresa', async () => {
    const { PAQUETES_DESDE_MIS, vieneDeMisClases } = await import('@/lib/alumna/mis-clases-vista');
    expect(PAQUETES_DESDE_MIS).toBe('/paquetes?de=mis-clases');
    expect(vieneDeMisClases('mis-clases')).toBe(true);
    expect(vieneDeMisClases(undefined)).toBe(false);
    expect(vieneDeMisClases(['mis-clases', 'x'])).toBe(false);
    expect(vieneDeMisClases('cuenta')).toBe(false);
  });
});

// 4c, quinta página, grupo 3 (`h-tom-*`): si al cambiar de clase le ganan el lugar, queda marcado el libre que sigue (como
// el sugerido al reservar), dando la vuelta si no hay uno después.
describe('el lugar libre que sigue', () => {
  const s = (n: number, free: boolean) => ({ id: `r${n}`, number: n, free });
  it('el siguiente libre después del que perdió', () => {
    expect(siguienteLibre([s(1, true), s(2, false), s(3, false), s(4, false), s(5, true)], 'r3')).toBe('r5');
    expect(siguienteLibre([s(1, true), s(2, true), s(3, false)], 'r1')).toBe('r2');
  });
  it('da la vuelta si después no hay', () => {
    expect(siguienteLibre([s(1, true), s(2, false), s(3, false)], 'r3')).toBe('r1');
  });
  it('sin libres, ninguno', () => {
    expect(siguienteLibre([s(1, false), s(2, false)], 'r1')).toBeNull();
  });
  it('en el orden de sus números, no en el de la lista', () => {
    expect(siguienteLibre([s(5, true), s(1, true), s(3, false)], 'r3')).toBe('r5');
  });
});
