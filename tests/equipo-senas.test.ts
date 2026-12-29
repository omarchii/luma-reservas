import { describe, expect, it } from 'vitest';
import type { PackageView } from '@/lib/booking/decide';
import { DEFAULT_BOOKING_RULES, bookingRulesSchema } from '@/lib/booking/rules';
import { FILTROS, contarFiltros, filtroDe, filtrosDe, noHaVuelto, senaDe, type DatosAlumna } from '@/lib/equipo/senas';

const HOY = '2026-12-07';
const R = DEFAULT_BOOKING_RULES;
const p = (o: Partial<PackageView>): PackageView => ({ id: 'a', classes: 12, startsOn: '2026-11-20', expiresOn: '2026-12-20', balance: 5, pauses: [], followsId: null, validityDays: 30, ...o });
const d = (o: Partial<DatosAlumna>): DatosAlumna => ({ pkgs: [p({})], altaDia: '2026-01-10', ultimaClase: '2026-12-05', reservaPorVenir: false, muestraTomada: null, otroPaquete: true, seLeAcabo: null, ...o });

describe('las reglas nuevas', () => {
  it('arrancan en 30 y respetan sus límites', () => {
    expect(DEFAULT_BOOKING_RULES).toMatchObject({ sinVenirDias: 30, nuevaDias: 30, venceAvisoDias: 5 });
    expect(bookingRulesSchema.safeParse({ sinVenirDias: 6 }).success).toBe(false);
    expect(bookingRulesSchema.safeParse({ sinVenirDias: 181 }).success).toBe(false);
    expect(bookingRulesSchema.safeParse({ nuevaDias: 0 }).success).toBe(false);
    expect(bookingRulesSchema.safeParse({ nuevaDias: 91 }).success).toBe(false);
    for (const v of [{ sinVenirDias: 7 }, { sinVenirDias: 180 }, { nuevaDias: 1 }, { nuevaDias: 90 }]) {
      expect(bookingRulesSchema.safeParse(v)).toMatchObject({ success: true, data: v });
    }
  });
});

describe('noHaVuelto', () => {
  const pq = (id: string, fin: string | null, o: { muestra?: boolean; suelta?: boolean } = {}) => ({ id, name: id, fin, muestra: false, suelta: false, ...o });
  it('su último paquete y el día en que se acabó, sin mirar cuántos días van', () => {
    expect(noHaVuelto([pq('p', '2026-12-06')])).toEqual({ paquete: 'p', fin: '2026-12-06' });
  });
  it('con alguno que no se ha acabado, aunque sea la muestra, no', () => {
    expect(noHaVuelto([pq('p', '2026-10-04'), pq('q', null)])).toBeNull();
    expect(noHaVuelto([pq('p', '2026-10-04'), pq('m', null, { muestra: true })])).toBeNull();
  });
  it('sin paquetes, o solo con muestra y sueltas, no', () => {
    expect(noHaVuelto([])).toBeNull();
    expect(noHaVuelto([pq('m', '2026-10-04', { muestra: true }), pq('s', '2026-10-10', { suelta: true })])).toBeNull();
  });
  it('si dos se acabaron el mismo día, el de id mayor, en cualquier orden de filas', () => {
    const [x, y] = [pq('a', '2026-10-04'), pq('b', '2026-10-04')];
    expect([noHaVuelto([x, y])?.paquete, noHaVuelto([y, x])?.paquete]).toEqual(['b', 'b']);
  });
  it('manda el último que se acabó: la suelta mueve la fecha y la muestra no', () => {
    const paq = pq('p', '2026-10-04');
    expect(noHaVuelto([pq('s', '2026-10-20', { suelta: true }), paq])).toEqual({ paquete: 's', fin: '2026-10-20' });
    expect(noHaVuelto([paq, pq('m', '2026-12-01', { muestra: true })])).toEqual({ paquete: 'p', fin: '2026-10-04' });
  });
});

