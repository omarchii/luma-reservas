import { generateKeyPairSync } from 'node:crypto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { TOPE_PASARELA_MS, conTope, conductorDe, conductorParaCobrar, origenesParaCobrar, pagosFromEnv } from '@/lib/pagos/conductores';
import { ORIGENES_CONEKTA } from '@/lib/pagos/conekta-traduce';
import { pagosFromEnv as desdeEntorno } from '@/lib/pagos/entorno';
import { FirmaInvalidaError, PasarelaLentaError } from '@/lib/pagos/tipos';
import { entornoConekta, llavesAvisoDePrueba } from './helpers/conekta-falso';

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
    expect(pagosFromEnv(PROD)).toEqual({ paraCobrar: null, llaveSimulado: null, conekta: null });
    expect(pagosFromEnv({ ...LOCAL, PAYMENTS_PROVIDER: '' })).toEqual({ paraCobrar: null, llaveSimulado: null, conekta: null });
  });

  it('el simulado en local, con su llave de 32 letras o más', () => {
    expect(pagosFromEnv({ ...LOCAL, PAYMENTS_PROVIDER: 'simulado', PAGOS_SIMULADO_LLAVE: LLAVE })).toEqual({ paraCobrar: 'simulado', llaveSimulado: LLAVE, conekta: null });
    expect(() => pagosFromEnv({ ...LOCAL, PAYMENTS_PROVIDER: 'simulado' })).toThrow('PAYMENTS_PROVIDER=simulado necesita PAGOS_SIMULADO_LLAVE');
    expect(() => pagosFromEnv({ ...LOCAL, PAYMENTS_PROVIDER: 'simulado', PAGOS_SIMULADO_LLAVE: 'corta' })).toThrow('PAGOS_SIMULADO_LLAVE debe tener 32 letras o más');
  });

  it('el simulado en producción no arranca, salvo con PAGOS_SIMULADO_PERMITIR=1', () => {
    expect(() => pagosFromEnv({ ...PROD, PAYMENTS_PROVIDER: 'simulado', PAGOS_SIMULADO_LLAVE: LLAVE })).toThrow('PAYMENTS_PROVIDER=simulado no se permite en producción');
    expect(() => pagosFromEnv({ ...PROD, PAYMENTS_PROVIDER: 'simulado', PAGOS_SIMULADO_LLAVE: LLAVE, PAGOS_SIMULADO_PERMITIR: 'si' })).toThrow('no se permite en producción');
    expect(() => pagosFromEnv({ ...PROD, PAYMENTS_PROVIDER: 'simulado' })).toThrow('no se permite en producción');
    expect(pagosFromEnv({ ...PROD, PAYMENTS_PROVIDER: 'simulado', PAGOS_SIMULADO_LLAVE: LLAVE, PAGOS_SIMULADO_PERMITIR: '1' })).toEqual({ paraCobrar: 'simulado', llaveSimulado: LLAVE, conekta: null });
  });

  it('la llave sola sirve para los pagos que ya eran del simulado, fuera de producción', () => {
    expect(pagosFromEnv({ ...LOCAL, PAGOS_SIMULADO_LLAVE: LLAVE })).toEqual({ paraCobrar: null, llaveSimulado: LLAVE, conekta: null });
    expect(pagosFromEnv({ ...PROD, PAGOS_SIMULADO_LLAVE: LLAVE })).toEqual({ paraCobrar: null, llaveSimulado: null, conekta: null });
  });

  it('un valor mal escrito no arranca, en producción ni en local', () => {
    expect(() => pagosFromEnv({ ...LOCAL, PAYMENTS_PROVIDER: 'Simulado' })).toThrow('PAYMENTS_PROVIDER no válido: "Simulado"');
    expect(() => pagosFromEnv({ ...PROD, PAYMENTS_PROVIDER: 'simulado ' })).toThrow('PAYMENTS_PROVIDER no válido: "simulado "');
  });

  it('la llave cuenta sin los espacios de los lados: una de puros espacios es como no tenerla', () => {
    const espacios = ' '.repeat(32);
    expect(() => pagosFromEnv({ ...LOCAL, PAYMENTS_PROVIDER: 'simulado', PAGOS_SIMULADO_LLAVE: espacios })).toThrow('PAYMENTS_PROVIDER=simulado necesita PAGOS_SIMULADO_LLAVE');
    expect(pagosFromEnv({ ...LOCAL, PAGOS_SIMULADO_LLAVE: espacios })).toEqual({ paraCobrar: null, llaveSimulado: null, conekta: null });
    expect(() => pagosFromEnv({ ...LOCAL, PAGOS_SIMULADO_LLAVE: ` ${'k'.repeat(31)} ` })).toThrow('PAGOS_SIMULADO_LLAVE debe tener 32 letras o más');
    expect(pagosFromEnv({ ...LOCAL, PAYMENTS_PROVIDER: 'simulado', PAGOS_SIMULADO_LLAVE: ` ${LLAVE}\n` })).toEqual({ paraCobrar: 'simulado', llaveSimulado: LLAVE, conekta: null });
  });
});

