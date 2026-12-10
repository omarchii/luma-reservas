import { describe, expect, it } from 'vitest';
import {
  alertaTexto,
  apagado,
  celdasMes,
  diaConTab,
  diaLargo,
  diaPorTecla,
  diasCelular,
  estadoCongelar,
  faltaTexto,
  mesesComputadora,
  paqueteLinea,
  rangoCalendario,
  rangoCorto,
  rangoTexto,
  recuperarBorrador,
  resumenPausa,
  tocarDia,
} from '@/lib/alumna/calendario-pausa';
import type { PaqueteCongelable } from '@/lib/alumna/congelar';
// `regresanTexto`, `topePausaTexto` y `vencePausaTexto` viven en `mis-clases-textos.ts` y ya los prueba la tarea 24.

// Lunes 30 de noviembre de 2026; el paquete vence el miércoles 30 de diciembre.
const HOY = '2026-11-30';
const LIM = { today: HOY, expiresOn: '2026-12-30', diasQuedan: 15 };
const paq = (o: Partial<PaqueteCongelable> = {}): PaqueteCongelable => ({
  id: 'p1',
  name: 'Paquete 8 clases',
  classes: 8,
  quedan: 6,
  startsOn: '2026-11-01',
  expiresOn: '2026-12-30',
  pauses: [],
  diasUsados: 0,
  diasQuedan: 15,
  usada: false,
  enFila: false,
  pausa: null,
  problema: null,
  reservas: [{ bookingId: 'b1', date: '2026-12-02', time: '19:00' }],
  ...o,
});

describe('congelar: fechas en palabras', () => {
  it('un día y un rango', () => {
    expect(diaLargo('2026-12-02')).toBe('miércoles 2 de diciembre');
    expect(rangoTexto('2026-12-02', '2026-12-08')).toBe('del miércoles 2 al martes 8 de diciembre');
    expect(rangoTexto('2026-11-26', '2026-12-05')).toBe('del jueves 26 de noviembre al sábado 5 de diciembre');
    expect(rangoTexto('2026-12-02', '2026-12-02')).toBe('el miércoles 2 de diciembre');
    expect(rangoCorto('2026-11-10', '2026-11-16')).toBe('del 10 al 16 de noviembre');
    expect(rangoCorto('2026-11-28', '2026-12-03')).toBe('del 28 de noviembre al 3 de diciembre');
  });
  it('el renglón del paquete', () => {
    expect(paqueteLinea(paq({ quedan: 6 }))).toBe('Te quedan 6 clases · vence el 30 dic');
    expect(paqueteLinea(paq({ quedan: 1 }))).toBe('Te queda 1 clase · vence el 30 dic');
    expect(paqueteLinea(paq({ classes: null, quedan: 0 }))).toBe('Ilimitado · vence el 30 dic');
  });
});

describe('congelar: tocar los días', () => {
  it('primer día, último día y uno nuevo', () => {
    expect(tocarDia(null, '2026-12-02', LIM)).toEqual({ sel: { from: '2026-12-02', to: null }, alerta: null });
    expect(tocarDia({ from: '2026-12-02', to: null }, '2026-12-08', LIM)).toEqual({ sel: { from: '2026-12-02', to: '2026-12-08' }, alerta: null });
    expect(tocarDia({ from: '2026-12-02', to: null }, '2026-12-02', LIM).sel).toEqual({ from: '2026-12-02', to: '2026-12-02' });
    expect(tocarDia({ from: '2026-12-02', to: '2026-12-08' }, '2026-12-10', LIM).sel).toEqual({ from: '2026-12-10', to: null });
    expect(tocarDia({ from: '2026-12-08', to: null }, '2026-12-03', LIM).sel).toEqual({ from: '2026-12-03', to: null });
  });
  it('más de 15 días: sacude y no cambia', () => {
    expect(tocarDia({ from: '2026-12-02', to: null }, '2026-12-16', LIM).alerta).toBeNull();
    expect(tocarDia({ from: '2026-12-02', to: null }, '2026-12-17', LIM)).toEqual({ sel: { from: '2026-12-02', to: null }, alerta: 'tope' });
  });
  it('empezar después de que vence: sacude; terminar después sí se puede (lectura 17)', () => {
    expect(tocarDia(null, '2026-12-31', LIM)).toEqual({ sel: null, alerta: 'vence' });
    expect(tocarDia({ from: '2026-12-28', to: null }, '2027-01-05', LIM).sel).toEqual({ from: '2026-12-28', to: '2027-01-05' });
  });
  it('un día que ya pasó no hace nada', () => {
    expect(tocarDia(null, '2026-11-29', LIM)).toEqual({ sel: null, alerta: null });
  });
  it('qué días se ven apagados', () => {
    expect(apagado('2026-12-31', null, LIM)).toBe(true);
    expect(apagado('2026-12-30', null, LIM)).toBe(false);
    expect(apagado('2026-12-17', { from: '2026-12-02', to: null }, LIM)).toBe(true);
    expect(apagado('2027-01-05', { from: '2026-12-28', to: null }, LIM)).toBe(false);
  });
  it('los avisos', () => {
    expect(alertaTexto('tope', { from: '2026-12-02', to: null }, LIM)).toBe('Una pausa dura 15 días como máximo. Puedes elegir hasta el miércoles 16 de diciembre.');
    // Los dos salen de la tarea 24 (`topePausaTexto` y `vencePausaTexto`), que dice el día de la semana.
    expect(alertaTexto('vence', null, LIM)).toBe('Tu paquete vence el miércoles 30 de diciembre. La pausa tiene que empezar ese día o antes.');
    expect(alertaTexto(null, null, LIM)).toBeNull();
  });
});

