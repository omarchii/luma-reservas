import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { MOTIVOS_RECHAZO, simulatedCharge } from '@/db/schema';
import { appBaseUrl } from '@/lib/email/assets';
import { conTope, conductorDe, conductorParaCobrar } from '@/lib/pagos/conductores';
import {
  ACCIONES_SIMULADO,
  AccionSimuladaError,
  CAPACIDADES_SIMULADO,
  FIRMA_SIMULADO,
  accionSimulada,
  conductorSimulado,
  firmarSimulado,
  marcarSimuladoRedirigido,
  motivoDelSimulado,
  pantallaSimuladaEmbebida,
  type CuerpoSimulado,
} from '@/lib/pagos/simulado';
import { FirmaInvalidaError, PasarelaLentaError, type Conductor, type PedidoCobro } from '@/lib/pagos/tipos';
import { createTestDb } from './helpers/db';

// Inventada aquí: la llave del simulado nunca va en un archivo de configuración del repo.
const LLAVE = 'k'.repeat(32);
const NOW = new Date('2026-12-20T15:00:00Z');
const TARJETA = { marca: 'visa', ultimos4: '4242' };

let db: Db;
let sim: Conductor;
beforeEach(async () => {
  vi.stubEnv('PAGOS_SIMULADO_LLAVE', LLAVE);
  db = await createTestDb();
  sim = conductorSimulado(db, { llave: LLAVE });
});
afterEach(() => vi.unstubAllEnvs());

const pedido = (o: Partial<PedidoCobro> = {}): PedidoCobro => ({
  pagoId: randomUUID(),
  montoCents: 210000,
  alumna: null,
  descripcion: '12 clases',
  vence: new Date(NOW.getTime() + 30 * 60_000),
  forma: 'tarjeta',
  volverA: 'https://alumna.prueba/compra/v-1',
  ...o,
});
const fila = async (ref: string) => (await db.select().from(simulatedCharge).where(eq(simulatedCharge.ref, ref)))[0];

/** Junta lo que el simulado manda a la ruta del aviso y lo lee con el mismo conductor, como lo hará la ruta (E3). */
function buzon(status = 200) {
  const llegados: { cuerpo: string; encabezados: Headers }[] = [];
  const enviar = async (cuerpo: string, encabezados: Headers) => {
    llegados.push({ cuerpo, encabezados });
    return status;
  };
  return { enviar, llegados, leidos: () => llegados.map((l) => sim.leerAviso(l.cuerpo, l.encabezados)) };
}

async function cobroPagado(o: Partial<PedidoCobro> = {}) {
  const p = pedido(o);
  const { referencia } = await sim.crearCobro(p);
  await accionSimulada(db, { ref: referencia, accion: 'pagar' }, buzon().enviar, NOW);
  return { pagoId: p.pagoId, referencia };
}

async function reembolsoPendiente() {
  const cobro = await cobroPagado();
  const reembolsoId = randomUUID();
  const r = await sim.reembolsar({ referenciaPago: cobro.referencia, montoCents: 50000, reembolsoId });
  return { pagoId: cobro.pagoId, reembolsoId, ref: r.referencia! };
}

