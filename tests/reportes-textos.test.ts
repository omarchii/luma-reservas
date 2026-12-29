import { describe, expect, it } from 'vitest';
import { addDays } from '@/lib/booking/time';
import {
  conQueSeCompara, delAl, flecha, frase, mesSeCompleta, nombrePeriodo, periodoEnLista, renglonNoHaVuelto, renglonPaquete, renglonPeriodo, renglonRepite, renglonSeCompleta, renglonSinVenir, renglonVence,
} from '@/lib/panel/reportes/textos';
import { mesDe, periodoDe, ultimoMesCompleto, type Seleccion } from '@/lib/reportes/periodo-fechas';

/* Los textos del dibujo aprobado de Reportes (2026-12-28): `rep-r.js` y `rep-r-2.js`. Hoy es viernes 12 de marzo de 2027. */

const HOY = '2027-03-12';
const textos = (s: Seleccion, hoy = HOY) => {
  const p = periodoDe(s, hoy)!;
  return { nombre: nombrePeriodo(p, hoy), renglon: renglonPeriodo(p, hoy), compara: conQueSeCompara(p, hoy), lista: periodoEnLista(p, hoy) };
};
const semana = (dia: string): Seleccion => ({ tipo: 'semana', dia });
const mes = (dia: string): Seleccion => ({ tipo: 'mes', dia });
const fechas = (desde: string, hasta: string): Seleccion => ({ tipo: 'fechas', desde, hasta });

describe('el periodo', () => {
  it('esta semana y este mes, hasta hoy', () => {
    expect(textos(semana(HOY))).toEqual({ nombre: 'Esta semana', renglon: 'Del 8 al 12 de marzo, hasta hoy', compara: 'La semana pasada', lista: 'esta semana' });
    expect(textos(mes(HOY))).toEqual({ nombre: 'Este mes', renglon: 'Del 1 al 12 de marzo, hasta hoy', compara: 'En febrero', lista: 'este mes' });
    expect(textos(mes('2027-05-14'), '2027-05-14')).toMatchObject({ renglon: 'Del 1 al 14 de mayo, hasta hoy', compara: 'En abril' });
  });

  it('el último día sigue siendo este mes y esta semana', () => {
    expect(textos(mes('2027-02-28'), '2027-02-28')).toMatchObject({ nombre: 'Este mes', renglon: 'Del 1 al 28 de febrero, hasta hoy' });
    expect(textos(semana('2027-03-14'), '2027-03-14')).toMatchObject({ nombre: 'Esta semana', renglon: 'Del 8 al 14 de marzo, hasta hoy' });
  });

  it('un mes anterior', () => {
    expect(textos(mes('2027-02-01'))).toEqual({ nombre: 'Febrero', renglon: 'Del 1 al 28 de febrero', compara: 'En enero', lista: 'febrero' });
  });

  it('dos fechas, contra los mismos días justo antes', () => {
    expect(textos(fechas('2027-02-15', '2027-03-05'))).toEqual({
      nombre: '15 feb a 5 mar', renglon: 'Del 15 de febrero al 5 de marzo', compara: 'Del 27 de enero al 14 de febrero', lista: 'esas fechas',
    });
    // En el mismo mes, el mes va una sola vez.
    expect(textos(fechas('2027-02-15', '2027-02-20'))).toMatchObject({ renglon: 'Del 15 al 20 de febrero', compara: 'Del 9 al 14 de febrero' });
    // Con el final después de hoy: el botón dice lo que se escogió y el renglón, hasta dónde se cuenta.
    expect(textos(fechas('2027-02-15', '2027-03-20'))).toMatchObject({ nombre: '15 feb a 20 mar', renglon: 'Del 15 de febrero al 12 de marzo, hasta hoy' });
  });

  it('una semana que ya pasó (una liga vieja) se dice por sus fechas: no es «esta» ni se compara con «la pasada»', () => {
    expect(textos(semana('2027-02-15'))).toEqual({ nombre: '15 feb a 21 feb', renglon: 'Del 15 al 21 de febrero', compara: 'Del 8 al 14 de febrero', lista: 'esas fechas' });
  });
});

describe('delAl', () => {
  it('dos días: el mes va una vez si es el mismo, y a media frase va en minúsculas', () => {
    expect(delAl({ desde: '2027-03-08', hasta: '2027-03-14' }, HOY)).toBe('Del 8 al 14 de marzo');
    expect(delAl({ desde: '2027-02-15', hasta: '2027-03-05' }, HOY)).toBe('Del 15 de febrero al 5 de marzo');
    expect(`Ver ${delAl({ desde: '2027-02-15', hasta: '2027-03-05' }, HOY).toLowerCase()}`).toBe('Ver del 15 de febrero al 5 de marzo');
    // El mismo mes de otro año no es el mismo mes.
    expect(delAl({ desde: '2026-03-20', hasta: '2027-03-05' }, HOY)).toBe('Del 20 de marzo al 5 de marzo');
  });
});