describe('congelar: el calendario', () => {
  it('celular: seis semanas desde el lunes como mínimo; las que hagan falta para llegar al vencimiento o al tope', () => {
    const d = diasCelular(null, LIM);
    expect(d).toHaveLength(42);
    expect([d[0], d.at(-1)]).toEqual(['2026-11-30', '2027-01-10']);
    expect(rangoCalendario(d)).toBe('30 nov – 10 ene');
    expect(diasCelular(null, { ...LIM, today: '2026-12-02' })[0]).toBe('2026-11-30');
    // El primer día el 30 de diciembre: su tope es el 13 de enero, en la séptima semana.
    expect(diasCelular({ from: '2026-12-30', to: null }, LIM)).toHaveLength(49);
    // Con uno elegido dentro de las seis semanas, siguen siendo seis.
    expect(diasCelular({ from: '2026-12-02', to: '2026-12-08' }, LIM)).toHaveLength(42);
  });
  it('celular: un paquete de 45 días enseña hasta su vencimiento', () => {
    // Hoy sábado 5 de diciembre; vence el martes 19 de enero: ocho semanas, hasta el domingo 24.
    const lim = { today: '2026-12-05', expiresOn: '2027-01-19', diasQuedan: 15 };
    const d = diasCelular(null, lim);
    expect(d).toHaveLength(56);
    expect([d[0], d.at(-1)]).toEqual(['2026-11-30', '2027-01-24']);
    expect(d).toContain('2027-01-19');
    // El primer día el 19 de enero: el tope (2 de febrero) también se ve.
    expect(diasCelular({ from: '2027-01-19', to: null }, lim)).toContain('2027-02-02');
  });
  it('computadora: un mes; los siguientes solo si la pausa puede llegar a ellos', () => {
    const dic3 = { ...LIM, today: '2026-12-03' };
    expect(mesesComputadora(null, dic3)).toEqual(['2026-12']);
    expect(mesesComputadora({ from: '2026-12-20', to: null }, dic3)).toEqual(['2026-12', '2027-01']);
    expect(mesesComputadora({ from: '2026-12-02', to: '2026-12-08' }, dic3)).toEqual(['2026-12']);
    expect(mesesComputadora(null, LIM)).toEqual(['2026-11', '2026-12']);
    // Si vence ese mismo mes, uno.
    expect(mesesComputadora(null, { ...LIM, today: '2026-12-20', expiresOn: '2026-12-31' })).toEqual(['2026-12']);
    // Hoy 5 de diciembre y vence el 4 de enero: del 1 al 4 de enero también se pueden elegir.
    expect(mesesComputadora(null, { today: '2026-12-05', expiresOn: '2027-01-04', diasQuedan: 15 })).toEqual(['2026-12', '2027-01']);
  });
  it('computadora y celular: elegir un día nunca quita meses ni semanas', () => {
    // Vence el 4 de enero: enero sale desde el principio y no se pierde al elegir el 8 de diciembre (su tope, el 22, no cruza).
    const lim = { today: '2026-12-05', expiresOn: '2027-01-04', diasQuedan: 15 };
    const antes = mesesComputadora(null, lim);
    expect(antes).toEqual(['2026-12', '2027-01']);
    expect(mesesComputadora({ from: '2026-12-08', to: null }, lim)).toEqual(antes);
    expect(mesesComputadora({ from: '2026-12-08', to: '2026-12-10' }, lim)).toEqual(antes);
    const sem = diasCelular(null, lim).length;
    expect(diasCelular({ from: '2026-12-08', to: null }, lim)).toHaveLength(sem);
    expect(diasCelular({ from: '2026-12-08', to: '2026-12-10' }, lim)).toHaveLength(sem);
  });
  it('computadora: un paquete de 45 días, y un primer día al final del mes siguiente (el tope cruza a un tercer mes)', () => {
    const lim = { today: '2026-12-05', expiresOn: '2027-01-19', diasQuedan: 15 };
    expect(mesesComputadora(null, lim)).toEqual(['2026-12', '2027-01']);
    const largo = { today: '2026-12-05', expiresOn: '2027-01-31', diasQuedan: 15 };
    expect(mesesComputadora({ from: '2027-01-30', to: null }, largo)).toEqual(['2026-12', '2027-01', '2027-02']);
    // Con el último elegido no se encoge: sigue hasta el mes del tope.
    expect(mesesComputadora({ from: '2027-01-30', to: '2027-01-31' }, largo)).toEqual(['2026-12', '2027-01', '2027-02']);
    // Celular, el mismo caso: el tope (13 de febrero) cabe en la undécima semana.
    const d = diasCelular({ from: '2027-01-30', to: null }, largo);
    expect(d).toHaveLength(77);
    expect(d.at(-1)).toBe('2027-02-14');
  });
  it('las celdas de un mes', () => {
    const c = celdasMes('2026-12');
    expect(c.blancos).toBe(1);
    expect(c.dias).toHaveLength(31);
    expect(c.dias[0]).toBe('2026-12-01');
    expect(celdasMes('2027-02').dias).toHaveLength(28);
    expect(celdasMes('2027-02').blancos).toBe(0);
  });
});