describe('la firma de los avisos (spec §6, I9)', () => {
  it('un aviso firmado con la llave se lee; sin firma, con otra llave, con el cuerpo cambiado o sin JSON, no', () => {
    const c: CuerpoSimulado = { id: 'ev-1', tipo: 'cobro.pagado', ref: 'sim-tarjeta-x', pagoId: null, reembolsoId: null, montoCents: 100, moneda: 'MXN', detalle: null };
    const cuerpo = JSON.stringify(c);
    const firma = firmarSimulado(cuerpo, LLAVE);
    expect(firma).toMatch(/^[0-9a-f]{64}$/);
    expect(sim.leerAviso(cuerpo, new Headers({ [FIRMA_SIMULADO]: firma }))).toEqual({
      eventoId: 'ev-1',
      tipo: 'cobro.pagado',
      referencia: 'sim-tarjeta-x',
      pagoId: null,
      reembolsoId: null,
      montoCents: 100,
      moneda: 'MXN',
      detalle: null,
      cobradoEn: null,
      codigoFallo: null,
      mueveDinero: true,
    });
    expect(() => sim.leerAviso(cuerpo, new Headers())).toThrow(FirmaInvalidaError);
    expect(() => sim.leerAviso(cuerpo, new Headers({ [FIRMA_SIMULADO]: firmarSimulado(cuerpo, 'o'.repeat(32)) }))).toThrow(FirmaInvalidaError);
    expect(() => sim.leerAviso(cuerpo.replace('100', '900'), new Headers({ [FIRMA_SIMULADO]: firma }))).toThrow(FirmaInvalidaError);
    expect(() => sim.leerAviso('no es json', new Headers({ [FIRMA_SIMULADO]: firmarSimulado('no es json', LLAVE) }))).toThrow(FirmaInvalidaError);
  });

  it('lo que no sabe traducir lo marca como de dinero; «otro» no mueve dinero; sin id no se puede guardar', () => {
    expect(sim.traducirAviso({ id: 'ev-2', tipo: 'cobro.disputa', montoCents: 5 })).toEqual({
      eventoId: 'ev-2',
      tipo: 'otro',
      referencia: null,
      pagoId: null,
      reembolsoId: null,
      montoCents: null,
      moneda: null,
      detalle: null,
      cobradoEn: null,
      codigoFallo: null,
      mueveDinero: true,
    });
    expect(sim.traducirAviso({ id: 'ev-3', tipo: 'otro' })).toMatchObject({ tipo: 'otro', mueveDinero: false });
    expect(sim.traducirAviso({ id: 'ev-4', tipo: 'cobro.pagado', pagoId: 'no-es-uuid', montoCents: 1.5, detalle: { marca: 'visa', ultimos4: '42' } })).toMatchObject({
      pagoId: null,
      montoCents: null,
      detalle: { marca: 'visa' },
    });
    expect(() => sim.traducirAviso({ tipo: 'cobro.pagado' })).toThrow(FirmaInvalidaError);
  });

  it('el motivo: los seis pasan tal cual; uno que no conoce, o ninguno, es tecnico (spec 3b §4); cobradoEn solo si es una fecha', () => {
    for (const m of MOTIVOS_RECHAZO) expect(motivoDelSimulado(m)).toBe(m);
    expect(motivoDelSimulado('tarjeta_robada')).toBe('tecnico');
    expect(motivoDelSimulado(undefined)).toBe('tecnico');
    expect(sim.traducirAviso({ id: 'ev-5', tipo: 'cobro.rechazado', motivo: 'tarjeta_robada' })).toMatchObject({ tipo: 'cobro.rechazado', codigoFallo: 'tecnico' });
    expect(sim.traducirAviso({ id: 'ev-6', tipo: 'cobro.fallido', motivo: 'banco' })).toMatchObject({ codigoFallo: 'banco' });
    expect(sim.traducirAviso({ id: 'ev-7', tipo: 'cobro.pagado', motivo: 'banco', cobradoEn: NOW.toISOString() })).toMatchObject({ codigoFallo: null, cobradoEn: NOW });
    expect(sim.traducirAviso({ id: 'ev-8', tipo: 'cobro.pagado', cobradoEn: 'ayer' })).toMatchObject({ cobradoEn: null });
    expect(sim.traducirAviso({ id: 'ev-9', tipo: 'cobro.en_proceso' })).toMatchObject({ tipo: 'cobro.en_proceso', codigoFallo: null });
  });
});

describe('cobros del simulado', () => {
  it('la misma clave da el mismo cobro; la pantalla es la página de prueba, por la dirección del panel', async () => {
    const p = pedido();
    const a = await sim.crearCobro(p);
    const ref = `sim-tarjeta-${p.pagoId}`;
    expect(a).toEqual({ referencia: ref, pantalla: { tipo: 'redirigir', url: `${appBaseUrl()}/dev/pasarela/${ref}?volver=${encodeURIComponent(p.volverA)}` } });
    expect(await sim.crearCobro(p)).toEqual(a);
    expect(await db.select().from(simulatedCharge)).toHaveLength(1);
    expect(await fila(ref)).toMatchObject({ kind: 'cobro', paymentId: p.pagoId, refundId: null, amountCents: 210000, status: 'pendiente' });
    expect((await sim.crearCobro(pedido({ forma: 'spei' }))).referencia).toMatch(/^sim-spei-/);
  });

  it('consultarCobro por referencia o por el id del pago; si no existe, no_existe', async () => {
    const p = pedido();
    const { referencia } = await sim.crearCobro(p);
    const pendiente = { estado: 'pendiente', referencia, montoCents: 210000, moneda: 'MXN', detalle: null, cobradoEn: null, codigoFallo: null };
    expect(await sim.consultarCobro({ referencia })).toEqual(pendiente);
    expect(await sim.consultarCobro({ pagoId: p.pagoId })).toEqual(pendiente);
    const nada = { estado: 'no_existe', referencia: null, montoCents: null, moneda: null, detalle: null, cobradoEn: null, codigoFallo: null };
    expect(await sim.consultarCobro({ pagoId: randomUUID() })).toEqual(nada);
    expect(await sim.consultarCobro({ pagoId: 'no-es-uuid' })).toEqual(nada);
    expect(await sim.consultarCobro({})).toEqual(nada);
  });

  it('cancelarCobro solo cancela uno pendiente: ni pagado ni en proceso', async () => {
    const { referencia } = await sim.crearCobro(pedido());
    expect(await sim.cancelarCobro(referencia)).toBe(true);
    expect(await sim.consultarCobro({ referencia })).toMatchObject({ estado: 'vencido' });
    const pagado = await cobroPagado();
    expect(await sim.cancelarCobro(pagado.referencia)).toBe(false);
    const enProceso = await sim.crearCobro(pedido());
    await accionSimulada(db, { ref: enProceso.referencia, accion: 'en_proceso' }, buzon().enviar, NOW);
    expect(await sim.cancelarCobro(enProceso.referencia)).toBe(false);
    expect((await fila(enProceso.referencia)).status).toBe('en_proceso');
    expect(await sim.cancelarCobro('sim-tarjeta-no-existe')).toBe(false);
  });

  it('capacidades: modo prueba, sin orígenes; reintentoMismoCobro solo si se pide', () => {
    expect(sim.capacidades()).toMatchObject({ modo: 'prueba', origenes: { script: [], frame: [], connect: [], img: [], form: [] }, reintentoMismoCobro: false });
    expect(conductorSimulado(db, { llave: LLAVE, reintentoMismoCobro: true }).capacidades()).toEqual({ ...CAPACIDADES_SIMULADO, reintentoMismoCobro: true });
  });
});