describe('los ocho filtros', () => {
  it('no han vuelto: entra el día 30 y no el 29; con el plazo de su regla; va después de «Sin venir»', () => {
    const acabo = (fin: string) => d({ pkgs: [p({ balance: 0 })], seLeAcabo: { paquete: '12 clases', fin } });
    expect(filtrosDe(acabo('2026-11-07'), HOY, R)).toEqual(['sin_clases', 'no_han_vuelto']); // 30 días
    expect(filtrosDe(acabo('2026-11-08'), HOY, R)).toEqual(['sin_clases']); // 29
    expect(filtrosDe(acabo('2026-11-08'), HOY, { ...R, renuevaDias: 29 })).toContain('no_han_vuelto');
    expect(filtrosDe(d({ pkgs: [p({ balance: 0 })] }), HOY, R)).not.toContain('no_han_vuelto');
    expect(FILTROS).toEqual(['todas', 'sin_clases', 'vencen_pronto', 'sin_venir', 'no_han_vuelto', 'solo_muestra', 'en_pausa', 'nuevas']);
  });

  it('sin clases: nunca compró o se le acabó; entra también quien nunca compró', () => {
    expect(filtrosDe(d({ pkgs: [] }), HOY, R)).toContain('sin_clases');
    expect(filtrosDe(d({ pkgs: [p({ balance: 0 })] }), HOY, R)).toContain('sin_clases');
    expect(filtrosDe(d({}), HOY, R)).not.toContain('sin_clases');
  });

  it('vencen pronto: con los días del aviso; quien ya tiene su siguiente paquete no sale', () => {
    expect(filtrosDe(d({ pkgs: [p({ expiresOn: '2026-12-12' })] }), HOY, R)).toContain('vencen_pronto'); // 5 días
    expect(filtrosDe(d({ pkgs: [p({ expiresOn: '2026-12-13' })] }), HOY, R)).not.toContain('vencen_pronto'); // 6
    expect(filtrosDe(d({ pkgs: [p({ expiresOn: '2026-12-13' })] }), HOY, { ...R, venceAvisoDias: 6 })).toContain('vencen_pronto');
    const conSiguiente = [p({ expiresOn: '2026-12-09' }), p({ id: 'b', startsOn: '2026-12-10', expiresOn: '2027-01-09', followsId: 'a' })];
    expect(filtrosDe(d({ pkgs: conSiguiente }), HOY, R)).not.toContain('vencen_pronto');
  });

  it('sin venir: desde su última clase, el inicio del paquete o el fin de su pausa, lo más reciente', () => {
    const viejo = d({ pkgs: [p({ startsOn: '2026-10-01', expiresOn: '2027-01-01' })], ultimaClase: '2026-11-07' }); // 30 días
    expect(filtrosDe(viejo, HOY, R)).toContain('sin_venir');
    expect(filtrosDe({ ...viejo, ultimaClase: '2026-11-08' }, HOY, R)).not.toContain('sin_venir'); // 29
    expect(filtrosDe({ ...viejo, ultimaClase: null }, HOY, R)).toContain('sin_venir'); // cuenta desde el 1 de octubre
    const empezoHace10 = d({ pkgs: [p({ startsOn: '2026-11-27', expiresOn: '2027-01-01' })], ultimaClase: '2026-10-01' });
    expect(filtrosDe(empezoHace10, HOY, R)).not.toContain('sin_venir');
    const pausa = d({ pkgs: [p({ startsOn: '2026-10-01', expiresOn: '2027-01-01', pauses: [{ from: '2026-11-10', to: '2026-11-25' }] })], ultimaClase: '2026-11-01' });
    expect(filtrosDe(pausa, HOY, R)).not.toContain('sin_venir'); // 12 días desde el fin de la pausa
  });

  it('sin venir: un paquete que estuvo en fila cuenta desde el día en que de verdad empezó (su startsOn, que la fila guarda al acomodarse)', () => {
    // El de adelante se acabó el 20 de noviembre; el de la fila empezó ese día (acomodarFila le dejó startsOn = 2026-11-20).
    const fila = [
      p({ id: 'a', startsOn: '2026-09-01', expiresOn: '2026-12-31', balance: 0 }),
      p({ id: 'b', startsOn: '2026-11-20', expiresOn: '2026-12-20', followsId: 'a' }),
    ];
    expect(filtrosDe(d({ pkgs: fila, ultimaClase: '2026-10-01' }), HOY, R)).not.toContain('sin_venir'); // 17 días, no 97
    expect(senaDe(d({ pkgs: fila, ultimaClase: '2026-10-01' }), HOY, { ...R, sinVenirDias: 7 })).toEqual({ tipo: 'sin_venir', dias: 17 });
  });

  it('sin venir: no con reserva por venir, ni en pausa hoy, ni sin clases, ni si su paquete no ha empezado', () => {
    const base = d({ pkgs: [p({ startsOn: '2026-10-01', expiresOn: '2027-01-01' })], ultimaClase: '2026-10-02' });
    expect(filtrosDe({ ...base, reservaPorVenir: true }, HOY, R)).not.toContain('sin_venir');
    expect(filtrosDe(d({ ...base, pkgs: [p({ startsOn: '2026-10-01', expiresOn: '2027-01-01', pauses: [{ from: '2026-12-01', to: '2026-12-10' }] })] }), HOY, R)).not.toContain('sin_venir');
    expect(filtrosDe(d({ ...base, pkgs: [p({ startsOn: '2026-10-01', balance: 0 })] }), HOY, R)).not.toContain('sin_venir');
    expect(filtrosDe(d({ ...base, pkgs: [p({ startsOn: '2026-12-10', expiresOn: '2027-01-09' })] }), HOY, R)).not.toContain('sin_venir');
    expect(filtrosDe(base, HOY, { ...R, sinVenirDias: 90 })).not.toContain('sin_venir');
  });

  it('solo su muestra: muestra tomada hace nuevaDias o menos y ningún otro paquete', () => {
    const muestra = d({ pkgs: [p({ classes: 1, balance: 0 })], muestraTomada: '2026-11-20', otroPaquete: false });
    expect(filtrosDe(muestra, HOY, R)).toEqual(expect.arrayContaining(['solo_muestra', 'sin_clases']));
    expect(filtrosDe({ ...muestra, otroPaquete: true }, HOY, R)).not.toContain('solo_muestra');
    expect(filtrosDe({ ...muestra, muestraTomada: '2026-11-07' }, HOY, R)).toContain('solo_muestra'); // 30 días: justo entra
    expect(filtrosDe({ ...muestra, muestraTomada: '2026-11-06' }, HOY, R)).not.toContain('solo_muestra'); // 31 días
    expect(filtrosDe({ ...muestra, muestraTomada: null }, HOY, R)).not.toContain('solo_muestra');
  });

  it('en pausa y nuevas', () => {
    expect(filtrosDe(d({ pkgs: [p({ pauses: [{ from: '2026-12-01', to: '2026-12-10' }] })] }), HOY, R)).toContain('en_pausa');
    expect(filtrosDe(d({ altaDia: '2026-11-07' }), HOY, R)).toContain('nuevas'); // 30 días
    expect(filtrosDe(d({ altaDia: '2026-11-06' }), HOY, R)).not.toContain('nuevas');
    expect(filtrosDe(d({ altaDia: '2026-11-06' }), HOY, { ...R, nuevaDias: 31 })).toContain('nuevas');
  });

  it('una alumna puede estar en varios (caso de la 1c)', () => {
    expect(filtrosDe(d({ pkgs: [p({ expiresOn: '2026-12-08' })], altaDia: HOY }), HOY, R)).toEqual(['vencen_pronto', 'nuevas']);
  });
});