describe('congelar: el resumen, el botón y el estado', () => {
  it('el resumen vivo', () => {
    expect(resumenPausa(paq(), null, HOY, 15)).toEqual({ paso: 'fechas' });
    expect(resumenPausa(paq(), { from: '2026-12-02', to: null }, HOY, 15)).toEqual({ paso: 'ultimo', desde: 'miércoles 2 de diciembre' });
    expect(resumenPausa(paq(), { from: '2026-12-02', to: '2026-12-08' }, HOY, 15)).toEqual({
      paso: 'listo',
      dias: 7,
      maximo: false,
      rango: 'del miércoles 2 al martes 8 de diciembre',
      venceria: '6 de enero',
      regresan: 'Tu clase del miércoles 2 regresa a tu paquete.',
    });
    expect(resumenPausa(paq(), { from: '2026-12-02', to: '2026-12-16' }, HOY, 15)).toMatchObject({ paso: 'listo', dias: 15, maximo: true });
    expect(resumenPausa(paq(), { from: '2026-12-03', to: '2026-12-05' }, HOY, 15)).toMatchObject({ paso: 'listo', dias: 3, regresan: null });
  });
  it('el botón dice qué falta', () => {
    const listo = resumenPausa(paq(), { from: '2026-12-02', to: '2026-12-08' }, HOY, 15);
    expect(faltaTexto(null, '', null, { paso: 'fechas' })).toBe('Elige un motivo');
    expect(faltaTexto('viaje', '', null, { paso: 'fechas' })).toBe('Elige las fechas');
    expect(faltaTexto('viaje', '', { from: '2026-12-02', to: null }, { paso: 'ultimo', desde: '' })).toBe('Elige el último día');
    expect(faltaTexto('otro', '  ', { from: '2026-12-02', to: '2026-12-08' }, listo)).toBe('Cuéntanos el motivo');
    expect(faltaTexto('otro', 'Me operan', { from: '2026-12-02', to: '2026-12-08' }, listo)).toBeNull();
    expect(faltaTexto('viaje', '', { from: '2026-12-02', to: '2026-12-08' }, { paso: 'problema', texto: 'x' })).toBe('Elige otras fechas');
  });
  it('qué enseña la página', () => {
    expect(estadoCongelar(null, HOY)).toBe('sinpaq');
    expect(estadoCongelar(paq(), HOY)).toBe('pedir');
    expect(estadoCongelar(paq({ startsOn: '2026-12-31' }), HOY)).toBe('fila');
    expect(estadoCongelar(paq({ pausa: { estado: 'usada', requestId: 'r', from: '2026-11-10', to: '2026-11-16', quitada: false } }), HOY)).toBe('usada');
    expect(estadoCongelar(paq({ pausa: { estado: 'no', requestId: 'r', from: '2026-12-02', to: '2026-12-08', nota: null } }), HOY)).toBe('no');
    expect(
      estadoCongelar(
        paq({ pausa: { estado: 'revision', requestId: 'r', from: '2026-12-02', to: '2026-12-08', dias: 7, motivo: 'viaje', motivoTexto: null, venceria: '2027-01-06', reservas: [] } }),
        HOY,
      ),
    ).toBe('revision');
    expect(
      estadoCongelar(paq({ pausa: { estado: 'pausa', requestId: 'r', from: '2026-12-02', to: '2026-12-08', vence: '2027-01-06', sigue: '2026-12-09', venceSiQuita: '2026-12-30', reservas: [] } }), HOY),
    ).toBe('pausa');
  });

  it('cuando se juntan: lo de su pausa gana a la fila, y sin pausa la fila gana a pedir', () => {
    // Un paquete que ya no empieza hoy (la fila se movió) y que trae una pausa: la página dice lo de la pausa.
    const fila = { startsOn: '2026-12-31', enFila: true };
    const pausas: [NonNullable<PaqueteCongelable['pausa']>, string][] = [
      [{ estado: 'revision', requestId: 'r', from: '2027-01-02', to: '2027-01-08', dias: 7, motivo: 'viaje', motivoTexto: null, venceria: '2027-02-06', reservas: [] }, 'revision'],
      [{ estado: 'pausa', requestId: 'r', from: '2027-01-02', to: '2027-01-08', vence: '2027-02-06', sigue: '2027-01-09', venceSiQuita: '2027-01-30', reservas: [] }, 'pausa'],
      [{ estado: 'usada', requestId: 'r', from: '2026-11-10', to: '2026-11-16', quitada: true }, 'usada'],
      [{ estado: 'no', requestId: 'r', from: '2027-01-02', to: '2027-01-08', nota: 'Otras fechas, por favor.' }, 'no'],
    ];
    for (const [pausa, estado] of pausas) expect(estadoCongelar(paq({ ...fila, usada: true, pausa }), HOY)).toBe(estado);
    // Sin pausa a la vista, la fila (aunque traiga su `problema`).
    expect(estadoCongelar(paq({ ...fila, problema: 'Tu paquete todavía no empieza: lo puedes congelar cuando empiece.' }), HOY)).toBe('fila');
    // El día en que empieza ya no está en fila.
    expect(estadoCongelar(paq({ startsOn: HOY }), HOY)).toBe('pedir');
  });
});