describe('acciones sobre un cobro', () => {
  it('pagar: queda pagado y llega un cobro.pagado firmado con la referencia, el id del pago, el monto y la tarjeta', async () => {
    const p = pedido();
    const { referencia } = await sim.crearCobro(p);
    const b = buzon(200);
    expect(await accionSimulada(db, { ref: referencia, accion: 'pagar' }, b.enviar, NOW)).toEqual({ avisos: [200] });
    expect(b.llegados[0].encabezados.get('content-type')).toBe('application/json');
    expect(b.leidos()).toEqual([
      { eventoId: expect.stringMatching(/^sim-ev-/), tipo: 'cobro.pagado', referencia, pagoId: p.pagoId, reembolsoId: null, montoCents: 210000, moneda: 'MXN', detalle: TARJETA, cobradoEn: NOW, codigoFallo: null, mueveDinero: true },
    ]);
    expect(await sim.consultarCobro({ pagoId: p.pagoId })).toEqual({ estado: 'pagado', referencia, montoCents: 210000, moneda: 'MXN', detalle: TARJETA, cobradoEn: NOW, codigoFallo: null, devolucion: { devueltoCents: 0, pendiente: false, partes: [] } });
  });

  it('pagar_tarde: cobradoEn es la hora en que nació el cobro, antes de la del aviso (spec 3b §6.2)', async () => {
    const NACIO = new Date(NOW.getTime() - 25 * 60_000);
    const { referencia } = await sim.crearCobro(pedido());
    await db.update(simulatedCharge).set({ createdAt: NACIO }).where(eq(simulatedCharge.ref, referencia));
    const b = buzon();
    await accionSimulada(db, { ref: referencia, accion: 'pagar_tarde' }, b.enviar, NOW);
    expect(b.leidos()).toEqual([expect.objectContaining({ tipo: 'cobro.pagado', cobradoEn: NACIO })]);
    expect(await sim.consultarCobro({ referencia })).toMatchObject({ estado: 'pagado', cobradoEn: NACIO });
  });

  it('en_proceso: avisa sin hora de cobro ni motivo; luego se paga como uno pendiente', async () => {
    const { referencia } = await sim.crearCobro(pedido());
    const b = buzon();
    await accionSimulada(db, { ref: referencia, accion: 'en_proceso' }, b.enviar, NOW);
    expect(b.leidos()).toEqual([expect.objectContaining({ tipo: 'cobro.en_proceso', referencia, montoCents: 210000, cobradoEn: null, codigoFallo: null })]);
    expect(await sim.consultarCobro({ referencia })).toMatchObject({ estado: 'en_proceso', cobradoEn: null, codigoFallo: null });
    await accionSimulada(db, { ref: referencia, accion: 'pagar' }, b.enviar, NOW);
    expect(await sim.consultarCobro({ referencia })).toMatchObject({ estado: 'pagado', cobradoEn: NOW });
  });

  it.each(MOTIVOS_RECHAZO)('rechazar_intento con «%s»: el cobro sigue vivo y avisa cobro.rechazado con ese motivo', async (motivo) => {
    const { referencia } = await sim.crearCobro(pedido());
    const b = buzon();
    await accionSimulada(db, { ref: referencia, accion: 'rechazar_intento', motivo }, b.enviar, NOW);
    expect(b.leidos()).toEqual([expect.objectContaining({ tipo: 'cobro.rechazado', referencia, codigoFallo: motivo })]);
    expect(await sim.consultarCobro({ referencia })).toMatchObject({ estado: 'pendiente', codigoFallo: motivo });
    await accionSimulada(db, { ref: referencia, accion: 'pagar' }, b.enviar, NOW);
    expect(await sim.consultarCobro({ referencia })).toMatchObject({ estado: 'pagado', codigoFallo: null });
  });

  it('cada rechazo trae su intento, el mismo en su aviso y en su consulta, y uno nuevo en el siguiente (caso 43)', async () => {
    const { referencia } = await sim.crearCobro(pedido());
    const b = buzon();
    await accionSimulada(db, { ref: referencia, accion: 'rechazar_intento', motivo: 'fondos' }, b.enviar, NOW);
    const [primero] = b.leidos();
    expect(primero.intento).toMatch(/^sim-intento-/);
    expect(await sim.consultarCobro({ referencia })).toMatchObject({ estado: 'pendiente', intento: primero.intento });
    await accionSimulada(db, { ref: referencia, accion: 'rechazar', motivo: 'banco' }, b.enviar, NOW);
    const segundo = b.leidos()[1];
    expect(segundo).toMatchObject({ tipo: 'cobro.fallido', intento: expect.stringMatching(/^sim-intento-/) });
    expect(segundo.intento).not.toBe(primero.intento);
    expect(await sim.consultarCobro({ referencia })).toMatchObject({ estado: 'fallido', intento: segundo.intento });
    await accionSimulada(db, { ref: referencia, accion: 'pagar' }, b.enviar, NOW);
    expect(await sim.consultarCobro({ referencia })).not.toHaveProperty('intento');
  });

  it('varios intentos rechazados en el mismo cobro: la consulta los trae todos, del primero al último, cada uno con su motivo (caso 43)', async () => {
    const { referencia } = await sim.crearCobro(pedido());
    const b = buzon();
    await accionSimulada(db, { ref: referencia, accion: 'rechazar_intento', motivo: 'fondos' }, b.enviar, NOW);
    await accionSimulada(db, { ref: referencia, accion: 'rechazar_intento', motivo: 'datos' }, b.enviar, NOW);
    const [uno, dos] = b.leidos();
    expect(await sim.consultarCobro({ referencia })).toMatchObject({
      estado: 'pendiente',
      codigoFallo: 'datos',
      intento: dos.intento,
      rechazos: [
        { intento: uno.intento, codigoFallo: 'fondos' },
        { intento: dos.intento, codigoFallo: 'datos' },
      ],
    });
    await accionSimulada(db, { ref: referencia, accion: 'rechazar', motivo: 'banco' }, b.enviar, NOW);
    const tres = b.leidos()[2];
    expect((await sim.consultarCobro({ referencia })).rechazos).toEqual([
      { intento: uno.intento, codigoFallo: 'fondos' },
      { intento: dos.intento, codigoFallo: 'datos' },
      { intento: tres.intento, codigoFallo: 'banco' },
    ]);
    await accionSimulada(db, { ref: referencia, accion: 'pagar' }, b.enviar, NOW);
    expect(await sim.consultarCobro({ referencia })).not.toHaveProperty('rechazos');
  });

  it('rechazar_intento sin motivo es tecnico; también desde en proceso', async () => {
    const { referencia } = await sim.crearCobro(pedido());
    const b = buzon();
    await accionSimulada(db, { ref: referencia, accion: 'en_proceso' }, b.enviar, NOW);
    await accionSimulada(db, { ref: referencia, accion: 'rechazar_intento' }, b.enviar, NOW);
    expect(b.leidos()[1]).toMatchObject({ tipo: 'cobro.rechazado', codigoFallo: 'tecnico' });
    expect((await fila(referencia)).status).toBe('pendiente');
  });

  it('no_contestar: no avisa, y su consulta tarda más que el tope (PasarelaLentaError); otra acción lo despierta', async () => {
    const lento = conductorSimulado(db, { llave: LLAVE, esperaMudoMs: 200 });
    const { referencia } = await lento.crearCobro(pedido());
    const b = buzon();
    expect(await accionSimulada(db, { ref: referencia, accion: 'no_contestar' }, b.enviar, NOW)).toEqual({ avisos: [] });
    await expect(conTope(lento.consultarCobro({ referencia }), 20)).rejects.toBeInstanceOf(PasarelaLentaError);
    await accionSimulada(db, { ref: referencia, accion: 'pagar' }, b.enviar, NOW);
    expect(await conTope(lento.consultarCobro({ referencia }), 100)).toMatchObject({ estado: 'pagado' });
  });

  it('aviso_doble: el mismo aviso dos veces, con el mismo id', async () => {
    const { referencia } = await sim.crearCobro(pedido());
    const b = buzon();
    expect(await accionSimulada(db, { ref: referencia, accion: 'aviso_doble' }, b.enviar, NOW)).toEqual({ avisos: [200, 200] });
    expect(b.llegados[0].cuerpo).toBe(b.llegados[1].cuerpo);
    expect(b.leidos().map((a) => a.tipo)).toEqual(['cobro.pagado', 'cobro.pagado']);
  });

  it('rechazar, luego pagar (tardío) y luego vencer (fuera de orden): el pagado no retrocede y los tres avisos llegan', async () => {
    const { referencia } = await sim.crearCobro(pedido());
    const b = buzon();
    await accionSimulada(db, { ref: referencia, accion: 'rechazar', motivo: 'fondos' }, b.enviar, NOW);
    expect(await sim.consultarCobro({ referencia })).toMatchObject({ estado: 'fallido', codigoFallo: 'fondos' });
    expect(b.leidos()[0]).toMatchObject({ tipo: 'cobro.fallido', codigoFallo: 'fondos' });
    await accionSimulada(db, { ref: referencia, accion: 'pagar' }, b.enviar, NOW);
    await accionSimulada(db, { ref: referencia, accion: 'vencer' }, b.enviar, NOW);
    expect((await fila(referencia)).status).toBe('pagado');
    expect(b.leidos().map((a) => a.tipo)).toEqual(['cobro.fallido', 'cobro.pagado', 'cobro.vencido']);
  });

  it('pagar un cobro ya cancelado: la pasarela no alcanzó a cancelarlo (pago tardío)', async () => {
    const { referencia } = await sim.crearCobro(pedido());
    await sim.cancelarCobro(referencia);
    await accionSimulada(db, { ref: referencia, accion: 'pagar' }, buzon().enviar, NOW);
    expect((await fila(referencia)).status).toBe('pagado');
  });

  it('otro_monto: la pasarela cobró otro monto, y su consulta lo confirma', async () => {
    const { referencia } = await sim.crearCobro(pedido());
    const b = buzon();
    await accionSimulada(db, { ref: referencia, accion: 'otro_monto', montoCents: 150000 }, b.enviar, NOW);
    expect(b.leidos()).toEqual([expect.objectContaining({ tipo: 'cobro.pagado', montoCents: 150000 })]);
    expect(await sim.consultarCobro({ referencia })).toMatchObject({ estado: 'pagado', montoCents: 150000 });
    const otro = await sim.crearCobro(pedido());
    const b2 = buzon();
    await accionSimulada(db, { ref: otro.referencia, accion: 'otro_monto' }, b2.enviar, NOW);
    expect(b2.leidos()[0].montoCents).toBe(210100);
  });

  it('SPEI: con CLABE conocida trae su referencia y el id del pago; sin CLABE, ninguno y el cobro no cambia', async () => {
    const p = pedido({ forma: 'spei' });
    const { referencia } = await sim.crearCobro(p);
    const b = buzon();
    await accionSimulada(db, { ref: referencia, accion: 'spei_sin_clabe', montoCents: 5000 }, b.enviar, NOW);
    expect((await fila(referencia)).status).toBe('pendiente');
    await accionSimulada(db, { ref: referencia, accion: 'spei_recibido' }, b.enviar, NOW);
    expect(b.leidos()).toEqual([
      expect.objectContaining({ tipo: 'spei.recibido', referencia: null, pagoId: null, montoCents: 5000, detalle: null }),
      expect.objectContaining({ tipo: 'spei.recibido', referencia, pagoId: p.pagoId, montoCents: 210000, detalle: null }),
    ]);
    expect(await sim.consultarCobro({ referencia })).toMatchObject({ estado: 'pagado', detalle: null });
  });

  it('reembolso externo y contracargo: los anota hechos y avisan con su referencia y el id del pago', async () => {
    const cobro = await cobroPagado();
    const b = buzon();
    await accionSimulada(db, { ref: cobro.referencia, accion: 'reembolso_externo', montoCents: 30000 }, b.enviar, NOW);
    await accionSimulada(db, { ref: cobro.referencia, accion: 'contracargo' }, b.enviar, NOW);
    const [externo, contracargo] = b.leidos();
    expect(externo).toMatchObject({ tipo: 'reembolso.externo', pagoId: cobro.pagoId, reembolsoId: null, montoCents: 30000, mueveDinero: true });
    expect(externo.referencia).toMatch(/^sim-externo-/);
    expect(contracargo).toMatchObject({ tipo: 'contracargo', pagoId: cobro.pagoId, montoCents: 210000 });
    expect(contracargo.referencia).toMatch(/^sim-contracargo-/);
    expect(await fila(externo.referencia!)).toMatchObject({ kind: 'reembolso', status: 'hecho', paymentId: cobro.pagoId, refundId: null, amountCents: 30000 });
  });
});

