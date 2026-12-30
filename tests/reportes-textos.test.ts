import { describe, expect, it, vi } from 'vitest';
import { addDays } from '@/lib/booking/time';
import {
  conQueSeCompara, delAl, estudioCancelo, flecha, frase, mesesParaEscoger, mesSeCompleta, nadieTomoMuestra, ningunoSeAcabo, nombrePeriodo, paquetesATiempo, periodoEnLista, quienDio, renglonNoHaVuelto,
  renglonPaquete, renglonPeriodo, renglonRepite, renglonSeCompleta, renglonSinVenir, renglonVence, sinClases,
} from '@/lib/panel/reportes/textos';
import { mesDe, periodoDe, ultimoMesCompleto, type Periodo, type Seleccion } from '@/lib/reportes/periodo-fechas';

/* Los textos del dibujo aprobado de Reportes: `rep-r.js` y `rep-r-2.js` (2026-12-28) y su vuelta chica, `rep-v.js` (2026-12-29). Hoy es viernes 12 de marzo de 2027. */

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
    expect(textos(semana('2027-02-15'))).toEqual({ nombre: '15 a 21 feb', renglon: 'Del 15 al 21 de febrero', compara: 'Del 8 al 14 de febrero', lista: 'esas fechas' });
    expect(textos(semana('2027-03-01'))).toMatchObject({ nombre: '1 a 7 mar', renglon: 'Del 1 al 7 de marzo', compara: 'Del 22 al 28 de febrero' });
  });

  it('dos fechas que terminan después de hoy: el botón dice lo pedido y el renglón, hasta dónde se cuenta', () => {
    expect(textos(fechas('2027-03-01', '2027-03-31'))).toEqual({
      nombre: '1 a 31 mar', renglon: 'Del 1 al 12 de marzo, hasta hoy', compara: 'Del 29 de enero al 9 de febrero', lista: 'esas fechas',
    });
  });
});

describe('un solo día', () => {
  it('en curso, «Hoy» y el día; el botón y con qué se compara no cambian', () => {
    const LUNES = '2027-03-01';
    expect(textos(mes(LUNES), LUNES)).toEqual({ nombre: 'Este mes', renglon: 'Hoy, lunes 1 de marzo', compara: 'En febrero', lista: 'este mes' });
    expect(textos(semana(LUNES), LUNES)).toEqual({ nombre: 'Esta semana', renglon: 'Hoy, lunes 1 de marzo', compara: 'La semana pasada', lista: 'esta semana' });
    expect(textos(mes('2027-01-01'), '2027-01-01')).toMatchObject({ renglon: 'Hoy, viernes 1 de enero', compara: 'En diciembre de 2026' });
  });

  it('un día pasado', () => {
    expect(textos(fechas('2027-03-05', '2027-03-05'))).toEqual({ nombre: '5 mar', renglon: 'Viernes 5 de marzo', compara: 'El 4 de marzo', lista: 'ese día' });
    expect(`Ver ${delAl({ desde: '2027-03-05', hasta: '2027-03-05' }, HOY).toLowerCase()}`).toBe('Ver el 5 de marzo');
  });

  it('el día de hoy, y dos fechas que empiezan hoy', () => {
    expect(textos(fechas(HOY, HOY))).toEqual({ nombre: '12 mar', renglon: 'Hoy, viernes 12 de marzo', compara: 'El 11 de marzo', lista: 'ese día' });
    // Se pidieron veinte días y solo ha pasado uno.
    expect(textos(fechas(HOY, '2027-03-31'))).toEqual({ nombre: '12 a 31 mar', renglon: 'Hoy, viernes 12 de marzo', compara: 'El 20 de febrero', lista: 'esas fechas' });
  });
});

