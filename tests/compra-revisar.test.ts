import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { gatewayEvent, payment, paymentHold, sale } from '@/db/schema';
import { addDays, studioDate } from '@/lib/booking/time';
import { CONSULTA_CADA_MS, revisarCompra, tomarTurnoDeConsulta } from '@/lib/compra/revisar';
import { direccionDeCompra } from '@/lib/pagos/reloj';
import { PasarelaLentaError } from '@/lib/pagos/tipos';
import { makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { cobroEs } from './helpers/avisos';
import { compraDePrueba } from './helpers/compra';
import { createTestDb } from './helpers/db';
import { pagoEnLineaPagadoDePrueba } from './helpers/dinero';
import { nuevoConductorFalso, type ConductorFalso } from './helpers/pagos-falso';

vi.mock('@/lib/compra/encender', () => ({ cobrarEnLineaActivo: async () => true }));

const SEG = 1000;
let db: Db;
let studio: Studio;
let ana: string;
let now: Date;
let pasarela: ConductorFalso;
beforeEach(async () => {
  vi.stubEnv('PAYMENTS_PROVIDER', 'simulado');
  vi.stubEnv('PAGOS_SIMULADO_LLAVE', 'k'.repeat(32));
  db = await createTestDb();
  studio = await makeStudio(db);
  ana = await makeStudent(db, 'Ana');
  now = new Date();
  pasarela = nuevoConductorFalso();
});
afterEach(() => vi.unstubAllEnvs());

const pagoDe = async (id: string) => (await db.select().from(payment).where(eq(payment.id, id)))[0];
const lugarDe = async (id: string) => (await db.select().from(paymentHold).where(eq(paymentHold.id, id)))[0];
/** Una compra por pagar con su cobro abierto y, si se pide, su lugar apartado hasta `hasta` (el de `compraDePrueba`, G1). */
async function porPagar(hasta?: Date) {
  const cls = await makeClass(db, studio, addDays(studioDate(now), 2), '18:00');
  const conLugar = hasta ? { classId: cls, reformerId: studio.reformers[0].id, lugar: { expiresAt: hasta } } : {};
  return compraDePrueba(db, { studentId: ana, typeKey: '12', now: new Date(now.getTime() - 5 * 60 * SEG), pendiente: { referencia: 'ch_ana' }, ...conLugar });
}

describe('revisarCompra: solo su dueña (spec 3b §11.2; caso 40)', () => {
  it('de otra alumna o con un id que no es uuid: null, sin preguntar a nadie', async () => {
    const bea = await makeStudent(db, 'Bea');
    const suya = await compraDePrueba(db, { studentId: bea, typeKey: '12', now, pendiente: { referencia: 'ch_bea' } });
    expect(await revisarCompra(db, ana, suya.saleId, now, { conductor: pasarela })).toBeNull();
    expect(await revisarCompra(db, ana, 'no-es-uuid', now, { conductor: pasarela })).toBeNull();
    expect(pasarela.consultarCobro).not.toHaveBeenCalled();
  });
});

describe('revisarCompra: pregunta a la pasarela (spec 3b §4)', () => {
  it('en proceso: lo anota y se ve «Confirmando», nunca «no se te cobró» (casos 3 y 11)', async () => {
    const c = await porPagar();
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'en_proceso', referencia: 'ch_ana' }));
    const vista = await revisarCompra(db, ana, c.saleId, now, { conductor: pasarela });
    expect(vista?.vista.estado).toBe('confirmando');
    expect(await pagoDe(c.paymentId!)).toMatchObject({ status: 'pendiente', gatewayState: 'en_proceso', checkedAt: now });
  });

  it('como mucho una vez cada 10 segundos por compra; entre una y otra contesta con lo guardado', async () => {
    const c = await porPagar();
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'en_proceso', referencia: 'ch_ana' }));
    await revisarCompra(db, ana, c.saleId, now, { conductor: pasarela });
    const casi = await revisarCompra(db, ana, c.saleId, new Date(now.getTime() + CONSULTA_CADA_MS - SEG), { conductor: pasarela });
    expect(casi?.vista.estado).toBe('confirmando');
    expect(pasarela.consultarCobro).toHaveBeenCalledTimes(1);
    await revisarCompra(db, ana, c.saleId, new Date(now.getTime() + CONSULTA_CADA_MS), { conductor: pasarela });
    expect(pasarela.consultarCobro).toHaveBeenCalledTimes(2);
  });

  // Tercera vuelta de Pago, 3: lo guardado puede ser de antes de mandar el pago; la pantalla no libera «Pagar» con eso.
  it('dice `sinTurno` cuando tocaba preguntar y otra llamada tenía el turno; con su turno, o si no había qué preguntar, no', async () => {
    const c = await porPagar();
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'pendiente', referencia: 'ch_ana' }));
    expect(await revisarCompra(db, ana, c.saleId, now, { conductor: pasarela })).not.toHaveProperty('sinTurno');
    const casi = await revisarCompra(db, ana, c.saleId, new Date(now.getTime() + SEG), { conductor: pasarela });
    expect(casi?.sinTurno).toBe(true);
    expect(casi?.vista.estado).toBe('por_pagar_sin_lugar');
    expect(await revisarCompra(db, ana, c.saleId, new Date(now.getTime() + CONSULTA_CADA_MS), { conductor: pasarela })).not.toHaveProperty('sinTurno');
    const bea = await makeStudent(db, 'Bea');
    const sinCobro = await compraDePrueba(db, { studentId: bea, typeKey: '12', now, pendiente: {} });
    expect(await revisarCompra(db, bea, sinCobro.saleId, now, { conductor: pasarela })).not.toHaveProperty('sinTurno');
  });

  // Revisión, hallazgo 8: el turno se toma en un solo UPDATE; el segundo dentro de los 10 s no lo consigue.
  it('tomarTurnoDeConsulta: uno solo cada 10 segundos, y nunca con el pago ya pagado', async () => {
    const c = await porPagar();
    expect(await tomarTurnoDeConsulta(db, c.paymentId, now)).toBe(true);
    expect(await tomarTurnoDeConsulta(db, c.paymentId, new Date(now.getTime() + CONSULTA_CADA_MS - 1))).toBe(false);
    expect(await tomarTurnoDeConsulta(db, c.paymentId, new Date(now.getTime() + CONSULTA_CADA_MS))).toBe(true);
    await pagoEnLineaPagadoDePrueba(db, { paymentId: c.paymentId, referencia: 'ch_ana', now });
    expect(await tomarTurnoDeConsulta(db, c.paymentId, new Date(now.getTime() + 5 * CONSULTA_CADA_MS))).toBe(false);
  });

  // Caso 3 (revisión, hallazgo 45): se va la señal antes de la respuesta y recarga. Sin respuesta y con referencia:
  // «Confirmando» y sin la pieza aunque la pida, nunca el formulario otra vez; cuando contesta, pagada.
  it('caso 3: la pasarela no contesta al recargar: «Confirmando» sin pieza; luego, pagada', async () => {
    const c = await porPagar();
    pasarela.consultarCobro.mockRejectedValueOnce(new PasarelaLentaError(10_000));
    const recarga = await revisarCompra(db, ana, c.saleId, now, { conductor: pasarela, conPieza: true });
    expect(recarga?.vista.estado).toBe('confirmando');
    expect(recarga?.pantalla).toBeNull();
    expect(pasarela.pantallaDeCobro).not.toHaveBeenCalled();
    pasarela.consultarCobro.mockResolvedValueOnce(cobroEs({ estado: 'pagado', referencia: 'ch_ana', montoCents: c.totalCents, moneda: 'MXN', cobradoEn: now }));
    const luego = await revisarCompra(db, ana, c.saleId, new Date(now.getTime() + CONSULTA_CADA_MS), { conductor: pasarela, conPieza: true });
    expect(luego?.vista.estado).toBe('pagada_sin_clase');
  });

  it('pagado: lo aplica por el camino de un aviso (`consulta:<pago>`) y ya no vuelve a preguntar (caso 44)', async () => {
    const c = await porPagar();
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'pagado', referencia: 'ch_ana', montoCents: c.totalCents, moneda: 'MXN', cobradoEn: now }));
    const vista = await revisarCompra(db, ana, c.saleId, now, { conductor: pasarela });
    expect(vista?.vista.estado).toBe('pagada_sin_clase');
    expect(vista?.pantalla).toBeNull();
    expect((await db.select().from(sale).where(eq(sale.id, c.saleId)))[0].status).toBe('pagada');
    expect(await db.select({ id: gatewayEvent.id }).from(gatewayEvent).where(eq(gatewayEvent.eventId, `consulta:${c.paymentId}`))).toHaveLength(1);
    await revisarCompra(db, ana, c.saleId, new Date(now.getTime() + 60 * SEG), { conductor: pasarela });
    expect(pasarela.consultarCobro).toHaveBeenCalledTimes(1);
  });

  // T12 (R15 del plan): la venta cancelada con su pago ya `pagado` y marcado de más (lo escribe la rama del panel): un pago
  // pagado no da turno, así que no pregunta, y devuelve «Este pago sí se cobró».
  it('cancelada con su pago cobrado de más: no pregunta y se ve cobrada de más', async () => {
    const c = await compraDePrueba(db, { studentId: ana, typeKey: '12', now: new Date(now.getTime() - 40 * 60 * SEG), status: 'cancelada', pendiente: { referencia: 'ch_demas' } });
    await pagoEnLineaPagadoDePrueba(db, { paymentId: c.paymentId, excess: true, now: new Date(now.getTime() - 20 * 60 * SEG) });
    const r = await revisarCompra(db, ana, c.saleId, now, { conductor: pasarela });
    expect(r?.vista).toMatchObject({ estado: 'cobrada_de_mas', devolverCents: 210_000 });
    expect(pasarela.consultarCobro).not.toHaveBeenCalled();
  });

  it('sin cobro abierto (no se abrió el pago): no pregunta', async () => {
    const c = await compraDePrueba(db, { studentId: ana, typeKey: '12', now, pendiente: {} });
    expect((await revisarCompra(db, ana, c.saleId, now, { conductor: pasarela }))?.vista.estado).toBe('sin_abrir');
    expect(pasarela.consultarCobro).not.toHaveBeenCalled();
  });

  it('compra cerrada cuya última respuesta fue «en proceso»: sigue preguntando y se ve «Confirmando»', async () => {
    const c = await compraDePrueba(db, { studentId: ana, typeKey: '12', now: new Date(now.getTime() - 40 * 60 * SEG), minutos: 30, status: 'vencida', pendiente: { referencia: 'ch_ana' } });
    await db.update(payment).set({ status: 'vencido', closedAt: new Date(now.getTime() - 10 * 60 * SEG), gatewayState: 'en_proceso' }).where(eq(payment.id, c.paymentId!));
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'en_proceso', referencia: 'ch_ana' }));
    expect((await revisarCompra(db, ana, c.saleId, now, { conductor: pasarela }))?.vista.estado).toBe('confirmando');
    expect(pasarela.consultarCobro).toHaveBeenCalledTimes(1);
  });

  // Segunda vuelta de la revisión de K2 (decisión 15): un vencido se consulta con `consultarVencido`; si su cobro sigue
  // vivo allá, se pide cancelar (antes la consulta borraba la marca y nadie lo volvía a cancelar).
  async function cerradaConVencido() {
    const c = await compraDePrueba(db, { studentId: ana, typeKey: '12', now: new Date(now.getTime() - 40 * 60 * SEG), minutos: 30, status: 'vencida', pendiente: { referencia: 'ch_ana' } });
    await db.update(payment).set({ status: 'vencido', closedAt: new Date(now.getTime() - 10 * 60 * SEG), gatewayState: 'sin_respuesta' }).where(eq(payment.id, c.paymentId!));
    return c;
  }

  it('compra cerrada con un vencido marcado cuyo cobro sigue vivo: pide cancelarlo, y la marca se va', async () => {
    const c = await cerradaConVencido();
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'pendiente', referencia: 'ch_ana' }));
    await revisarCompra(db, ana, c.saleId, now, { conductor: pasarela });
    expect(pasarela.cancelarCobro).toHaveBeenCalledWith('ch_ana');
    expect(await pagoDe(c.paymentId!)).toMatchObject({ status: 'vencido', gatewayState: 'no_pagado' });
  });

  it('compra cerrada con un vencido marcado que ya murió allá: no pide cancelar', async () => {
    const c = await cerradaConVencido();
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'vencido', referencia: 'ch_ana' }));
    await revisarCompra(db, ana, c.saleId, now, { conductor: pasarela });
    expect(pasarela.cancelarCobro).not.toHaveBeenCalled();
    expect(await pagoDe(c.paymentId!)).toMatchObject({ status: 'vencido', gatewayState: 'no_pagado' });
  });

  it('compra cerrada con un vencido vivo cuya cancelación no se confirma: queda marcado y se ve «Confirmando»', async () => {
    const c = await cerradaConVencido();
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'pendiente', referencia: 'ch_ana' }));
    pasarela.cancelarCobro.mockResolvedValueOnce(false);
    expect((await revisarCompra(db, ana, c.saleId, now, { conductor: pasarela }))?.vista.estado).toBe('confirmando');
    expect(await pagoDe(c.paymentId!)).toMatchObject({ status: 'vencido', gatewayState: 'sin_respuesta' });
  });
});