describe('congelar: lo que recuerda mientras no se manda (D1)', () => {
  const PAQ = 'paq-1';
  const b = (o: Record<string, unknown> = {}) => ({ paquete: PAQ, motivo: 'viaje', nota: '', sel: { from: '2026-12-02', to: '2026-12-08' }, ...o });
  it('el de este paquete regresa tal cual', () => {
    expect(recuperarBorrador(b(), PAQ, LIM)).toEqual({ motivo: 'viaje', nota: '', sel: { from: '2026-12-02', to: '2026-12-08' } });
    expect(recuperarBorrador(b({ motivo: 'otro', nota: 'Un viaje de trabajo.', sel: { from: '2026-12-02', to: null } }), PAQ, LIM)).toEqual({ motivo: 'otro', nota: 'Un viaje de trabajo.', sel: { from: '2026-12-02', to: null } });
  });
  it('el de otro paquete, roto o vacío no regresa', () => {
    expect(recuperarBorrador(b(), 'otro-paq', LIM)).toBeNull();
    expect(recuperarBorrador(null, PAQ, LIM)).toBeNull();
    expect(recuperarBorrador('viaje', PAQ, LIM)).toBeNull();
    expect(recuperarBorrador(b({ motivo: null, sel: null }), PAQ, LIM)).toBeNull();
  });
  it('lo que ya no vale se cae: un motivo que no existe, días que pasaron, después del tope o del vencimiento', () => {
    expect(recuperarBorrador(b({ motivo: 'vacaciones' }), PAQ, LIM)).toEqual({ motivo: null, nota: '', sel: { from: '2026-12-02', to: '2026-12-08' } });
    expect(recuperarBorrador(b({ sel: { from: '2026-11-29', to: '2026-12-02' } }), PAQ, LIM)).toEqual({ motivo: 'viaje', nota: '', sel: null });
    // El último día se pasa del tope de 15: queda el primero.
    expect(recuperarBorrador(b({ sel: { from: '2026-12-02', to: '2026-12-17' } }), PAQ, LIM)).toEqual({ motivo: 'viaje', nota: '', sel: { from: '2026-12-02', to: null } });
    expect(recuperarBorrador(b({ sel: { from: '2026-12-31', to: null } }), PAQ, LIM)).toEqual({ motivo: 'viaje', nota: '', sel: null });
    expect(recuperarBorrador(b({ nota: 'x'.repeat(200) }), PAQ, LIM)?.nota).toHaveLength(140);
  });
});