describe('acciones repetidas o a la vez', () => {
  const LUEGO = new Date(NOW.getTime() + 60 * 60_000);

  it.each(['pagar', 'pagar_tarde', 'aviso_doble', 'spei_recibido'] as const)('%s sobre uno ya pagado: el aviso trae la hora guardada, la misma que la consulta', async (accion) => {
    const { referencia } = await cobroPagado();
    const b = buzon();
    await accionSimulada(db, { ref: referencia, accion }, b.enviar, LUEGO);
    for (const aviso of b.leidos()) expect(aviso.cobradoEn).toEqual(NOW);
    expect(await sim.consultarCobro({ referencia })).toMatchObject({ estado: 'pagado', cobradoEn: NOW });
  });

  it('otro_monto sobre uno ya pagado: el monto del aviso es el otro (a propósito), la hora es la guardada', async () => {
    const { referencia } = await cobroPagado();
    const b = buzon();
    await accionSimulada(db, { ref: referencia, accion: 'otro_monto', montoCents: 150000 }, b.enviar, LUEGO);
    expect(b.leidos()).toEqual([expect.objectContaining({ tipo: 'cobro.pagado', montoCents: 150000, cobradoEn: NOW })]);
    expect(await sim.consultarCobro({ referencia })).toMatchObject({ estado: 'pagado', montoCents: 210000, cobradoEn: NOW });
  });

  it('pagar y no_contestar a la vez: no se pierde la hora del cobro ni el mudo', async () => {
    const { referencia } = await sim.crearCobro(pedido());
    const b = buzon();
    await Promise.all([accionSimulada(db, { ref: referencia, accion: 'pagar' }, b.enviar, NOW), accionSimulada(db, { ref: referencia, accion: 'no_contestar' }, b.enviar, NOW)]);
    const f = await fila(referencia);
    expect(f.status).toBe('pagado');
    expect(f.extra).toMatchObject({ cobradoEn: NOW.toISOString(), mudo: true });
  });

  it('rechazar_intento y luego no_contestar: el motivo se queda', async () => {
    const { referencia } = await sim.crearCobro(pedido());
    await accionSimulada(db, { ref: referencia, accion: 'rechazar_intento', motivo: 'banco' }, buzon().enviar, NOW);
    await accionSimulada(db, { ref: referencia, accion: 'no_contestar' }, buzon().enviar, NOW);
    expect((await fila(referencia)).extra).toEqual({ motivo: 'banco', intento: expect.stringMatching(/^sim-intento-/), mudo: true, rechazos: [{ intento: expect.stringMatching(/^sim-intento-/), motivo: 'banco' }] });
  });

  it('consultarCobro por el id del pago con dos cobros (tarjeta y SPEI): el más nuevo', async () => {
    const p = pedido();
    const tarjeta = await sim.crearCobro(p);
    const spei = await sim.crearCobro({ ...p, forma: 'spei' });
    await db.update(simulatedCharge).set({ createdAt: new Date(NOW.getTime() - 10 * 60_000) }).where(eq(simulatedCharge.ref, tarjeta.referencia));
    await db.update(simulatedCharge).set({ createdAt: NOW }).where(eq(simulatedCharge.ref, spei.referencia));
    expect(await sim.consultarCobro({ pagoId: p.pagoId })).toMatchObject({ referencia: spei.referencia });
    await db.update(simulatedCharge).set({ createdAt: new Date(NOW.getTime() + 60_000) }).where(eq(simulatedCharge.ref, tarjeta.referencia));
    expect(await sim.consultarCobro({ pagoId: p.pagoId })).toMatchObject({ referencia: tarjeta.referencia });
  });
});