// Fable 3, IMPORTANTE 2 de la revisión de F1 (MENOR 5 de la segunda vuelta): la pantalla y «revisar» miraban solo el último
// pago. P1 se rechazó, «Intentar otra vez» lo venció sin confirmar su cancelación (marcado) y abrió P2; la venta venció y
// la cancelación de P2 sí se confirmó. «Revisar» pregunta por P1, con su turno de 10 s, y lo aplica o lo cierra como siempre.
describe('revisarCompra: compra cerrada con un pago anterior en el aire', () => {
  async function cerradaConP1EnElAire(status: 'vencida' | 'cancelada' = 'vencida') {
    const c = await compraDePrueba(db, { studentId: ana, typeKey: '12', now: new Date(now.getTime() - 40 * 60 * SEG), minutos: 30, status, pendiente: { referencia: 'ch_p1' } });
    await db.update(payment).set({ status: 'vencido', closedAt: new Date(now.getTime() - 35 * 60 * SEG), gatewayState: 'sin_respuesta', checkedAt: new Date(now.getTime() - 20 * 60 * SEG) }).where(eq(payment.id, c.paymentId));
    const [p2] = await db
      .insert(payment)
      .values({
        saleId: c.saleId, method: 'en_linea', amountCents: c.totalCents, status: 'vencido', provider: 'simulado', providerRef: 'ch_p2', excess: false,
        gatewayState: 'no_pagado', createdAt: new Date(now.getTime() - 35 * 60 * SEG), closedAt: new Date(now.getTime() - 10 * 60 * SEG),
      })
      .returning({ id: payment.id });
    return { ...c, p2: p2.id };
  }
  const responde = (porRef: Record<string, Parameters<typeof cobroEs>[0]>) =>
    pasarela.consultarCobro.mockImplementation(async ({ referencia }) => cobroEs(porRef[referencia ?? ''] ?? { estado: 'no_existe' }));

  it('pregunta por P1 (no por el último) y, si dice pagado, lo aplica como siempre', async () => {
    const c = await cerradaConP1EnElAire();
    responde({ ch_p1: { estado: 'pagado', referencia: 'ch_p1', montoCents: c.totalCents, moneda: 'MXN', cobradoEn: new Date(now.getTime() - 30 * 60 * SEG) } });
    const vista = await revisarCompra(db, ana, c.saleId, now, { conductor: pasarela });
    expect(pasarela.consultarCobro).toHaveBeenCalledTimes(1);
    expect(pasarela.consultarCobro).toHaveBeenCalledWith({ referencia: 'ch_p1', pagoId: c.paymentId });
    expect((await pagoDe(c.paymentId)).status).toBe('pagado');
    expect((await db.select().from(sale).where(eq(sale.id, c.saleId)))[0].status).toBe('pagada');
    expect(vista?.vista.estado).toBe('pagada_sin_clase');
  });

  it('P1 ya murió allá: la marca se va y la pantalla pasa a cerrada', async () => {
    const c = await cerradaConP1EnElAire('cancelada');
    responde({ ch_p1: { estado: 'vencido', referencia: 'ch_p1' } });
    const vista = await revisarCompra(db, ana, c.saleId, now, { conductor: pasarela });
    expect(pasarela.consultarCobro).toHaveBeenCalledWith({ referencia: 'ch_p1', pagoId: c.paymentId });
    expect(pasarela.cancelarCobro).not.toHaveBeenCalled();
    expect(await pagoDe(c.paymentId)).toMatchObject({ status: 'vencido', gatewayState: 'no_pagado' });
    expect(vista?.vista.estado).toBe('cerrada');
  });

  it('P1 sigue vivo y su cancelación se confirma: cerrada; si no se confirma, sigue «Confirmando»', async () => {
    const c = await cerradaConP1EnElAire();
    responde({ ch_p1: { estado: 'pendiente', referencia: 'ch_p1' } });
    pasarela.cancelarCobro.mockResolvedValueOnce(false);
    expect((await revisarCompra(db, ana, c.saleId, now, { conductor: pasarela }))?.vista.estado).toBe('confirmando');
    expect(pasarela.cancelarCobro).toHaveBeenCalledWith('ch_p1');
    expect(await pagoDe(c.paymentId)).toMatchObject({ status: 'vencido', gatewayState: 'sin_respuesta' });
    const luego = new Date(now.getTime() + CONSULTA_CADA_MS);
    expect((await revisarCompra(db, ana, c.saleId, luego, { conductor: pasarela }))?.vista.estado).toBe('cerrada');
    expect(pasarela.cancelarCobro).toHaveBeenCalledTimes(2);
    expect(await pagoDe(c.paymentId)).toMatchObject({ status: 'vencido', gatewayState: 'no_pagado' });
  });

  it('una vez cada 10 s: dentro del turno no vuelve a preguntar y sigue «Confirmando»', async () => {
    const c = await cerradaConP1EnElAire();
    responde({ ch_p1: { estado: 'en_proceso', referencia: 'ch_p1' } });
    expect((await revisarCompra(db, ana, c.saleId, now, { conductor: pasarela }))?.vista.estado).toBe('confirmando');
    expect((await revisarCompra(db, ana, c.saleId, new Date(now.getTime() + CONSULTA_CADA_MS - SEG), { conductor: pasarela }))?.vista.estado).toBe('confirmando');
    expect(pasarela.consultarCobro).toHaveBeenCalledTimes(1);
    expect(await pagoDe(c.p2)).toMatchObject({ status: 'vencido', gatewayState: 'no_pagado' });
  });
});

