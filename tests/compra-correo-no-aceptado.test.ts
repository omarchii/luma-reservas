import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { notification, payment, paymentAttempt, sale, student, user } from '@/db/schema';
import { pedirSiCorrigieronCorreo } from '@/lib/compra/correo-corregido';
import { consultarPago } from '@/lib/compra/consultar';
import { empezarCompra, reintentarCobro, type PedidoCompra } from '@/lib/compra/empezar';
import { compraParaAlumna } from '@/lib/compra/leer';
import { notifyUsers } from '@/lib/notifications/service';
import type * as Avisos from '@/lib/notifications/service';
import type * as Conductores from '@/lib/pagos/conductores';
import { aplicarAvisoTx } from '@/lib/pagos/aplicar';
import { pedirCobro } from '@/lib/pagos/cobrar';
import { correoNoAceptado, motivoGuardado, sinMarcaDeCorreo } from '@/lib/pagos/correo-marca';
import { direccionDeCompra, runPagosTick } from '@/lib/pagos/reloj';
import { avisoDe, cobroEs } from './helpers/avisos';
import { at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { tipoDe } from './helpers/compra';
import { conektaDeMentira } from './helpers/conekta-de-mentira';
import { createTestDb, makeMember } from './helpers/db';
import { makeEquipo } from './helpers/equipo';

/*
 * Parte zk: el correo que Conekta no acepta. Con el conductor de verdad y una Conekta de mentira que contesta lo medido el 2026-12-29
 * (helpers/conekta-de-mentira.ts). Los correos y los nombres son inventados.
 */

const h = vi.hoisted(() => ({ conductor: null as unknown }));
vi.mock('@/lib/email', () => ({ sendEmail: vi.fn(async () => {}) }));
vi.mock('@/lib/compra/encender', () => ({ cobrarEnLineaActivo: async () => true }));
vi.mock('@/lib/pagos/conductores', async (o) => ({ ...(await o<typeof Conductores>()), conductorDe: () => h.conductor, conductorParaCobrar: () => h.conductor }));
vi.mock('@/lib/notifications/service', async (o) => {
  const real = await o<typeof Avisos>();
  return { ...real, notifyUsers: vi.fn(real.notifyUsers) };
});

const MALO = 'sofia.peña@prueba.mx';
const BUENO = 'sofia.pena@prueba.mx';
const TEXTO = 'Sofía no pudo pagar en línea: Conekta no acepta su correo';
const T0 = at('2027-01-12', '09:00');
const min = (n: number, desde = T0) => new Date(desde.getTime() + n * 60_000);

let db: Db;
let estudio: Studio;
let sofia: string;
let recepcion: string;
let conekta: ReturnType<typeof conektaDeMentira>;
let hora: Date;
beforeEach(async () => {
  vi.mocked(notifyUsers).mockClear();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  hora = T0;
  db = await createTestDb();
  estudio = await makeStudio(db);
  recepcion = (await makeEquipo(db, 'recepcion')).id;
  sofia = await makeStudent(db, 'Sofía');
  await db.update(student).set({ lastName: 'Martínez', phone: '9985550101', email: MALO }).where(eq(student.id, sofia));
  conekta = conektaDeMentira(() => hora);
  h.conductor = conekta.conductor;
});
afterEach(() => vi.restoreAllMocks());

const correo = (email: string, id = sofia) => db.update(student).set({ email }).where(eq(student.id, id));
async function pedido(key = '12'): Promise<PedidoCompra> {
  const t = await tipoDe(db, key);
  return { ventaId: randomUUID(), typeId: t.id, vio: { priceCents: t.priceCents, classes: t.classes, validityDays: t.validityDays } };
}
/** Empieza una compra a esa hora; da su venta. */
async function empieza(now = T0, key = '12', alumna = sofia) {
  hora = now;
  const p = await pedido(key);
  const r = await empezarCompra(db, alumna, p, now);
  if (!r.ok) throw new Error(`No empezó: ${r.motivo}`);
  return { saleId: r.saleId, abierta: r.abierta };
}
const leer = (saleId: string, now = hora) => compraParaAlumna(db, sofia, saleId, now, { conPieza: true });
const estado = async (saleId: string, now = hora) => (await leer(saleId, now))?.vista.estado;
const pagos = (saleId: string) => db.select().from(payment).where(eq(payment.saleId, saleId));
const avisos = () => db.select().from(notification);
/** Vuelve a la compra a esa hora, como la página. */
async function vuelve(saleId: string, now: Date) {
  hora = now;
  const c = (await leer(saleId, now))!;
  const pregunto = await pedirSiCorrigieronCorreo(db, sofia, c, now);
  return { pregunto, estado: await estado(saleId, now) };
}

describe('Qué ve la alumna', () => {
  it('Conekta no acepta su correo: el estado nuevo, sin tarjeta, y sin referencia ni rechazo anotado', async () => {
    const c = await empieza();
    expect(c.abierta).toBe(false);
    const v = await leer(c.saleId);
    expect(v).toMatchObject({ vista: { estado: 'correo_no_aceptado', motivoRechazo: null }, pantalla: null });
    expect(await pagos(c.saleId)).toMatchObject([{ status: 'pendiente', providerRef: null, gatewayState: null, failureCode: 'datos' }]);
    expect(await db.select().from(paymentAttempt)).toHaveLength(0); // no es un rechazo de su tarjeta: no cuenta para el tope
  });

  it('el celular malo solo, un 500 o la red caída: `sin_abrir`, y nadie avisa al estudio', async () => {
    await correo(BUENO);
    conekta.celularMalo = true;
    const a = await empieza();
    expect(await estado(a.saleId)).toBe('sin_abrir');
    conekta.celularMalo = false;
    for (const falla of [500, 422, new Error('sin red')]) {
      conekta.falla = falla;
      expect(await reintentarCobro(db, sofia, a.saleId, min(1))).toEqual({ abierta: false });
      expect(await estado(a.saleId)).toBe('sin_abrir');
    }
    expect((await pagos(a.saleId))[0].failureCode).toBeNull();
    expect(await avisos()).toHaveLength(0);
  });

  it('los dos malos: el del correo; corregido solo el correo, `sin_abrir` con «Intentar otra vez»', async () => {
    conekta.celularMalo = true;
    const c = await empieza();
    expect(await estado(c.saleId)).toBe('correo_no_aceptado');
    await correo(BUENO);
    expect(await reintentarCobro(db, sofia, c.saleId, min(1))).toEqual({ abierta: false });
    expect(await estado(c.saleId)).toBe('sin_abrir');
  });

  it('con la marca puesta, una falla que no dice nada del correo no la quita', async () => {
    const c = await empieza();
    for (const falla of [500, new Error('sin red')]) {
      conekta.falla = falla;
      await reintentarCobro(db, sofia, c.saleId, min(1));
      expect(await estado(c.saleId)).toBe('correo_no_aceptado');
    }
  });

  it('cada vez que vuelve o empieza otra, el mismo mensaje, siempre con un solo pago vivo', async () => {
    const a = await empieza();
    expect(await vuelve(a.saleId, min(1))).toEqual({ pregunto: true, estado: 'correo_no_aceptado' });
    // La misma compra otra vez: la misma venta.
    const b = await empieza(min(2));
    expect(b.saleId).toBe(a.saleId);
    expect(await estado(b.saleId)).toBe('correo_no_aceptado');
    // Otro paquete: otra venta, y la de antes se cierra.
    const c = await empieza(min(3), '3');
    expect(c.saleId).not.toBe(a.saleId);
    expect(await estado(c.saleId)).toBe('correo_no_aceptado');
    expect((await db.select().from(payment).where(eq(payment.status, 'pendiente'))).map((p) => p.saleId)).toEqual([c.saleId]);
    expect(conekta.ordenes.size).toBe(0);
  });

  it('recargar seguido no le pregunta a Conekta cada vez', async () => {
    const c = await empieza();
    const antes = conekta.pedidos.length;
    expect((await vuelve(c.saleId, new Date(T0.getTime() + 3_000))).pregunto).toBe(false);
    expect(conekta.pedidos.length).toBe(antes);
  });

  it('se acaba el tiempo de su lugar: el reloj lo cierra y el boleto lo dice, con el mismo mensaje', async () => {
    const classId = await makeClass(db, estudio, '2027-01-12', '12:00');
    const p = await pedido();
    const r = await empezarCompra(db, sofia, { ...p, vio: { ...p.vio, startsAt: at('2027-01-12', '12:00').toISOString() }, classId, reformerId: estudio.reformers[2].id }, T0);
    if (!r.ok) throw new Error(`No empezó: ${r.motivo}`);
    const { lugarHasta } = (await leer(r.saleId))!.vista;
    expect(lugarHasta).not.toBeNull();
    hora = min(3, lugarHasta!);
    await runPagosTick(db, hora);
    expect((await leer(r.saleId))!.vista).toMatchObject({ estado: 'correo_no_aceptado', porQuePerdio: 'tiempo', lugarHasta: null, revisandoLugar: false });
  });

  it('vencida, se cierra como cualquiera', async () => {
    const c = await empieza();
    const [v] = await db.select({ expiresAt: sale.expiresAt }).from(sale).where(eq(sale.id, c.saleId));
    hora = min(1, v.expiresAt!);
    await runPagosTick(db, hora);
    expect(await estado(c.saleId)).toBe('cerrada');
  });
});

describe('Corregido el correo, se puede pagar', () => {
  /** Con su referencia, sin la marca, y «por pagar» con su tarjeta. */
  async function pagable(saleId: string, now: Date) {
    const v = await leer(saleId, now);
    expect(v).toMatchObject({ vista: { estado: 'por_pagar_sin_lugar' }, pantalla: { tipo: 'embebido' } });
    const [p, ...mas] = await pagos(saleId);
    expect(mas).toHaveLength(0);
    expect(p).toMatchObject({ status: 'pendiente', failureCode: null });
    expect(conekta.ordenes.size).toBe(1);
    expect(p.providerRef).toBe([...conekta.ordenes.keys()][0]);
    expect(new Set(conekta.pedidos.map((x) => x.clave))).toEqual(new Set([p.id])); // siempre la misma clave
    // Un «Intentar otra vez» no lo toma por rechazado: no vence ese cobro ni abre otro.
    expect(await reintentarCobro(db, sofia, saleId, now)).toEqual({ abierta: true });
    expect(await pagos(saleId)).toHaveLength(1);
    expect(conekta.ordenes.size).toBe(1);
    return p;
  }

  it('al volver a la compra se abre ahí mismo, y al pagar queda pagada', async () => {
    const c = await empieza();
    await correo(BUENO);
    expect(await vuelve(c.saleId, min(5))).toEqual({ pregunto: true, estado: 'por_pagar_sin_lugar' });
    const p = await pagable(c.saleId, min(5));
    const cobro = cobroEs({ estado: 'pagado', referencia: p.providerRef, montoCents: p.amountCents, moneda: 'MXN', cobradoEn: min(6) });
    const aviso = avisoDe({ tipo: 'cobro.pagado', referencia: p.providerRef, pagoId: p.id, montoCents: p.amountCents, moneda: 'MXN' });
    await db.transaction((tx) => aplicarAvisoTx(tx, { proveedor: 'conekta', aviso, confirmado: cobro }, min(6)));
    expect(await pagos(c.saleId)).toMatchObject([{ status: 'pagado', failureCode: null }]);
    expect(await estado(c.saleId, min(6))).toBe('pagada_sin_clase');
  });

  it('al empezar la misma compra otra vez', async () => {
    const c = await empieza();
    await correo(BUENO);
    expect(await empieza(min(5))).toEqual({ saleId: c.saleId, abierta: true });
    await pagable(c.saleId, min(5));
  });

  it('el reloj: con el correo malo sigue la marca y no repite el aviso; corregido, lo abre solo', async () => {
    const c = await empieza();
    hora = min(3);
    expect((await runPagosTick(db, hora)).sin_referencia).toBe(0);
    expect(await estado(c.saleId)).toBe('correo_no_aceptado');
    expect(await avisos()).toHaveLength(1);
    await correo(BUENO);
    hora = min(4);
    expect((await runPagosTick(db, hora)).sin_referencia).toBe(1);
    await pagable(c.saleId, hora);
  });

  it('la respuesta del primer 200 se perdió: la consulta halla la orden, le anota su referencia y quita la marca', async () => {
    const c = await empieza();
    await correo(BUENO);
    const [p] = await pagos(c.saleId);
    // Conekta la creó y nadie supo: la orden existe y el pago sigue marcado.
    await conekta.conductor.crearCobro({ pagoId: p.id, montoCents: p.amountCents, alumna: { id: sofia, nombre: 'Sofía Martínez', correo: BUENO, telefono: '+529985550101' }, descripcion: '12 clases', vence: min(30), forma: 'tarjeta', volverA: 'https://x' });
    expect(await consultarPago(db, p.id, min(5))).toMatchObject({ tipo: 'no_pagado', vivo: true });
    await pagable(c.saleId, min(5));
  });

  it('un rechazo de su tarjeta que llega con la marca puesta es un rechazo, con su motivo', async () => {
    const c = await empieza();
    const [p] = await pagos(c.saleId);
    const aviso = avisoDe({ tipo: 'cobro.rechazado', referencia: 'ord_inventada1', pagoId: p.id, codigoFallo: null, intento: 'chr_inventado1' });
    await db.transaction((tx) => aplicarAvisoTx(tx, { proveedor: 'conekta', aviso, confirmado: null }, min(1)));
    expect(await pagos(c.saleId)).toMatchObject([{ providerRef: 'ord_inventada1', gatewayState: 'rechazado', failureCode: null }]);
    expect((await compraParaAlumna(db, sofia, c.saleId, min(1)))?.vista).toMatchObject({ estado: 'no_paso', motivoRechazo: 'tecnico' });
  });

  it('en proceso, por su aviso: la marca no se queda junto a la referencia', async () => {
    const c = await empieza();
    const [p] = await pagos(c.saleId);
    const aviso = avisoDe({ tipo: 'cobro.en_proceso', referencia: 'ord_inventada2', pagoId: p.id });
    await db.transaction((tx) => aplicarAvisoTx(tx, { proveedor: 'conekta', aviso, confirmado: null }, min(1)));
    expect(await pagos(c.saleId)).toMatchObject([{ providerRef: 'ord_inventada2', gatewayState: 'en_proceso', failureCode: null }]);
    expect(await estado(c.saleId, min(1))).toBe('confirmando');
  });

  it.each(['cobro.vencido', 'cobro.pagado'] as const)('%s, por su aviso: con su referencia y sin la marca', async (tipo) => {
    const c = await empieza();
    const [p] = await pagos(c.saleId);
    const datos = { referencia: 'ord_inventada3', montoCents: p.amountCents, moneda: 'MXN' };
    const confirmado = tipo === 'cobro.pagado' ? cobroEs({ estado: 'pagado', cobradoEn: min(1), ...datos }) : null;
    await db.transaction((tx) => aplicarAvisoTx(tx, { proveedor: 'conekta', aviso: avisoDe({ tipo, pagoId: p.id, ...datos }), confirmado }, min(1)));
    expect(await pagos(c.saleId)).toMatchObject([{ status: tipo === 'cobro.vencido' ? 'vencido' : 'pagado', providerRef: 'ord_inventada3', failureCode: null }]);
  });

  it('la consulta no halla la orden, o Conekta no contesta: la marca se queda', async () => {
    const c = await empieza();
    const [p] = await pagos(c.saleId);
    await consultarPago(db, p.id, min(1));
    expect(await estado(c.saleId, min(1))).toBe('correo_no_aceptado');
    await consultarPago(db, p.id, min(2), { conductor: { ...conekta.conductor, consultarCobro: async () => Promise.reject(new Error('sin red')) } });
    expect(await pagos(c.saleId)).toMatchObject([{ gatewayState: 'sin_respuesta', failureCode: 'datos' }]);
    expect(await estado(c.saleId, min(2))).toBe('correo_no_aceptado');
  });

  it('un rechazo de verdad por sus datos, sin referencia, y luego la consulta no halla la orden: no es la marca', async () => {
    await correo(BUENO);
    conekta.falla = 500;
    const c = await empieza();
    const [p] = await pagos(c.saleId);
    const aviso = avisoDe({ tipo: 'cobro.rechazado', pagoId: p.id, codigoFallo: 'datos', intento: 'chr_inventado2' });
    await db.transaction((tx) => aplicarAvisoTx(tx, { proveedor: 'conekta', aviso, confirmado: null }, min(1)));
    expect(await pagos(c.saleId)).toMatchObject([{ providerRef: null, gatewayState: 'rechazado', failureCode: 'datos' }]);
    await consultarPago(db, p.id, min(2));
    expect(await estado(c.saleId, min(2))).toBe('sin_abrir');
  });

  it('pasada la ventana de la clave, su cobro ya había muerto sin motivo: fallido, sin la marca como motivo', async () => {
    const c = await empieza();
    const [p] = await pagos(c.saleId);
    const k = conekta.conductor;
    const conductor = { ...k, capacidades: () => ({ ...k.capacidades(), ventanaClaveHoras: 0 }), consultarCobro: async () => cobroEs({ estado: 'fallido', referencia: 'ord_inventada4' }) };
    expect(await pedirCobro(db, p.id, min(1), { volverA: direccionDeCompra(c.saleId), conductor })).toBeNull();
    expect(await pagos(c.saleId)).toMatchObject([{ status: 'fallido', providerRef: 'ord_inventada4', failureCode: null }]);
  });
});

describe('La marca (correo-marca.ts)', () => {
  const p = { status: 'pendiente', providerRef: null, gatewayState: null, failureCode: 'datos' } as const;
  it('un rechazo de verdad, o uno en proceso, no es la marca: su motivo se queda', () => {
    expect(correoNoAceptado(p)).toBe(true);
    for (const gatewayState of ['rechazado', 'en_proceso'] as const) {
      expect(correoNoAceptado({ ...p, gatewayState })).toBe(false);
      expect(motivoGuardado({ ...p, gatewayState })).toBe('datos');
      expect(sinMarcaDeCorreo({ ...p, gatewayState })).toEqual({});
    }
  });
  it('se quita también de un pago que ya venció; ella solo la ve con el pago pendiente', () => {
    expect(sinMarcaDeCorreo({ ...p, status: 'vencido' })).toEqual({ failureCode: null });
    expect(correoNoAceptado({ ...p, status: 'vencido' })).toBe(false);
  });
});

/** Un POST que se queda en camino con el correo que ella tiene ahora; `soltar` lo deja contestar. */
async function enCamino(saleId: string, now: Date) {
  const [p] = await pagos(saleId);
  let abre!: () => void;
  const puerta = new Promise<void>((r) => (abre = r));
  let llego!: () => void;
  const salio = new Promise<void>((r) => (llego = r));
  conekta.antesDeContestar = () => (llego(), puerta);
  const va = pedirCobro(db, p.id, now, { volverA: direccionDeCompra(saleId) }).catch(() => 'no pasó' as const);
  await salio;
  conekta.antesDeContestar = null;
  return { p, soltar: () => (abre(), va) };
}
/** Una compra abierta sin marca ni aviso: la pasarela se cayó al pedirle el cobro. */
async function sinMarca() {
  conekta.falla = 500;
  return empieza();
}

describe('Dos intentos a la vez', () => {
  it('la venta vence con el POST en camino y llega el 200: vencido con su referencia, sin la marca', async () => {
    const c = await empieza();
    await correo(BUENO);
    const { p, soltar } = await enCamino(c.saleId, min(1));
    await db.update(payment).set({ status: 'vencido', closedAt: min(1) }).where(eq(payment.id, p.id));
    await soltar();
    expect(await pagos(c.saleId)).toMatchObject([{ status: 'vencido', providerRef: expect.stringMatching(/^ord_/), failureCode: null }]);
  });

  it('el 422 llega cuando el pago ya venció: ni marca ni aviso', async () => {
    const c = await sinMarca();
    const { p, soltar } = await enCamino(c.saleId, min(1));
    await db.update(payment).set({ status: 'vencido', closedAt: min(1) }).where(eq(payment.id, p.id));
    expect(await soltar()).toBe('no pasó');
    expect(await pagos(c.saleId)).toMatchObject([{ status: 'vencido', failureCode: null }]);
    expect(await avisos()).toHaveLength(0);
  });

  it('el 422 llega cuando otro intento ya abrió el cobro: ni marca ni aviso', async () => {
    const c = await sinMarca();
    const { soltar } = await enCamino(c.saleId, min(1));
    await correo(BUENO);
    expect(await reintentarCobro(db, sofia, c.saleId, min(1))).toEqual({ abierta: true });
    expect(await soltar()).toBe('no pasó');
    expect(await pagos(c.saleId)).toMatchObject([{ status: 'pendiente', failureCode: null, providerRef: expect.stringMatching(/^ord_/) }]);
    expect(await avisos()).toHaveLength(0);
  });

  it.each([
    ['cobro.en_proceso', 'en_proceso', null],
    ['cobro.rechazado', 'rechazado', 'fondos'],
  ] as const)('el 422 llega después de un %s sin referencia: no lo pisa ni avisa', async (tipo, gatewayState, codigoFallo) => {
    const c = await sinMarca();
    const { p, soltar } = await enCamino(c.saleId, min(1));
    await db.transaction((tx) => aplicarAvisoTx(tx, { proveedor: 'conekta', aviso: avisoDe({ tipo, pagoId: p.id, codigoFallo }), confirmado: null }, min(1)));
    expect(await soltar()).toBe('no pasó');
    expect(await pagos(c.saleId)).toMatchObject([{ providerRef: null, gatewayState, failureCode: codigoFallo }]);
    expect(await avisos()).toHaveLength(0);
  });

  it('con el correo malo: un pago, una marca y un aviso', async () => {
    const p = await pedido();
    const rs = await Promise.all([empezarCompra(db, sofia, p, T0), empezarCompra(db, sofia, p, T0)]);
    expect(rs.every((r) => r.ok && r.saleId === p.ventaId)).toBe(true);
    expect(await pagos(p.ventaId)).toMatchObject([{ status: 'pendiente', failureCode: 'datos' }]);
    expect(await avisos()).toHaveLength(1);
  });

  it('el 422 del correo viejo llega después de que el corregido ya abrió: no le pone la marca', async () => {
    const c = await empieza();
    const { soltar } = await enCamino(c.saleId, min(1));
    await correo(BUENO);
    expect(await reintentarCobro(db, sofia, c.saleId, min(1))).toEqual({ abierta: true });
    expect(await soltar()).toBe('no pasó');
    expect(await pagos(c.saleId)).toMatchObject([{ status: 'pendiente', failureCode: null, providerRef: expect.stringMatching(/^ord_/) }]);
    expect(await estado(c.saleId, min(1))).toBe('por_pagar_sin_lugar');
  });
});

describe('El aviso al estudio', () => {
  it('el texto exacto, sin leer, a la ficha de la alumna', async () => {
    await empieza();
    expect(await avisos()).toMatchObject([{ userId: recepcion, message: TEXTO, href: `/panel/alumnas?alumna=${sofia}`, readAt: null, actorId: null, createdAt: T0 }]);
  });

  it('lo recibe quien puede cobrar: activas, con puesto y con el permiso; ni la coach ni Soporte', async () => {
    const gerencia = (await makeEquipo(db, 'duena')).id;
    await makeEquipo(db, 'coach');
    await makeMember(db, { role: 'recepcion', active: false, permissions: ['paquetes.vender'] });
    await makeMember(db, { role: 'duena', support: true, permissions: ['paquetes.vender'] });
    await makeMember(db, { role: 'recepcion', permissions: ['alumnas.ver', 'paquetes.cortesia'] });
    const sinPuesto = await makeMember(db, { role: 'recepcion', permissions: ['paquetes.vender'] });
    await db.update(user).set({ role: null }).where(eq(user.id, sinPuesto.id)).catch(() => db.update(user).set({ active: false }).where(eq(user.id, sinPuesto.id)));
    const coachQueCobra = await makeMember(db, { role: 'coach', permissions: ['paquetes.vender'] });
    await empieza();
    expect((await avisos()).map((a) => a.userId).sort()).toEqual([recepcion, gerencia, coachQueCobra.id].sort());
  });

  it('una vez al día de Cancún por alumna; al otro día, otro; y otra alumna, el suyo', async () => {
    const noche = at('2027-01-12', '23:50');
    const a = await empieza(noche);
    await empieza(min(2, noche), '3');
    expect(await avisos()).toHaveLength(1);
    // Pasada la medianoche, el reloj o recargar no son un intento nuevo.
    const b = await empieza(min(5, noche), '3');
    expect(b.saleId).not.toBe(a.saleId);
    hora = min(15, noche);
    await runPagosTick(db, hora);
    expect(await avisos()).toHaveLength(1);
    // Un intento suyo del día 13, sí.
    await empieza(at('2027-01-13', '08:00'));
    expect(await avisos()).toHaveLength(2);
    const otra = await makeStudent(db, 'Regina');
    await db.update(student).set({ lastName: 'Peña', phone: '9985550102', email: "regina.o'hara@prueba.mx" }).where(eq(student.id, otra));
    await empieza(at('2027-01-13', '08:05'), '12', otra);
    expect((await avisos()).map((x) => x.message)).toContain('Regina no pudo pagar en línea: Conekta no acepta su correo');
    expect(await avisos()).toHaveLength(3);
  });

  it('que falle el aviso no rompe la compra; el siguiente intento lo vuelve a mandar', async () => {
    vi.mocked(notifyUsers).mockRejectedValueOnce(new Error('la base no contestó'));
    const c = await empieza();
    expect(await estado(c.saleId)).toBe('correo_no_aceptado');
    expect(await avisos()).toHaveLength(0);
    await vuelve(c.saleId, min(1));
    expect(await avisos()).toHaveLength(1);
  });

  it('nada de lo que se anota en el registro lleva su correo', async () => {
    await empieza();
    const dicho = vi.mocked(console.error).mock.calls.flat().map((x) => (x instanceof Error ? `${x.stack} ${JSON.stringify(x)}` : String(x))).join(' ');
    expect(dicho).not.toBe('');
    expect(dicho).not.toContain('peña');
    expect(dicho).not.toContain('@prueba.mx');
  });
});
