import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { booking, classSession, payment, paymentHold, reformer, refund, waitlistEntry } from '@/db/schema';
import { book } from '@/lib/booking/book';
import { cancelBooking } from '@/lib/booking/cancel';
import { grantPackage } from '@/lib/booking/packages';
import { addDays, studioDate } from '@/lib/booking/time';
import { compraParaAlumna } from '@/lib/compra/leer';
import { SISTEMA, alumna, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { compraDePrueba, pagarCompraDePrueba } from './helpers/compra';
import { createTestDb } from './helpers/db';
import { pagoEnLineaPagadoDePrueba, reembolsoPasarelaDePrueba, rehacerDePrueba } from './helpers/dinero';
import { intentoDePrueba } from './helpers/dinero-filas';
import { nuevoConductorFalso } from './helpers/pagos-falso';

vi.mock('@/lib/compra/encender', () => ({ cobrarEnLineaActivo: async () => true }));

const MIN = 60_000;
let db: Db;
let studio: Studio;
let ana: string;
let now: Date;
beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  ana = await makeStudent(db, 'Ana');
  now = new Date();
});

const hace = (min: number) => new Date(now.getTime() - min * MIN);

describe('compraParaAlumna: solo su dueña (spec 3b §11.2; casos 39 y 40)', () => {
  it('la de otra alumna, un id que no es uuid o uno que no existe: null', async () => {
    const bea = await makeStudent(db, 'Bea');
    const { saleId } = await compraDePrueba(db, { studentId: bea, typeKey: '12', now, pendiente: { referencia: 'ch_bea' } });
    expect(await compraParaAlumna(db, ana, saleId, now)).toBeNull();
    expect(await compraParaAlumna(db, ana, 'no-es-uuid', now)).toBeNull();
    expect(await compraParaAlumna(db, ana, '00000000-0000-4000-8000-000000000000', now)).toBeNull();
  });

  // Caso 40, segunda mitad (revisión, hallazgo 45): la suya, después de rehacerse, dice que se anuló y no enseña nada de la
  // venta nueva. `leer.ts` no sigue `replaced_by`; el recibo de una rehecha para otra alumna es de su tarea («a ella le sale
  // anulada»). En la prueba se rehace para ella misma: `sale.student_id` no cambia y `rehacerDePrueba` la deja a ella.
  it('la suya ya rehecha: anulada, sin datos de la venta nueva; a otra alumna, null', async () => {
    const bea = await makeStudent(db, 'Bea');
    const c = await compraDePrueba(db, { studentId: ana, typeKey: '12', now: hace(10), pendiente: { referencia: 'ch_ana' } });
    await pagoEnLineaPagadoDePrueba(db, { paymentId: c.paymentId, referencia: 'ch_ana', now: hace(9) });
    const nueva = await rehacerDePrueba(db, { saleId: c.saleId, typeKey: '12', now: hace(5) });
    const vista = await compraParaAlumna(db, ana, c.saleId, now);
    expect(vista).toMatchObject({ vista: { estado: 'anulada' } });
    expect(JSON.stringify(vista)).not.toContain(nueva.saleId);
    expect(await compraParaAlumna(db, bea, c.saleId, now)).toBeNull();
    // La venta nueva es de caja: no es una compra en línea que se vea aquí.
    expect(await compraParaAlumna(db, ana, nueva.saleId, now)).toBeNull();
  });
});