describe('frase y flecha', () => {
  it('la frase es la del dibujo en los 101 porcentajes', () => {
    const dibujo = (p: number) => {
      const n = p / 10, a = Math.floor(n), r = n - a;
      return 'De cada 10 lugares, se llenaron ' + (r < 0.05 ? a : r >= 0.65 ? 'casi ' + (a + 1) : r <= 0.35 ? 'poco más de ' + a : 'entre ' + a + ' y ' + (a + 1)) + '.';
    };
    for (let p = 0; p <= 100; p++) expect(frase(p), `${p}`).toBe(dibujo(p));
    expect([frase(78), frase(80), frase(82), frase(75)]).toEqual([
      'De cada 10 lugares, se llenaron casi 8.', 'De cada 10 lugares, se llenaron 8.', 'De cada 10 lugares, se llenaron poco más de 8.', 'De cada 10 lugares, se llenaron entre 7 y 8.',
    ]);
  });
  it('la flecha: sube, baja o ninguna si es igual', () => {
    expect([flecha(75, 78), flecha(78, 75), flecha(75, 75), flecha(0, 0)]).toEqual(['sube', 'baja', null, null]);
  });
});

describe('los renglones de cada alumna', () => {
  const sinVenir = (x: Partial<Parameters<typeof renglonSinVenir>[0]> = {}) => renglonSinVenir({ desde: '2027-02-08', paquete: '16 clases', leQuedan: 9, ...x }, HOY);
  it('sin venir', () => {
    expect(sinVenir()).toBe('Desde el 8 de febrero · 16 clases, le quedan 9');
    expect(sinVenir({ leQuedan: 1 })).toBe('Desde el 8 de febrero · 16 clases, le queda 1');
    expect(sinVenir({ desde: '2027-02-01', paquete: 'Ilimitado', leQuedan: null })).toBe('Desde el 1 de febrero · Ilimitado');
  });
  it('no han vuelto', () => {
    expect(renglonNoHaVuelto({ desde: '2027-02-10', paquete: '8 clases' }, HOY)).toBe('Desde el 10 de febrero · tuvo 8 clases');
    expect(renglonNoHaVuelto({ desde: '2027-02-01', paquete: 'Ilimitado' }, HOY)).toBe('Desde el 1 de febrero · tuvo Ilimitado');
  });
  it('vencen pronto', () => {
    const vence = (desde: string, paquete: string, leQuedan: number | null) => renglonVence({ desde, paquete, leQuedan }, HOY);
    expect(vence('2027-03-12', '8 clases', 2)).toBe('Vence hoy · 8 clases, le quedan 2');
    expect(vence('2027-03-13', '12 clases', 5)).toBe('Vence mañana · 12 clases, le quedan 5');
    expect(vence('2027-03-14', '8 clases', 3)).toBe('Vence el 14 de marzo · 8 clases, le quedan 3');
    expect(vence('2027-03-16', '12 clases', 1)).toBe('Vence el 16 de marzo · 12 clases, le queda 1');
    expect(vence('2027-03-17', 'Ilimitado', null)).toBe('Vence el 17 de marzo · Ilimitado');
  });
  it('Paquetes: el nombre es el que trae la base, tal cual', () => {
    expect(renglonPaquete({ paquete: '12 clases', fin: '2027-03-02' }, HOY)).toBe('12 clases · se le acabó el 2 de marzo');
    expect(renglonPaquete({ paquete: 'PROMO de verano', fin: '2027-01-30' }, HOY)).toBe('PROMO de verano · se le acabó el 30 de enero');
  });
  it('quién repite: lo que está en cero no sale', () => {
    expect(renglonRepite({ faltas: 3, tarde: 1 })).toBe('3 faltas · 1 cancelación tarde');
    expect(renglonRepite({ faltas: 1, tarde: 2 })).toBe('1 falta · 2 cancelaciones tarde');
    expect(renglonRepite({ faltas: 2, tarde: 0 })).toBe('2 faltas');
    expect(renglonRepite({ faltas: 0, tarde: 2 })).toBe('2 cancelaciones tarde');
  });
});

describe('recién abierto: cuándo habrá renovación', () => {
  it('enero se completa el 3 de marzo', () => {
    for (const primera of ['2027-01-01', '2027-01-04', '2027-01-31']) {
      expect(mesSeCompleta(primera, 30)).toBe('2027-03-03');
    }
    expect(renglonSeCompleta('2027-01-04', 30, '2027-01-20')).toBe('Enero se completa el 3 de marzo.');
  });
  it('es el primer día en que `ultimoMesCompleto` da ese mes, con cualquier plazo', () => {
    for (const primera of ['2027-01-04', '2027-02-10', '2027-12-15', '2028-02-29']) {
      for (const dias of [7, 27, 28, 30, 31, 45, 90]) {
        const dia = mesSeCompleta(primera, dias);
        expect(ultimoMesCompleto(dia, dias), `${primera} ${dias}`).toEqual(mesDe(primera));
        expect(ultimoMesCompleto(addDays(dia, -1), dias).desde < mesDe(primera).desde, `${primera} ${dias}`).toBe(true);
      }
    }
  });
});