describe('reembolsos del simulado', () => {
  it('nace pendiente; la misma clave da el mismo; no deja devolver de más ni de un cobro sin pagar', async () => {
    const sinPagar = await sim.crearCobro(pedido());
    expect(await sim.reembolsar({ referenciaPago: sinPagar.referencia, montoCents: 1000, reembolsoId: randomUUID() })).toEqual({ estado: 'fallido', referencia: null, codigoFallo: 'cobro_no_pagado' });
    const cobro = await cobroPagado();
    const reembolsoId = randomUUID();
    const r = await sim.reembolsar({ referenciaPago: cobro.referencia, montoCents: 200000, reembolsoId });
    expect(r).toEqual({ estado: 'pendiente', referencia: `sim-reembolso-${reembolsoId}`, codigoFallo: null });
    expect(await sim.reembolsar({ referenciaPago: cobro.referencia, montoCents: 200000, reembolsoId })).toEqual(r);
    expect(await sim.reembolsar({ referenciaPago: cobro.referencia, montoCents: 10001, reembolsoId: randomUUID() })).toEqual({ estado: 'fallido', referencia: null, codigoFallo: 'monto_de_mas' });
    expect(await sim.consultarReembolso({ reembolsoId })).toEqual(r);
    expect(await sim.consultarReembolso({ referencia: 'sim-reembolso-otro' })).toEqual({ estado: 'no_existe', referencia: null, codigoFallo: null });
    expect(await fila(r.referencia!)).toMatchObject({ kind: 'reembolso', paymentId: cobro.pagoId, refundId: reembolsoId, amountCents: 200000 });
  });

  it('hecho y luego revertido: llegan los dos avisos y el reembolso queda fallido', async () => {
    const a = await reembolsoPendiente();
    const b = buzon();
    await accionSimulada(db, { ref: a.ref, accion: 'reembolso_hecho' }, b.enviar, NOW);
    await accionSimulada(db, { ref: a.ref, accion: 'reembolso_revertido' }, b.enviar, NOW);
    expect(b.leidos()).toEqual([
      expect.objectContaining({ tipo: 'reembolso.hecho', referencia: a.ref, pagoId: a.pagoId, reembolsoId: a.reembolsoId, montoCents: 50000 }),
      expect.objectContaining({ tipo: 'reembolso.revertido', referencia: a.ref, reembolsoId: a.reembolsoId }),
    ]);
    expect(await sim.consultarReembolso({ referencia: a.ref })).toEqual({ estado: 'fallido', referencia: a.ref, codigoFallo: 'reembolso_rechazado' });
  });

  it('tarde: queda hecho sin mandar aviso, solo lo encuentra la consulta; fallido manda su aviso', async () => {
    const a = await reembolsoPendiente();
    const b = buzon();
    expect(await accionSimulada(db, { ref: a.ref, accion: 'reembolso_tarde' }, b.enviar, NOW)).toEqual({ avisos: [] });
    expect(b.llegados).toEqual([]);
    expect(await sim.consultarReembolso({ reembolsoId: a.reembolsoId })).toMatchObject({ estado: 'hecho' });
    const c = await reembolsoPendiente();
    const b2 = buzon();
    await accionSimulada(db, { ref: c.ref, accion: 'reembolso_fallido' }, b2.enviar, NOW);
    expect(b2.leidos()).toEqual([expect.objectContaining({ tipo: 'reembolso.fallido', reembolsoId: c.reembolsoId })]);
  });
});

