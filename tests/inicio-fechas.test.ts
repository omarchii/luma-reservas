import { describe, expect, it } from 'vitest';
import { diaConNumero, fechaLarga } from '@/lib/equipo/inicio/fechas';
import { hrefDeClase, hrefDeFiltro, hrefDelDia } from '@/lib/equipo/inicio/enlaces';

describe('fechas del Inicio', () => {
  it('el día con su número y la fecha larga', () => {
    expect(diaConNumero('2026-12-10')).toBe('jueves 10');
    expect(fechaLarga('2026-12-09')).toBe('miércoles 9 de diciembre');
  });
});

describe('a dónde lleva', () => {
  it('una clase, un día y un filtro', () => {
    expect(hrefDeClase({ id: 'c1', localDate: '2026-12-10' })).toBe('/panel/clases?dia=2026-12-10&clase=c1');
    expect(hrefDelDia('2026-12-10')).toBe('/panel/clases?dia=2026-12-10');
    expect(hrefDeFiltro('vencen_pronto')).toBe('/panel/alumnas?filtro=vencen_pronto');
  });
});