describe('el año: solo si no es el de hoy', () => {
  /** Viernes 14 de enero de 2028. */
  const Y28 = '2028-01-14';

  it('un mes de otro año, y este contra uno de otro', () => {
    expect(textos(mes('2027-12-01'), Y28)).toEqual({
      nombre: 'Diciembre de 2027', renglon: 'Del 1 al 31 de diciembre de 2027', compara: 'En noviembre de 2027', lista: 'diciembre de 2027',
    });
    expect(textos(mes(Y28), Y28)).toEqual({ nombre: 'Este mes', renglon: 'Del 1 al 14 de enero, hasta hoy', compara: 'En diciembre de 2027', lista: 'este mes' });
  });

  it('dos fechas del mismo año: una vez, al final', () => {
    expect(textos(fechas('2027-12-15', '2027-12-28'), Y28)).toMatchObject({ nombre: '15 a 28 dic 2027', renglon: 'Del 15 al 28 de diciembre de 2027', compara: 'Del 1 al 14 de diciembre de 2027' });
    expect(textos(fechas('2027-11-27', '2027-12-05'), Y28)).toMatchObject({ nombre: '27 nov a 5 dic 2027', renglon: 'Del 27 de noviembre al 5 de diciembre de 2027' });
  });

  it('si cruza, en las dos, aunque una sea de este año', () => {
    expect(textos(fechas('2027-12-27', '2028-01-09'), Y28)).toEqual({
      nombre: '27 dic 2027 a 9 ene 2028', renglon: 'Del 27 de diciembre de 2027 al 9 de enero de 2028', compara: 'Del 13 al 26 de diciembre de 2027', lista: 'esas fechas',
    });
    // La semana de la apertura, el 1 de enero.
    expect(textos(semana('2027-01-01'), '2027-01-01')).toMatchObject({ nombre: 'Esta semana', renglon: 'Del 28 de diciembre de 2026 al 1 de enero de 2027, hasta hoy' });
  });

  it('si cruza entre dos años que ya pasaron, también en las dos', () => {
    expect(textos(fechas('2026-12-20', '2027-01-10'), '2028-03-10')).toMatchObject({
      nombre: '20 dic 2026 a 10 ene 2027', renglon: 'Del 20 de diciembre de 2026 al 10 de enero de 2027', compara: 'Del 28 de noviembre al 19 de diciembre de 2026',
    });
  });

  it('el 29 de febrero', () => {
    const [bisiesto, dia] = [mes('2028-02-01'), fechas('2028-02-29', '2028-02-29')];
    expect(textos(bisiesto, '2028-03-10')).toMatchObject({ nombre: 'Febrero', renglon: 'Del 1 al 29 de febrero' });
    expect(textos(dia, '2028-03-10')).toMatchObject({ nombre: '29 feb', renglon: 'Martes 29 de febrero', compara: 'El 28 de febrero' });
    expect(textos(dia, '2029-03-01')).toMatchObject({ nombre: '29 feb 2028', renglon: 'Martes 29 de febrero de 2028', compara: 'El 28 de febrero de 2028' });
  });

  it('un día suelto', () => {
    expect(textos(fechas('2027-12-31', '2027-12-31'), Y28)).toEqual({ nombre: '31 dic 2027', renglon: 'Viernes 31 de diciembre de 2027', compara: 'El 30 de diciembre de 2027', lista: 'ese día' });
    expect(textos(fechas('2028-01-01', '2028-01-01'), Y28)).toMatchObject({ nombre: '1 ene', renglon: 'Sábado 1 de enero', compara: 'El 31 de diciembre de 2027' });
  });

  it('en los renglones de alumnas y paquetes', () => {
    const a = { desde: '2027-12-08', paquete: '16 clases', leQuedan: 9 };
    expect(renglonSinVenir(a, Y28)).toBe('Desde el 8 de diciembre de 2027 · 16 clases, le quedan 9');
    expect(renglonNoHaVuelto(a, Y28)).toBe('Desde el 8 de diciembre de 2027 · tuvo 16 clases');
    expect(renglonPaquete({ paquete: '8 clases', fin: '2027-12-29' }, Y28)).toBe('8 clases · se le acabó el 29 de diciembre de 2027');
    expect(renglonPaquete({ paquete: '8 clases', fin: '2028-01-11' }, Y28)).toBe('8 clases · se le acabó el 11 de enero');
    // También hacia adelante.
    expect(renglonVence({ ...a, desde: '2028-01-02' }, '2027-12-29')).toBe('Vence el 2 de enero de 2028 · 16 clases, le quedan 9');
    expect(renglonVence({ ...a, desde: '2028-01-01' }, '2027-12-31')).toBe('Vence mañana · 16 clases, le quedan 9');
  });

  it('en cuándo se completa un mes', () => {
    expect(renglonSeCompleta('2027-12-10', 30, '2027-12-20')).toBe('Diciembre se completa el 31 de enero de 2028.');
    expect(renglonSeCompleta('2027-12-10', 30, Y28)).toBe('Diciembre de 2027 se completa el 31 de enero.');
  });
});