describe('lo devuelto de un cobro (`EstadoCobro.devolucion`)', () => {
  const devolucion = async (referencia: string) => (await sim.consultarCobro({ referencia })).devolucion;
  const accion = (ref: string, a: 'reembolso_externo' | 'contracargo', montoCents: number) => accionSimulada(db, { ref, accion: a, montoCents }, buzon().enviar, NOW);

  it('lo hecho, por el sistema y por fuera, cada una con su referencia; dice si hay una pendiente; la que falló no cuenta', async () => {
    const { referencia } = await cobroPagado();
    expect(await devolucion(referencia)).toEqual({ devueltoCents: 0, pendiente: false, partes: [] });
    await accion(referencia, 'reembolso_externo', 60000);
    const externa = { id: expect.stringMatching(/^sim-externo-/), montoCents: 60000, creadaEn: NOW };
    expect((await sim.consultarCobro({ referencia })).yaSalio).toBe(true);
    expect(await devolucion(referencia)).toEqual({ devueltoCents: 60000, pendiente: false, partes: [externa] });
    const r = await sim.reembolsar({ referenciaPago: referencia, montoCents: 50000, reembolsoId: randomUUID() });
    expect(await devolucion(referencia)).toEqual({ devueltoCents: 60000, pendiente: true, partes: [externa] });
    await accionSimulada(db, { ref: r.referencia!, accion: 'reembolso_hecho' }, buzon().enviar, NOW);
    const conDos = await devolucion(referencia);
    expect(conDos).toMatchObject({ devueltoCents: 110000, pendiente: false });
    expect(conDos?.partes).toHaveLength(2);
    expect(conDos?.partes).toContainEqual({ id: r.referencia, montoCents: 50000, creadaEn: expect.any(Date) });
    await accionSimulada(db, { ref: r.referencia!, accion: 'reembolso_revertido' }, buzon().enviar, NOW);
    expect(await devolucion(referencia)).toEqual({ devueltoCents: 60000, pendiente: false, partes: [externa] });
  });

  it('con un contracargo, o sin pagar, no lo dice', async () => {
    const { referencia } = await cobroPagado();
    await accion(referencia, 'contracargo', 210000);
    const reclamado = await sim.consultarCobro({ referencia });
    expect(reclamado).not.toHaveProperty('devolucion');
    expect(reclamado.yaSalio).toBe(true);
    const sinPagar = await sim.crearCobro(pedido());
    expect(await sim.consultarCobro({ referencia: sinPagar.referencia })).not.toHaveProperty('devolucion');
  });
});