// T10 (tercera vuelta de F1, MENOR 2): un vencido marcado sin referencia cuenta en `pagoEnElAire` sin tope, pero «revisar»
// solo preguntaba con referencia y `seguimiento` deja de preguntar a las 24 h de la venta: la compra decía «Confirmando»
// para siempre. Pasadas esas 24 h, «revisar» lo consulta por el id del pago, con su turno y por `consultarVencido`; la
// marca solo se va con lo que diga la pasarela.
describe('revisarCompra: vencido marcado sin referencia, pasadas las 24 h del seguimiento (T10)', () => {
  const HORA = 60 * 60 * SEG;
  /** Venta vencida hace `horas` (desde su `expires_at`), con su pago vencido, marcado `sin_respuesta` y sin referencia. */
  async function sinReferencia(horas: number) {
    const c = await compraDePrueba(db, { studentId: ana, typeKey: '12', now: new Date(now.getTime() - horas * HORA - 30 * 60 * SEG), minutos: 30, status: 'vencida', pendiente: {} });
    await db.update(payment).set({ status: 'vencido', closedAt: c.expiresAt, gatewayState: 'sin_respuesta', checkedAt: new Date(now.getTime() - 2 * HORA) }).where(eq(payment.id, c.paymentId));
    expect((await pagoDe(c.paymentId)).providerRef).toBeNull();
    return c;
  }

  it('la pasarela halla su cobro vivo y confirma la cancelación: se desmarca y la compra deja de decir «Confirmando»', async () => {
    const c = await sinReferencia(25);
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'pendiente', referencia: 'ch_hallada' }));
    const vista = await revisarCompra(db, ana, c.saleId, now, { conductor: pasarela });
    expect(pasarela.consultarCobro).toHaveBeenCalledWith({ referencia: undefined, pagoId: c.paymentId });
    expect(pasarela.cancelarCobro).toHaveBeenCalledWith('ch_hallada');
    expect(await pagoDe(c.paymentId)).toMatchObject({ status: 'vencido', gatewayState: 'no_pagado', providerRef: 'ch_hallada' });
    expect(vista?.vista.estado).toBe('cerrada');
  });

  it('la pasarela dice que su cobro ya murió: se desmarca sin pedir cancelar', async () => {
    const c = await sinReferencia(25);
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'vencido', referencia: 'ch_hallada' }));
    expect((await revisarCompra(db, ana, c.saleId, now, { conductor: pasarela }))?.vista.estado).toBe('cerrada');
    expect(pasarela.cancelarCobro).not.toHaveBeenCalled();
    expect(await pagoDe(c.paymentId)).toMatchObject({ status: 'vencido', gatewayState: 'no_pagado' });
  });

  it('la pasarela dice pagado (antes de vencer la compra): lo aplica por el camino de un aviso y la compra queda pagada', async () => {
    const c = await sinReferencia(25);
    const cobradoEn = new Date(c.expiresAt.getTime() - 5 * 60 * SEG);
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'pagado', referencia: 'ch_hallada', montoCents: c.totalCents, moneda: 'MXN', cobradoEn }));
    const vista = await revisarCompra(db, ana, c.saleId, now, { conductor: pasarela });
    expect(pasarela.consultarCobro).toHaveBeenCalledTimes(1);
    expect((await db.select().from(gatewayEvent).where(eq(gatewayEvent.eventId, `consulta:${c.paymentId}`)))).toHaveLength(1);
    expect(await pagoDe(c.paymentId)).toMatchObject({ status: 'pagado' });
    expect((await db.select().from(sale).where(eq(sale.id, c.saleId)))[0].status).toBe('pagada');
    expect(vista?.vista.estado).toBe('pagada_sin_clase');
  });

  it('en el límite exacto (`expires_at` = ahora − 24 h) ya no lo sigue `seguimiento`: pregunta', async () => {
    const c = await sinReferencia(24);
    expect(c.expiresAt.getTime()).toBe(now.getTime() - 24 * HORA);
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'en_proceso' }));
    expect((await revisarCompra(db, ana, c.saleId, now, { conductor: pasarela }))?.vista.estado).toBe('confirmando');
    expect(pasarela.consultarCobro).toHaveBeenCalledWith({ referencia: undefined, pagoId: c.paymentId });
  });

  it('sin respuesta, con error o con su cancelación sin confirmar: sigue marcado y «Confirmando»', async () => {
    const c = await sinReferencia(25);
    pasarela.consultarCobro.mockRejectedValueOnce(new PasarelaLentaError(10_000));
    expect((await revisarCompra(db, ana, c.saleId, now, { conductor: pasarela }))?.vista.estado).toBe('confirmando');
    expect(await pagoDe(c.paymentId)).toMatchObject({ status: 'vencido', gatewayState: 'sin_respuesta' });

    // Vivo, pero sin referencia ni hallada: no hay con qué cancelarlo.
    let t = new Date(now.getTime() + CONSULTA_CADA_MS);
    pasarela.consultarCobro.mockResolvedValueOnce(cobroEs({ estado: 'pendiente' }));
    expect((await revisarCompra(db, ana, c.saleId, t, { conductor: pasarela }))?.vista.estado).toBe('confirmando');
    expect(pasarela.cancelarCobro).not.toHaveBeenCalled();
    expect(await pagoDe(c.paymentId)).toMatchObject({ status: 'vencido', gatewayState: 'sin_respuesta' });

    // Vivo con la referencia hallada, y la cancelación no se confirma.
    t = new Date(t.getTime() + CONSULTA_CADA_MS);
    pasarela.consultarCobro.mockResolvedValueOnce(cobroEs({ estado: 'pendiente', referencia: 'ch_hallada' }));
    pasarela.cancelarCobro.mockResolvedValueOnce(false);
    expect((await revisarCompra(db, ana, c.saleId, t, { conductor: pasarela }))?.vista.estado).toBe('confirmando');
    expect(await pagoDe(c.paymentId)).toMatchObject({ status: 'vencido', gatewayState: 'sin_respuesta' });

    // En proceso allá: sigue en el aire.
    t = new Date(t.getTime() + CONSULTA_CADA_MS);
    pasarela.consultarCobro.mockResolvedValueOnce(cobroEs({ estado: 'en_proceso', referencia: 'ch_hallada' }));
    expect((await revisarCompra(db, ana, c.saleId, t, { conductor: pasarela }))?.vista.estado).toBe('confirmando');
    expect((await pagoDe(c.paymentId)).gatewayState).toBe('en_proceso');
    expect(pasarela.consultarCobro).toHaveBeenCalledTimes(4);
  });

  it('dentro de las 24 h no pregunta (lo sigue `seguimiento`) y sigue «Confirmando»', async () => {
    const c = await sinReferencia(23);
    expect((await revisarCompra(db, ana, c.saleId, now, { conductor: pasarela }))?.vista.estado).toBe('confirmando');
    expect(pasarela.consultarCobro).not.toHaveBeenCalled();
    expect(await pagoDe(c.paymentId)).toMatchObject({ status: 'vencido', gatewayState: 'sin_respuesta' });
  });

  it('una vez cada 10 s (el turno): la segunda revisión dentro del turno no pregunta', async () => {
    const c = await sinReferencia(25);
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'en_proceso' }));
    await revisarCompra(db, ana, c.saleId, now, { conductor: pasarela });
    await revisarCompra(db, ana, c.saleId, new Date(now.getTime() + CONSULTA_CADA_MS - SEG), { conductor: pasarela });
    expect(pasarela.consultarCobro).toHaveBeenCalledTimes(1);
  });

  it('un vencido sin referencia y sin marca no se consulta', async () => {
    const c = await sinReferencia(25);
    await db.update(payment).set({ gatewayState: 'no_pagado' }).where(eq(payment.id, c.paymentId));
    expect((await revisarCompra(db, ana, c.saleId, now, { conductor: pasarela }))?.vista.estado).toBe('cerrada');
    expect(pasarela.consultarCobro).not.toHaveBeenCalled();
  });
});

