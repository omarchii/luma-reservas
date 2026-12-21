import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { booking, classSession, payment, paymentAttempt, paymentHold, receipt, sale, saleLine, student, studentNotification, studentPackage, waitlistEntry } from '@/db/schema';
import { listInbox } from '@/lib/avisos/bandeja';
import { classLabel, inBookingTx, lockClass } from '@/lib/booking/core';
import { grantPackage } from '@/lib/booking/packages';
import { compraParaAlumna } from '@/lib/compra/leer';
import { AVISOS_COMPRA_LISTOS, LISTA_TARDE_MS, avisarCompraTx, avisoDeCompra, reservarAlPagarTx } from '@/lib/compra/reservar';
import { TOPE_RECHAZOS_HORA, VENTANA_TOPES_MS } from '@/lib/compra/estado';
import { aplicarAvisoTx } from '@/lib/pagos/aplicar';
import type { AvisoNormalizado } from '@/lib/pagos/tipos';
import { SISTEMA, at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { avisoDe } from './helpers/avisos';
import { compraDePrueba, pagarCompraDePrueba, type CompraDePrueba } from './helpers/compra';
import { createTestDb } from './helpers/db';
import { avisoGuardadoDePrueba } from './helpers/dinero';

/* La reserva al pagar (spec 3b, §6): el lugar apartado se vuelve reserva en la transacción de la entrega. */

/**
 * `h.otroReformer`: la siguiente `reformerForStudent` da ese reformer (para probar la red antes de `usarLugarTx`), una vez.
 * `h.otraAlumna`: el siguiente `lugarDeVenta` dice que el lugar es de esa alumna (la guarda de antes de reservar), una vez;
 * el lugar no se puede editar en la base (`payment_hold_inmutable`).
 */
const h = vi.hoisted(() => ({ otroReformer: null as null | { id: string; number: number }, otraAlumna: null as null | string }));
vi.mock('@/lib/compra/lugar', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/compra/lugar')>();
  return {
    ...real,
    lugarDeVenta: vi.fn(async (...args: Parameters<typeof real.lugarDeVenta>) => {
      const hold = await real.lugarDeVenta(...args);
      const otra = h.otraAlumna;
      h.otraAlumna = null;
      return otra && hold ? { ...hold, studentId: otra } : hold;
    }),
  };
});
vi.mock('@/lib/booking/offers', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/booking/offers')>();
  return {
    ...real,
    reformerForStudent: vi.fn(async (...args: Parameters<typeof real.reformerForStudent>) => {
      const otro = h.otroReformer;
      h.otroReformer = null;
      return otro ?? real.reformerForStudent(...args);
    }),
  };
});
const NOW = at('2026-11-23', '10:00');
const min = (n: number) => new Date(NOW.getTime() + n * 60_000);
let db: Db;
let studio: Studio;
let ana: string;
let clase: string;
beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  ana = await makeStudent(db, 'Ana');
  clase = await makeClass(db, studio, '2026-11-24', '08:00');
});

/** Los avisos que no meten dinero (rechazo, en proceso): sin confirmar con la pasarela, como en E3. */
const aplicar = (aviso: AvisoNormalizado, now: Date, eventoGuardadoId?: string) =>
  inBookingTx(db, (tx) => aplicarAvisoTx(tx, { proveedor: 'simulado', aviso, confirmado: null, eventoGuardadoId }, now));
type Compra = CompraDePrueba & { paymentId: string }; // la de G1, con pago (todas las de aquí lo tienen)
/** El cobro pagado, **confirmado** por la pasarela (G1, `pagarCompraDePrueba`): sin `confirmado`, `cobroPagadoTx` lanza. */
const pagar = (c: Compra, cobradoEn: Date, now: Date) => pagarCompraDePrueba(db, c, cobradoEn, now);
const reservas = () => db.select({ studentId: booking.studentId, reformerId: booking.reformerId, status: booking.status }).from(booking);
const lugar = (id: string) => db.select({ status: paymentHold.status, closeReason: paymentHold.closeReason, bookingId: paymentHold.bookingId }).from(paymentHold).where(eq(paymentHold.id, id));
const paquetes = () => db.select({ id: studentPackage.id }).from(studentPackage).where(eq(studentPackage.studentId, ana));
const r3 = () => studio.reformers[2].id;
/**
 * El lugar apartado de la compra vence en `cerradoEn` (como lo cierra el reloj). `lugarDePrueba` (G1) pone el cierre de un
 * lugar ya `vencido` en su `createdAt`, y la regla de perder el lugar mira ese cierre (decisión 3 de la sesión): por eso se
 * aparta y se cierra aquí, con la hora que pide cada prueba.
 */
const vencerLugar = (holdId: string, cerradoEn: Date) =>
  db.update(paymentHold).set({ status: 'vencido', closeReason: 'tiempo', closedAt: cerradoEn }).where(eq(paymentHold.id, holdId));