// A7 del C8: la rejilla del calendario (ARIA APG, Date Picker): un solo Tab y las flechas entre días.
describe('diaPorTecla', () => {
  // HOY es el lunes 30 de noviembre de 2026.
  it('las flechas van un día a los lados y una semana arriba y abajo', () => {
    expect(diaPorTecla('2026-12-04', 'ArrowRight', HOY)).toBe('2026-12-05');
    expect(diaPorTecla('2026-12-04', 'ArrowLeft', HOY)).toBe('2026-12-03');
    expect(diaPorTecla('2026-12-04', 'ArrowDown', HOY)).toBe('2026-12-11');
    expect(diaPorTecla('2026-12-11', 'ArrowUp', HOY)).toBe('2026-12-04');
    expect(diaPorTecla('2026-12-31', 'ArrowRight', HOY)).toBe('2027-01-01');
  });
  it('Inicio y Fin, al lunes y al domingo de su semana; Re Pág y Av Pág, un mes', () => {
    expect(diaPorTecla('2026-12-10', 'Home', HOY)).toBe('2026-12-07');
    expect(diaPorTecla('2026-12-10', 'End', HOY)).toBe('2026-12-13');
    expect(diaPorTecla('2026-12-10', 'PageDown', HOY)).toBe('2027-01-10');
    expect(diaPorTecla('2027-01-10', 'PageUp', HOY)).toBe('2026-12-10');
    // Sin el 31 en febrero: el último del mes.
    expect(diaPorTecla('2027-01-31', 'PageDown', HOY)).toBe('2027-02-28');
  });
  it('a los días que ya pasaron no va: Inicio y Re Pág se quedan en hoy; las flechas, quietas', () => {
    expect(diaPorTecla(HOY, 'ArrowLeft', HOY)).toBeNull();
    expect(diaPorTecla('2026-12-05', 'ArrowUp', HOY)).toBeNull();
    expect(diaPorTecla('2026-12-04', 'Home', '2026-12-02')).toBe('2026-12-02');
    expect(diaPorTecla('2026-12-20', 'PageUp', HOY)).toBe(HOY);
  });
  it('otra tecla no mueve', () => {
    expect(diaPorTecla('2026-12-04', 'Enter', HOY)).toBeNull();
    expect(diaPorTecla('2026-12-04', 'a', HOY)).toBeNull();
  });
});

describe('diaConTab', () => {
  const dias = diasCelular(null, LIM);
  it('el último que tuvo el foco; si no, el primer día elegido; si no, hoy', () => {
    expect(diaConTab(dias, null, LIM, '2026-12-09')).toBe('2026-12-09');
    expect(diaConTab(dias, { from: '2026-12-05', to: null }, LIM, null)).toBe('2026-12-05');
    expect(diaConTab(dias, null, LIM, null)).toBe(HOY);
  });
  it('uno que no está en la rejilla o ya pasó no cuenta', () => {
    expect(diaConTab(dias, null, LIM, '2027-03-01')).toBe(HOY);
    expect(diaConTab(dias, { from: '2026-11-29', to: null }, LIM, '2026-11-29')).toBe(HOY);
  });
  it('si hoy no está (otro mes), el primero que no pasó', () => {
    expect(diaConTab(celdasMes('2027-01').dias, null, LIM, null)).toBe('2027-01-01');
  });
});
