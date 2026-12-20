import { describe, expect, it } from 'vitest';
import { CAJA_METHODS, setting } from '@/db/schema';
import { DEFAULT_REGLAS_DINERO, REGLAS_DINERO_KEY, getReglasDinero, reglasDineroDe, reglasDineroSchema } from '@/lib/dinero/reglas';
import { isSettingKey } from '@/lib/settings/schemas';
import { readAllSettings } from '@/lib/settings/service';
import { createTestDb } from './helpers/db';

const ok = (v: unknown) => reglasDineroSchema.safeParse(v).success;

describe('los ajustes del dinero (spec del dinero §13)', () => {
  it('arrancan con los valores de la spec; el nombre del recibo, «LÜMA Pilates» (decisión 3 del plan)', () => {
    expect(DEFAULT_REGLAS_DINERO).toEqual({
      iva: { modo: 'incluido', tasa: 16 },
      recibo: { prefijoPagos: 'L-', prefijoDevoluciones: 'D-', nombre: 'LÜMA Pilates', razonSocial: '', rfc: '' },
      caja: { formas: ['efectivo', 'terminal', 'transferencia'], nombreTerminal: '' },
      enLinea: { activo: false, formas: [], minutosCobro: 30 },
      linkHoras: 48,
      speiApartaMinutos: null,
      regaloDiasParaActivar: null,
    });
    expect(DEFAULT_REGLAS_DINERO.caja.formas).toEqual([...CAJA_METHODS]);
    expect(Object.isFrozen(DEFAULT_REGLAS_DINERO.recibo)).toBe(true);
  });

  it('sin fila se leen las de arranque, en una copia que se puede tocar', async () => {
    const db = await createTestDb();
    const r = await getReglasDinero(db);
    expect(r).toEqual(DEFAULT_REGLAS_DINERO);
    r.recibo.prefijoPagos = 'X-';
    expect(DEFAULT_REGLAS_DINERO.recibo.prefijoPagos).toBe('L-');
  });

  it('lo guardado se lee; lo que falta toma su arranque', async () => {
    const db = await createTestDb();
    await db.insert(setting).values({ key: REGLAS_DINERO_KEY, value: { iva: { modo: 'desglosado' }, recibo: { razonSocial: 'Lüma Pilates S. de R.L.', rfc: 'lpi201231ab1' }, linkHoras: 24 } });
    const r = await getReglasDinero(db);
    expect(r.iva).toEqual({ modo: 'desglosado', tasa: 16 });
    expect(r.recibo).toEqual({ prefijoPagos: 'L-', prefijoDevoluciones: 'D-', nombre: 'LÜMA Pilates', razonSocial: 'Lüma Pilates S. de R.L.', rfc: 'LPI201231AB1' });
    expect(r.linkHoras).toBe(24);
    expect(r.caja).toEqual(DEFAULT_REGLAS_DINERO.caja);
  });

  it('un campo que no pasa su esquema toma su valor de arranque; los demás se quedan como estaban', () => {
    const r = reglasDineroDe({ iva: { modo: 'raro', tasa: 16 }, recibo: { razonSocial: 'X S.A.' }, linkHoras: 0, speiApartaMinutos: 15 });
    expect(r.iva).toEqual(DEFAULT_REGLAS_DINERO.iva);
    expect(r.recibo.razonSocial).toBe('X S.A.');
    expect(r.linkHoras).toBe(48);
    expect(r.speiApartaMinutos).toBe(15);
  });

  it('lo guardado que ni siquiera es un objeto: todas las de arranque', () => {
    expect(reglasDineroDe('roto')).toEqual(DEFAULT_REGLAS_DINERO);
    expect(reglasDineroDe([1, 2])).toEqual(DEFAULT_REGLAS_DINERO);
    expect(reglasDineroDe(null)).toEqual(DEFAULT_REGLAS_DINERO);
  });

  it('dentro de un grupo, solo el campo que no pasa toma su arranque: un RFC roto no borra el nombre ni la razón social', () => {
    const r = reglasDineroDe({ recibo: { nombre: 'Lüma Studio', razonSocial: 'Lüma Pilates S. de R.L.', rfc: 'ABC' } });
    expect(r.recibo).toEqual({ prefijoPagos: 'L-', prefijoDevoluciones: 'D-', nombre: 'Lüma Studio', razonSocial: 'Lüma Pilates S. de R.L.', rfc: '' });
  });

  it('los límites de cada ajuste', () => {
    expect(ok({ iva: { tasa: 0 } })).toBe(true);
    expect(ok({ iva: { tasa: 100 } })).toBe(true);
    expect(ok({ iva: { tasa: 101 } })).toBe(false);
    expect(ok({ iva: { tasa: 15.5 } })).toBe(false);
    expect(ok({ recibo: { prefijoPagos: '' } })).toBe(false);
    expect(ok({ recibo: { prefijoPagos: 'LUMA-P' } })).toBe(true);
    expect(ok({ recibo: { prefijoPagos: 'LUMA-PI' } })).toBe(false);
    expect(ok({ recibo: { prefijoPagos: 'L 1' } })).toBe(false);
    expect(ok({ recibo: { prefijoPagos: '-' } })).toBe(false);
    expect(ok({ recibo: { prefijoDevoluciones: '---' } })).toBe(false);
    expect(ok({ recibo: { nombre: '' } })).toBe(false);
    expect(ok({ recibo: { rfc: 'ABC' } })).toBe(false);
    expect(ok({ recibo: { rfc: 'GODE561231GR8' } })).toBe(true);
    expect(ok({ caja: { formas: [] } })).toBe(false);
    expect(ok({ caja: { formas: ['efectivo', 'efectivo'] } })).toBe(false);
    expect(ok({ caja: { formas: ['tarjeta'] } })).toBe(false);
    expect(ok({ enLinea: { formas: ['tarjeta', 'tarjeta'] } })).toBe(false);
    expect(ok({ enLinea: { minutosCobro: 14 } })).toBe(false);
    expect(ok({ enLinea: { minutosCobro: 15 } })).toBe(true);
    expect(ok({ enLinea: { minutosCobro: 60 } })).toBe(true);
    expect(ok({ enLinea: { minutosCobro: 61 } })).toBe(false);
    expect(ok({ linkHoras: 721 })).toBe(false);
    expect(ok({ speiApartaMinutos: 0 })).toBe(false);
    expect(ok({ regaloDiasParaActivar: 3651 })).toBe(false);
    expect(ok({ regaloDiasParaActivar: null })).toBe(true);
  });

  it('las formas de caja quedan en el orden de siempre; prefijos y RFC, en mayúsculas', () => {
    const r = reglasDineroSchema.parse({ caja: { formas: ['transferencia', 'efectivo'] }, recibo: { prefijoPagos: 'lu-' } });
    expect(r.caja.formas).toEqual(['efectivo', 'transferencia']);
    expect(r.recibo.prefijoPagos).toBe('LU-');
  });

  it('no es de «Datos del estudio» ni se publica', async () => {
    const db = await createTestDb();
    await db.insert(setting).values({ key: REGLAS_DINERO_KEY, value: {} });
    expect(isSettingKey(REGLAS_DINERO_KEY)).toBe(false);
    expect(Object.keys(await readAllSettings(db))).not.toContain(REGLAS_DINERO_KEY);
  });

  it('«Cobrar en línea» arranca apagado; un valor roto toma el arranque y no borra lo demás (spec 3b §10)', () => {
    expect(DEFAULT_REGLAS_DINERO.enLinea.activo).toBe(false);
    expect(ok({ enLinea: { activo: true } })).toBe(true);
    expect(ok({ enLinea: { activo: 'si' } })).toBe(false);
    const r = reglasDineroDe({ enLinea: { activo: 'si', formas: ['tarjeta'], minutosCobro: 45 } });
    expect(r.enLinea).toEqual({ activo: false, formas: ['tarjeta'], minutosCobro: 45 });
    expect(reglasDineroDe({ enLinea: { formas: ['tarjeta'], minutosCobro: 45 } }).enLinea).toEqual({ activo: false, formas: ['tarjeta'], minutosCobro: 45 });
  });
});
