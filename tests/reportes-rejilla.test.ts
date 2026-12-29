import { describe, expect, it } from 'vitest';
import { celdaTrasTecla, diceCelda, empiezaLaTarde, horaCorta, marcoDe, masLlena, type Celda } from '@/lib/panel/reportes/rejilla';

const c = (dia: number, hora: string, n = 5, de = 10): Celda => ({ dia, hora, n, de, pct: de === 0 ? null : Math.round((n / de) * 100) });

describe('la rejilla de día y hora', () => {
  it('va de lunes a sábado, y el domingo solo si hubo clases; las horas, las que haya', () => {
    expect(marcoDe([c(2, '19:00'), c(0, '08:00'), c(1, '08:00')])).toEqual({ dias: [0, 1, 2, 3, 4, 5], horas: ['08:00', '19:00'] });
    expect(marcoDe([c(6, '09:00')]).dias).toHaveLength(7);
  });
  it('separa la mañana de la tarde solo si hay de las dos', () => {
    expect(empiezaLaTarde(['08:00', '10:00', '18:00', '19:00'])).toBe('18:00');
    expect(empiezaLaTarde(['18:00', '19:00'])).toBeNull();
    expect(empiezaLaTarde(['08:00', '10:00'])).toBeNull();
    expect(empiezaLaTarde([])).toBeNull();
    // El día se parte a las 2 PM, como en todo el sistema.
    expect(empiezaLaTarde(['10:00', '12:00', '13:00', '14:00', '18:00'])).toBe('14:00');
    expect(empiezaLaTarde(['10:00', '13:00'])).toBeNull();
  });
  it('abre en la más llena; si empatan, la de más lugares y luego la primera', () => {
    expect(masLlena([c(0, '08:00', 4, 5), c(1, '08:00', 5, 5), c(2, '08:00', 10, 10), c(3, '08:00', 10, 10)])).toMatchObject({ dia: 2 });
    expect(masLlena([c(0, '08:00', 0, 0), c(1, '08:00', 0, 5)])).toMatchObject({ dia: 1 });
    expect(masLlena([])).toBeNull();
  });
  it('cada disco dice su día, su hora, su por ciento y sus dos números', () => {
    expect(diceCelda(c(0, '19:00', 10, 10))).toBe('Lunes, 7:00 PM: 100 por ciento, 10 de 10');
    expect(diceCelda(c(0, '19:00', 0, 5))).toBe('Lunes, 7:00 PM: 0 por ciento, 0 de 5');
    expect(diceCelda(c(0, '19:00', 0, 0))).toBe('Lunes, 7:00 PM: 0 de 0');
  });
  it('la hora corta: en punto, sin minutos', () => {
    expect([horaCorta('08:00'), horaCorta('08:30')]).toEqual(['8 AM', '8:30 AM']);
  });
  it('las flechas van a la hora con clase que sigue, y se saltan las que no tienen', () => {
    const celdas = [c(0, '08:00'), c(2, '08:00'), c(4, '08:00'), c(2, '19:00')];
    const m = { dias: [0, 1, 2, 3, 4, 5], horas: ['08:00', '10:00', '19:00'] };
    const sola = { altKey: false, ctrlKey: false, metaKey: false, shiftKey: false };
    const va = (key: string, dia: number, hora: string, con = {}) => {
      const x = celdaTrasTecla({ key, ...sola, ...con }, { dia, hora }, celdas, m);
      return x && `${x.dia} ${x.hora}`;
    };
    expect(va('ArrowRight', 0, '08:00')).toBe('2 08:00');
    expect(va('ArrowRight', 4, '08:00')).toBeNull();
    expect(va('ArrowLeft', 4, '08:00')).toBe('2 08:00');
    expect(va('ArrowDown', 2, '08:00')).toBe('2 19:00');
    expect(va('ArrowDown', 0, '08:00')).toBeNull();
    expect(va('ArrowUp', 2, '19:00')).toBe('2 08:00');
    expect(va('Home', 2, '08:00')).toBe('0 08:00');
    expect(va('End', 2, '08:00')).toBe('4 08:00');
    expect(va('a', 2, '08:00')).toBeNull();
    // Con otra tecla es del navegador: Alt y la flecha, Atrás.
    for (const tecla of ['altKey', 'ctrlKey', 'metaKey', 'shiftKey']) expect(va('ArrowLeft', 4, '08:00', { [tecla]: true }), tecla).toBeNull();
    // En un evento del navegador, `altKey` y los demás no son suyos sino heredados: no se copian con `...`.
    class DelNavegador {
      get key() { return 'ArrowLeft'; }
      get altKey() { return true; }
      get ctrlKey() { return false; }
      get metaKey() { return false; }
      get shiftKey() { return false; }
    }
    expect(celdaTrasTecla(new DelNavegador(), { dia: 4, hora: '08:00' }, celdas, m)).toBeNull();
  });
});