describe('revisarCompra: el lugar en cero (spec 3b §5.6)', () => {
  it('sin pagar: el lugar pasa a vencido por tiempo, la compra sigue abierta y dice por qué lo perdió', async () => {
    const c = await porPagar(new Date(now.getTime() - SEG));
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'pendiente', referencia: 'ch_ana' }));
    const vista = await revisarCompra(db, ana, c.saleId, now, { conductor: pasarela });
    expect(await lugarDe(c.holdId!)).toMatchObject({ status: 'vencido', closeReason: 'tiempo' });
    expect(vista?.vista).toMatchObject({ estado: 'por_pagar_sin_lugar', porQuePerdio: 'tiempo' });
    expect((await db.select().from(sale).where(eq(sale.id, c.saleId)))[0].status).toBe('abierta');
  });

  it('con el pago en proceso espera hasta 2 minutos más; después, vencido', async () => {
    const c = await porPagar(new Date(now.getTime() - 60 * SEG));
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'en_proceso', referencia: 'ch_ana' }));
    await revisarCompra(db, ana, c.saleId, now, { conductor: pasarela });
    expect((await lugarDe(c.holdId!)).status).toBe('apartado');
    await revisarCompra(db, ana, c.saleId, new Date(now.getTime() + 61 * SEG), { conductor: pasarela });
    expect(await lugarDe(c.holdId!)).toMatchObject({ status: 'vencido', closeReason: 'tiempo' });
  });

  it('la pasarela no contesta: también espera los 2 minutos', async () => {
    const c = await porPagar(new Date(now.getTime() - SEG));
    pasarela.consultarCobro.mockRejectedValue(new PasarelaLentaError(10_000));
    await revisarCompra(db, ana, c.saleId, now, { conductor: pasarela });
    expect((await lugarDe(c.holdId!)).status).toBe('apartado');
    expect((await pagoDe(c.paymentId!)).gatewayState).toBe('sin_respuesta');
  });

  // Revisión, hallazgo 9: la respuesta guardada pudo pedirse antes del cero (y la alumna pagar después). Sin turno no se
  // cierra; se cierra con la respuesta que pide ella misma, ya pasado el cero.
  it('con una respuesta guardada de hace menos de 10 s: no cierra con ella; cierra con la que pide en su turno', async () => {
    const c = await porPagar(new Date(now.getTime() - SEG));
    await db.update(payment).set({ gatewayState: 'no_pagado', checkedAt: new Date(now.getTime() - 3 * SEG) }).where(eq(payment.id, c.paymentId));
    await revisarCompra(db, ana, c.saleId, now, { conductor: pasarela });
    expect((await lugarDe(c.holdId!)).status).toBe('apartado');
    expect(pasarela.consultarCobro).not.toHaveBeenCalled();
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'pendiente', referencia: 'ch_ana' }));
    await revisarCompra(db, ana, c.saleId, new Date(now.getTime() + 7 * SEG), { conductor: pasarela });
    expect(pasarela.consultarCobro).toHaveBeenCalledTimes(1);
    expect(await lugarDe(c.holdId!)).toMatchObject({ status: 'vencido', closeReason: 'tiempo' });
  });

  // Fable 5 (F1), como `lugares` (decisión 17): un pago anterior de esta venta, `vencido` y marcado en proceso o sin
  // respuesta, puede entrar todavía. Con el último `no_pagado`, el lugar espera igual sus 2 minutos; después, vencido.
  it.each(['en_proceso', 'sin_respuesta'] as const)('con un pago anterior vencido marcado %s: espera los 2 minutos aunque el último diga no pagado', async (quedo) => {
    const c = await porPagar(new Date(now.getTime() - SEG));
    // El pago 1 venció con su cancelación sin confirmar («Intentar otra vez»); el pendiente de ahora es el pago 2.
    await db.update(payment).set({ status: 'vencido', closedAt: new Date(now.getTime() - 2 * 60 * SEG), gatewayState: quedo }).where(eq(payment.id, c.paymentId));
    await db.insert(payment).values({ saleId: c.saleId, method: 'en_linea', amountCents: c.totalCents, status: 'pendiente', provider: 'simulado', providerRef: 'ch_ana_2', excess: false, createdAt: new Date(now.getTime() - 2 * 60 * SEG) });
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'pendiente', referencia: 'ch_ana_2' }));
    await revisarCompra(db, ana, c.saleId, now, { conductor: pasarela });
    expect(pasarela.consultarCobro).toHaveBeenCalledWith({ referencia: 'ch_ana_2', pagoId: expect.any(String) });
    expect((await lugarDe(c.holdId!)).status).toBe('apartado');
    // Pasada la gracia, uno por turno (R35): primero el anterior, y con la respuesta del de ahora se cierra.
    await revisarCompra(db, ana, c.saleId, new Date(now.getTime() + 2 * 60 * SEG), { conductor: pasarela });
    expect(pasarela.consultarCobro).toHaveBeenLastCalledWith({ referencia: 'ch_ana', pagoId: c.paymentId });
    expect((await lugarDe(c.holdId!)).status).toBe('apartado');
    await revisarCompra(db, ana, c.saleId, new Date(now.getTime() + 2 * 60 * SEG + 1000), { conductor: pasarela });
    expect(await lugarDe(c.holdId!)).toMatchObject({ status: 'vencido', closeReason: 'tiempo' });
  });

  it('con tiempo: no toca el lugar', async () => {
    const hasta = new Date(now.getTime() + 5 * 60 * SEG);
    const c = await porPagar(hasta);
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'pendiente', referencia: 'ch_ana' }));
    const vista = await revisarCompra(db, ana, c.saleId, now, { conductor: pasarela });
    expect(vista?.vista.estado).toBe('por_pagar_con_lugar');
    expect(vista?.lugar).toEqual({ reformerNumber: 1, hasta });
  });
});

