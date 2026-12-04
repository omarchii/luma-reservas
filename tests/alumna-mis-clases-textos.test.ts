import { describe, expect, it } from 'vitest';
import { MOTIVOS, OTRO_TEXTO, cambioToast, cancelDialog, cancelToast, celebracionTexto, enLetras, horarioTexto, lugarToast, pausaResumen, selloTexto } from '@/lib/alumna/mis-clases-textos';
import { at } from './helpers/booking';

const CLASE = at('2026-11-26', '19:00');

describe('la ventana de cancelar', () => {
  it('a tiempo: la clase regresa', () => {
    expect(cancelDialog('a_tiempo', CLASE, at('2026-11-26', '10:00'), 6)).toEqual({
      eyebrow: 'Estás a tiempo',
      title: '¿Cancelar tu clase?',
      body: 'Faltan más de 6 horas, así que la clase regresa a tu paquete.',
      confirm: 'Sí, cancelar',
      keep: 'Mejor me quedo',
    });
  });

  it('tarde: cuántas horas faltan y que sí se usa', () => {
    expect(cancelDialog('tarde', CLASE, at('2026-11-26', '16:20'), 6)).toEqual({
      eyebrow: 'Faltan 2 h para tu clase',
      title: '¿Segura que quieres cancelarla?',
      body: 'Ya faltan menos de 6 horas, así que esta clase sí se usa de tu paquete. Si puedes venir, aquí te esperamos.',
      confirm: 'Sí, cancelarla',
      keep: 'Mejor sí voy',
    });
  });

  it('las horas se cuentan hacia abajo: nunca «Faltan 6 h» junto a «menos de 6 horas» (lectura 19)', () => {
    const ojo = (time: string) => cancelDialog('tarde', CLASE, at('2026-11-26', time), 6).eyebrow;
    // 5 h 31 min.
    expect(ojo('13:29')).toBe('Faltan 5 h para tu clase');
    expect(ojo('17:30')).toBe('Falta 1 h para tu clase');
    // Nunca «Faltan 0 h».
    expect(ojo('18:50')).toBe('Falta menos de 1 h para tu clase');
  });

  it('el aviso de abajo', () => {
    expect(cancelToast('a_tiempo', '2026-11-26')).toBe('Cancelaste tu clase del jue 26 nov. La clase regresó a tu paquete.');
    expect(cancelToast('tarde', '2026-11-26')).toBe('Cancelaste tu clase del jue 26 nov.');
    expect(lugarToast(4)).toBe('Listo: ahora tienes el lugar 4.');
  });
});

describe('congelar', () => {
  it('los motivos, en el orden del diseño', () => {
    expect(MOTIVOS.map((m) => m.label)).toEqual(['Viaje', 'Enfermedad', 'Otro']);
    expect(MOTIVOS.map((m) => m.por)).toEqual(['por viaje', 'por enfermedad', 'por otro motivo']);
  });

  it('el campo de «Otro»', () => {
    expect(OTRO_TEXTO).toEqual({ pide: 'Cuéntanos en pocas palabras', ayuda: 'No hace falta que nos des detalles de salud.', max: 140 });
  });

  it('el resumen de la pausa', () => {
    expect(pausaResumen({ dias: 7, venceria: '2026-12-30', regresan: [] })).toBe('7 días. Vencería el 30 dic.');
    expect(pausaResumen({ dias: 1, venceria: '2026-12-24', regresan: [] })).toBe('1 día. Vencería el 24 dic.');
    expect(pausaResumen({ dias: 7, venceria: '2026-12-30', regresan: [{ bookingId: 'a', date: '2026-11-26', time: '19:00' }] })).toBe(
      '7 días. Vencería el 30 dic y tu clase del jueves 26 regresa.',
    );
    expect(
      pausaResumen({
        dias: 7,
        venceria: '2026-12-30',
        regresan: [
          { bookingId: 'a', date: '2026-11-26', time: '19:00' },
          { bookingId: 'b', date: '2026-11-28', time: '09:00' },
          { bookingId: 'c', date: '2026-11-30', time: '19:00' },
        ],
      }),
    ).toBe('7 días. Vencería el 30 dic y tus clases del jueves 26, sábado 28 y lunes 30 regresan.');
  });
});

