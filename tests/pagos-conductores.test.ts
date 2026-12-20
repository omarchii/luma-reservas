import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { TOPE_PASARELA_MS, conTope, conductorDe, conductorParaCobrar, pagosFromEnv } from '@/lib/pagos/conductores';
import { pagosFromEnv as desdeEntorno } from '@/lib/pagos/entorno';
import { FirmaInvalidaError, PasarelaLentaError } from '@/lib/pagos/tipos';

const LLAVE = 'k'.repeat(32);
const LOCAL = { NODE_ENV: 'development' };
const PROD = { NODE_ENV: 'production' };
/** Armar un conductor no toca la base: basta un objeto vacío. */
const db = {} as Db;

describe('pagosFromEnv: con qué pasarela se cobra (spec §6, I10)', () => {
  it('es la misma función desde conductores.ts y desde entorno.ts', () => {
    expect(pagosFromEnv).toBe(desdeEntorno);
  });

  it('sin PAYMENTS_PROVIDER (o vacía) no hay cobro en línea, en producción ni en local', () => {
    expect(pagosFromEnv(PROD)).toEqual({ paraCobrar: null, llaveSimulado: null });
    expect(pagosFromEnv({ ...LOCAL, PAYMENTS_PROVIDER: '' })).toEqual({ paraCobrar: null, llaveSimulado: null });
  });

  it('el simulado en local, con su llave de 32 letras o más', () => {
    expect(pagosFromEnv({ ...LOCAL, PAYMENTS_PROVIDER: 'simulado', PAGOS_SIMULADO_LLAVE: LLAVE })).toEqual({ paraCobrar: 'simulado', llaveSimulado: LLAVE });
    expect(() => pagosFromEnv({ ...LOCAL, PAYMENTS_PROVIDER: 'simulado' })).toThrow('PAYMENTS_PROVIDER=simulado necesita PAGOS_SIMULADO_LLAVE');
    expect(() => pagosFromEnv({ ...LOCAL, PAYMENTS_PROVIDER: 'simulado', PAGOS_SIMULADO_LLAVE: 'corta' })).toThrow('PAGOS_SIMULADO_LLAVE debe tener 32 letras o más');
  });

  it('el simulado en producción no arranca, salvo con PAGOS_SIMULADO_PERMITIR=1', () => {
    expect(() => pagosFromEnv({ ...PROD, PAYMENTS_PROVIDER: 'simulado', PAGOS_SIMULADO_LLAVE: LLAVE })).toThrow('PAYMENTS_PROVIDER=simulado no se permite en producción');
    expect(() => pagosFromEnv({ ...PROD, PAYMENTS_PROVIDER: 'simulado', PAGOS_SIMULADO_LLAVE: LLAVE, PAGOS_SIMULADO_PERMITIR: 'si' })).toThrow('no se permite en producción');
    expect(() => pagosFromEnv({ ...PROD, PAYMENTS_PROVIDER: 'simulado' })).toThrow('no se permite en producción');
    expect(pagosFromEnv({ ...PROD, PAYMENTS_PROVIDER: 'simulado', PAGOS_SIMULADO_LLAVE: LLAVE, PAGOS_SIMULADO_PERMITIR: '1' })).toEqual({ paraCobrar: 'simulado', llaveSimulado: LLAVE });
  });

  it('la llave sola sirve para los pagos que ya eran del simulado, fuera de producción', () => {
    expect(pagosFromEnv({ ...LOCAL, PAGOS_SIMULADO_LLAVE: LLAVE })).toEqual({ paraCobrar: null, llaveSimulado: LLAVE });
    expect(pagosFromEnv({ ...PROD, PAGOS_SIMULADO_LLAVE: LLAVE })).toEqual({ paraCobrar: null, llaveSimulado: null });
  });

  it('conekta y stripe aún no tienen conductor: no arrancan', () => {
    expect(() => pagosFromEnv({ ...PROD, PAYMENTS_PROVIDER: 'conekta' })).toThrow('PAYMENTS_PROVIDER=conekta todavía no tiene conductor');
    expect(() => pagosFromEnv({ ...LOCAL, PAYMENTS_PROVIDER: 'stripe' })).toThrow('PAYMENTS_PROVIDER=stripe todavía no tiene conductor');
  });

  it('un valor mal escrito no arranca, en producción ni en local', () => {
    expect(() => pagosFromEnv({ ...LOCAL, PAYMENTS_PROVIDER: 'Simulado' })).toThrow('PAYMENTS_PROVIDER no válido: "Simulado"');
    expect(() => pagosFromEnv({ ...PROD, PAYMENTS_PROVIDER: 'simulado ' })).toThrow('PAYMENTS_PROVIDER no válido: "simulado "');
  });

  it('la llave cuenta sin los espacios de los lados: una de puros espacios es como no tenerla', () => {
    const espacios = ' '.repeat(32);
    expect(() => pagosFromEnv({ ...LOCAL, PAYMENTS_PROVIDER: 'simulado', PAGOS_SIMULADO_LLAVE: espacios })).toThrow('PAYMENTS_PROVIDER=simulado necesita PAGOS_SIMULADO_LLAVE');
    expect(pagosFromEnv({ ...LOCAL, PAGOS_SIMULADO_LLAVE: espacios })).toEqual({ paraCobrar: null, llaveSimulado: null });
    expect(() => pagosFromEnv({ ...LOCAL, PAGOS_SIMULADO_LLAVE: ` ${'k'.repeat(31)} ` })).toThrow('PAGOS_SIMULADO_LLAVE debe tener 32 letras o más');
    expect(pagosFromEnv({ ...LOCAL, PAYMENTS_PROVIDER: 'simulado', PAGOS_SIMULADO_LLAVE: ` ${LLAVE}\n` })).toEqual({ paraCobrar: 'simulado', llaveSimulado: LLAVE });
  });
});