describe('la pieza de la pasarela (decisión 5 del plan; solo con conPieza, revisión, hallazgo 10)', () => {
  it('por pagar con su cobro abierto y conPieza: la pide otra vez con la dirección de la compra', async () => {
    const c = await porPagar();
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'pendiente', referencia: 'ch_ana' }));
    const vista = await revisarCompra(db, ana, c.saleId, now, { conductor: pasarela, conPieza: true });
    expect(pasarela.pantallaDeCobro).toHaveBeenCalledWith('ch_ana', direccionDeCompra(c.saleId));
    expect(vista?.pantalla).toEqual({ tipo: 'redirigir', url: `https://pasarela.falsa/ch_ana?volver=${encodeURIComponent(direccionDeCompra(c.saleId))}` });
  });

  // La revisión de cada pocos segundos (`revisarCompraAccion`) no la pide: la pieza ya está en la página.
  it('sin conPieza: no la pide a la pasarela', async () => {
    const c = await porPagar();
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'pendiente', referencia: 'ch_ana' }));
    const vista = await revisarCompra(db, ana, c.saleId, now, { conductor: pasarela });
    expect(vista?.vista.estado).toBe('por_pagar_sin_lugar');
    expect(vista?.pantalla).toBeNull();
    expect(pasarela.pantallaDeCobro).not.toHaveBeenCalled();
  });

  it('«No pasó» con una pasarela que no reintenta en el mismo cobro: sin pieza («Intentar otra vez» abre otro)', async () => {
    const c = await porPagar();
    // «No pasó» es `gateway_state = 'rechazado'` con su motivo (G2, `estado.ts`); la pasarela lo sigue diciendo al consultar.
    await db.update(payment).set({ gatewayState: 'rechazado', failureCode: 'fondos' }).where(eq(payment.id, c.paymentId!));
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'pendiente', referencia: 'ch_ana', codigoFallo: 'fondos' }));
    const vista = await revisarCompra(db, ana, c.saleId, now, { conductor: pasarela, conPieza: true });
    expect(vista?.vista.estado).toBe('no_paso');
    expect(vista?.pantalla).toBeNull();
  });

  it('si la pasarela no da la pieza: null, y la compra se enseña igual', async () => {
    const c = await porPagar();
    pasarela.consultarCobro.mockResolvedValue(cobroEs({ estado: 'pendiente', referencia: 'ch_ana' }));
    pasarela.pantallaDeCobro.mockRejectedValue(new PasarelaLentaError(10_000));
    const vista = await revisarCompra(db, ana, c.saleId, now, { conductor: pasarela, conPieza: true });
    expect(vista?.vista.estado).toBe('por_pagar_sin_lugar');
    expect(vista?.pantalla).toBeNull();
  });
});