describe('Conekta en las variables (Q3)', () => {
  const llaves = llavesAvisoDePrueba();
  const env = entornoConekta(llaves.publica);
  const conekta = { llavePrivada: 'key_privada_de_mentira', llavePublica: 'key_publica_de_mentira', llaveAviso: llaves.publica.trim(), modo: 'prueba', pantalla: 'embebido' };

  it('PAYMENTS_PROVIDER=conekta con sus cuatro variables cobra con Conekta; el PEM vuelve a tener sus líneas', () => {
    expect(pagosFromEnv({ ...LOCAL, PAYMENTS_PROVIDER: 'conekta', ...env })).toEqual({ paraCobrar: 'conekta', llaveSimulado: null, conekta });
    expect(pagosFromEnv({ ...LOCAL, PAYMENTS_PROVIDER: 'conekta', ...env, CONEKTA_PANTALLA: 'redirigido' }).conekta).toEqual({ ...conekta, pantalla: 'redirigido' });
  });

  it('con llaves de prueba en producción sí arranca: lo que no se enciende es «Cobrar en línea» (G3, spec 3b §11.9)', () => {
    expect(pagosFromEnv({ ...PROD, PAYMENTS_PROVIDER: 'conekta', ...env })).toMatchObject({ paraCobrar: 'conekta', conekta: { modo: 'prueba' } });
  });

  it('las cuatro sin PAYMENTS_PROVIDER: no cobra, pero consulta lo que ya era de Conekta (I10)', () => {
    expect(pagosFromEnv({ ...PROD, ...env })).toEqual({ paraCobrar: null, llaveSimulado: null, conekta });
  });

  it('sin sus variables, a medias, o con el modo, la pantalla o la llave mal puestos, no arranca', () => {
    expect(() => pagosFromEnv({ ...PROD, PAYMENTS_PROVIDER: 'conekta' })).toThrow('PAYMENTS_PROVIDER=conekta necesita CONEKTA_LLAVE_PRIVADA, CONEKTA_LLAVE_PUBLICA, CONEKTA_LLAVE_AVISO y CONEKTA_MODO');
    expect(() => pagosFromEnv({ ...PROD, ...env, CONEKTA_LLAVE_AVISO: '  ' })).toThrow('Faltan variables de Conekta: CONEKTA_LLAVE_AVISO');
    expect(() => pagosFromEnv({ ...LOCAL, CONEKTA_LLAVE_PRIVADA: 'key_privada_de_mentira' })).toThrow('Faltan variables de Conekta: CONEKTA_LLAVE_PUBLICA, CONEKTA_LLAVE_AVISO, CONEKTA_MODO');
    expect(() => pagosFromEnv({ ...LOCAL, ...env, CONEKTA_MODO: 'Prueba' })).toThrow('CONEKTA_MODO no válido: "Prueba"');
    expect(() => pagosFromEnv({ ...LOCAL, ...env, CONEKTA_PANTALLA: 'iframe' })).toThrow('CONEKTA_PANTALLA no válida: "iframe"');
    expect(() => pagosFromEnv({ ...LOCAL, ...env, CONEKTA_LLAVE_AVISO: 'no es pem' })).toThrow('CONEKTA_LLAVE_AVISO no es una llave pública RSA en PEM');
    // A medias tampoco deja arrancar con el simulado: van las cuatro o ninguna.
    expect(() => pagosFromEnv({ ...LOCAL, PAYMENTS_PROVIDER: 'simulado', PAGOS_SIMULADO_LLAVE: LLAVE, CONEKTA_MODO: 'prueba' })).toThrow('Faltan variables de Conekta');
  });

  it('(extra) una llave privada RSA o una pública que no es RSA en CONEKTA_LLAVE_AVISO no arranca', () => {
    expect(() => pagosFromEnv({ ...LOCAL, ...env, CONEKTA_LLAVE_AVISO: llaves.privada.trim().replace(/\n/g, '\\n') })).toThrow('CONEKTA_LLAVE_AVISO no es una llave pública RSA en PEM');
    const ec = generateKeyPairSync('ec', { namedCurve: 'prime256v1', publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' } }).publicKey;
    expect(() => pagosFromEnv({ ...LOCAL, ...env, CONEKTA_LLAVE_AVISO: ec })).toThrow('CONEKTA_LLAVE_AVISO no es una llave pública RSA en PEM');
  });

  it('stripe sigue sin conductor; un valor mal escrito nombra las dos que sí hay', () => {
    expect(() => pagosFromEnv({ ...LOCAL, PAYMENTS_PROVIDER: 'stripe' })).toThrow('PAYMENTS_PROVIDER=stripe todavía no tiene conductor');
    expect(() => pagosFromEnv({ ...LOCAL, PAYMENTS_PROVIDER: 'Conekta' })).toThrow('PAYMENTS_PROVIDER no válido: "Conekta". Usa "simulado" o "conekta", o quítala');
  });
});

describe('conductorDe y conductorParaCobrar', () => {
  it('conekta: sin sus variables no hay conductor; con ellas sí, para consultar y para cobrar; stripe no', () => {
    const env = entornoConekta(llavesAvisoDePrueba().publica);
    expect(conductorDe(db, 'conekta', LOCAL)).toBeNull();
    expect(conductorDe(db, 'conekta', { ...LOCAL, ...env })?.proveedor).toBe('conekta');
    expect(conductorParaCobrar(db, { ...LOCAL, ...env })).toBeNull();
    expect(conductorParaCobrar(db, { ...LOCAL, PAYMENTS_PROVIDER: 'conekta', ...env })?.capacidades()).toMatchObject({ modo: 'prueba', embebido: true });
    expect(conductorDe(db, 'stripe', LOCAL)).toBeNull();
  });

  it('origenesParaCobrar (de N4) da los de Conekta sin tocar la base; redirigido, ninguno', () => {
    const env = entornoConekta(llavesAvisoDePrueba().publica);
    expect(origenesParaCobrar({ ...LOCAL, PAYMENTS_PROVIDER: 'conekta', ...env })).toEqual(ORIGENES_CONEKTA);
    expect(origenesParaCobrar({ ...LOCAL, PAYMENTS_PROVIDER: 'conekta', ...env, CONEKTA_PANTALLA: 'redirigido' })).toEqual({ script: [], frame: [], connect: [], img: [], form: [] });
    expect(origenesParaCobrar({ ...LOCAL, ...env })).toBeNull(); // sin PAYMENTS_PROVIDER no se cobra en línea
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