describe('compraParaAlumna: lo que enseña (spec 3b §4)', () => {
  it('por pagar sin lugar: su paquete de la copia, el total de la venta, sin clase y sin pieza todavía (la pone K3)', async () => {
    const { saleId, expiresAt } = await compraDePrueba(db, { studentId: ana, typeKey: '12', now, pendiente: { referencia: 'ch_ana' } });
    const c = await compraParaAlumna(db, ana, saleId, now);
    expect(c).toEqual({
      saleId,
      vista: expect.objectContaining({ estado: 'por_pagar_sin_lugar', lugarHasta: null }),
      paquete: { name: '12 clases', classes: 12, validityDays: 30 },
      totalCents: 210000,
      empiezaEnFila: false,
      clase: null,
      lugar: null,
      pantalla: null,
      pagoId: expect.any(String),
      ofertaHasta: null,
      ofertaReformer: null,
      reformerCambio: null,
      vence: expiresAt,
      eleccion: { typeId: expect.any(String), precioVistoCents: 210000, reformerId: null, reformerNumber: null, claseVista: null },
      coach: null,
    });
  });

  it('por pagar sin lugar y con conPieza: la pieza de su cobro (K3)', async () => {
    const { saleId } = await compraDePrueba(db, { studentId: ana, typeKey: '12', now, pendiente: { referencia: 'ch_ana' } });
    const c = await compraParaAlumna(db, ana, saleId, now, { conductor: nuevoConductorFalso(), conPieza: true });
    expect(c?.pantalla).toEqual({ tipo: 'redirigir', url: expect.stringContaining('ch_ana') });
  });

  it('`pagoId`: el pago que espera; ninguno si ya se venció', async () => {
    const { saleId } = await compraDePrueba(db, { studentId: ana, typeKey: '12', now, pendiente: { referencia: 'ch_ana' } });
    const [pago] = await db.select({ id: payment.id }).from(payment).where(eq(payment.saleId, saleId));
    expect((await compraParaAlumna(db, ana, saleId, now))?.pagoId).toBe(pago.id);
    await db.update(payment).set({ status: 'vencido', closedAt: now }).where(eq(payment.id, pago.id));
    expect((await compraParaAlumna(db, ana, saleId, now))?.pagoId).toBeNull();
  });

  it('sin referencia de la pasarela: no se abrió el pago', async () => {
    const { saleId } = await compraDePrueba(db, { studentId: ana, typeKey: '12', now, pendiente: {} });
    expect((await compraParaAlumna(db, ana, saleId, now))?.vista.estado).toBe('sin_abrir');
  });

  it('con su lugar apartado: la clase con su coach, el número del reformer y hasta cuándo', async () => {
    const cls = await makeClass(db, studio, addDays(studioDate(now), 2), '18:00');
    const r3 = studio.reformers[2];
    const hasta = new Date(now.getTime() + 10 * MIN);
    // `compraDePrueba` (G1) aparta el lugar solo: con clase y reformer, uno `apartado`; aquí con su hora.
    const { saleId } = await compraDePrueba(db, { studentId: ana, typeKey: '12', now, classId: cls, reformerId: r3.id, pendiente: { referencia: 'ch_ana' }, lugar: { expiresAt: hasta } });
    const c = await compraParaAlumna(db, ana, saleId, now);
    expect(c?.vista).toMatchObject({ estado: 'por_pagar_con_lugar', lugarHasta: hasta });
    expect(c?.clase).toEqual({ id: cls, startsAt: expect.any(Date), coach: 'Gaby' });
    expect(c?.lugar).toEqual({ reformerNumber: 3, hasta });
  });

  it('lo que eligió y la coach, en la misma lectura (M5, R12): paquete, precio visto, reformer y la hora de la clase que vio', async () => {
    const cls = await makeClass(db, studio, addDays(studioDate(now), 2), '18:00');
    const r3 = studio.reformers[2];
    const { saleId } = await compraDePrueba(db, { studentId: ana, typeKey: '12', now, classId: cls, reformerId: r3.id, pendiente: { referencia: 'ch_ana' }, lugar: { expiresAt: new Date(now.getTime() + 10 * MIN) } });
    const [h] = await db.select({ vio: paymentHold.classStartsAt }).from(paymentHold).where(eq(paymentHold.saleId, saleId));
    const c = await compraParaAlumna(db, ana, saleId, now);
    expect(c?.eleccion).toEqual({ typeId: expect.any(String), precioVistoCents: 210000, reformerId: r3.id, reformerNumber: 3, claseVista: h.vio });
    expect(c?.coach).toEqual({ short: expect.stringContaining('Gaby'), photo: null });
  });

  it('la hora que vio es la del lugar, no la de la clase movida después (M5)', async () => {
    const cls = await makeClass(db, studio, addDays(studioDate(now), 2), '18:00');
    const { saleId } = await compraDePrueba(db, { studentId: ana, typeKey: '12', now, classId: cls, reformerId: studio.reformers[1].id, pendiente: { referencia: 'ch_ana' }, lugar: { expiresAt: new Date(now.getTime() + 10 * MIN) } });
    const [h] = await db.select({ vio: paymentHold.classStartsAt }).from(paymentHold).where(eq(paymentHold.saleId, saleId));
    await db.update(classSession).set({ startsAt: new Date(h.vio.getTime() + 60 * MIN) }).where(eq(classSession.id, cls));
    expect((await compraParaAlumna(db, ana, saleId, now))?.eleccion.claseVista).toEqual(h.vio);
  });

  it('perdió el lugar por tiempo: sin lugar, con el porqué, y la clase sigue a la vista', async () => {
    const cls = await makeClass(db, studio, addDays(studioDate(now), 2), '18:00');
    const { saleId } = await compraDePrueba(db, {
      studentId: ana, typeKey: '12', now: hace(12), classId: cls, reformerId: studio.reformers[2].id,
      pendiente: { referencia: 'ch_ana' }, lugar: { status: 'vencido', expiresAt: hace(2) },
    });
    const c = await compraParaAlumna(db, ana, saleId, now);
    expect(c?.vista).toMatchObject({ estado: 'por_pagar_sin_lugar', porQuePerdio: 'tiempo' });
    expect(c?.lugar).toBeNull();
    expect(c?.clase?.id).toBe(cls);
  });

  // R36: `reformer_fuera` también cierra el lugar que se cedió a la reserva de otra alumna, sin otro libre; ese no salió de uso.
  it('su lugar se soltó por un reformer: solo dice que salió de uso si de verdad salió', async () => {
    const cls = await makeClass(db, studio, addDays(studioDate(now), 2), '18:00');
    const r3 = studio.reformers[2].id;
    const { saleId } = await compraDePrueba(db, {
      studentId: ana, typeKey: '12', now: hace(5), classId: cls, reformerId: r3,
      pendiente: { referencia: 'ch_ana' }, lugar: { status: 'soltado', closeReason: 'reformer_fuera' },
    });
    const motivo = async () => (await compraParaAlumna(db, ana, saleId, now))?.vista;
    expect(await motivo()).toMatchObject({ estado: 'por_pagar_sin_lugar', porQuePerdio: 'clase_llena' });
    await db.update(reformer).set({ inUse: false }).where(eq(reformer.id, r3));
    expect(await motivo()).toMatchObject({ estado: 'por_pagar_sin_lugar', porQuePerdio: 'reformer_fuera' });
  });

  it('vuelve de pagar y la pasarela no ha dicho nada: confirmando', async () => {
    const { saleId } = await compraDePrueba(db, { studentId: ana, typeKey: '12', now, pendiente: { referencia: 'ch_ana' } });
    expect((await compraParaAlumna(db, ana, saleId, now))?.vista.estado).toBe('por_pagar_sin_lugar');
    expect((await compraParaAlumna(db, ana, saleId, now, { vuelveDePagar: true }))?.vista.estado).toBe('confirmando');
  });

  // Decisión 2 (revisión de G2): con la pieza abierta, la consulta anota `no_pagado` mientras ella escribe la tarjeta; al
  // volver de pagar no se cree.
  it('vuelve de pagar con un no_pagado anotado antes: confirmando; sin volver, por pagar', async () => {
    const { saleId, paymentId } = await compraDePrueba(db, { studentId: ana, typeKey: '12', now, pendiente: { referencia: 'ch_ana' } });
    await db.update(payment).set({ gatewayState: 'no_pagado', checkedAt: now }).where(eq(payment.id, paymentId));
    expect((await compraParaAlumna(db, ana, saleId, now, { vuelveDePagar: true }))?.vista.estado).toBe('confirmando');
    expect((await compraParaAlumna(db, ana, saleId, now))?.vista.estado).toBe('por_pagar_sin_lugar');
  });

  // Pregunta 7 (resuelta el 2026-12-19): la clave `confirmando` que da K2 cuando la anterior no se pudo consultar y la
  // pantalla dicen lo mismo.
  it('abierta, con referencia y la última consulta sin respuesta: confirmando aunque no vuelva de pagar', async () => {
    const { saleId, paymentId } = await compraDePrueba(db, { studentId: ana, typeKey: '12', now, pendiente: { referencia: 'ch_ana' } });
    await db.update(payment).set({ gatewayState: 'sin_respuesta', checkedAt: now }).where(eq(payment.id, paymentId));
    expect((await compraParaAlumna(db, ana, saleId, now))?.vista.estado).toBe('confirmando');
  });

  // Spec 3b §4: «la compra se cerró y la última respuesta fue `en_proceso` o `sin_respuesta`» (revisión de G2, hallazgo 5).
  it('cerrada con la última consulta sin respuesta: confirmando; sin ella, cerrada', async () => {
    const a = await compraDePrueba(db, { studentId: ana, typeKey: '12', now: hace(40), status: 'vencida', pendiente: { referencia: 'ch_a' } });
    await db.update(payment).set({ gatewayState: 'sin_respuesta', checkedAt: hace(5) }).where(eq(payment.id, a.paymentId));
    expect((await compraParaAlumna(db, ana, a.saleId, now))?.vista.estado).toBe('confirmando');
    const b = await compraDePrueba(db, { studentId: ana, typeKey: '12', now: hace(40), status: 'cancelada', pendiente: { referencia: 'ch_b' } });
    expect((await compraParaAlumna(db, ana, b.saleId, now))?.vista.estado).toBe('cerrada');
  });

  // Fable 3, IMPORTANTE 2 de la revisión de F1 (MENOR 5 de la segunda vuelta): P1 se rechazó, «Intentar otra vez» lo venció
  // sin confirmar su cancelación (marcado) y abrió P2; la venta venció y la cancelación de P2 sí se confirmó. P1 puede
  // entrar todavía: la pantalla no dice que no se le cobró (spec 3b §6.6), aunque el último pago esté cancelado.
  async function cerradaConDosPagos(status: 'vencida' | 'cancelada', p1: 'en_proceso' | 'sin_respuesta' | 'no_pagado') {
    const c = await compraDePrueba(db, { studentId: ana, typeKey: '12', now: hace(40), status, pendiente: { referencia: `ch_p1_${p1}` } });
    await db.update(payment).set({ status: 'vencido', closedAt: hace(35), gatewayState: p1, checkedAt: hace(20) }).where(eq(payment.id, c.paymentId));
    await db.insert(payment).values({
      saleId: c.saleId, method: 'en_linea', amountCents: c.totalCents, status: 'vencido', provider: 'simulado', providerRef: `ch_p2_${p1}`, excess: false,
      gatewayState: 'no_pagado', createdAt: hace(35), closedAt: hace(10),
    });
    return c;
  }

  it.each(['vencida', 'cancelada'] as const)('%s con un pago anterior en el aire y el último cancelado: confirmando', async (status) => {
    for (const p1 of ['en_proceso', 'sin_respuesta'] as const) {
      const c = await cerradaConDosPagos(status, p1);
      expect((await compraParaAlumna(db, ana, c.saleId, now))?.vista.estado).toBe('confirmando');
    }
  });

  // T12 (R15 del plan; DIBUJO-r): la marca la escribe `cobroPagadoTx` de la rama del panel; aquí se siembra la fila como
  // queda allá (venta cancelada, su pago `pagado` con `excess`) y solo se lee.
  it('cancelada con su pago cobrado de más: «Este pago sí se cobró», con lo cobrado de más y sin pieza', async () => {
    const c = await compraDePrueba(db, { studentId: ana, typeKey: '12', now: hace(40), status: 'cancelada', pendiente: { referencia: 'ch_demas' } });
    await pagoEnLineaPagadoDePrueba(db, { paymentId: c.paymentId, excess: true, now: hace(20) });
    const vista = await compraParaAlumna(db, ana, c.saleId, now, { conductor: nuevoConductorFalso(), conPieza: true });
    expect(vista).toMatchObject({ vista: { estado: 'cobrada_de_mas', devolverCents: 210_000 }, totalCents: 210_000, paquete: { name: '12 clases' }, pantalla: null, lugar: null });
  });

  it('cobrada de más: la devolución pedida todavía no resta; hecha, ya no promete devolver (F1)', async () => {
    const c = await compraDePrueba(db, { studentId: ana, typeKey: '12', now: hace(40), status: 'cancelada', pendiente: { referencia: 'ch_demas' } });
    await pagoEnLineaPagadoDePrueba(db, { paymentId: c.paymentId, excess: true, now: hace(20) });
    const vista = async () => (await compraParaAlumna(db, ana, c.saleId, now))?.vista;
    const id = await reembolsoPasarelaDePrueba(db, { saleId: c.saleId, paymentId: c.paymentId, montoCents: c.totalCents, referencia: 're_1', now: hace(10) });
    expect(await vista()).toMatchObject({ devolverCents: 210_000, devueltoCents: null });
    await db.update(refund).set({ status: 'hecho', doneAt: hace(5) }).where(eq(refund.id, id));
    expect(await vista()).toMatchObject({ estado: 'cobrada_de_mas', devolverCents: null, devueltoCents: 210_000 });
  });

  it('cancelada con un vencido en el aire y otro pago cobrado de más: cobrada de más, no «Confirmando»', async () => {
    const c = await cerradaConDosPagos('cancelada', 'sin_respuesta');
    const [p2] = await db.insert(payment).values({
      saleId: c.saleId, method: 'en_linea', amountCents: c.totalCents, status: 'pendiente', provider: 'simulado', providerRef: 'ch_p3', excess: false, createdAt: hace(30),
    }).returning({ id: payment.id });
    await pagoEnLineaPagadoDePrueba(db, { paymentId: p2.id, excess: true, now: hace(5) });
    expect((await compraParaAlumna(db, ana, c.saleId, now))?.vista).toMatchObject({ estado: 'cobrada_de_mas', devolverCents: 210_000 });
  });

  it('cerrada con dos pagos y ninguno en el aire: cerrada, como con uno solo', async () => {
    const c = await cerradaConDosPagos('vencida', 'no_pagado');
    expect((await compraParaAlumna(db, ana, c.saleId, now))?.vista.estado).toBe('cerrada');
  });

  it('abierta con un pago anterior en el aire: confirmando, sin la pieza de su pago de ahora (R35)', async () => {
    const c = await compraDePrueba(db, { studentId: ana, typeKey: '12', now: hace(10), pendiente: { referencia: 'ch_p1' } });
    await db.update(payment).set({ status: 'vencido', closedAt: hace(5), gatewayState: 'sin_respuesta' }).where(eq(payment.id, c.paymentId));
    await db.insert(payment).values({ saleId: c.saleId, method: 'en_linea', amountCents: c.totalCents, status: 'pendiente', provider: 'simulado', providerRef: 'ch_p2', excess: false, createdAt: hace(5) });
    const v = await compraParaAlumna(db, ana, c.saleId, now, { conductor: nuevoConductorFalso(), conPieza: true });
    expect(v?.vista.estado).toBe('confirmando');
    expect(v?.pantalla).toBeNull();
  });

  it('cinco rechazos en la última hora: muchos intentos (caso 43); cuatro, no pasó con su motivo', async () => {
    const { saleId, paymentId } = await compraDePrueba(db, { studentId: ana, typeKey: '12', now, pendiente: { referencia: 'ch_ana' } });
    await db.update(payment).set({ gatewayState: 'rechazado', failureCode: 'fondos', checkedAt: now }).where(eq(payment.id, paymentId));
    for (let i = 0; i < 4; i++) await intentoDePrueba(db, { paymentId, studentId: ana, failureCode: 'fondos', createdAt: hace(i) });
    expect((await compraParaAlumna(db, ana, saleId, now))?.vista).toMatchObject({ estado: 'no_paso', motivoRechazo: 'fondos' });
    await intentoDePrueba(db, { paymentId, studentId: ana, failureCode: 'fondos', createdAt: hace(4) });
    expect((await compraParaAlumna(db, ana, saleId, now))?.vista.estado).toBe('muchos_intentos');
  });

  it('pagada sin clase: cómo quedó, sin pieza (caso 44)', async () => {
    const { saleId, paymentId } = await compraDePrueba(db, { studentId: ana, typeKey: '12', now, pendiente: { referencia: 'ch_ana' } });
    await pagoEnLineaPagadoDePrueba(db, { paymentId, referencia: 'ch_ana', now });
    const c = await compraParaAlumna(db, ana, saleId, now, { conPieza: true });
    expect(c?.vista.estado).toBe('pagada_sin_clase');
    expect(c?.pantalla).toBeNull();
  });

  it('con un paquete vigente, el nuevo espera en fila', async () => {
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: 'ilimitado' }, now);
    const { saleId } = await compraDePrueba(db, { studentId: ana, typeKey: '12', now, pendiente: { referencia: 'ch_ana' } });
    expect((await compraParaAlumna(db, ana, saleId, now))?.empiezaEnFila).toBe(true);
  });

  // Revisión de K1, hallazgo 2: ya pagada, el paquete que se le entregó es el último de su fila; no espera detrás de sí mismo.
  // Solo una compra `abierta` puede empezar en fila.
  it('ya pagada, sin otro paquete: no empieza en fila (el suyo no cuenta); cerrada sin pagar, tampoco', async () => {
    const c = await compraDePrueba(db, { studentId: ana, typeKey: '12', now: hace(5), pendiente: { referencia: 'ch_ana' } });
    await pagarCompraDePrueba(db, c, hace(4));
    const pagada = await compraParaAlumna(db, ana, c.saleId, now);
    expect(pagada?.vista.estado).toBe('pagada_sin_clase');
    expect(pagada?.empiezaEnFila).toBe(false);
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: 'ilimitado' }, now);
    const v = await compraDePrueba(db, { studentId: ana, typeKey: '12', now: hace(40), status: 'vencida', pendiente: { referencia: 'ch_v' } });
    expect((await compraParaAlumna(db, ana, v.saleId, now))?.empiezaEnFila).toBe(false);
  });

  // Revisión de K1, hallazgo 3: los paquetes y las compras de otra alumna no mueven la fila de Ana.
  it('el paquete vigente o la compra pagada de otra alumna no la ponen en fila', async () => {
    const bea = await makeStudent(db, 'Bea');
    await grantPackage(db, SISTEMA, { studentId: bea, typeKey: 'ilimitado' }, now);
    const deBea = await compraDePrueba(db, { studentId: bea, typeKey: '3', now: hace(5), pendiente: { referencia: 'ch_bea' } });
    await pagarCompraDePrueba(db, deBea, hace(4));
    const { saleId } = await compraDePrueba(db, { studentId: ana, typeKey: '12', now, pendiente: { referencia: 'ch_ana' } });
    expect((await compraParaAlumna(db, ana, saleId, now))?.empiezaEnFila).toBe(false);
  });
});