describe('reservar al pagar (spec 3b, §6.2)', () => {
  it('con su lugar apartado: reserva ese reformer y el lugar queda usado', async () => {
    const c = await compraDePrueba(db, { studentId: ana, classId: clase, reformerId: r3(), now: NOW });
    expect(await pagar(c, min(3), min(3))).toMatchObject({ result: 'aplicado' });
    expect(await reservas()).toEqual([{ studentId: ana, reformerId: r3(), status: 'reservada' }]);
    const [h] = await lugar(c.holdId!);
    expect(h).toMatchObject({ status: 'usado', closeReason: null });
    expect(h.bookingId).not.toBeNull();
    expect(await paquetes()).toHaveLength(1);
  });

  it('si la reserva no saliera en el reformer del lugar (error de programa), solo se deshace la reserva: la entrega se queda (decisión 12)', async () => {
    const c = await compraDePrueba(db, { studentId: ana, classId: clase, reformerId: r3(), now: NOW });
    h.otroReformer = { id: studio.reformers[0].id, number: studio.reformers[0].number };
    const errores = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      expect(await pagar(c, min(3), min(3))).toMatchObject({ result: 'aplicado' });
      // El punto de guardado deshace la reserva y nada más: paquete cargado, venta pagada, el lugar se queda al reloj.
      expect(await reservas()).toEqual([]);
      expect(await paquetes()).toHaveLength(1);
      expect(await db.select({ status: sale.status }).from(sale).where(eq(sale.id, c.saleId))).toEqual([{ status: 'pagada' }]);
      expect(await lugar(c.holdId!)).toEqual([{ status: 'apartado', closeReason: null, bookingId: null }]);
      // Queda anotado con los ids, nunca con datos de la alumna.
      expect(errores).toHaveBeenCalledTimes(1);
      const anotado = JSON.stringify(errores.mock.calls[0]);
      expect(anotado).toContain(c.saleId);
      expect(anotado).toContain(c.holdId!);
      expect(anotado).not.toContain('Ana');
    } finally {
      errores.mockRestore();
    }
  });

  it('si el lugar no fuera de la alumna de su venta (error de programa), no reserva y la entrega se queda (decisión 12)', async () => {
    const c = await compraDePrueba(db, { studentId: ana, classId: clase, reformerId: r3(), now: NOW });
    h.otraAlumna = await makeStudent(db, 'Bea');
    const errores = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      expect(await pagar(c, min(3), min(3))).toMatchObject({ result: 'aplicado' });
      expect(await reservas()).toEqual([]);
      expect(await paquetes()).toHaveLength(1);
      expect(await db.select({ status: sale.status }).from(sale).where(eq(sale.id, c.saleId))).toEqual([{ status: 'pagada' }]);
      expect(await lugar(c.holdId!)).toEqual([{ status: 'apartado', closeReason: null, bookingId: null }]);
      expect(errores).toHaveBeenCalledTimes(1);
    } finally {
      errores.mockRestore();
    }
  });

  it('pagó a tiempo pero se confirmó con el lugar ya vencido: reserva, de preferencia su reformer', async () => {
    // El lugar vence a los 10 minutos de NOW (el de `compraDePrueba`): pagó a los 9, se confirmó a los 14.
    const c = await compraDePrueba(db, { studentId: ana, classId: clase, reformerId: r3(), now: NOW });
    await vencerLugar(c.holdId!, min(10));
    await pagar(c, min(9), min(14));
    expect(await reservas()).toEqual([{ studentId: ana, reformerId: r3(), status: 'reservada' }]);
    // El lugar se queda `vencido` (el CHECK de `usado` pide el cierre vacío); la pantalla lo sabe por la reserva (G2, `tieneReserva`).
    expect(await lugar(c.holdId!)).toEqual([{ status: 'vencido', closeReason: 'tiempo', bookingId: null }]);
  });

  it('pagó en los 2 minutos de espera en cero, antes de que el reloj cerrara el lugar: reserva (caso 19)', async () => {
    const c = await compraDePrueba(db, { studentId: ana, classId: clase, reformerId: r3(), now: NOW });
    await vencerLugar(c.holdId!, min(12)); // venció a los 10, el reloj lo cerró a los 12 (`ESPERA_LUGAR_MS`)
    await pagar(c, min(11), min(13));
    expect(await reservas()).toEqual([{ studentId: ana, reformerId: r3(), status: 'reservada' }]);
  });

  it('pagó a tiempo con el lugar ya vencido y su reformer tomado: reserva otro', async () => {
    const c = await compraDePrueba(db, { studentId: ana, classId: clase, reformerId: r3(), now: NOW });
    await vencerLugar(c.holdId!, min(10));
    const bea = await makeStudent(db, 'Bea');
    const pkg = await grantPackage(db, SISTEMA, { studentId: bea, typeKey: '12' }, NOW);
    await db.insert(booking).values({ studentId: bea, classId: clase, reformerId: r3(), packageId: pkg, createdAt: min(11), updatedAt: min(11) });
    await pagar(c, min(9), min(14));
    const suyas = (await reservas()).filter((r) => r.studentId === ana);
    expect(suyas).toHaveLength(1);
    expect(suyas[0].reformerId).not.toBe(r3());
  });

  it('pagó después de que se cerró su lugar: solo el paquete (pago_tarde)', async () => {
    const c = await compraDePrueba(db, { studentId: ana, classId: clase, reformerId: r3(), now: NOW });
    await vencerLugar(c.holdId!, min(10));
    await pagar(c, min(11), min(11));
    expect(await reservas()).toEqual([]);
    expect(await paquetes()).toHaveLength(1);
  });

  it('lugar soltado porque se canceló la clase: paquete sí, reserva no (caso 20)', async () => {
    await db.update(classSession).set({ status: 'cancelada' }).where(eq(classSession.id, clase));
    const c = await compraDePrueba(db, { studentId: ana, classId: clase, reformerId: r3(), now: NOW, lugar: { status: 'soltado', closeReason: 'clase_cancelada' } });
    await pagar(c, min(2), min(2));
    expect(await reservas()).toEqual([]);
    expect(await paquetes()).toHaveLength(1);
  });

  it('el estudio ya le reservó esa clase mientras pagaba: los dos paquetes, una sola reserva, lugar soltado (caso 28)', async () => {
    const c = await compraDePrueba(db, { studentId: ana, classId: clase, reformerId: r3(), now: NOW });
    const otra = await compraDePrueba(db, { studentId: ana, classId: clase, reformerId: studio.reformers[0].id, now: NOW, lugar: null });
    await pagar(otra, min(1), min(1)); // sin lugar: solo paquete
    await db.insert(booking).values({ studentId: ana, classId: clase, reformerId: studio.reformers[0].id, packageId: (await paquetes())[0].id, createdAt: min(1), updatedAt: min(1) });
    await pagar(c, min(2), min(2));
    expect(await reservas()).toHaveLength(1);
    expect(await paquetes()).toHaveLength(2);
    expect(await lugar(c.holdId!)).toEqual([{ status: 'soltado', closeReason: 'reservo_aparte', bookingId: null }]);
  });

  it('cuenta desactivada mientras pagaba: paquete y recibo, sin reserva; el lugar vence y se ofrece (caso 29)', async () => {
    const c = await compraDePrueba(db, { studentId: ana, classId: clase, reformerId: r3(), now: NOW });
    await db.update(student).set({ active: false }).where(eq(student.id, ana));
    await pagar(c, min(2), min(2));
    expect(await reservas()).toEqual([]);
    expect(await paquetes()).toHaveLength(1);
    expect(await db.select({ kind: receipt.kind }).from(receipt).where(eq(receipt.saleId, c.saleId))).toEqual([{ kind: 'pago' }]);
    expect(await lugar(c.holdId!)).toEqual([{ status: 'vencido', closeReason: 'tiempo', bookingId: null }]);
  });

  it('la entrega quedó con problema: no reserva y deja el lugar al reloj', async () => {
    // Como `tests/dinero-entrega.test.ts:107-113` (D3 del 3a): la entrega usa la copia del renglón (`entrega.ts:69`), y por la
    // pasarela la muestra de quien ya tomó una queda sin entregar (`delivery_issue`, revisión, hallazgo 33).
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: 'muestra' }, min(-60));
    const c = await compraDePrueba(db, { studentId: ana, typeKey: 'muestra', classId: clase, reformerId: r3(), now: NOW });
    expect(await pagar(c, min(2), min(2))).toMatchObject({ result: 'aplicado' });
    expect(await db.select({ deliveryIssue: saleLine.deliveryIssue }).from(saleLine).where(eq(saleLine.saleId, c.saleId))).toEqual([{ deliveryIssue: expect.any(String) }]);
    expect(await reservas()).toEqual([]);
    expect(await lugar(c.holdId!)).toEqual([{ status: 'apartado', closeReason: null, bookingId: null }]);
  });

  it('al reservar, su lugar en la lista de espera de esa clase se cierra (§6.4)', async () => {
    await db.insert(waitlistEntry).values({ studentId: ana, classId: clase, createdAt: min(-60) });
    const c = await compraDePrueba(db, { studentId: ana, classId: clase, reformerId: r3(), now: NOW });
    await pagar(c, min(2), min(2));
    expect(await reservas()).toEqual([{ studentId: ana, reformerId: r3(), status: 'reservada' }]);
    expect(await db.select({ status: waitlistEntry.status }).from(waitlistEntry)).toEqual([{ status: 'aceptada' }]);
  });

  it('con un paquete vigente, el nuevo entra en fila y la clase se reserva igual (caso 27)', async () => {
    const primera = await compraDePrueba(db, { studentId: ana, classId: clase, reformerId: studio.reformers[0].id, now: min(-120), lugar: null });
    await pagar(primera, min(-119), min(-119));
    const c = await compraDePrueba(db, { studentId: ana, classId: clase, reformerId: r3(), now: NOW });
    await pagar(c, min(2), min(2));
    expect(await reservas()).toHaveLength(1);
    expect(await db.select({ followsId: studentPackage.followsId }).from(studentPackage).where(eq(studentPackage.studentId, ana))).toContainEqual({ followsId: expect.any(String) });
  });
});