describe('los meses para escoger', () => {
  const nombres = (ms: { nombre: string }[]) => ms.map((m) => m.nombre);
  /** De `n` meses antes de 2028 al más viejo. */
  const de2027 = (n: number) => Array.from({ length: n }, (_, i) => `2027-${String(12 - i).padStart(2, '0')}-01`);

  it('hasta cuatro, todos y sin «Otro mes»', () => {
    expect(mesesParaEscoger([], HOY)).toEqual({ lista: [], otroMes: null });
    const r = mesesParaEscoger(['2027-02-01', '2027-01-01', '2026-12-01', '2026-11-01'], HOY);
    expect(nombres(r.lista)).toEqual(['Febrero', 'Enero', 'Diciembre de 2026', 'Noviembre de 2026']);
    expect(r.lista[0]).toEqual({ dia: '2027-02-01', nombre: 'Febrero', corto: 'Feb' });
    expect(r.otroMes).toBeNull();
  });

  it('desde cinco, los tres más recientes; en «Otro mes» salen todos, de enero a diciembre', () => {
    const r = mesesParaEscoger(de2027(12), '2028-01-14');
    expect(nombres(r.lista)).toEqual(['Diciembre de 2027', 'Noviembre de 2027', 'Octubre de 2027']);
    expect(r.otroMes!.map((a) => [a.ano, a.meses.map((m) => m.corto).join(' ')])).toEqual([['2027', 'Ene Feb Mar Abr May Jun Jul Ago Sep Oct Nov Dic']]);
    expect(r.otroMes![0].meses[2]).toEqual({ dia: '2027-03-01', nombre: 'Marzo de 2027', corto: 'Mar' });
    expect(nombres(mesesParaEscoger(de2027(5), '2028-01-14').lista)).toHaveLength(3);
  });

  it('sirve sin `Map.groupBy`, que los iPhone con Safari 16.4 a 17.3 no tienen', () => {
    const groupBy = vi.spyOn(Map, 'groupBy').mockImplementation(() => { throw new TypeError('no existe'); });
    try {
      expect(mesesParaEscoger(de2027(5), '2028-01-14').otroMes![0].meses).toHaveLength(5);
    } finally {
      groupBy.mockRestore();
    }
  });

  it('por año, del más nuevo al más viejo, y solo los meses que hay', () => {
    const r = mesesParaEscoger(['2028-02-01', '2028-01-01', '2027-12-01', '2027-10-01', '2026-12-01'], '2028-03-10');
    expect(r.otroMes!.map((a) => [a.ano, ...nombres(a.meses)])).toEqual([['2028', 'Enero', 'Febrero'], ['2027', 'Octubre de 2027', 'Diciembre de 2027'], ['2026', 'Diciembre de 2026']]);
  });
});