/**
 * Pagó y su lugar terminó `vencido` (no se abre el paso a `usado`). El lugar se aparta a `hace(15)`, vence a `hace(2)` y se
 * cierra `vencido` a `cerradoA` (un solo UPDATE, como lo hace el reloj: el disparador de G1 anota el cierre una vez); la
 * venta se paga a `pagadoA`.
 */
async function pagadaConLugarVencido(cls: string, o: { cerradoA: Date; pagadoA: Date }): Promise<string> {
  const c = await compraDePrueba(db, {
    studentId: ana, typeKey: '12', now: hace(15), classId: cls, reformerId: studio.reformers[2].id,
    pendiente: { referencia: 'ch_ana' }, lugar: { expiresAt: hace(2) },
  });
  await db.update(paymentHold).set({ status: 'vencido', closeReason: 'tiempo', closedAt: o.cerradoA }).where(eq(paymentHold.id, c.holdId!));
  await pagoEnLineaPagadoDePrueba(db, { paymentId: c.paymentId, referencia: 'ch_ana', now: o.pagadoA });
  return c.saleId;
}

// Decisión 3 (revisión de G2; spec §6.2 y §6.3, caso 19): perdió el lugar si pagó con el lugar todavía apartado, es decir,
// hasta su `closed_at`, no hasta su `expires_at`. Lo da `payment_hold.closed_at`.
describe('compraParaAlumna: perdió el lugar se mide con el cierre del lugar (spec 3b §6.2)', () => {
  it('pagó en la espera en cero (después de vencer y antes del cierre): perdió el lugar', async () => {
    const cls = await makeClass(db, studio, addDays(studioDate(now), 2), '18:00');
    const saleId = await pagadaConLugarVencido(cls, { cerradoA: now, pagadoA: hace(1) });
    expect((await compraParaAlumna(db, ana, saleId, now))?.vista.estado).toBe('pagada_perdio_lugar');
  });

  it('pagó después del cierre del lugar, aunque antes de su expires_at: la clase quedó pendiente', async () => {
    const cls = await makeClass(db, studio, addDays(studioDate(now), 2), '18:00');
    const saleId = await pagadaConLugarVencido(cls, { cerradoA: hace(4), pagadoA: hace(3) });
    expect((await compraParaAlumna(db, ana, saleId, now))?.vista).toMatchObject({ estado: 'pagada_clase_pendiente', claseDespues: 'reservar' });
  });

  it('la clase pendiente abierta sola de un día que todavía no ve: reservar, como con su día abierto (crítica 1, F1)', async () => {
    const cls = await makeClass(db, studio, addDays(studioDate(now), 30), '18:00');
    const saleId = await pagadaConLugarVencido(cls, { cerradoA: hace(4), pagadoA: hace(3) });
    expect((await compraParaAlumna(db, ana, saleId, now))?.vista).toMatchObject({ estado: 'pagada_clase_pendiente', claseDespues: 'elegir_otra' });
    await db.update(classSession).set({ abiertaSolaAt: now }).where(eq(classSession.id, cls));
    expect((await compraParaAlumna(db, ana, saleId, now))?.vista).toMatchObject({ estado: 'pagada_clase_pendiente', claseDespues: 'reservar' });
  });

  it('la clase pendiente con una oferta viva suya: tomar mi lugar', async () => {
    const cls = await makeClass(db, studio, addDays(studioDate(now), 2), '18:00');
    const saleId = await pagadaConLugarVencido(cls, { cerradoA: hace(4), pagadoA: hace(3) });
    await db.insert(waitlistEntry).values({ classId: cls, studentId: ana, status: 'ofrecida', reformerId: studio.reformers[1].id, offeredAt: hace(1), offerExpiresAt: new Date(now.getTime() + 10 * MIN) });
    expect((await compraParaAlumna(db, ana, saleId, now))?.vista).toMatchObject({ estado: 'pagada_clase_pendiente', claseDespues: 'tomar_mi_lugar' });
  });
});