describe('perdió el lugar: la misma regla que `estadoDeCompra` (G2, decisión 3)', () => {
  /** Con la clase bloqueada, como la llama la entrega (después de bloquear la clase y a la alumna). */
  const reservar = (saleId: string, paidAt: Date, now: Date) =>
    inBookingTx(db, async (tx) => {
      await lockClass(tx, clase);
      return reservarAlPagarTx(tx, { saleId, studentId: ana, paidAt }, now);
    });

  it('lugar vencido y pagó después de su cierre: no lo perdió (pago_tarde)', async () => {
    const c = await compraDePrueba(db, { studentId: ana, classId: clase, reformerId: r3(), now: NOW });
    await vencerLugar(c.holdId!, min(10));
    expect(await reservar(c.saleId, min(11), min(11))).toEqual({ reservada: false, porque: 'pago_tarde', perdioLugar: false });
  });

  it('lugar soltado por el estudio: solo paquete, y no es «perdió el lugar» (la pantalla dice clase pendiente, caso 20)', async () => {
    const c = await compraDePrueba(db, { studentId: ana, classId: clase, reformerId: r3(), now: NOW, lugar: { status: 'soltado', closeReason: 'clase_cancelada' } });
    expect(await reservar(c.saleId, min(2), min(2))).toEqual({ reservada: false, porque: 'sin_apartado', perdioLugar: false });
  });

  it('sin lugar: sin_apartado; sin clase: sin_clase', async () => {
    const c = await compraDePrueba(db, { studentId: ana, classId: clase, reformerId: r3(), now: NOW, lugar: null });
    expect(await reservar(c.saleId, min(2), min(2))).toEqual({ reservada: false, porque: 'sin_apartado', perdioLugar: false });
    const sinClase = await compraDePrueba(db, { studentId: ana, now: NOW });
    expect(await reservar(sinClase.saleId, min(2), min(2))).toEqual({ reservada: false, porque: 'sin_clase', perdioLugar: false });
  });

  it('pagó con el lugar apartado y la clase ya no está abierta: lo perdió y el lugar vence', async () => {
    const c = await compraDePrueba(db, { studentId: ana, classId: clase, reformerId: r3(), now: NOW });
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12' }, NOW);
    const tarde = at('2026-11-24', '08:01'); // la clase ya empezó
    expect(await reservar(c.saleId, tarde, tarde)).toEqual({ reservada: false, porque: 'clase_no_abierta', perdioLugar: true });
    expect(await lugar(c.holdId!)).toEqual([{ status: 'vencido', closeReason: 'tiempo', bookingId: null }]);
  });

  it('recepción ya la reservó mientras pagaba y la clase ya cerró su reserva: no perdió el lugar y la pantalla dice reservada', async () => {
    const c = await compraDePrueba(db, { studentId: ana, classId: clase, reformerId: r3(), now: NOW });
    const pkg = await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12' }, NOW);
    await db.insert(booking).values({ studentId: ana, classId: clase, reformerId: studio.reformers[0].id, packageId: pkg, createdAt: min(1), updatedAt: min(1) });
    const tarde = at('2026-11-24', '08:01'); // la clase ya empezó: su reserva está cerrada
    // Lo mismo que con la clase abierta (caso 28): ya tenía, el lugar se suelta por `reservo_aparte`.
    expect(await reservar(c.saleId, tarde, tarde)).toEqual({ reservada: false, porque: 'ya_tenia', perdioLugar: false });
    expect(await lugar(c.holdId!)).toEqual([{ status: 'soltado', closeReason: 'reservo_aparte', bookingId: null }]);
  });

  it('lo mismo por el aviso del cobro: una sola reserva, el lugar soltado y la compra a la vista dice «con reserva»', async () => {
    const c = await compraDePrueba(db, { studentId: ana, classId: clase, reformerId: r3(), now: NOW });
    const pkg = await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12' }, NOW);
    await db.insert(booking).values({ studentId: ana, classId: clase, reformerId: studio.reformers[0].id, packageId: pkg, createdAt: min(1), updatedAt: min(1) });
    const tarde = at('2026-11-24', '08:01');
    expect(await pagar(c, tarde, tarde)).toMatchObject({ result: 'aplicado' });
    expect(await reservas()).toEqual([{ studentId: ana, reformerId: studio.reformers[0].id, status: 'reservada' }]);
    expect(await lugar(c.holdId!)).toEqual([{ status: 'soltado', closeReason: 'reservo_aparte', bookingId: null }]);
    expect((await compraParaAlumna(db, ana, c.saleId, tarde))?.vista.estado).toBe('pagada_con_reserva');
  });

  it('con la guarda forzada, la reserva al pagar dice sin_apartado (decisión 12)', async () => {
    const c = await compraDePrueba(db, { studentId: ana, classId: clase, reformerId: r3(), now: NOW });
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12' }, NOW);
    h.otroReformer = { id: studio.reformers[0].id, number: studio.reformers[0].number };
    const errores = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      expect(await reservar(c.saleId, min(2), min(2))).toEqual({ reservada: false, porque: 'sin_apartado', perdioLugar: false });
      expect(await reservas()).toEqual([]);
    } finally {
      errores.mockRestore();
    }
  });

  it('lugar vencido, pagó antes del cierre y no hay lugar: lo perdió', async () => {
    const c = await compraDePrueba(db, { studentId: ana, classId: clase, reformerId: r3(), now: NOW });
    await vencerLugar(c.holdId!, min(10));
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12' }, NOW);
    for (const r of studio.reformers) {
      const otra = await makeStudent(db, `Llena ${r.number}`);
      const pkg = await grantPackage(db, SISTEMA, { studentId: otra, typeKey: '12' }, NOW);
      await db.insert(booking).values({ studentId: otra, classId: clase, reformerId: r.id, packageId: pkg, createdAt: min(11), updatedAt: min(11) });
    }
    expect(await reservar(c.saleId, min(9), min(14))).toEqual({ reservada: false, porque: 'sin_lugar', perdioLugar: true });
  });
});