describe('la seña, una por alumna', () => {
  it('en el orden Solo su muestra, Sin clases, Vencen pronto, Sin venir, En pausa, Nuevas', () => {
    expect(senaDe(d({ pkgs: [p({ classes: 1, balance: 0 })], muestraTomada: '2026-12-01', otroPaquete: false, altaDia: HOY }), HOY, R)).toEqual({ tipo: 'solo_muestra' });
    expect(senaDe(d({ pkgs: [], altaDia: HOY }), HOY, R)).toEqual({ tipo: 'sin_clases' });
    expect(senaDe(d({ pkgs: [p({ expiresOn: '2026-12-09' })], altaDia: HOY }), HOY, R)).toEqual({ tipo: 'vence', dias: 2 });
    expect(senaDe(d({ pkgs: [p({ startsOn: '2026-10-01', expiresOn: '2027-01-01' })], ultimaClase: '2026-11-01', altaDia: HOY }), HOY, R)).toEqual({ tipo: 'sin_venir', dias: 36 });
    expect(senaDe(d({ pkgs: [p({ pauses: [{ from: '2026-12-01', to: '2026-12-10' }] })], altaDia: HOY }), HOY, R)).toEqual({ tipo: 'en_pausa' });
    expect(senaDe(d({ altaDia: HOY }), HOY, R)).toEqual({ tipo: 'nueva' });
    expect(senaDe(d({}), HOY, R)).toBeNull();
  });

  // Los casos de la seña de la 1c, en la forma nueva (ninguno se pierde).
  it('sin paquete o sin clases: «Sin clases», aunque sea nueva', () => {
    expect(senaDe(d({ pkgs: [], altaDia: HOY }), HOY, R)).toEqual({ tipo: 'sin_clases' });
    expect(senaDe(d({ pkgs: [p({ balance: 0 })] }), HOY, R)).toEqual({ tipo: 'sin_clases' });
    expect(senaDe(d({ pkgs: [p({ expiresOn: '2026-12-06' })] }), HOY, R)).toEqual({ tipo: 'sin_clases' });
  });

  it('vence hoy, en 5 días; con otro detrás cuenta el último; el Ilimitado también vence', () => {
    expect(senaDe(d({ pkgs: [p({ expiresOn: HOY })] }), HOY, R)).toEqual({ tipo: 'vence', dias: 0 });
    expect(senaDe(d({ pkgs: [p({ expiresOn: '2026-12-12' })] }), HOY, R)).toEqual({ tipo: 'vence', dias: 5 });
    expect(senaDe(d({ pkgs: [p({ expiresOn: '2026-12-13' })] }), HOY, R)).toBeNull();
    expect(senaDe(d({ pkgs: [p({ expiresOn: '2026-12-09' }), p({ id: 'b', startsOn: '2026-12-10', expiresOn: '2027-01-09', followsId: 'a' })] }), HOY, R)).toBeNull();
    expect(senaDe(d({ pkgs: [p({ classes: null, balance: 0, expiresOn: '2026-12-08' })] }), HOY, R)).toEqual({ tipo: 'vence', dias: 1 });
  });

  it('en pausa; nueva (30 días); la más urgente gana', () => {
    expect(senaDe(d({ pkgs: [p({ pauses: [{ from: '2026-12-01', to: '2026-12-15' }], expiresOn: '2027-01-10' })] }), HOY, R)).toEqual({ tipo: 'en_pausa' });
    expect(senaDe(d({ pkgs: [p({ expiresOn: '2027-01-10' })], altaDia: '2026-11-07' }), HOY, R)).toEqual({ tipo: 'nueva' });
    expect(senaDe(d({ pkgs: [p({ expiresOn: '2027-01-10' })], altaDia: '2026-11-06' }), HOY, R)).toBeNull();
    expect(senaDe(d({ pkgs: [p({ expiresOn: '2026-12-08', pauses: [{ from: '2026-12-01', to: '2026-12-15' }] })], altaDia: HOY }), HOY, R)).toEqual({ tipo: 'vence', dias: 1 });
  });
});