// T11 (R3 y R4 del plan de las pantallas): lo que las pantallas de la compra necesitan y la compra no traía.
describe('compraParaAlumna: hasta cuándo se guarda su oferta y cuándo vence la compra (T11)', () => {
  it('con una oferta viva suya en esa clase: `ofertaHasta` es su hora de vencimiento («Te lo guardamos hasta…»)', async () => {
    const cls = await makeClass(db, studio, addDays(studioDate(now), 2), '18:00');
    const saleId = await pagadaConLugarVencido(cls, { cerradoA: hace(4), pagadoA: hace(3) });
    const hasta = new Date(now.getTime() + 10 * MIN);
    await db.insert(waitlistEntry).values({ classId: cls, studentId: ana, status: 'ofrecida', reformerId: studio.reformers[1].id, offeredAt: hace(1), offerExpiresAt: hasta });
    expect((await compraParaAlumna(db, ana, saleId, now))?.ofertaHasta).toEqual(hasta);
  });

  // Fable, sesión 6, punto 2: Pago con la oferta viva dice «con Mary Tere · Reformer N» con el reformer que se le guarda.
  it('con una oferta viva suya: `ofertaReformer` es el número del reformer que se le guarda', async () => {
    const cls = await makeClass(db, studio, addDays(studioDate(now), 2), '18:00');
    const saleId = await pagadaConLugarVencido(cls, { cerradoA: hace(4), pagadoA: hace(3) });
    await db.insert(waitlistEntry).values({ classId: cls, studentId: ana, status: 'ofrecida', reformerId: studio.reformers[3].id, offeredAt: hace(1), offerExpiresAt: new Date(now.getTime() + 10 * MIN) });
    expect((await compraParaAlumna(db, ana, saleId, now))?.ofertaReformer).toBe(studio.reformers[3].number);
  });

  it('una oferta sin reformer: `ofertaReformer` es null (no se inventa)', async () => {
    const cls = await makeClass(db, studio, addDays(studioDate(now), 2), '18:00');
    const saleId = await pagadaConLugarVencido(cls, { cerradoA: hace(4), pagadoA: hace(3) });
    const hasta = new Date(now.getTime() + 10 * MIN);
    await db.insert(waitlistEntry).values({ classId: cls, studentId: ana, status: 'ofrecida', reformerId: null, offeredAt: hace(1), offerExpiresAt: hasta });
    const c = await compraParaAlumna(db, ana, saleId, now);
    expect(c?.ofertaHasta).toEqual(hasta);
    expect(c?.ofertaReformer).toBeNull();
  });

  it('sin oferta, con una ya vencida o con la de otra alumna: `ofertaHasta` es null', async () => {
    const cls = await makeClass(db, studio, addDays(studioDate(now), 2), '18:00');
    const saleId = await pagadaConLugarVencido(cls, { cerradoA: hace(4), pagadoA: hace(3) });
    expect((await compraParaAlumna(db, ana, saleId, now))?.ofertaHasta).toBeNull();
    const bea = await makeStudent(db, 'Bea');
    await db.insert(waitlistEntry).values({ classId: cls, studentId: ana, status: 'ofrecida', reformerId: studio.reformers[1].id, offeredAt: hace(20), offerExpiresAt: hace(1) });
    await db.insert(waitlistEntry).values({ classId: cls, studentId: bea, status: 'ofrecida', reformerId: studio.reformers[2].id, offeredAt: hace(1), offerExpiresAt: new Date(now.getTime() + 10 * MIN) });
    expect((await compraParaAlumna(db, ana, saleId, now))?.ofertaHasta).toBeNull();
    expect((await compraParaAlumna(db, ana, saleId, now))?.ofertaReformer).toBeNull();
  });

  it('`vence` es el `expires_at` de la venta, también cerrada', async () => {
    const c = await compraDePrueba(db, { studentId: ana, typeKey: '12', now: hace(40), minutos: 30, status: 'vencida', pendiente: { referencia: 'ch_ana' } });
    expect((await compraParaAlumna(db, ana, c.saleId, now))?.vence).toEqual(c.expiresAt);
  });
});