/*
 * Revisión de Fable antes de subir (F1, IMPORTANTE 2; spec 3b §5.7, «nunca queda reservada a una hora que no aceptó»):
 * pagó con el lugar apartado, la pasarela calló, el reloj cerró el lugar `vencido` y el estudio movió la clase; al llegar
 * el pago, la reserva no se hace a la hora nueva. Queda como cuando el estudio la mueve con el lugar apartado: el paquete
 * sin reserva, «clase pendiente» con «el estudio cambió la hora», y no es «perdió el lugar».
 */
describe('la clase se movió después de apartar (Fable 2, F1)', () => {
  const reservar = (saleId: string, paidAt: Date, now: Date) =>
    inBookingTx(db, async (tx) => {
      await lockClass(tx, clase);
      return reservarAlPagarTx(tx, { saleId, studentId: ana, paidAt }, now);
    });
  const OCHO = at('2026-11-24', '08:00');
  const NUEVE_Y_MEDIA = at('2026-11-24', '09:30');
  /** Como lo deja «Mover una clase» (`moveClassInTx`): la hora nueva, cuándo se movió y la de origen. */
  const moverA = (startsAt: Date, now: Date) =>
    db
      .update(classSession)
      .set({ startsAt, movedAt: now, movedFrom: startsAt.getTime() === OCHO.getTime() ? null : OCHO })
      .where(eq(classSession.id, clase));

  it('el caso de Fable: paga al 9, el reloj cierra el lugar al 12, el estudio la mueve al 13 y el pago llega al 14: paquete sin reserva', async () => {
    const c = await compraDePrueba(db, { studentId: ana, classId: clase, reformerId: r3(), now: NOW });
    await vencerLugar(c.holdId!, min(12));
    await moverA(NUEVE_Y_MEDIA, min(13));
    expect(await pagar(c, min(9), min(14))).toMatchObject({ result: 'aplicado' });
    expect(await reservas()).toEqual([]);
    expect(await paquetes()).toHaveLength(1);
    expect(await lugar(c.holdId!)).toEqual([{ status: 'vencido', closeReason: 'tiempo', bookingId: null }]);
    // La misma pantalla que con el lugar soltado por `clase_movida` (spec §4): «clase pendiente», y no «perdió el lugar».
    expect((await compraParaAlumna(db, ana, c.saleId, min(14)))?.vista).toMatchObject({ estado: 'pagada_clase_pendiente', porQuePerdio: 'clase_movida', claseDespues: 'reservar' });
  });

  it('su resultado: clase_movida, sin «perdió el lugar» (el aviso es compra_lista, como con el lugar soltado)', async () => {
    const c = await compraDePrueba(db, { studentId: ana, classId: clase, reformerId: r3(), now: NOW });
    await vencerLugar(c.holdId!, min(12));
    await moverA(NUEVE_Y_MEDIA, min(13));
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12' }, NOW);
    const r = await reservar(c.saleId, min(9), min(14));
    expect(r).toEqual({ reservada: false, porque: 'clase_movida', perdioLugar: false });
    expect(avisoDeCompra({ sinEntregar: 0, reserva: r, ventaCerrada: false, pagadoEn: min(9), cuentaActiva: true }, min(14))).toBe('compra_lista');
  });

  it('contraprueba: con la clase a la hora que vio, reserva como antes', async () => {
    const c = await compraDePrueba(db, { studentId: ana, classId: clase, reformerId: r3(), now: NOW });
    await vencerLugar(c.holdId!, min(12));
    await pagar(c, min(9), min(14));
    expect(await reservas()).toEqual([{ studentId: ana, reformerId: r3(), status: 'reservada' }]);
    expect((await compraParaAlumna(db, ana, c.saleId, min(14)))?.vista.estado).toBe('pagada_con_reserva');
  });

  it('la movieron y la regresaron a la hora que vio: reserva (compara la hora, no si se movió)', async () => {
    const c = await compraDePrueba(db, { studentId: ana, classId: clase, reformerId: r3(), now: NOW });
    await vencerLugar(c.holdId!, min(12));
    await moverA(NUEVE_Y_MEDIA, min(13));
    await moverA(OCHO, min(13.5));
    await pagar(c, min(9), min(14));
    expect(await reservas()).toEqual([{ studentId: ana, reformerId: r3(), status: 'reservada' }]);
  });

  it('pagó después del cierre de su lugar y la movieron: pago_tarde, como antes', async () => {
    const c = await compraDePrueba(db, { studentId: ana, classId: clase, reformerId: r3(), now: NOW });
    await vencerLugar(c.holdId!, min(10));
    await moverA(NUEVE_Y_MEDIA, min(13));
    expect(await reservar(c.saleId, min(11), min(14))).toEqual({ reservada: false, porque: 'pago_tarde', perdioLugar: false });
  });

  it('ya tenía reserva a la hora nueva (recepción): ya_tenia, y la pantalla dice reservada', async () => {
    const c = await compraDePrueba(db, { studentId: ana, classId: clase, reformerId: r3(), now: NOW });
    await vencerLugar(c.holdId!, min(12));
    await moverA(NUEVE_Y_MEDIA, min(13));
    const pkg = await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12' }, NOW);
    await db.insert(booking).values({ studentId: ana, classId: clase, reformerId: studio.reformers[0].id, packageId: pkg, createdAt: min(13), updatedAt: min(13) });
    expect(await reservar(c.saleId, min(9), min(14))).toEqual({ reservada: false, porque: 'ya_tenia', perdioLugar: false });
  });

  it('lo mismo por el aviso del cobro: una sola reserva, la de recepción, y la pantalla dice reservada', async () => {
    const c = await compraDePrueba(db, { studentId: ana, classId: clase, reformerId: r3(), now: NOW });
    await vencerLugar(c.holdId!, min(12));
    await moverA(NUEVE_Y_MEDIA, min(13));
    const pkg = await grantPackage(db, SISTEMA, { studentId: ana, typeKey: '12' }, NOW);
    await db.insert(booking).values({ studentId: ana, classId: clase, reformerId: studio.reformers[0].id, packageId: pkg, createdAt: min(13), updatedAt: min(13) });
    expect(await pagar(c, min(9), min(14))).toMatchObject({ result: 'aplicado' });
    expect(await reservas()).toEqual([{ studentId: ana, reformerId: studio.reformers[0].id, status: 'reservada' }]);
    expect((await compraParaAlumna(db, ana, c.saleId, min(14)))?.vista.estado).toBe('pagada_con_reserva');
  });
});

