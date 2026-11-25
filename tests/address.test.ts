import { describe, expect, it } from 'vitest';
import { SEED_SETTINGS } from '@/lib/content/seed-data';
import { fullAddress, shortAddress, splitAddress } from '@/lib/settings/address';
import { SETTING_SCHEMAS } from '@/lib/settings/schemas';

const d = SEED_SETTINGS.direccion;

describe('dirección del estudio', () => {
  it('se escribe una vez y sale corta o completa', () => {
    expect(shortAddress(d)).toBe('Av. Las Torres MZA.30 Lote 01, Local 1 Altos, SM.523, Cancún');
    expect(fullAddress(d)).toBe('Av. Las Torres MZA.30 Lote 01, Local 1 Altos, SM.523, CP 77535, Cancún, Quintana Roo');
  });

  it('con algo vacío no deja comas sueltas', () => {
    expect(shortAddress({ ...d, ciudad: '' })).toBe('Av. Las Torres MZA.30 Lote 01, Local 1 Altos, SM.523');
    expect(fullAddress({ direccion: '', cp: '', ciudad: '', estado: '' })).toBe('');
    expect(fullAddress({ direccion: 'Plaza Vivo' } as typeof d)).toBe('Plaza Vivo');
  });

  it('la de antes, en un solo renglón, se separa sola', () => {
    const mapa = 'https://maps.app.goo.gl/x';
    expect(splitAddress({ direccion: 'Av. Las Torres MZA.30, SM.523, CP 77535', enlaceMapa: mapa })).toEqual({ direccion: 'Av. Las Torres MZA.30, SM.523', cp: '77535', ciudad: 'Cancún', estado: 'Quintana Roo', enlaceMapa: mapa });
    expect(splitAddress({ direccion: 'Plaza Vivo, C.P. 77500', enlaceMapa: mapa })).toMatchObject({ direccion: 'Plaza Vivo', cp: '77500' });
    // Sin código postal, se queda como estaba y el espacio sale vacío para llenarlo.
    expect(splitAddress({ direccion: 'Plaza Vivo, Cancún', enlaceMapa: mapa })).toMatchObject({ direccion: 'Plaza Vivo', cp: '', ciudad: 'Cancún' });
    // Una ya separada no se toca.
    expect(splitAddress(d)).toEqual(d);
  });

  it('pide los cuatro datos, con el código postal de 5 números', () => {
    const errors = (v: unknown) => SETTING_SCHEMAS.direccion.safeParse(v).error?.issues.map((i) => i.message) ?? [];
    expect(errors(d)).toEqual([]);
    expect(errors({ ...d, cp: '7753' })).toEqual(['El código postal lleva 5 números.']);
    expect(errors({ ...d, cp: '' })).toEqual(['El código postal lleva 5 números.']);
    expect(errors({ ...d, ciudad: ' ' })).toEqual(['Escribe la ciudad.']);
    expect(errors({ ...d, estado: '' })).toEqual(['Escribe el estado.']);
    expect(SETTING_SCHEMAS.direccion.parse({ ...d, cp: ' 77535 ' }).cp).toBe('77535');
  });

  it('lo guardado antes se lee ya separado', () => {
    expect(SETTING_SCHEMAS.direccion.parse({ direccion: 'Av. Las Torres, SM.523, CP 77535', enlaceMapa: d.enlaceMapa })).toMatchObject({ direccion: 'Av. Las Torres, SM.523', cp: '77535', ciudad: 'Cancún', estado: 'Quintana Roo' });
  });
});