// Revisión, hallazgo 6: pagó a tiempo, el lugar ya estaba `vencido` (no se abre el paso a `usado`) y `reservarAlPagarTx`
// sí reservó (spec §6.2). `tieneReserva` es una reserva en pie (`HOLDING`: reservada, tomada o falta) suya en `venta.classId`.
describe('compraParaAlumna: tieneReserva (spec 3b §6.2)', () => {
  it('pagó a tiempo con el lugar vencido y tiene su reserva en esa clase: con reserva, no «perdió el lugar»', async () => {
    const cls = await makeClass(db, studio, addDays(studioDate(now), 2), '18:00');
    const saleId = await pagadaConLugarVencido(cls, { cerradoA: hace(2), pagadoA: hace(3) });
    expect((await compraParaAlumna(db, ana, saleId, now))?.vista.estado).toBe('pagada_perdio_lugar');
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '3' }, now);
    await book(db, alumna(ana), { studentId: ana, classId: cls, reformerId: studio.reformers[0].id }, now);
    expect((await compraParaAlumna(db, ana, saleId, now))?.vista.estado).toBe('pagada_con_reserva');
  });

  // Revisión de K1, hallazgo 1: al cerrar la clase, la reserva sin asistencia pasa a `falta` y sigue en pie (`HOLDING`).
  // Después de la clase no se le dice que perdió el lugar.
  it('su reserva quedó en falta al cerrar la clase: sigue con reserva', async () => {
    const cls = await makeClass(db, studio, addDays(studioDate(now), 2), '18:00');
    const saleId = await pagadaConLugarVencido(cls, { cerradoA: hace(2), pagadoA: hace(3) });
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '3' }, now);
    const { bookingId } = await book(db, alumna(ana), { studentId: ana, classId: cls, reformerId: studio.reformers[0].id }, now);
    await db.update(booking).set({ status: 'falta', attendance: 'falta' }).where(eq(booking.id, bookingId));
    expect((await compraParaAlumna(db, ana, saleId, now))?.vista.estado).toBe('pagada_con_reserva');
  });

  it('una reserva en otra clase, o una ya cancelada en la suya, no cuenta', async () => {
    const cls = await makeClass(db, studio, addDays(studioDate(now), 2), '18:00');
    const otra = await makeClass(db, studio, addDays(studioDate(now), 3), '18:00');
    const saleId = await pagadaConLugarVencido(cls, { cerradoA: hace(2), pagadoA: hace(3) });
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '3' }, now);
    await book(db, alumna(ana), { studentId: ana, classId: otra }, now);
    const { bookingId } = await book(db, alumna(ana), { studentId: ana, classId: cls, reformerId: studio.reformers[0].id }, now);
    await cancelBooking(db, alumna(ana), { studentId: ana, bookingId }, now);
    expect((await compraParaAlumna(db, ana, saleId, now))?.vista.estado).toBe('pagada_perdio_lugar');
  });

  it('la reserva de otra alumna en esa clase no cuenta', async () => {
    const bea = await makeStudent(db, 'Bea');
    const cls = await makeClass(db, studio, addDays(studioDate(now), 2), '18:00');
    const saleId = await pagadaConLugarVencido(cls, { cerradoA: hace(2), pagadoA: hace(3) });
    await grantPackage(db, SISTEMA, { studentId: bea, typeKey: '3' }, now);
    await book(db, alumna(bea), { studentId: bea, classId: cls }, now);
    expect((await compraParaAlumna(db, ana, saleId, now))?.vista.estado).toBe('pagada_perdio_lugar');
  });
});
