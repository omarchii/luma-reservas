import { afterEach, describe, expect, it, vi } from 'vitest';
import { gatewayEvent } from '@/db/schema';
import { recibirAviso, sinDatosDeTarjeta } from '@/lib/pagos/aviso';
import { conductorConekta, verificarFirmaConekta, type ConfigConekta } from '@/lib/pagos/conekta';
import { FirmaInvalidaError } from '@/lib/pagos/tipos';
import { entornoConekta, firmarComoConekta, llavesAvisoDePrueba } from './helpers/conekta-falso';
import { createTestDb } from './helpers/db';

const llaves = llavesAvisoDePrueba();
const otras = llavesAvisoDePrueba();
const NOW = new Date('2026-12-20T15:00:00Z');
const PAGO = '6f1c1d0e-8a4b-4c1e-9d2a-1b2c3d4e5f60';
const CFG: ConfigConekta = { llavePrivada: 'key_privada_de_mentira', llavePublica: 'key_publica_de_mentira', llaveAviso: llaves.publica, modo: 'prueba', pantalla: 'embebido' };
const orden = { id: 'ord_1', object: 'order', livemode: false, amount: 210000, currency: 'MXN', payment_status: 'paid', metadata: { pago_id: PAGO }, charges: { object: 'list', has_more: false, data: [{ id: 'chr_1', status: 'paid', paid_at: 1797778800, payment_method: { brand: 'visa', last4: '4242' } }] } };
const evento = (o: Record<string, unknown> = {}) => JSON.stringify({ id: 'evt_1', object: 'event', type: 'order.paid', livemode: false, data: { object: orden, previous_attributes: {} }, ...o });

afterEach(() => vi.unstubAllEnvs());

describe('verificarFirmaConekta (SHA256withRSA, base64, encabezado DIGEST)', () => {
  it('firma buena: true', () => {
    const cuerpo = evento();
    expect(verificarFirmaConekta(cuerpo, firmarComoConekta(cuerpo, llaves.privada), llaves.publica)).toBe(true);
    expect(verificarFirmaConekta(cuerpo, ` ${firmarComoConekta(cuerpo, llaves.privada)}\n`, llaves.publica)).toBe(true);
  });

  it('con otra llave, sin encabezado, vacía, con el cuerpo cambiado o que no es base64: false', () => {
    const cuerpo = evento();
    const firma = firmarComoConekta(cuerpo, llaves.privada);
    expect(verificarFirmaConekta(cuerpo, firmarComoConekta(cuerpo, otras.privada), llaves.publica)).toBe(false);
    expect(verificarFirmaConekta(cuerpo, null, llaves.publica)).toBe(false);
    expect(verificarFirmaConekta(cuerpo, '', llaves.publica)).toBe(false);
    expect(verificarFirmaConekta(cuerpo.replace('210000', '1'), firma, llaves.publica)).toBe(false);
    expect(verificarFirmaConekta(`${cuerpo} `, firma, llaves.publica)).toBe(false); // se firma el cuerpo tal cual llega
    expect(verificarFirmaConekta(cuerpo, 'esto no es base64!', llaves.publica)).toBe(false);
  });

  it('una llave que no es PEM no rompe: false', () => {
    const cuerpo = evento();
    expect(verificarFirmaConekta(cuerpo, firmarComoConekta(cuerpo, llaves.privada), 'no es una llave')).toBe(false);
  });
});

describe('leerAviso', () => {
  it('firmado: el aviso traducido; el encabezado se lee con cualquier mayúscula', () => {
    const cuerpo = evento();
    expect(conductorConekta(CFG).leerAviso(cuerpo, new Headers({ DIGEST: firmarComoConekta(cuerpo, llaves.privada) }))).toMatchObject({ eventoId: 'evt_1', tipo: 'cobro.pagado', referencia: 'ord_1', pagoId: PAGO });
  });

  it('sin firma o con firma mala: FirmaInvalidaError', () => {
    const cuerpo = evento();
    const c = conductorConekta(CFG);
    expect(() => c.leerAviso(cuerpo, new Headers())).toThrow(FirmaInvalidaError);
    expect(() => c.leerAviso(cuerpo, new Headers({ digest: firmarComoConekta(cuerpo, otras.privada) }))).toThrow(FirmaInvalidaError);
  });

  it('(extra) con dos encabezados DIGEST, buenos los dos o uno bueno y uno malo: FirmaInvalidaError (no se elige uno)', () => {
    const cuerpo = evento();
    const buena = firmarComoConekta(cuerpo, llaves.privada);
    const c = conductorConekta(CFG);
    for (const segunda of [buena, firmarComoConekta(cuerpo, otras.privada)]) {
      const h = new Headers();
      h.append('DIGEST', buena);
      h.append('digest', segunda);
      expect(() => c.leerAviso(cuerpo, h)).toThrow(FirmaInvalidaError);
    }
  });

  it('firmado pero de otro modo, o que no es JSON: FirmaInvalidaError', () => {
    const real = evento({ livemode: true });
    expect(() => conductorConekta(CFG).leerAviso(real, new Headers({ digest: firmarComoConekta(real, llaves.privada) }))).toThrow(FirmaInvalidaError);
    expect(() => conductorConekta({ ...CFG, modo: 'real' }).leerAviso(evento(), new Headers({ digest: firmarComoConekta(evento(), llaves.privada) }))).toThrow(FirmaInvalidaError);
    expect(() => conductorConekta(CFG).leerAviso('no es json', new Headers({ digest: firmarComoConekta('no es json', llaves.privada) }))).toThrow(FirmaInvalidaError);
  });

  it('(extra) firmado pero sin livemode, o que no es un objeto: FirmaInvalidaError (no se sabe de qué modo es)', () => {
    const sinModo = evento({ livemode: undefined });
    expect(() => conductorConekta(CFG).leerAviso(sinModo, new Headers({ digest: firmarComoConekta(sinModo, llaves.privada) }))).toThrow(FirmaInvalidaError);
    expect(() => conductorConekta(CFG).leerAviso('[1]', new Headers({ digest: firmarComoConekta('[1]', llaves.privada) }))).toThrow(FirmaInvalidaError);
  });
});