describe('cuál aviso va (spec 3b, §6.7)', () => {
  const base = { sinEntregar: 0, ventaCerrada: false, pagadoEn: NOW, cuentaActiva: true } as const;
  const ok = { reservada: true, bookingId: 'b' } as const;
  it.each([
    ['entregada y reservada a tiempo: solo «Reserva confirmada»', { ...base, reserva: ok }, min(1), 'reserva_hecha'],
    ['confirmada justo a los 2 minutos (el límite no cuenta como tarde)', { ...base, reserva: ok }, new Date(NOW.getTime() + LISTA_TARDE_MS), 'reserva_hecha'],
    ['ya tenía su reserva (la hizo recepción), a tiempo: sin aviso propio', { ...base, reserva: { reservada: false, porque: 'ya_tenia', perdioLugar: false } }, min(1), null],
    ['confirmada más de 2 minutos después', { ...base, reserva: ok }, new Date(NOW.getTime() + LISTA_TARDE_MS + 1), 'compra_lista'],
    ['con la venta ya cerrada', { ...base, ventaCerrada: true, reserva: ok }, min(1), 'compra_lista'],
    ['perdió el lugar', { ...base, reserva: { reservada: false, porque: 'sin_lugar', perdioLugar: true } }, min(1), 'compra_sin_lugar'],
    ['pagó tarde, venta cerrada', { ...base, ventaCerrada: true, reserva: { reservada: false, porque: 'pago_tarde', perdioLugar: false } }, min(12), 'compra_lista'],
    ['con problema de entrega, gana a todo', { ...base, sinEntregar: 1, reserva: null }, min(30), 'compra_sin_entregar'],
    ['cuenta desactivada: ninguno', { ...base, cuentaActiva: false, reserva: { reservada: false, porque: 'cuenta_inactiva', perdioLugar: true } }, min(30), null],
  ] as const)('%s', (_, entrada, now, esperado) => {
    expect(avisoDeCompra(entrada, now)).toBe(esperado);
  });
  it('con sus textos puestos (T7b, P5 del dibujo), los avisos de compra salen', () => {
    expect(AVISOS_COMPRA_LISTOS).toBe(true);
  });
});