describe('dentro de un filtro, la seña de ese filtro (decidido el 2026-12-11, tras la comparación de Fable)', () => {
  // Vence en 1 día, lleva 36 sin venir, en pausa no; nueva (alta hoy): en «Todas» gana «Vence».
  const varias = d({ pkgs: [p({ startsOn: '2026-10-01', expiresOn: '2026-12-08' })], ultimaClase: '2026-11-01', altaDia: HOY });
  it('en «Todas» (o sin filtro), la que más urge, como siempre', () => {
    expect(filtrosDe(varias, HOY, R)).toEqual(['vencen_pronto', 'sin_venir', 'nuevas']);
    expect(senaDe(varias, HOY, R)).toEqual({ tipo: 'vence', dias: 1 });
    expect(senaDe(varias, HOY, R, 'todas')).toEqual({ tipo: 'vence', dias: 1 });
  });
  it('en cada filtro en el que está, la de ese filtro', () => {
    expect(senaDe(varias, HOY, R, 'vencen_pronto')).toEqual({ tipo: 'vence', dias: 1 });
    expect(senaDe(varias, HOY, R, 'sin_venir')).toEqual({ tipo: 'sin_venir', dias: 36 });
    expect(senaDe(varias, HOY, R, 'nuevas')).toEqual({ tipo: 'nueva' });
    const muestra = d({ pkgs: [p({ classes: 1, balance: 0 })], muestraTomada: '2026-12-01', otroPaquete: false, altaDia: HOY });
    expect(senaDe(muestra, HOY, R, 'sin_clases')).toEqual({ tipo: 'sin_clases' });
    expect(senaDe(muestra, HOY, R, 'solo_muestra')).toEqual({ tipo: 'solo_muestra' });
    expect(senaDe(muestra, HOY, R, 'nuevas')).toEqual({ tipo: 'nueva' });
    const pausa = d({ pkgs: [p({ expiresOn: '2026-12-08', pauses: [{ from: '2026-12-01', to: '2026-12-15' }] })] });
    expect(senaDe(pausa, HOY, R)).toEqual({ tipo: 'vence', dias: 1 });
    expect(senaDe(pausa, HOY, R, 'en_pausa')).toEqual({ tipo: 'en_pausa' });
  });
  it('«No han vuelto» no tiene seña propia: la que tendría en «Todas»', () => {
    const ella = d({ pkgs: [p({ balance: 0 })], altaDia: HOY, seLeAcabo: { paquete: '12 clases', fin: '2026-10-01' } });
    expect(filtrosDe(ella, HOY, R)).toEqual(['sin_clases', 'no_han_vuelto', 'nuevas']);
    expect(senaDe(ella, HOY, R, 'no_han_vuelto')).toEqual({ tipo: 'sin_clases' });
    expect(senaDe(ella, HOY, R, 'no_han_vuelto')).toEqual(senaDe(ella, HOY, R));
  });
  it('un filtro en el que no está no le pone esa seña: queda la que más urge', () => {
    expect(senaDe(varias, HOY, R, 'en_pausa')).toEqual({ tipo: 'vence', dias: 1 });
    expect(senaDe(d({}), HOY, R, 'sin_clases')).toBeNull();
  });
});

describe('la cuenta por filtro', () => {
  it('«Todas» no es la suma: una alumna puede estar en varios', () => {
    expect(contarFiltros([['vencen_pronto', 'nuevas'], [], ['sin_clases']])).toEqual({
      todas: 3,
      sin_clases: 1,
      vencen_pronto: 1,
      sin_venir: 0,
      no_han_vuelto: 0,
      solo_muestra: 0,
      en_pausa: 0,
      nuevas: 1,
    });
  });
});

describe('entrar ya filtrada', () => {
  it('una clave que no existe abre «Todas»', () => {
    expect(filtroDe('sin_venir')).toBe('sin_venir');
    expect(filtroDe('cualquiera')).toBe('todas');
    expect(filtroDe(undefined)).toBe('todas');
  });
});
