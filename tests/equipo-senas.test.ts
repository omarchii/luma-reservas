import { describe, expect, it } from 'vitest';
import type { PackageView } from '@/lib/booking/decide';
import { filtrosDe, senaDe } from '@/lib/equipo/senas';

const HOY = '2026-12-07';
const p = (o: Partial<PackageView>): PackageView => ({ id: 'a', classes: 12, startsOn: '2026-11-20', expiresOn: '2026-12-20', balance: 5, pauses: [], followsId: null, validityDays: 30, ...o });

describe('la seña de una alumna', () => {
  it('sin paquete o sin clases: «Sin clases», aunque sea nueva', () => {
    expect(senaDe([], HOY, HOY)).toEqual({ tipo: 'sin_clases' });
    expect(senaDe([p({ balance: 0 })], HOY, '2026-01-01')).toEqual({ tipo: 'sin_clases' });
    expect(senaDe([p({ expiresOn: '2026-12-06' })], HOY, '2026-01-01')).toEqual({ tipo: 'sin_clases' });
  });
  it('vence hoy, en 5 días; con otro detrás cuenta el último', () => {
    expect(senaDe([p({ expiresOn: HOY })], HOY, '2026-01-01')).toEqual({ tipo: 'vence', dias: 0 });
    expect(senaDe([p({ expiresOn: '2026-12-12' })], HOY, '2026-01-01')).toEqual({ tipo: 'vence', dias: 5 });
    expect(senaDe([p({ expiresOn: '2026-12-13' })], HOY, '2026-01-01')).toBeNull();
    expect(senaDe([p({ expiresOn: '2026-12-09' }), p({ id: 'b', startsOn: '2026-12-10', expiresOn: '2027-01-09', followsId: 'a' })], HOY, '2026-01-01')).toBeNull();
    expect(senaDe([p({ classes: null, balance: 0, expiresOn: '2026-12-08' })], HOY, '2026-01-01')).toEqual({ tipo: 'vence', dias: 1 });
  });
  it('en pausa; nueva (30 días); la más urgente gana', () => {
    expect(senaDe([p({ pauses: [{ from: '2026-12-01', to: '2026-12-15' }], expiresOn: '2027-01-10' })], HOY, '2026-01-01')).toEqual({ tipo: 'en_pausa' });
    expect(senaDe([p({ expiresOn: '2027-01-10' })], HOY, '2026-11-07')).toEqual({ tipo: 'nueva' });
    expect(senaDe([p({ expiresOn: '2027-01-10' })], HOY, '2026-11-06')).toBeNull();
    expect(senaDe([p({ expiresOn: '2026-12-08', pauses: [{ from: '2026-12-01', to: '2026-12-15' }] })], HOY, HOY)).toEqual({ tipo: 'vence', dias: 1 });
  });
  it('filtros: una alumna puede estar en varios', () => {
    expect(filtrosDe([p({ expiresOn: '2026-12-08' })], HOY, HOY)).toEqual(['vencen_pronto', 'nuevas']);
  });
});