/*
 * Los avisos de la compra (spec 3b §6.7; T7b): textos de `AVISOS_COMPRA` (P5 del dibujo), los tres llevan a su compra
 * (`/compra/<venta>`: la spec, §6.7 y §3, manda sobre el plan), uno por venta. Salen en la transacción del cobro confirmado,
 * con la venta ya `pagada` en la base. Con la clase reservada al pagar y «Tu pago quedó», también «Reserva confirmada»
 * (respuesta 5 del usuario).
 */
describe('los avisos de la compra (spec 3b §6.7, T7b)', () => {
  const avisos = () =>
    db
      .select({ kind: studentNotification.kind, title: studentNotification.title, body: studentNotification.body, href: studentNotification.href, dedupeKey: studentNotification.dedupeKey })
      .from(studentNotification)
      .where(eq(studentNotification.studentId, ana))
      .orderBy(studentNotification.kind);
  const tarde = (cobro: Date) => new Date(cobro.getTime() + LISTA_TARDE_MS + 60_000);

  it('confirmada tarde con su clase reservada: «Tu pago quedó» y «Reserva confirmada», una vez cada uno', async () => {
    const c = await compraDePrueba(db, { studentId: ana, classId: clase, reformerId: r3(), now: NOW });
    expect(await pagar(c, min(3), tarde(min(3)))).toMatchObject({ result: 'aplicado' });
    const [b] = await db.select({ id: booking.id }).from(booking).where(eq(booking.studentId, ana));
    const [cls] = await db.select().from(classSession).where(eq(classSession.id, clase));
    const label = await classLabel(db, cls);
    expect(await avisos()).toEqual([
      { kind: 'compra_lista', title: 'Tu pago quedó', body: 'Ya tienes tus 12 clases', href: `/compra/${c.saleId}`, dedupeKey: `compra:${c.saleId}` },
      { kind: 'reserva_hecha', title: 'Reserva confirmada', body: `${label.when} con ${label.coach} · Reformer 3`, href: '/mis-clases', dedupeKey: `reserva:${b.id}` },
    ]);
    // El mismo cobro otra vez (el aviso repetido de la pasarela, o el reloj): ignorado, y ningún aviso de más.
    expect(await pagar(c, min(3), tarde(min(4)))).toMatchObject({ result: 'ignorado' });
    expect(await avisos()).toHaveLength(2);
  });

  it('en la bandeja, «Tu pago quedó» sale arriba de «Reserva confirmada» (no depende del id)', async () => {
    const c = await compraDePrueba(db, { studentId: ana, classId: clase, reformerId: r3(), now: NOW });
    await pagar(c, min(3), tarde(min(3)));
    const bandeja = await listInbox(db, ana);
    const lista = bandeja.find((x) => x.kind === 'compra_lista')!;
    const reserva = bandeja.find((x) => x.kind === 'reserva_hecha')!;
    // La hora manda, no el id (aleatorio): «Tu pago quedó» es estrictamente posterior, así que siempre sale arriba.
    expect(lista.createdAt.getTime()).toBeGreaterThan(reserva.createdAt.getTime());
    expect(bandeja.map((x) => x.kind)).toEqual(['compra_lista', 'reserva_hecha']);
  });

  it('confirmada a tiempo con su clase reservada: «Reserva confirmada» sola (R21), y no se repite si el cobro llega otra vez', async () => {
    const c = await compraDePrueba(db, { studentId: ana, classId: clase, reformerId: r3(), now: NOW });
    await pagar(c, min(3), min(4));
    expect(await reservas()).toHaveLength(1);
    const [b] = await db.select({ id: booking.id }).from(booking).where(eq(booking.studentId, ana));
    expect(await avisos()).toMatchObject([{ kind: 'reserva_hecha', title: 'Reserva confirmada', dedupeKey: `reserva:${b.id}` }]);
    expect(await pagar(c, min(3), min(5))).toMatchObject({ result: 'ignorado' });
    expect(await avisos()).toHaveLength(1);
  });

  it('«Reserva confirmada» sola (`reserva_hecha`): no avisa sin su reserva, con la reserva cancelada ni con la de otra alumna; y una sola vez', async () => {
    const c = await compraDePrueba(db, { studentId: ana, classId: clase, reformerId: r3(), now: NOW });
    await pagar(c, min(3), min(4));
    const [b] = await db.select({ id: booking.id }).from(booking).where(eq(booking.studentId, ana));
    await db.delete(studentNotification); // solo para probar `avisarCompraTx` limpio
    const avisar = (studentId: string, bookingId?: string) =>
      inBookingTx(db, (tx) => avisarCompraTx(tx, { studentId, saleId: c.saleId, cual: 'reserva_hecha', ...(bookingId ? { bookingId } : {}) }));
    expect(await avisar(ana)).toBe(false); // sin su reserva
    await db.update(booking).set({ status: 'cancelada' }).where(eq(booking.id, b.id));
    expect(await avisar(ana, b.id)).toBe(false); // la reserva se canceló
    await db.update(booking).set({ status: 'reservada' }).where(eq(booking.id, b.id));
    const bea = await makeStudent(db, 'Bea');
    const pkg = await grantPackage(db, SISTEMA, { studentId: bea, typeKey: '12' }, NOW);
    const [deBea] = await db.insert(booking).values({ studentId: bea, classId: clase, reformerId: studio.reformers[3].id, packageId: pkg, createdAt: min(11), updatedAt: min(11) }).returning({ id: booking.id });
    expect(await avisar(ana, deBea.id)).toBe(false); // la reserva es de otra alumna
    expect(await avisar(bea, b.id)).toBe(false); // la venta es de otra alumna
    expect(await avisos()).toEqual([]);
    expect(await avisar(ana, b.id)).toBe(true);
    expect(await avisar(ana, b.id)).toBe(false);
    expect((await avisos()).map((a) => a.kind)).toEqual(['reserva_hecha']);
  });

  it('pagó a tiempo y su lugar ya no estaba: «Tu pago sí pasó · Tu lugar ya no estaba», a su compra y sin «Reserva confirmada»', async () => {
    const c = await compraDePrueba(db, { studentId: ana, classId: clase, reformerId: r3(), now: NOW });
    await vencerLugar(c.holdId!, min(10));
    for (const r of studio.reformers) {
      const otra = await makeStudent(db, `Llena ${r.number}`);
      const pkg = await grantPackage(db, SISTEMA, { studentId: otra, typeKey: '12' }, NOW);
      await db.insert(booking).values({ studentId: otra, classId: clase, reformerId: r.id, packageId: pkg, createdAt: min(11), updatedAt: min(11) });
    }
    await pagar(c, min(9), min(14));
    expect(await avisos()).toEqual([
      { kind: 'compra_sin_lugar', title: 'Tu pago sí pasó', body: 'Tu lugar ya no estaba. Elige otra\u00a0hora', href: `/compra/${c.saleId}`, dedupeKey: `compra:${c.saleId}` },
    ]);
  });

  it('pagó y su paquete no se entregó: «Tu pago sí pasó · Falta un detalle…», a su compra', async () => {
    await grantPackage(db, SISTEMA, { studentId: ana, typeKey: 'muestra' }, min(-60));
    const c = await compraDePrueba(db, { studentId: ana, typeKey: 'muestra', classId: clase, reformerId: r3(), now: NOW });
    await pagar(c, min(2), min(2));
    expect(await avisos()).toEqual([
      {
        kind: 'compra_sin_entregar',
        title: 'Tu pago sí pasó',
        body: 'Falta un detalle con tu paquete. El estudio te va a escribir',
        href: `/compra/${c.saleId}`,
        dedupeKey: `compra:${c.saleId}`,
      },
    ]);
  });

  it('Ilimitado: «Tu pago quedó» sin renglón («tus N clases» solo tiene dibujo con varias clases)', async () => {
    const c = await compraDePrueba(db, { studentId: ana, typeKey: 'ilimitado', status: 'vencida', now: NOW });
    await pagar(c, min(40), min(40));
    expect(await avisos()).toEqual([{ kind: 'compra_lista', title: 'Tu pago quedó', body: '', href: `/compra/${c.saleId}`, dedupeKey: `compra:${c.saleId}` }]);
  });

  it('nunca avisa de una venta que no está pagada en la base, ni de la venta de otra alumna; y uno solo por venta', async () => {
    const c = await compraDePrueba(db, { studentId: ana, now: NOW });
    expect(await inBookingTx(db, (tx) => avisarCompraTx(tx, { studentId: ana, saleId: c.saleId, cual: 'compra_lista' }))).toBe(false);
    expect(await avisos()).toEqual([]);
    await pagar(c, min(1), min(1)); // a tiempo y sin clase: ningún aviso
    const bea = await makeStudent(db, 'Bea');
    expect(await inBookingTx(db, (tx) => avisarCompraTx(tx, { studentId: bea, saleId: c.saleId, cual: 'compra_lista' }))).toBe(false);
    expect(await inBookingTx(db, (tx) => avisarCompraTx(tx, { studentId: ana, saleId: c.saleId, cual: 'compra_lista' }))).toBe(true);
    expect(await inBookingTx(db, (tx) => avisarCompraTx(tx, { studentId: ana, saleId: c.saleId, cual: 'compra_sin_entregar' }))).toBe(false);
    expect((await avisos()).map((a) => a.kind)).toEqual(['compra_lista']);
  });
});

