import { describe, expect, it } from 'vitest';
import { GRUPOS_POLITICAS, type ReglaCambiada, type Unidad } from '@/lib/equipo/politicas';
import * as P from '@/lib/panel/ajustes/politicas';

const num = (clave: string, valor: number, extra: Partial<P.ReglaNumero> = {}): P.ReglaNumero => ({
  clave, titulo: 'X', tipo: 'numero', unidad: 'horas', min: 0, max: 72, valor, marca: 'm', conFecha: false, programado: null, ...extra,
});
const dice = (clave: string, v: number, unidad: Unidad = 'horas') => P.valorTexto({ clave, unidad }, v);
const cambio = (regla: ReglaCambiada['regla'], extra: Partial<ReglaCambiada> = {}): ReglaCambiada => ({ regla, antes: null, cambio: true, enTextos: [], aviso: null, ...extra });

describe('Políticas: cada regla tiene cómo decirse', () => {
  it('las 14 de número traen su valor y su pregunta (una regla nueva del esquema no sale sin texto)', () => {
    const numeros = GRUPOS_POLITICAS.flatMap((g) => g.reglas).filter((d) => d.unidad);
    expect(numeros).toHaveLength(14);
    for (const d of numeros) {
      expect(P.COMO_SE_DICE[d.clave], d.clave).toBeTypeOf('function');
      expect(P.PREGUNTA[d.clave], d.clave).toMatch(/^¿.+\?$/);
    }
  });

  it('el valor, como lo dice el dibujo (los `u` de POL, p3-linea.js:220-235)', () => {
    expect(dice('cierraMinutos', 0)).toBe('Hasta que empieza');
    expect(dice('cierraMinutos', 15)).toBe('15 min antes');
    expect(dice('cancelarHoras', 6)).toBe('Hasta 6 horas antes');
    expect(dice('cancelarHoras', 1)).toBe('Hasta 1 hora antes');
    expect(dice('esperaDejaDeOfrecerMinutos', 90)).toBe('Hasta 1 h 30 min antes');
    expect(dice('esperaDejaDeOfrecerMinutos', 60)).toBe('Hasta 1 h antes');
    expect(dice('ilimitadoPorDia', 1)).toBe('1 clase');
    expect(dice('pocasClases', 2)).toBe('Al llegar a 2');
    expect(dice('venceAvisoDias', 1)).toBe('1 día antes');
    expect(dice('listaAbreMinutos', 0)).toBe('Desde que empieza');
    expect(dice('saludDiasAtras', 0)).toBe('Solo hoy');
    expect(dice('saludDiasAtras', 2)).toBe('Hoy y 2 días atrás');
    expect(dice('otraRegla', 4, 'días')).toBe('4 días');
  });

  it('− y + van por su paso y se apagan en la orilla', () => {
    const r = num('cierraMinutos', 0, { min: 0, max: 240 });
    expect(P.siguiente(r, 0, -1)).toBeNull();
    expect(P.siguiente(r, 0, 1)).toBe(15);
    expect(P.siguiente(r, 235, 1)).toBe(240);
    expect(P.siguiente(r, 240, 1)).toBeNull();
    expect(P.siguiente(num('pocasClases', 2, { min: 1, max: 10 }), 2, 1)).toBe(3);
  });

  it('la hoja: el botón dice cómo queda; bajo el número, lo de hoy', () => {
    const r = num('cancelarHoras', 6, { titulo: 'Cancela sin perder su clase', conFecha: true });
    expect(P.textoBoton(r, 6)).toBeNull();
    expect(P.textoBoton(r, 7)).toBe('Dejarlo en hasta 7 horas antes');
    expect(P.bajoElNumero(r, 6)).toBe('Como está hoy');
    expect(P.bajoElNumero(r, 7)).toBe('Hoy: hasta 6 horas antes');
    expect(P.preguntaDe(r)).toBe('¿Hasta cuándo cancela sin perderla?');
    expect(P.preguntaDe(num('otraRegla', 1, { titulo: 'Algo nuevo' }))).toBe('¿Algo nuevo?');
  });

  it('el interruptor dice qué pasa ahora', () => {
    expect(P.fraseInterruptor('esperaEnsenaLugar', 'Enseñarle su lugar en la fila', true)).toBe('Cada alumna ya ve su lugar en la fila.');
    expect(P.fraseInterruptor('ilimitadoTardeGastaDia', 'Cancelar tarde gasta su día', false)).toBe('Cancelar tarde ya no gasta su clase del día.');
    expect(P.fraseInterruptor('otra', 'Algo nuevo', true)).toBe('Algo nuevo: sí.');
  });

  it('metas: las de elegir, el botón y cómo se dicen', () => {
    expect(P.opcionesMetas([1, 10, 25, 300])).toEqual([1, 5, 10, 25, 50, 75, 100, 150, 200, 300]);
    expect(P.alternarMeta([1, 10], 5)).toEqual([1, 5, 10]);
    expect(P.alternarMeta([1, 5, 10], 5)).toEqual([1, 10]);
    const hoy = [1, 10, 25, 50, 75, 100];
    expect(P.botonMetas(hoy, [100, 75, 50, 25, 10, 1])).toEqual({ texto: 'Cambia alguna primero', puede: false });
    expect(P.botonMetas(hoy, [])).toEqual({ texto: 'Guardar 0 metas', puede: false });
    expect(P.botonMetas(hoy, [1, 5, 10, 25, 50, 75, 100])).toEqual({ texto: 'Guardar 7 metas', puede: true });
    expect(P.botonMetas(hoy, [10])).toEqual({ texto: 'Guardar 1 meta', puede: true });
    expect(P.metasTexto(hoy)).toBe('1, 10, 25, 50, 75 y 100 clases');
    expect(P.metasTexto([1000])).toBe('1,000 clases');
  });

  it('el «Listo» de cada tipo (`t3`, p3-linea.js:244-246)', () => {
    const cancelar = num('cancelarHoras', 6, { titulo: 'Cancela sin perder su clase', conFecha: true });
    expect(P.textoListo(cambio({ ...cancelar, valor: 5 }))).toBe('Listo. Cancela sin perder su clase: hasta 5 horas antes.');
    expect(P.textoListo(cambio({ clave: 'metas', titulo: 'Las metas que se festejan', tipo: 'metas', valor: [1, 5], marca: 'm' }))).toBe('Listo. Ya son 2 metas.');
    expect(P.textoListo(cambio({ clave: 'metas', titulo: 'Las metas que se festejan', tipo: 'metas', valor: [25], marca: 'm' }))).toBe('Listo. Ya es 1 meta.');
    expect(P.textoListo(cambio({ clave: 'esperaSinTurnos', titulo: 'Sin turnos: es de quien lo tome', tipo: 'interruptor', valor: true, marca: 'm' }))).toBe(
      'Listo. El lugar libre ya es de quien lo tome primero.',
    );
  });

  it('los renglones de apoyo que se quedan (D-54, decisión del usuario del 2026-12-11)', () => {
    expect(P.apoyoDe('cancelarHoras')).toBe('Después de eso, la clase se le descuenta.');
    for (const k of ['venceAvisoDias', 'cierraMinutos', 'ilimitadoPorDia', 'pausaDiasMax', 'recordatorioHoras', 'pocasClases', 'listaAbreMinutos']) expect(P.apoyoDe(k), k).toBeNull();
  });

  it('«Cancela sin perder su clase» no se cambia hasta tener dibujo de «¿Desde cuándo vale?»', () => {
    expect(P.sinCambiar(num('cancelarHoras', 6, { conFecha: true }))).toBe(true);
    expect(P.sinCambiar(num('pocasClases', 2))).toBe(false);
  });
});
