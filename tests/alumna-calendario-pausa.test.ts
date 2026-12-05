import { describe, expect, it } from 'vitest';
import {
  alertaTexto,
  apagado,
  celdasMes,
  diaLargo,
  diasCelular,
  estadoCongelar,
  faltaTexto,
  mesesComputadora,
  paqueteLinea,
  rangoCalendario,
  rangoCorto,
  rangoTexto,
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
    expect(paqueteLinea(paq(), 6)).toBe('Te quedan 6 clases · vence el 30 dic');
    expect(paqueteLinea(paq(), 1)).toBe('Te queda 1 clase · vence el 30 dic');
    expect(paqueteLinea(paq({ classes: null }), 0)).toBe('Ilimitado · vence el 30 dic');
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
  it('celular: seis semanas desde el lunes; siete si la pausa puede pasar de ahí', () => {
    const d = diasCelular(HOY, null, 15);
    expect(d).toHaveLength(42);
    expect([d[0], d.at(-1)]).toEqual(['2026-11-30', '2027-01-10']);
    expect(rangoCalendario(d)).toBe('30 nov – 10 ene');
    expect(diasCelular('2026-12-02', null, 15)[0]).toBe('2026-11-30');
    expect(diasCelular(HOY, { from: '2026-12-30', to: null }, 15)).toHaveLength(49);
  });
  it('computadora: un mes; el segundo si la pausa puede cruzar', () => {
    expect(mesesComputadora('2026-12-03', null, { ...LIM, today: '2026-12-03' })).toEqual(['2026-12']);
    expect(mesesComputadora('2026-12-03', { from: '2026-12-20', to: null }, { ...LIM, today: '2026-12-03' })).toEqual(['2026-12', '2027-01']);
    expect(mesesComputadora('2026-12-03', { from: '2026-12-02', to: '2026-12-08' }, { ...LIM, today: '2026-12-03' })).toEqual(['2026-12']);
    // A menos de 15 días de acabar el mes, y con el paquete vigente en el siguiente, ya sale el segundo.
    expect(mesesComputadora(HOY, null, LIM)).toEqual(['2026-11', '2026-12']);
    // Si vence ese mismo mes, no.
    expect(mesesComputadora('2026-12-20', null, { ...LIM, today: '2026-12-20', expiresOn: '2026-12-31' })).toEqual(['2026-12']);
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
});
