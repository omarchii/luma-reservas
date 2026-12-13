import { describe, expect, it } from 'vitest';
import { barraDeHoy, falta, finDelDia, type ClaseDeHoy } from '@/lib/panel/hoy-en-entrar';

// La barra de horarios de Entrar (dibujo `regla`, libre-d.js:85-95). Las horas son de Cancún (UTC−5).
const SEMANA: ClaseDeHoy[] = ['08:00', '09:00', '10:00', '18:00', '19:00', '20:00'].map((hora) => ({ hora, minutos: 60 }));
const a = (hhmm: string, dia = '2026-12-09') => new Date(`${dia}T${hhmm}:00-05:00`);

describe('la barra de horarios de Entrar', () => {
  it('el ejemplo del dibujo: miércoles 9 a las 8:52 AM', () => {
    const b = barraDeHoy(SEMANA, a('08:52'));
    expect(b.fecha).toBe('Hoy, miércoles 9 de diciembre');
    expect(b.reloj).toEqual({ hora: '8', minutos: '52', sufijo: 'AM' });
    expect(b.frase).toBe('Hay clase ahora. La siguiente empieza en 8 min.');
    expect(b.manana.map((t) => t.etiqueta)).toEqual(['8:00 AM', '9:00 AM', '10:00 AM']);
    expect(b.tarde.map((t) => t.etiqueta)).toEqual(['6:00 PM', '7:00 PM', '8:00 PM']);
    expect(b.manana[0]).toEqual({ etiqueta: '8:00 AM', estado: 'va', avance: 87, n: 0 });
    expect(b.manana[1].estado).toBe('viene');
    expect(b.tarde.map((t) => t.n)).toEqual([3, 4, 5]);
  });

  it('las ya pasadas van apagadas y la frase cambia con la hora', () => {
    const b = barraDeHoy(SEMANA, a('11:30'));
    expect(b.manana.map((t) => t.estado)).toEqual(['ya', 'ya', 'ya']);
    expect(b.frase).toBe('La siguiente clase empieza en 6 h 30 min.');
    expect(barraDeHoy(SEMANA, a('17:00')).frase).toBe('La siguiente clase empieza en 1 h.');
    expect(barraDeHoy(SEMANA, a('20:15')).frase).toBe('Hay clase ahora: es la última de hoy.');
    expect(barraDeHoy(SEMANA, a('21:00')).frase).toBe('Las clases de hoy ya terminaron.');
    expect(barraDeHoy(SEMANA, a('21:00')).reloj).toEqual({ hora: '9', minutos: '00', sufijo: 'PM' });
  });

  it('un turno sin clases lo dice; sin ninguna, el estudio descansa', () => {
    const sabado = barraDeHoy(SEMANA.slice(0, 3), a('07:05', '2026-12-12'));
    expect(sabado.fecha).toBe('Hoy, sábado 12 de diciembre');
    expect(sabado.tarde).toEqual([]);
    expect(sabado.frase).toBe('La siguiente clase empieza en 55 min.');
    const domingo = barraDeHoy([], a('10:00', '2026-12-13'));
    expect(domingo.hayClases).toBe(false);
    expect(domingo.frase).toBe('Hoy el estudio descansa.');
  });

  it('la mañana es antes de las 14:00 y cada clase dura lo suyo', () => {
    const b = barraDeHoy([{ hora: '13:30', minutos: 45 }, { hora: '14:00', minutos: 50 }], a('13:50'));
    expect(b.manana.map((t) => t.etiqueta)).toEqual(['1:30 PM']);
    expect(b.tarde.map((t) => t.etiqueta)).toEqual(['2:00 PM']);
    expect(b.manana[0]).toMatchObject({ estado: 'va', avance: 44 });
    expect(barraDeHoy([{ hora: '13:30', minutos: 45 }], a('14:15')).manana[0].estado).toBe('ya');
  });

  it('falta y el último minuto del día', () => {
    expect([falta(8), falta(60), falta(65), falta(130)]).toEqual(['8 min', '1 h', '1 h 5 min', '2 h 10 min']);
    expect(new Date(finDelDia('2026-12-09')).toISOString()).toBe('2026-12-10T04:59:00.000Z');
  });
});