describe('Tu camino', () => {
  it('su horario, como lo dice el tablero', () => {
    expect(horarioTexto({ time: '19:00', dias: [1, 3] })).toBe('Martes y jueves, 7:00 PM');
    expect(horarioTexto({ time: '09:00', dias: [5] })).toBe('Sábado, 9:00 AM');
    expect(horarioTexto({ time: '19:00', dias: [] })).toBe('7:00 PM');
  });
});

describe('la meta lograda', () => {
  it('los números en letra', () => {
    expect([1, 10, 21, 25, 31, 50, 75, 100].map(enLetras)).toEqual(['una', 'diez', 'veintiuna', 'veinticinco', 'treinta y una', 'cincuenta', 'setenta y cinco', 'cien']);
    expect(enLetras(150)).toBe('150');
  });

  it('como en el diseño (H12), con el mismo molde para 10, 25, 50 y 75', () => {
    const base = { desde: '2026-08-20', nombre: 'Sofía', clase: null };
    expect(celebracionTexto({ ...base, n: 25, siguiente: 50 })).toEqual({
      big: '25',
      eyebrow: 'Meta lograda',
      title: 'Llegaste a 25 clases, Sofía.',
      body: 'Desde el 20 de agosto, veinticinco veces en el reformer. La que sigue: 50.',
    });
    expect(celebracionTexto({ ...base, n: 10, siguiente: 25 }).body).toBe('Desde el 20 de agosto, diez veces en el reformer. La que sigue: 25.');
    expect(celebracionTexto({ ...base, n: 50, siguiente: 75 }).body).toBe('Desde el 20 de agosto, cincuenta veces en el reformer. La que sigue: 75.');
    expect(celebracionTexto({ ...base, n: 75, siguiente: 100 })).toMatchObject({
      title: 'Llegaste a 75 clases, Sofía.',
      body: 'Desde el 20 de agosto, setenta y cinco veces en el reformer. La que sigue: 100.',
    });
  });

  it('la primera clase', () => {
    expect(celebracionTexto({ n: 1, siguiente: 10, desde: '2026-11-23', nombre: 'Sofía', clase: null })).toEqual({
      big: '1',
      eyebrow: 'Meta lograda',
      title: 'Tomaste tu primera clase, Sofía.',
      body: 'Aquí empieza tu camino. La que sigue: 10.',
    });
  });

  it('la última meta da las gracias; el año, si no es el de la clase', () => {
    const clase = { date: '2026-09-01', coachId: 'c', coachName: 'Valeria' };
    expect(celebracionTexto({ n: 100, siguiente: null, desde: '2025-08-20', nombre: 'Sofía', clase }).body).toBe(
      'Cien veces en el reformer desde el 20 de agosto de 2025. Gracias por hacerlo aquí.',
    );
    expect(celebracionTexto({ n: 25, siguiente: 50, desde: '2025-08-20', nombre: 'Sofía', clase }).body).toBe(
      'Desde el 20 de agosto de 2025, veinticinco veces en el reformer. La que sigue: 50.',
    );
    expect(celebracionTexto({ n: 100, siguiente: null, desde: null, nombre: 'Sofía', clase: null }).body).toBe('Cien veces en el reformer. Gracias por hacerlo aquí.');
  });

  it('lo que guarda el sello', () => {
    expect(selloTexto('2026-11-28', 'Valeria')).toBe('Sábado 28 de noviembre · con Valeria');
  });
});

describe('cambiar de clase', () => {
  it('el aviso de abajo', () => {
    expect(cambioToast({ date: '2026-11-23', time: '18:00', reformer: 3 }, '2026-11-23')).toBe('Listo: tu clase ahora es hoy a las 6:00 PM, lugar 3.');
    expect(cambioToast({ date: '2026-11-24', time: '07:00', reformer: 2 }, '2026-11-23')).toBe('Listo: tu clase ahora es mañana a las 7:00 AM, lugar 2.');
    expect(cambioToast({ date: '2026-11-26', time: '07:00', reformer: 2 }, '2026-11-23')).toBe('Listo: tu clase ahora es el jue 26 nov a las 7:00 AM, lugar 2.');
  });
});