describe('(extra) raw sin datos de tarjeta (spec 3 §2)', () => {
  const tarjeta = { type: 'credit', object: 'card_payment', name: 'Ana Pérez', exp_month: '12', exp_year: '30', bin: '424242', brand: 'visa', last4: '4242', auth_code: '123' };

  it('quita nombre, vencimiento y bin de todo payment_method, a cualquier profundidad; lo demás se queda', () => {
    const raw = { id: 'evt_1', name: 'se queda', data: { object: { charges: { data: [{ id: 'chr_1', payment_method: tarjeta }] }, payment_method: { ...tarjeta } } } };
    const limpio = sinDatosDeTarjeta(raw) as typeof raw;
    expect(limpio.name).toBe('se queda');
    expect(limpio.data.object.charges.data[0].payment_method).toEqual({ type: 'credit', object: 'card_payment', brand: 'visa', last4: '4242', auth_code: '123' });
    expect(limpio.data.object.payment_method).toEqual({ type: 'credit', object: 'card_payment', brand: 'visa', last4: '4242', auth_code: '123' });
    expect(raw.data.object.payment_method.name).toBe('Ana Pérez'); // no cambia lo que recibe
    expect(sinDatosDeTarjeta('texto')).toBe('texto');
    expect(sinDatosDeTarjeta(null)).toBeNull();
  });

  it('la ruta guarda el aviso de Conekta sin esos datos', async () => {
    for (const [k, v] of Object.entries(entornoConekta(llaves.publica))) vi.stubEnv(k, v);
    const db = await createTestDb();
    const cargo = JSON.stringify({ id: 'evt_3', object: 'event', type: 'charge.created', livemode: false, data: { object: { id: 'chr_2', object: 'charge', order_id: 'ord_1', status: 'pending_payment', payment_method: tarjeta } } });
    expect(await recibirAviso(db, { proveedor: 'conekta', cuerpo: cargo, encabezados: new Headers({ digest: firmarComoConekta(cargo, llaves.privada) }) }, NOW)).toEqual({ status: 200 });
    const [g] = await db.select().from(gatewayEvent);
    const guardado = JSON.stringify(g.raw);
    for (const fuera of ['Ana Pérez', 'exp_month', 'exp_year', '424242', '"bin"']) expect(guardado).not.toContain(fuera);
    expect(guardado).toContain('4242');
  });
});

describe('la ruta del aviso con Conekta (3a E3)', () => {
  it('firma mala: 400 y no guarda nada; firma buena de un aviso sin dinero: 200', async () => {
    for (const [k, v] of Object.entries(entornoConekta(llaves.publica))) vi.stubEnv(k, v);
    const db = await createTestDb();
    const creado = JSON.stringify({ id: 'evt_2', object: 'event', type: 'order.created', livemode: false, data: { object: { ...orden, payment_status: undefined, charges: { data: [] } } } });
    expect(await recibirAviso(db, { proveedor: 'conekta', cuerpo: creado, encabezados: new Headers({ digest: firmarComoConekta(creado, otras.privada) }) }, NOW)).toEqual({ status: 400 });
    expect(await db.select().from(gatewayEvent)).toHaveLength(0);
    expect(await recibirAviso(db, { proveedor: 'conekta', cuerpo: creado, encabezados: new Headers({ digest: firmarComoConekta(creado, llaves.privada) }) }, NOW)).toEqual({ status: 200 });
  });
});
