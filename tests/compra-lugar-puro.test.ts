import { describe, expect, it } from 'vitest';
import { ESPERA_LUGAR_MS, venceLugar } from '@/lib/compra/lugar-puro';

/* G2 del 3b: cuándo vence un lugar (spec 3b §5.3) y cuánto espera en cero (§5.6). */

const t = (hhmm: string) => new Date(`2026-12-22T${hhmm}:00-05:00`);

describe('venceLugar (spec 3b §5.3)', () => {
  it('diez minutos desde la primera vez', () => {
    expect(venceLugar({ primerCreadoEn: t('08:00'), minutosApartado: 10, cierreReserva: t('09:00') })).toEqual(t('08:10'));
  });

  it('nunca pasa del cierre de la reserva (caso 19: la clase empieza en 4 minutos)', () => {
    expect(venceLugar({ primerCreadoEn: t('08:56'), minutosApartado: 10, cierreReserva: t('09:00') })).toEqual(t('09:00'));
  });

  it('con otros minutos de los ajustes', () => {
    expect(venceLugar({ primerCreadoEn: t('08:00'), minutosApartado: 20, cierreReserva: t('09:00') })).toEqual(t('08:20'));
  });

  it('en cero espera 2 minutos más (spec 3b §5.6)', () => {
    expect(ESPERA_LUGAR_MS).toBe(120_000);
  });
});