describe('cuándo no hay acción', () => {
  it('una referencia que no existe: 404; una acción que no va con ella: 409; sin llave o en producción: 404', async () => {
    expect(ACCIONES_SIMULADO).toHaveLength(17);
    await expect(accionSimulada(db, { ref: 'sim-tarjeta-nada', accion: 'pagar' }, buzon().enviar, NOW)).rejects.toSatisfy((e) => e instanceof AccionSimuladaError && e.status === 404);
    const { referencia } = await sim.crearCobro(pedido());
    await expect(accionSimulada(db, { ref: referencia, accion: 'reembolso_hecho' }, buzon().enviar, NOW)).rejects.toSatisfy((e) => e instanceof AccionSimuladaError && e.status === 409);
    await expect(accionSimulada(db, { ref: referencia, accion: 'pagar' }, buzon().enviar, NOW, { NODE_ENV: 'test' })).rejects.toSatisfy((e) => e instanceof AccionSimuladaError && e.status === 404);
    await expect(accionSimulada(db, { ref: referencia, accion: 'pagar' }, buzon().enviar, NOW, { NODE_ENV: 'production', PAGOS_SIMULADO_LLAVE: LLAVE })).rejects.toSatisfy(
      (e) => e instanceof AccionSimuladaError && e.status === 404,
    );
    // Ni con PAGOS_SIMULADO_PERMITIR=1: en producción el simulado arranca, pero sus acciones no existen (I9).
    await expect(accionSimulada(db, { ref: referencia, accion: 'pagar' }, buzon().enviar, NOW, { NODE_ENV: 'production', PAGOS_SIMULADO_LLAVE: LLAVE, PAGOS_SIMULADO_PERMITIR: '1' })).rejects.toSatisfy(
      (e) => e instanceof AccionSimuladaError && e.status === 404,
    );
    expect((await fila(referencia)).status).toBe('pendiente');
  });
});

describe('conductorDe con el simulado (spec §6, I10)', () => {
  it('con la llave da el simulado; en producción, solo con PAGOS_SIMULADO_PERMITIR=1', () => {
    expect(conductorDe(db, 'simulado', { NODE_ENV: 'development', PAGOS_SIMULADO_LLAVE: LLAVE })?.proveedor).toBe('simulado');
    expect(conductorDe(db, 'simulado', { NODE_ENV: 'development' })).toBeNull();
    expect(conductorDe(db, 'simulado', { NODE_ENV: 'production', PAGOS_SIMULADO_LLAVE: LLAVE })).toBeNull();
    expect(conductorDe(db, 'simulado', { NODE_ENV: 'production', PAGOS_SIMULADO_LLAVE: LLAVE, PAGOS_SIMULADO_PERMITIR: '1' })?.proveedor).toBe('simulado');
  });

  it('con PAYMENTS_PROVIDER=simulado se cobra con él, y dice lo que sabe hacer', () => {
    const c = conductorParaCobrar(db, { NODE_ENV: 'development', PAYMENTS_PROVIDER: 'simulado', PAGOS_SIMULADO_LLAVE: LLAVE });
    expect(c?.capacidades()).toEqual({
      embebido: false,
      applePay: false,
      googlePay: false,
      meses: false,
      spei: true,
      link: true,
      huellaTarjeta: false,
      reembolsoParcial: true,
      ventanaClaveHoras: 24,
      reintentoMismoCobro: false,
      origenes: { script: [], frame: [], connect: [], img: [], form: [] },
      modo: 'prueba',
    });
    expect(c?.capacidades()).toEqual(CAPACIDADES_SIMULADO);
  });
});