describe('sin clases y sin paquetes', () => {
  const p = (s: Seleccion, hoy = HOY) => periodoDe(s, hoy)!;
  it('en un periodo en curso todavía no las hay; en uno que ya pasó, no hubo', () => {
    expect(sinClases(p(mes(HOY)))).toBe('Todavía no hay clases dadas.');
    expect(sinClases(p(fechas(HOY, HOY)))).toBe('Todavía no hay clases dadas.');
    expect(sinClases(p(fechas('2027-02-15', '2027-02-16')))).toBe('No hubo clases en estas fechas.');
  });
  it('cuántas canceló el estudio', () => {
    expect([1, 12].map(estudioCancelo)).toEqual(['El estudio canceló 1 clase.', 'El estudio canceló 12 clases.']);
  });
  it('cuántos siguen a tiempo', () => {
    expect([0, 1, 6].map(paquetesATiempo)).toEqual(['Ningún paquete todavía a tiempo', '1 paquete todavía a tiempo', '6 paquetes todavía a tiempo']);
  });
  it('ninguno se acabó y nadie tomó su muestra, con el periodo', () => {
    const casos: [Periodo, string, string][] = [
      [p(mes('2027-01-01')), HOY, 'en enero'],
      [p(mes('2027-11-01'), '2028-01-14'), '2028-01-14', 'en noviembre de 2027'],
      [p(fechas('2027-02-15', '2027-03-05')), HOY, 'en esas fechas'],
      // Con «este», «esta» y «ese», sin «en».
      [p(mes(HOY)), HOY, 'este mes'],
      [p(semana(HOY)), HOY, 'esta semana'],
      [p(fechas('2027-03-05', '2027-03-05')), HOY, 'ese día'],
    ];
    for (const [periodo, hoy, cuando] of casos) {
      expect(ningunoSeAcabo(periodo, hoy)).toBe(`Ningún paquete se acabó ${cuando}.`);
      expect(nadieTomoMuestra(periodo, hoy)).toBe(`Nadie tomó su clase muestra ${cuando}.`);
    }
  });
});

describe('quién dio esa hora', () => {
  it('una, su nombre; dos, los dos; tres o más, cuántas', () => {
    expect(quienDio(['Mary Tere'])).toBe('Mary Tere');
    expect(quienDio(['Andy', 'José'])).toBe('Andy y José');
    expect(quienDio(['Andy', 'Cami', 'Mary Tere'])).toBe('3 coaches');
    // Dos que se llaman igual son dos.
    expect(quienDio(['Ana', 'Ana', 'Cami'])).toBe('3 coaches');
  });
});

describe('delAl', () => {
  it('dos días: el mes va una vez si es el mismo, y a media frase va en minúsculas', () => {
    expect(delAl({ desde: '2027-03-08', hasta: '2027-03-14' }, HOY)).toBe('Del 8 al 14 de marzo');
    expect(delAl({ desde: '2027-02-15', hasta: '2027-03-05' }, HOY)).toBe('Del 15 de febrero al 5 de marzo');
    expect(`Ver ${delAl({ desde: '2027-02-15', hasta: '2027-03-05' }, HOY).toLowerCase()}`).toBe('Ver del 15 de febrero al 5 de marzo');
    // El mismo mes de otro año no es el mismo mes.
    expect(delAl({ desde: '2026-03-20', hasta: '2027-03-05' }, HOY)).toBe('Del 20 de marzo de 2026 al 5 de marzo de 2027');
  });
});

describe('frase y flecha', () => {
  it('la frase es la del dibujo en los 101 porcentajes, menos con 1, 2 y 3: «menos de 1» (usuario, 2026-12-29)', () => {
    const dibujo = (p: number) => {
      const n = p / 10, a = Math.floor(n), r = n - a;
      return 'De cada 10 lugares, se llenaron ' + (r < 0.05 ? a : r >= 0.65 ? 'casi ' + (a + 1) : r <= 0.35 ? 'poco más de ' + a : 'entre ' + a + ' y ' + (a + 1)) + '.';
    };
    for (let p = 0; p <= 100; p++) expect(frase(p, p), `${p}`).toBe(p >= 1 && p <= 3 ? 'De cada 10 lugares, se llenó menos de 1.' : dibujo(p));
    expect([frase(78, 78), frase(80, 80), frase(82, 82), frase(75, 75)]).toEqual([
      'De cada 10 lugares, se llenaron casi 8.', 'De cada 10 lugares, se llenaron 8.', 'De cada 10 lugares, se llenaron poco más de 8.', 'De cada 10 lugares, se llenaron entre 7 y 8.',
    ]);
  });
  it('un 0 % por redondeo (1 de 295) también es «menos de 1»; con nadie, 0 (usuario, 2026-12-30)', () => {
    expect(frase(0, 1)).toBe('De cada 10 lugares, se llenó menos de 1.');
    expect(frase(0, 0)).toBe('De cada 10 lugares, se llenaron 0.');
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