describe('rechazos y «en proceso» (spec 3b, §11.7)', () => {
  const rechazo = (c: Compra, codigoFallo: 'fondos' | null = 'fondos') =>
    avisoDe({ eventoId: `ev-${randomUUID()}`, tipo: 'cobro.rechazado', referencia: c.referencia, pagoId: c.paymentId, montoCents: c.totalCents, codigoFallo });
  const intentos = () => db.select({ failureCode: paymentAttempt.failureCode }).from(paymentAttempt);

  it('cada rechazo deja su renglón; el pago sigue pendiente', async () => {
    const c = await compraDePrueba(db, { studentId: ana, classId: clase, reformerId: r3(), now: NOW });
    expect(await aplicar(rechazo(c), min(1))).toMatchObject({ result: 'aplicado' });
    expect(await intentos()).toEqual([{ failureCode: 'fondos' }]);
    expect(await db.select({ status: payment.status, gatewayState: payment.gatewayState }).from(payment)).toEqual([{ status: 'pendiente', gatewayState: 'rechazado' }]);
  });

  it('sin motivo: «tecnico»', async () => {
    const c = await compraDePrueba(db, { studentId: ana, classId: clase, reformerId: r3(), now: NOW });
    await aplicar(rechazo(c, null), min(1));
    expect(await intentos()).toEqual([{ failureCode: 'tecnico' }]);
  });

  it(`al rechazo número ${TOPE_RECHAZOS_HORA} en una hora el pago vence, se cancela su cobro y el lugar sigue`, async () => {
    const c = await compraDePrueba(db, { studentId: ana, classId: clase, reformerId: r3(), now: NOW });
    for (let i = 1; i < TOPE_RECHAZOS_HORA; i++) expect(await aplicar(rechazo(c), min(i))).not.toHaveProperty('porCancelar');
    const r = await aplicar(rechazo(c), min(TOPE_RECHAZOS_HORA));
    expect(r).toMatchObject({ result: 'aplicado', porCancelar: [{ id: c.paymentId, antes: 'rechazado' }] });
    expect(await db.select({ status: payment.status }).from(payment)).toEqual([{ status: 'vencido' }]);
    expect(await lugar(c.holdId!)).toEqual([{ status: 'apartado', closeReason: null, bookingId: null }]);
  });

  it('los rechazos de hace más de una hora no cuentan', async () => {
    const c = await compraDePrueba(db, { studentId: ana, classId: clase, reformerId: r3(), now: NOW });
    for (let i = 0; i < TOPE_RECHAZOS_HORA - 1; i++) await aplicar(rechazo(c), min(-61));
    expect(await aplicar(rechazo(c), min(1))).not.toHaveProperty('porCancelar');
  });

  it('«la última hora» es estricta: un rechazo de hace justo una hora ya no cuenta (el corte de `rechazosUltimaHora`, K1)', async () => {
    const c = await compraDePrueba(db, { studentId: ana, classId: clase, reformerId: r3(), now: NOW });
    const ahora = min(1);
    const corte = new Date(ahora.getTime() - VENTANA_TOPES_MS);
    await aplicar(rechazo(c), corte); // justo en el corte: `created_at > now − VENTANA_TOPES_MS` no lo cuenta
    for (let i = 1; i <= TOPE_RECHAZOS_HORA - 2; i++) await aplicar(rechazo(c), new Date(corte.getTime() + i)); // dentro de la hora
    expect(await aplicar(rechazo(c), ahora)).not.toHaveProperty('porCancelar'); // el cuarto dentro de la hora
    expect(await aplicar(rechazo(c), ahora)).toMatchObject({ result: 'aplicado', porCancelar: [{ id: c.paymentId, antes: 'rechazado' }] }); // el quinto
  });

  it('guarda el id del aviso en el intento', async () => {
    const c = await compraDePrueba(db, { studentId: ana, classId: clase, reformerId: r3(), now: NOW });
    // `payment_attempt.gateway_event_id` tiene llave foránea (G1): la fila del aviso existe antes (revisión, hallazgo 34).
    const ev = await avisoGuardadoDePrueba(db, { tipo: 'cobro.rechazado', receivedAt: min(1) });
    await aplicar(rechazo(c), min(1), ev);
    expect(await db.select({ gatewayEventId: paymentAttempt.gatewayEventId }).from(paymentAttempt)).toEqual([{ gatewayEventId: ev }]);
  });

  it('en proceso: aplicado, y el pago lo anota sin cambiar de estado', async () => {
    const c = await compraDePrueba(db, { studentId: ana, classId: clase, reformerId: r3(), now: NOW });
    const aviso = avisoDe({ eventoId: 'ev-p', tipo: 'cobro.en_proceso', referencia: c.referencia, pagoId: c.paymentId, montoCents: c.totalCents });
    expect(await aplicar(aviso, min(1))).toEqual({ result: 'aplicado', paymentId: c.paymentId });
    expect(await db.select({ status: payment.status, gatewayState: payment.gatewayState }).from(payment)).toEqual([{ status: 'pendiente', gatewayState: 'en_proceso' }]);
  });

  it('en proceso sobre un pago ya vencido (la venta venció): lo anota, para que el seguimiento lo consulte (§6.6)', async () => {
    const c = await compraDePrueba(db, { studentId: ana, classId: clase, reformerId: r3(), now: NOW });
    await db.update(payment).set({ status: 'vencido', closedAt: min(30) }).where(eq(payment.id, c.paymentId));
    const aviso = avisoDe({ tipo: 'cobro.en_proceso', referencia: c.referencia, pagoId: c.paymentId, montoCents: c.totalCents });
    expect(await aplicar(aviso, min(31))).toEqual({ result: 'aplicado', paymentId: c.paymentId });
    expect(await db.select({ status: payment.status, gatewayState: payment.gatewayState }).from(payment)).toEqual([{ status: 'vencido', gatewayState: 'en_proceso' }]);
  });

  it('en proceso con otra referencia: no cuadra y no anota nada (como el rechazo)', async () => {
    const c = await compraDePrueba(db, { studentId: ana, classId: clase, reformerId: r3(), now: NOW });
    const aviso = avisoDe({ tipo: 'cobro.en_proceso', referencia: 'ch_otra', pagoId: c.paymentId });
    expect(await aplicar(aviso, min(1))).toMatchObject({ result: 'no_cuadra', paymentId: c.paymentId });
    expect(await db.select({ gatewayState: payment.gatewayState }).from(payment)).toEqual([{ gatewayState: null }]);
  });
});