describe('pantallaDeCobro: la pieza otra vez, de su referencia (spec 3b, decisión 5 del plan)', () => {
  it('el simulado da la misma dirección que al crear el cobro', async () => {
    const sim = conductorSimulado(db, { llave: LLAVE, base: 'https://panel.prueba/' });
    const volver = 'https://alumna.prueba/compra/11111111-1111-4111-8111-111111111111';
    expect(await sim.pantallaDeCobro('ref_1', volver)).toEqual({
      tipo: 'redirigir',
      url: `https://panel.prueba/dev/pasarela/ref_1?volver=${encodeURIComponent(volver)}`,
    });
  });

  it('cada llamada a capacidades da listas nuevas: cambiar una no cambia la siguiente', () => {
    const sim = conductorSimulado(db, { llave: LLAVE });
    sim.capacidades().origenes.script.push('https://otra.prueba');
    expect(sim.capacidades().origenes).toEqual({ script: [], frame: [], connect: [], img: [], form: [] });
  });
});

// T0, paso 5 del plan de las pantallas de la compra (el usuario dijo sí el 2026-12-20): la pieza de prueba dentro de la app,
// solo con PAGOS_SIMULADO_PANTALLA=embebido (pruebas y local). Un cobro marcado `redirigir` sale a la página de prueba en
// el mismo servidor: así Pago se prueba de las dos formas en una sola corrida.
describe('el simulado con la pieza dentro de la app', () => {
  const volver = 'https://alumna.prueba/compra/11111111-1111-4111-8111-111111111111';

  it('sin la variable, como siempre: no hay pieza y todo va a la página de prueba', async () => {
    expect(pantallaSimuladaEmbebida({})).toBe(false);
    expect(pantallaSimuladaEmbebida({ PAGOS_SIMULADO_PANTALLA: 'redirigido' })).toBe(false);
    const { pantalla } = await sim.crearCobro(pedido());
    expect(pantalla.tipo).toBe('redirigir');
    expect(sim.capacidades().embebido).toBe(false);
  });

  it('con PAGOS_SIMULADO_PANTALLA=embebido, la pieza; en producción nunca', () => {
    expect(pantallaSimuladaEmbebida({ PAGOS_SIMULADO_PANTALLA: 'embebido' })).toBe(true);
    expect(pantallaSimuladaEmbebida({ PAGOS_SIMULADO_PANTALLA: 'embebido', NODE_ENV: 'test' })).toBe(true);
    expect(pantallaSimuladaEmbebida({ PAGOS_SIMULADO_PANTALLA: 'embebido', NODE_ENV: 'production', PAGOS_SIMULADO_PERMITIR: '1' })).toBe(false);
  });

  it('embebido: capacidades lo dicen, y al crear y al volver a pedirla sale la pieza con su referencia', async () => {
    const emb = conductorSimulado(db, { llave: LLAVE, embebido: true });
    expect(emb.capacidades()).toEqual({ ...CAPACIDADES_SIMULADO, embebido: true });
    const { referencia, pantalla } = await emb.crearCobro(pedido());
    expect(pantalla).toEqual({ tipo: 'embebido', datos: { ref: referencia } });
    expect(await emb.pantallaDeCobro(referencia, volver)).toEqual({ tipo: 'embebido', datos: { ref: referencia } });
  });

  it('un cobro marcado para salir redirigido va a la página de prueba aunque esté la pieza', async () => {
    const emb = conductorSimulado(db, { llave: LLAVE, embebido: true, base: 'https://panel.prueba' });
    const { referencia } = await emb.crearCobro(pedido());
    await marcarSimuladoRedirigido(db, referencia);
    expect(await emb.pantallaDeCobro(referencia, volver)).toEqual({
      tipo: 'redirigir',
      url: `https://panel.prueba/dev/pasarela/${encodeURIComponent(referencia)}?volver=${encodeURIComponent(volver)}`,
    });
    // La marca no pisa lo que el simulado recuerda del cobro, ni cambia cómo se cobra.
    await accionSimulada(db, { ref: referencia, accion: 'pagar' }, buzon().enviar, NOW);
    expect((await fila(referencia)).status).toBe('pagado');
    expect(await emb.pantallaDeCobro(referencia, volver)).toMatchObject({ tipo: 'redirigir' });
  });

  it('la marca no cambia nada sin la pieza: sigue redirigido', async () => {
    const { referencia } = await sim.crearCobro(pedido());
    await marcarSimuladoRedirigido(db, referencia);
    expect((await sim.pantallaDeCobro(referencia, volver)).tipo).toBe('redirigir');
  });

  it('conductorDe arma el simulado con la pieza solo con la variable (y fuera de producción)', async () => {
    const env = { PAGOS_SIMULADO_LLAVE: LLAVE, PAYMENTS_PROVIDER: 'simulado' };
    expect(conductorDe(db, 'simulado', env)?.capacidades().embebido).toBe(false);
    expect(conductorDe(db, 'simulado', { ...env, PAGOS_SIMULADO_PANTALLA: 'embebido' })?.capacidades().embebido).toBe(true);
    expect(conductorParaCobrar(db, { ...env, PAGOS_SIMULADO_PANTALLA: 'embebido' })?.capacidades().embebido).toBe(true);
  });
});