describe('conductorDe y conductorParaCobrar', () => {
  it('conekta y stripe no tienen conductor', () => {
    expect(conductorDe(db, 'conekta', LOCAL)).toBeNull();
    expect(conductorDe(db, 'stripe', PROD)).toBeNull();
  });

  it('un proveedor que no está en la lista (el que llega en la dirección de un aviso) no tiene conductor', () => {
    expect(conductorDe(db, 'paypal' as never, LOCAL)).toBeNull();
    expect(conductorDe(db, 'toString' as never, LOCAL)).toBeNull();
    expect(conductorDe(db, '__proto__' as never, LOCAL)).toBeNull();
  });

  it('sin PAYMENTS_PROVIDER no hay con qué cobrar', () => {
    expect(conductorParaCobrar(db, { ...LOCAL, PAGOS_SIMULADO_LLAVE: LLAVE })).toBeNull();
    expect(conductorParaCobrar(db, PROD)).toBeNull();
  });
});

describe('conTope: 10 s por llamada a la pasarela (spec §7, I11)', () => {
  afterEach(() => vi.useRealTimers());

  it('deja pasar la respuesta a tiempo y el error de la pasarela tal cual', async () => {
    await expect(conTope(Promise.resolve(7), 50)).resolves.toBe(7);
    await expect(conTope(Promise.reject(new Error('la pasarela respondió 503')), 50)).rejects.toThrow('503');
  });

  it('si la pasarela no responde en 10 s, lanza PasarelaLentaError', async () => {
    vi.useFakeTimers();
    expect(TOPE_PASARELA_MS).toBe(10_000);
    let fallo: unknown = null;
    const espera = conTope(new Promise<never>(() => {})).catch((e: unknown) => {
      fallo = e;
    });
    await vi.advanceTimersByTimeAsync(9_999);
    expect(fallo).toBeNull();
    await vi.advanceTimersByTimeAsync(1);
    await espera;
    expect(fallo).toBeInstanceOf(PasarelaLentaError);
    expect((fallo as PasarelaLentaError).ms).toBe(10_000);
  });

  it('los dos errores de la capa llevan su nombre', () => {
    const firma = new FirmaInvalidaError();
    expect(firma.name).toBe('FirmaInvalidaError');
    expect(firma.message).toBe('La firma del aviso no es válida');
    const lenta = new PasarelaLentaError(20);
    expect(lenta.name).toBe('PasarelaLentaError');
    expect(lenta.message).toBe('La pasarela no respondió en 20 ms');
  });
});
