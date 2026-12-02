import { describe, expect, it } from 'vitest';
import { cancelDialog, cancelToast, lugarToast } from '@/lib/alumna/mis-clases-textos';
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
