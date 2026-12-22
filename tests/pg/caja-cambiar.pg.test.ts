import { randomUUID } from 'node:crypto';
import { and, eq, inArray, like, sql } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { auditLog, booking, cashMovement, cortesiaVista, folioCounter, freezeRequest, packageType, payment, receipt, refund, sale, saleLine, student, studentNotification, studentPackage, ventaVista, waitlistEntry } from '@/db/schema';
import { book } from '@/lib/booking/book';
import { cancelBooking } from '@/lib/booking/cancel';
import { balanceOf, inBookingTx } from '@/lib/booking/core';
import { MUESTRA_UNA_VEZ, grantPackage } from '@/lib/booking/packages';
import { joinWaitlist } from '@/lib/booking/waitlist';
import { anularVenta, regresoRecomendado, type Regreso } from '@/lib/caja/anular';
import { cambiarVenta, revisarCambio } from '@/lib/caja/cambiar';
import { corregirPago, sumaDe } from '@/lib/caja/corregir';
import { cuadreDelDia } from '@/lib/caja/cuadre';
import { ventaAbierta, ventasDelDia } from '@/lib/caja/dia';
import { movimientosDelDia, totalDe } from '@/lib/caja/movimientos';
import { paqueteDeVenta } from '@/lib/caja/reservas';
import type { FormaCaja, LineaCaja, VentaAbierta, VioVenta } from '@/lib/caja/tipos';
import { bloquearVentas } from '@/lib/dinero/candados';
import { dineroDeVenta } from '@/lib/dinero/disponible';
import { leerRecibo } from '@/lib/dinero/recibo';
import { SIN_PERMISO, type Equipo } from '@/lib/equipo/acceso';
import { NO_ALUMNA } from '@/lib/equipo/alumna-datos';
import { MOTIVOS_AJUSTAR, ajustarPaquete } from '@/lib/equipo/saldo';
import { PAGOS_NO_SUMAN, PAQUETE_CAMBIO, PRECIO_CAMBIO, VENTA_REPETIDA, venderPaquete } from '@/lib/equipo/ventas';
import { aplicarAvisoTx } from '@/lib/pagos/aplicar';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { avisoDe, cobroEs } from '../helpers/avisos';
import { SISTEMA, alumna, at, fillClass, makeClass, makeStudent, makeStudio, type Studio } from '../helpers/booking';
import { ventaAbiertaDePrueba, ventaConTraspasoDePrueba, ventaDeCajaDePrueba } from '../helpers/dinero';
import { makeEquipo } from '../helpers/equipo';
import { invariantesReservas } from '../helpers/invariantes-reservas';
import { vioDe } from '../helpers/vio';
import { startRealPostgres } from './helpers';
import { holdClass, holdStudent, overlapTools, reason } from './overlap';

/* Cambiar una venta de caja de paquete, de alumna o de las dos cosas (3c, S7; D8 a D12, D14 a D17). */
let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
let studio: Studio;
let gerencia: Equipo;
let recepcion: Equipo;
const NOW = at('2026-11-23', '10:00');
const HOY = '2026-11-23';
const { overlap } = overlapTools(() => ctx);

beforeAll(async () => {
  ctx = await startRealPostgres();
  studio = await makeStudio(ctx.db);
  gerencia = await makeEquipo(ctx.db, 'duena');
  recepcion = await makeEquipo(ctx.db, 'recepcion');
  // Más barata que la muestra ($150): así se puede cambiar por ella cobrando la diferencia.
  const [t] = await ctx.db.select().from(packageType).where(eq(packageType.key, '3'));
  await ctx.db.insert(packageType).values({ ...t, id: undefined, key: 'suelta', name: 'Clase suelta', classes: 1, priceCents: 10000, recommended: false });
});
afterEach(async () => ctx?.closeExtras());
afterAll(async () => ctx?.stop());

type Pago = [FormaCaja, number];
const lineas = (...ls: Pago[]): LineaCaja[] => ls.map(([method, amountCents]) => ({ method, amountCents }));
const movs = async (saleId: string) => (await ctx.db.select().from(cashMovement).where(eq(cashMovement.saleId, saleId))).map((m) => `${m.kind}:${m.method}:${m.amountCents}`).sort();
const recibosDe = async (saleId: string) => (await ctx.db.select().from(receipt).where(eq(receipt.saleId, saleId))).map((r) => `${r.kind}:${r.status}`).sort();
const disponible = async (saleId: string) => (await dineroDeVenta(ctx.db, saleId)).disponibleCents;
const fila = async (id: string) => (await ctx.db.select().from(sale).where(eq(sale.id, id)))[0];
const paquete = async (id: string) => (await ctx.db.select().from(studentPackage).where(eq(studentPackage.id, id)))[0];
const estadoLista = async (id: string) => (await ctx.db.select().from(waitlistEntry).where(eq(waitlistEntry.id, id)))[0].status;
const abrir = (saleId: string, now = NOW, e = gerencia) => ventaAbierta(ctx.db, e, saleId, now);
const bitacora = async (studentId: string) => (await ctx.db.select().from(auditLog).where(and(eq(auditLog.entityId, studentId), eq(auditLog.action, 'caja.cambiar')))).map((a) => a.summary);
const bien = async (...ids: string[]) => {
  for (const id of ids) expect(await invariantesReservas(ctx.db, id, NOW)).toEqual([]);
};
let minuto = 0;
/** Una clase a futuro, a una hora que nadie más usa en este archivo (dos clases no empiezan a la vez). */
const clase = (date = '2026-11-26') => makeClass(ctx.db, studio, date, `${12 + Math.floor(minuto / 60)}:${String(minuto++ % 60).padStart(2, '0')}`);
const reservar = async (studentId: string, date?: string) => {
  const classId = await clase(date);
  return { classId, ...(await book(ctx.db, alumna(studentId), { studentId, classId }, NOW)) };
};

/** Una venta de caja de verdad, con su recibo, y lo que se vio de ella. */
const vendida = async (nombre: string, typeKey: string, pagos: Pago[], now = NOW) => {
  const studentId = await makeStudent(ctx.db, nombre);
  const v = await ventaDeCajaDePrueba(ctx.db, { studentId, typeKey, pagos: pagos.map(([method, amountCents]) => ({ method, amountCents })), conRecibo: true, now });
  return { studentId, saleId: v.saleId, packageId: v.packageId };
};
type Cambio = { studentId: string; typeKey: string; pagos?: Pago[]; ventaId?: string; vio?: VioVenta; precioVisto?: number };
/** Lo que manda la pantalla: con el mismo paquete, lo de la venta (D11); con otro, lo de la vitrina. */
const cambio = async (saleId: string, x: Cambio, now = NOW) => {
  const [t] = await ctx.db.select().from(packageType).where(eq(packageType.key, x.typeKey));
  const [l] = await ctx.db.select().from(saleLine).where(eq(saleLine.saleId, saleId));
  const visto = l.packageTypeId === t.id ? { precio: l.totalCents, clases: l.classes, vigenciaDias: l.validityDays } : { precio: t.priceCents, clases: t.classes, vigenciaDias: t.validityDays };
  return {
    saleId, ventaId: x.ventaId ?? randomUUID(), studentId: x.studentId, typeKey: x.typeKey, pagos: lineas(...(x.pagos ?? [])), precioVisto: x.precioVisto ?? visto.precio,
    vioPaquete: { clases: visto.clases, vigenciaDias: visto.vigenciaDias }, vio: x.vio ?? (await abrir(saleId, now)).vio,
  };
};
const cambiar = async (saleId: string, x: Cambio, now = NOW, e = gerencia) => cambiarVenta(ctx.db, e, await cambio(saleId, x, now), now);
/** Lo que manda «Seguir: cómo paga»: lo mismo que al guardar, sin el dinero ni el id. */
const sinCobro = ({ saleId, studentId, typeKey, precioVisto, vioPaquete, vio }: Awaited<ReturnType<typeof cambio>>) => ({ saleId, studentId, typeKey, precioVisto, vioPaquete, vio });
const revisar = async (saleId: string, x: Cambio, now = NOW, e = gerencia) => revisarCambio(ctx.db, e, sinCobro(await cambio(saleId, x, now)), now);
const anular = async (saleId: string, regreso: Regreso | null, now = NOW) => anularVenta(ctx.db, gerencia, { saleId, nota: 'Ya no quiso', regreso, vio: (await abrir(saleId, now)).vio }, now);
const corregir = async (saleId: string, pagos: Pago[], now = NOW) => corregirPago(ctx.db, gerencia, { saleId, correctionId: randomUUID(), pagos: lineas(...pagos), vio: (await abrir(saleId, now)).vio }, now);
/** Un aviso de la pasarela que confirma el pago de esa compra en línea: la paga y la entrega. */
const pagarEnLinea = (v: { paymentId: string | null; totalCents: number }, ref: string) =>
  inBookingTx(ctx.db, (tx) =>
    aplicarAvisoTx(tx, { proveedor: 'simulado', aviso: avisoDe({ tipo: 'cobro.pagado', referencia: ref, pagoId: v.paymentId!, montoCents: v.totalCents }), confirmado: cobroEs({ estado: 'pagado', referencia: ref, montoCents: v.totalCents }) }, NOW),
  );

/**
 * Cada peso, una vez, en una cadena de cambios (de la primera a la última): todo el dinero está en la última, en caja entró lo
 * mismo que hay en pie, cada pago de caja tiene su cobro (y su anulación, si se corrigió) y un traspaso no tiene ninguno.
 */
const cadaPesoUnaVez = async (...saleIds: string[]) => {
  const ms = await ctx.db.select().from(cashMovement).where(inArray(cashMovement.saleId, saleIds));
  const ultima = saleIds.at(-1)!;
  for (const id of saleIds.slice(0, -1)) expect(await disponible(id)).toBe(0);
  expect(ms.reduce((s, m) => s + m.amountCents, 0)).toBe(await disponible(ultima));
  for (const p of await ctx.db.select().from(payment).where(inArray(payment.saleId, saleIds))) {
    const suyos = ms.filter((m) => m.paymentId === p.id).map((m) => `${m.kind}:${m.method}:${m.amountCents}`).sort();
    const cobro = `cobro:${p.method}:${p.amountCents}`;
    expect(suyos).toEqual(p.method === 'traspaso' ? [] : p.status === 'anulado' ? [cobro, `cobro_anulado:${p.method}:${-p.amountCents}`] : [cobro]);
  }
};
/** El total de Caja, el cuadre y los movimientos de ese día dicen lo mismo. Da el día. */
const elDia = async (dia: string, now = NOW) => {
  const [d, c, ms] = [await ventasDelDia(ctx.db, gerencia, { dia }, now), await cuadreDelDia(ctx.db, gerencia, dia, now), await movimientosDelDia(ctx.db, dia)];
  expect([c.formas.reduce((s, f) => s + f.totalCents, 0), totalDe(ms)]).toEqual([d.total!.cents, d.total!.cents]);
  return { ...d, cuadre: c };
};
/** Como estaba: pagada, con su dinero, su recibo y su paquete. */
const intacta = async (saleId: string, ...cobros: string[]) => {
  expect(await fila(saleId)).toMatchObject({ status: 'pagada', replacedBy: null, voidedAt: null });
  expect(await movs(saleId)).toEqual(cobros);
  expect(await recibosDe(saleId)).toEqual(['pago:vigente']);
  expect((await paqueteDeVenta(ctx.db, saleId))!.voidedAt).toBeNull();
};
/** Cuántas ventas tiene: para saber que un «no» no dejó nada. */
const cuantasVentas = async (studentId: string) => (await ctx.db.select({ id: sale.id }).from(sale).where(eq(sale.studentId, studentId))).length;

describe('cambiar solo el paquete (D11, D12)', () => {
  it('pasa el dinero, cobra la diferencia, sustituye el recibo y no toca sus reservas ni le avisa', async () => {
    const v = await vendida('Ana Cambia', '12', [['efectivo', 100000], ['terminal', 110000]]);
    const b = await reservar(v.studentId);
    const avisos = async () => (await ctx.db.select().from(studentNotification).where(eq(studentNotification.studentId, v.studentId))).length;
    const antes = await avisos();
    const { folio } = await abrir(v.saleId);
    const luego = at(HOY, '11:00');
    const input = await cambio(v.saleId, { studentId: v.studentId, typeKey: 'ilimitado', pagos: [['transferencia', 130000]] });
    const r = await cambiarVenta(ctx.db, gerencia, input, luego);
    expect(r).toMatchObject({ saleId: input.ventaId, estado: 'normal', que: 'Ilimitado', totalCents: 340000, anticipoCents: 210000, anticipoDe: folio, vieneDeCambio: true, cobro: gerencia.name, formas: lineas(['transferencia', 130000]), reservas: [{ bookingId: b.bookingId }] });
    const pagos = await ctx.db.select().from(payment).where(eq(payment.saleId, input.ventaId));
    const viejos = await ctx.db.select().from(payment).where(eq(payment.saleId, v.saleId));
    const traspasos = pagos.filter((p) => p.method === 'traspaso');
    expect(new Map(traspasos.map((p) => [p.fromPaymentId, p.amountCents]))).toEqual(new Map(viejos.map((p) => [p.id, p.amountCents])));
    expect(traspasos.every((p) => p.originPaymentId === p.fromPaymentId && p.status === 'pagado')).toBe(true);
    expect(viejos.map((p) => p.status)).toEqual(['pagado', 'pagado']);
    expect(await movs(input.ventaId)).toEqual(['cobro:transferencia:130000']);
    expect(await fila(v.saleId)).toMatchObject({ status: 'anulada', voidKind: 'rehecha', replacedBy: input.ventaId, voidedBy: gerencia.id, voidedAt: luego });
    // El recibo nuevo toma el lugar del viejo, con fecha de hoy y todo el dinero dentro.
    const [[viejo], [nuevo]] = [await ctx.db.select().from(receipt).where(eq(receipt.saleId, v.saleId)), await ctx.db.select().from(receipt).where(eq(receipt.saleId, input.ventaId))];
    expect([viejo.status, viejo.replacedBy, nuevo.status]).toEqual(['sustituido', nuevo.id, 'vigente']);
    const foto = leerRecibo(nuevo.snapshot);
    expect(foto).toMatchObject({ tipo: 'pago', folio: r.folio, fecha: HOY, totalCents: 340000 });
    expect(foto.pagos.map((p) => `${p.forma}:${p.montoCents}`).sort()).toEqual(['transferencia:130000', 'traspaso:100000', 'traspaso:110000']);
    expect((await abrir(v.saleId)).reemplazadaPor).toEqual({ saleId: input.ventaId, folio: r.folio, por: gerencia.name, cuando: luego.toISOString(), alumna: null });
    expect([await disponible(v.saleId), await disponible(input.ventaId)]).toEqual([0, 340000]);
    expect(await paquete(v.packageId)).toMatchObject({ voidedAt: luego, voidedBy: gerencia.id, voidReason: 'Se cambió por Ilimitado' });
    expect(await balanceOf(ctx.db, v.packageId)).toBe(0);
    // No le sale hoja ni aviso (D17).
    expect(await ctx.db.select().from(ventaVista).where(eq(ventaVista.saleId, input.ventaId))).toHaveLength(1);
    expect(await avisos()).toBe(antes);
    expect(await bitacora(v.studentId)).toEqual([`Le cambió el paquete a Ana Cambia: ahora Ilimitado (${folio}, ahora ${r.folio}) · $1,300 por transferencia`]);
    await cadaPesoUnaVez(v.saleId, input.ventaId);
    await elDia(HOY);
    await bien(v.studentId);
  });

  it('por otro del mismo precio: no se cobra nada y el recibo dice solo lo ya pagado', async () => {
    const [t] = await ctx.db.select().from(packageType).where(eq(packageType.key, '12'));
    await ctx.db.insert(packageType).values({ ...t, id: undefined, key: 'mismo', name: '10 clases', classes: 10, recommended: false, visible: true });
    const v = await vendida('Ana Mismo Precio', '12', [['terminal', 210000]]);
    await expect(cambiar(v.saleId, { studentId: v.studentId, typeKey: 'mismo', pagos: [['efectivo', 1]] })).rejects.toThrow(PAGOS_NO_SUMAN);
    const r = await cambiar(v.saleId, { studentId: v.studentId, typeKey: 'mismo' });
    expect(r).toMatchObject({ que: '10 clases', totalCents: 210000, anticipoCents: 210000, formas: [], puede: { corregir: false } });
    expect(r.recibo!.pagos).toMatchObject([{ forma: 'traspaso', montoCents: 210000 }]);
    expect(await movs(r.saleId)).toEqual([]);
    await cadaPesoUnaVez(v.saleId, r.saleId);
  });

  it('si el paquete nuevo no alcanza la clase de su lista, conserva su lugar, pero no se le ofrece: va a la siguiente', async () => {
    const v = await vendida('Ana Corta', '12', [['efectivo', 210000]]);
    const bea = await makeStudent(ctx.db, 'Bea Sigue');
    await grantPackage(ctx.db, SISTEMA, { studentId: bea, typeKey: '12' }, NOW);
    const llena = await clase('2026-11-27');
    const [sale1] = await fillClass(ctx.db, llena, NOW);
    const deAna = await joinWaitlist(ctx.db, alumna(v.studentId), { studentId: v.studentId, classId: llena }, NOW);
    const deBea = await joinWaitlist(ctx.db, alumna(bea), { studentId: bea, classId: llena }, NOW);
    const dias = (validityDays: number) => ctx.db.update(packageType).set({ validityDays }).where(eq(packageType.key, 'ilimitado'));
    await dias(2);
    try {
      const r = await cambiar(v.saleId, { studentId: v.studentId, typeKey: 'ilimitado', pagos: [['terminal', 130000]] });
      expect(r).toMatchObject({ vence: '2026-11-25', esperas: [] });
    } finally {
      await dias(30); // la base es la misma para todo el archivo
    }
    expect([await estadoLista(deAna.entryId), await estadoLista(deBea.entryId)]).toEqual(['esperando', 'esperando']);
    await cancelBooking(ctx.db, alumna(sale1.studentId), { studentId: sale1.studentId, bookingId: sale1.bookingId }, NOW);
    expect([await estadoLista(deAna.entryId), await estadoLista(deBea.entryId)]).toEqual(['esperando', 'ofrecida']);
    await bien(bea);
  });

  it('dos cambios seguidos y luego anular: el origen sigue siendo el primer pago y todo regresa en su forma', async () => {
    const v = await vendida('Ana Cadena', '3', [['transferencia', 60000]]);
    const uno = await cambiar(v.saleId, { studentId: v.studentId, typeKey: '12', pagos: [['terminal', 150000]] });
    const dos = await cambiar(uno.saleId, { studentId: v.studentId, typeKey: 'ilimitado', pagos: [['efectivo', 130000]] });
    expect(dos.anticipoCents).toBe(210000);
    await cadaPesoUnaVez(v.saleId, uno.saleId, dos.saleId);
    // El de la primera pasa con su origen: ni el de la segunda, ni otra vez el de la primera.
    const [primero] = await ctx.db.select().from(payment).where(eq(payment.saleId, v.saleId));
    const segundos = await ctx.db.select().from(payment).where(eq(payment.saleId, uno.saleId));
    const terceros = (await ctx.db.select().from(payment).where(eq(payment.saleId, dos.saleId))).filter((p) => p.method === 'traspaso');
    expect(Object.fromEntries(terceros.map((p) => [p.amountCents, [p.fromPaymentId, p.originPaymentId]]))).toEqual({
      60000: [segundos.find((p) => p.method === 'traspaso')!.id, primero.id], 150000: [segundos.find((p) => p.method === 'terminal')!.id, segundos.find((p) => p.method === 'terminal')!.id],
    });
    // «No se cobró» no se puede (D7).
    await expect(anular(dos.saleId, null)).rejects.toMatchObject({ code: 'SOLO_REGRESANDO' });
    const formas = await regresoRecomendado(ctx.db, dos.saleId);
    expect(formas).toEqual(lineas(['efectivo', 130000], ['terminal', 150000], ['transferencia', 60000]));
    const [folio1, folio2] = [(await abrir(v.saleId)).folio, (await abrir(uno.saleId)).folio];
    const r = await anular(dos.saleId, { formas });
    expect(r.devoluciones.map((d) => [d.method, d.amountCents, d.de, d.porQue])).toEqual([['efectivo', 130000, null, null], ['terminal', 150000, folio2, null], ['transferencia', 60000, folio1, null]]);
    await cadaPesoUnaVez(v.saleId, uno.saleId, dos.saleId); // no queda nada disponible en ninguna y caja da cero
    expect(await disponible(dos.saleId)).toBe(0);
    await bien(v.studentId);
  });

  it('el dinero pasa en su orden: transferencia, tarjeta y efectivo, y el que ya venía de antes, por la forma en que entró', async () => {
    /** La forma en que entró cada traspaso, en el orden en que se guardaron: `cmin` es el número de la orden dentro de su transacción. */
    const enOrden = async (saleId: string) => {
      const r = await ctx.db.execute(sql`select o.method from payment p join payment o on o.id = p.origin_payment_id where p.sale_id = ${saleId} and p.method = 'traspaso' order by p.cmin::text::int`);
      return r.rows.map((x) => (x as { method: string }).method);
    };
    // Los pagos de una venta tienen la misma hora y un id al azar: sin su orden saldrían revueltos. Tres veces, para que no acierte por suerte.
    for (const n of [1, 2, 3]) {
      const v = await vendida(`Ana Orden ${n}`, '3', [['efectivo', 20000], ['terminal', 20000], ['transferencia', 20000]]);
      const uno = await cambiar(v.saleId, { studentId: v.studentId, typeKey: '12', pagos: [['transferencia', 150000]] });
      expect(await enOrden(uno.saleId)).toEqual(['transferencia', 'terminal', 'efectivo']);
      const dos = await cambiar(uno.saleId, { studentId: v.studentId, typeKey: 'ilimitado', pagos: [['efectivo', 130000]] });
      expect(await enOrden(dos.saleId)).toEqual(['transferencia', 'transferencia', 'terminal', 'efectivo']);
      await cadaPesoUnaVez(v.saleId, uno.saleId, dos.saleId);
    }
  });

  it('la ya cambiada no se cambia otra vez: CAMBIO, y dice por cuál', async () => {
    const v = await vendida('Ana Otra Vez', '3', [['efectivo', 60000]]);
    const uno = await cambiar(v.saleId, { studentId: v.studentId, typeKey: '12', pagos: [['efectivo', 150000]] });
    for (const typeKey of ['12', 'ilimitado']) {
      const x = { studentId: v.studentId, typeKey, pagos: [['efectivo', typeKey === '12' ? 150000 : 280000]] as Pago[] };
      for (const intento of [() => cambiar(v.saleId, x), () => revisar(v.saleId, x)]) await expect(intento()).rejects.toMatchObject({ code: 'CAMBIO', actual: { estado: 'cambiada', reemplazadaPor: { saleId: uno.saleId } } });
    }
    expect(await cuantasVentas(v.studentId)).toBe(2);
    await cadaPesoUnaVez(v.saleId, uno.saleId);
  });

  it('corregida antes de cambiarla: pasa solo el pago que quedó en pie, con su forma de ahora; y la diferencia se corrige después sin tocar lo de antes', async () => {
    const v = await vendida('Ana Corrige Y Cambia', '3', [['efectivo', 60000]]);
    await corregir(v.saleId, [['transferencia', 60000]]);
    const { folio } = await abrir(v.saleId);
    const r = await cambiar(v.saleId, { studentId: v.studentId, typeKey: '12', pagos: [['efectivo', 150000]] });
    expect(r).toMatchObject({ anticipoCents: 60000, anticipoDe: folio, regresoSugerido: lineas(['efectivo', 150000], ['transferencia', 60000]) });
    expect(r.partesDelRegreso).toEqual([{ method: 'transferencia', amountCents: 60000, de: folio }, { method: 'efectivo', amountCents: 150000, de: null }]);
    expect(await recibosDe(v.saleId)).toEqual(['pago:sustituido', 'pago:sustituido']);
    // Solo se corrige la diferencia: los $2,100 completos no suman.
    await expect(corregir(r.saleId, [['terminal', 210000]])).rejects.toThrow(PAGOS_NO_SUMAN);
    const corregida = await corregir(r.saleId, [['terminal', 150000]]);
    expect(corregida).toMatchObject({ estado: 'corregida', anticipoCents: 60000, formas: lineas(['terminal', 150000]) });
    await cadaPesoUnaVez(v.saleId, r.saleId);
    // Y cambiarla otra vez se lleva cada parte con la forma en que quedó; `leerDineroDeVenta` la lee de su origen.
    const karla = await makeStudent(ctx.db, 'Karla Tercera');
    const tercera = await cambiar(r.saleId, { studentId: karla, typeKey: '12' });
    expect(tercera.partesDelRegreso).toHaveLength(2);
    expect(tercera.partesDelRegreso).toEqual(expect.arrayContaining([{ method: 'transferencia', amountCents: 60000, de: folio }, { method: 'terminal', amountCents: 150000, de: corregida.folio }]));
    await cadaPesoUnaVez(v.saleId, r.saleId, tercera.saleId);
    await elDia(HOY);
  });

  it('de cortesía a cortesía, sin dinero ni recibo, con su permiso', async () => {
    const studentId = await makeStudent(ctx.db, 'Ana Regalo');
    const v = await ventaDeCajaDePrueba(ctx.db, { studentId, typeKey: '3', cortesia: true, now: NOW });
    const input = await cambio(v.saleId, { studentId, typeKey: '12' });
    expect(input.precioVisto).toBe(210000); // el de lista: es lo que enseña la vitrina
    // Vender no basta para dar otra cortesía.
    for (const permissions of [['caja.ingresos', 'caja.anular'], ['caja.ingresos', 'caja.anular', 'paquetes.vender']] as PermissionKey[][]) {
      const e = await makeEquipo(ctx.db, 'duena', { permissions });
      await expect(cambiarVenta(ctx.db, e, input, NOW)).rejects.toThrow(SIN_PERMISO);
      await expect(revisar(v.saleId, { studentId, typeKey: '12' }, NOW, e)).rejects.toThrow(SIN_PERMISO);
    }
    await expect(cambiarVenta(ctx.db, gerencia, { ...input, pagos: lineas(['efectivo', 210000]) }, NOW)).rejects.toThrow(PAGOS_NO_SUMAN);
    await revisar(v.saleId, { studentId, typeKey: '12' });
    const soloCortesia = await makeEquipo(ctx.db, 'duena', { permissions: ['caja.ingresos', 'caja.anular', 'paquetes.cortesia'] });
    expect(await cambiarVenta(ctx.db, soloCortesia, input, NOW)).toMatchObject({ cortesia: true, totalCents: 0, folio: null, formas: [], anticipoCents: 0 });
    expect([await movs(input.ventaId), await recibosDe(input.ventaId)]).toEqual([[], []]);
    expect(await fila(v.saleId)).toMatchObject({ status: 'anulada', voidKind: 'rehecha', replacedBy: input.ventaId });
    expect(await ctx.db.select().from(cortesiaVista).where(eq(cortesiaVista.saleId, input.ventaId))).toHaveLength(1);
    // Repetirla no hace otra.
    expect(await cambiarVenta(ctx.db, soloCortesia, input, NOW)).toMatchObject({ saleId: input.ventaId });
    expect(await cuantasVentas(studentId)).toBe(2);
    await bien(studentId);
  });

  it('más barato, con menos clases que las reservadas, igual que antes, con otro precio u otras clases, oculto o sin cobrar bien: no, y no cambia nada', async () => {
    const v = await vendida('Ana No Cambia', '12', [['efectivo', 210000]]);
    for (let i = 0; i < 2; i++) await reservar(v.studentId, '2026-11-27');
    const { studentId } = v;
    const los2 = async (x: Cambio, como: object) => {
      for (const f of [cambiar, revisar]) await expect(f(v.saleId, x)).rejects.toMatchObject(como);
    };
    await los2({ studentId, typeKey: '3' }, { code: 'MAS_BARATO' });
    await los2({ studentId, typeKey: '12' }, { code: 'SIN_CAMBIOS' });
    await los2({ studentId, typeKey: 'ilimitado', pagos: [['efectivo', 130000]], precioVisto: 330000 }, { message: PRECIO_CAMBIO });
    const input = await cambio(v.saleId, { studentId, typeKey: 'ilimitado', pagos: [['efectivo', 130000]] });
    for (const vioPaquete of [{ clases: 20, vigenciaDias: 30 }, { clases: null, vigenciaDias: 31 }]) await expect(cambiarVenta(ctx.db, gerencia, { ...input, vioPaquete }, NOW)).rejects.toThrow(PAQUETE_CAMBIO);
    for (const pagos of [lineas(['efectivo', 340000]), lineas(['efectivo', 129999]), []]) await expect(cambiarVenta(ctx.db, gerencia, { ...input, pagos }, NOW)).rejects.toThrow(PAGOS_NO_SUMAN);
    const [caro] = await ctx.db.insert(packageType).values({ ...(await ctx.db.select().from(packageType).where(eq(packageType.key, '12')))[0], id: undefined, key: 'privada', name: 'Privada', classes: 1, priceCents: 250000, recommended: false }).returning();
    await los2({ studentId, typeKey: 'privada', pagos: [['efectivo', 40000]] }, { code: 'MENOS_QUE_RESERVADAS' });
    await ctx.db.update(packageType).set({ visible: false, classes: 5 }).where(eq(packageType.id, caro.id));
    await los2({ studentId, typeKey: 'privada', pagos: [['efectivo', 40000]] }, { message: 'Ese paquete ya no se vende.' });
    await expect(cambiarVenta(ctx.db, gerencia, { ...input, typeKey: 'no-existe' }, NOW)).rejects.toThrow('Ese paquete ya no se vende.');
    await intacta(v.saleId, 'cobro:efectivo:210000');
    expect(await cuantasVentas(studentId)).toBe(1);
  });

  it('una entrada mal formada contesta en español y no mueve nada; los ids en mayúsculas son los mismos', async () => {
    const v = await vendida('Ana Datos', '3', [['efectivo', 60000]]);
    const input = await cambio(v.saleId, { studentId: v.studentId, typeKey: '12', pagos: [['efectivo', 150000]] });
    const mal: unknown[] = [null, undefined, {}, { ...input, saleId: 'x' }, { ...input, ventaId: undefined }, { ...input, typeKey: 5 }, { ...input, typeKey: 'a\u0000b' }, { ...input, precioVisto: 1.5 }, { ...input, vioPaquete: null }, { ...input, vioPaquete: { clases: 0, vigenciaDias: 30 } }, { ...input, vio: undefined }];
    for (const x of mal) {
      await expect(cambiarVenta(ctx.db, gerencia, x as never, NOW), JSON.stringify(x)).rejects.toThrow('Revisa los datos.');
    }
    await expect(revisarCambio(ctx.db, gerencia, null as never, NOW)).rejects.toThrow('Revisa los datos.');
    await expect(cambiarVenta(ctx.db, gerencia, { ...input, studentId: 'nadie' }, NOW)).rejects.toThrow(NO_ALUMNA);
    await expect(cambiarVenta(ctx.db, gerencia, { ...input, saleId: randomUUID() }, NOW)).rejects.toThrow('No encontramos esa venta.');
    await expect(cambiarVenta(ctx.db, gerencia, { ...input, pagos: [...input.pagos, ...input.pagos] }, NOW)).rejects.toThrow(PAGOS_NO_SUMAN);
    await intacta(v.saleId, 'cobro:efectivo:60000');
    const altas = { ...input, saleId: v.saleId.toUpperCase(), ventaId: input.ventaId.toUpperCase(), vio: { ...input.vio, pagos: input.vio.pagos.map((x) => x.toUpperCase()) } };
    expect(await cambiarVenta(ctx.db, gerencia, altas, NOW)).toMatchObject({ saleId: input.ventaId });
    for (const x of [altas, input]) expect(await cambiarVenta(ctx.db, gerencia, x, NOW)).toMatchObject({ saleId: input.ventaId });
    expect(await cuantasVentas(v.studentId)).toBe(2);
  });
});

describe('cuando no se cambia (D8, D9, D12)', () => {
  it('con una pausa aceptada que no ha terminado o una sin contestar, EN_PAUSA, y tampoco se pasa; quitada o retirada, sí', async () => {
    const v = await vendida('Ana En Pausa', '12', [['efectivo', 210000]]);
    const bea = await makeStudent(ctx.db, 'Bea Sin Pausa');
    const pausa = { packageId: v.packageId, studentId: v.studentId, reason: 'viaje' };
    const [p] = await ctx.db.insert(freezeRequest).values({ ...pausa, fromDate: '2026-11-28', toDate: '2026-12-02', status: 'aceptada', decidedAt: NOW }).returning({ id: freezeRequest.id });
    const sube = await cambio(v.saleId, { studentId: v.studentId, typeKey: 'ilimitado', pagos: [['efectivo', 130000]] });
    // Va con cómo está la venta: la pantalla la vuelve a leer (`seRecarga`).
    await expect(cambiarVenta(ctx.db, gerencia, sube, NOW)).rejects.toMatchObject({ code: 'EN_PAUSA', actual: { puede: { cambiar: false, anular: true } } });
    await expect(cambiar(v.saleId, { studentId: bea, typeKey: '12' })).rejects.toMatchObject({ code: 'EN_PAUSA' });
    await intacta(v.saleId, 'cobro:efectivo:210000');
    await ctx.db.update(freezeRequest).set({ status: 'quitada', liftedAt: NOW }).where(eq(freezeRequest.id, p.id));
    const [pedida] = await ctx.db.insert(freezeRequest).values({ ...pausa, fromDate: '2026-12-05', toDate: '2026-12-09', status: 'en_revision' }).returning({ id: freezeRequest.id });
    await expect(cambiarVenta(ctx.db, gerencia, sube, NOW)).rejects.toMatchObject({ code: 'EN_PAUSA', actual: { puede: { cambiar: false, anular: true } } });
    await expect(cambiar(v.saleId, { studentId: bea, typeKey: '12' })).rejects.toMatchObject({ code: 'EN_PAUSA' });
    // Su solicitud sigue esperando: nadie la rechazó sin decirle.
    const solicitud = async () => (await ctx.db.select().from(freezeRequest).where(eq(freezeRequest.id, pedida.id)))[0].status;
    expect(await solicitud()).toBe('en_revision');
    await ctx.db.update(freezeRequest).set({ status: 'retirada' }).where(eq(freezeRequest.id, pedida.id));
    expect(await cambiarVenta(ctx.db, gerencia, sube, NOW)).toMatchObject({ que: 'Ilimitado' });
  });

  it('ya vencido, VENCIDO: ni se cambia ni se pasa, y no se mueve nada; el día en que vence, todavía sí', async () => {
    const v = await vendida('Ana Vencida', '12', [['efectivo', 210000]], at('2026-10-20', '12:00')); // vence el 19 de noviembre
    const bea = await makeStudent(ctx.db, 'Bea Vencida');
    const casos: Cambio[] = [{ studentId: v.studentId, typeKey: 'ilimitado', pagos: [['terminal', 130000]] }, { studentId: bea, typeKey: '12' }];
    for (const x of casos) await expect(cambiar(v.saleId, x)).rejects.toMatchObject({ code: 'VENCIDO', actual: { puede: { cambiar: false, anular: true } } });
    await intacta(v.saleId, 'cobro:efectivo:210000');
    expect(await cambiar(v.saleId, casos[1], at('2026-11-19', '20:00'))).toMatchObject({ studentId: bea, anticipoCents: 210000 });
  });

  it('con clases usadas, con ajustes o con dinero ya devuelto: ni se cambia ni se pasa, y dice cuál', async () => {
    const bea = await makeStudent(ctx.db, 'Bea No Recibe');
    const no = async (v: { saleId: string; studentId: string }, como: object, ...caja: string[]) => {
      for (const f of [cambiar, revisar]) {
        await expect(f(v.saleId, { studentId: v.studentId, typeKey: 'ilimitado', pagos: [['efectivo', 130000]] })).rejects.toMatchObject(como);
        await expect(f(v.saleId, { studentId: bea, typeKey: '12' })).rejects.toMatchObject(como);
      }
      await intacta(v.saleId, ...caja);
    };
    const usada = await vendida('Ana Usó', '12', [['efectivo', 210000]]);
    const b = await reservar(usada.studentId);
    await ctx.db.update(booking).set({ status: 'cancelada_tarde' }).where(eq(booking.id, b.bookingId));
    await no(usada, { code: 'YA_USADO', actual: { usadas: 1 } }, 'cobro:efectivo:210000');
    const ajustada = await vendida('Ana Ajuste', '12', [['efectivo', 210000]]);
    await ajustarPaquete(ctx.db, gerencia, { packageId: ajustada.packageId, studentId: ajustada.studentId, quedan: 13, motivo: MOTIVOS_AJUSTAR[0] }, NOW);
    await no(ajustada, { code: 'CON_AJUSTES', actual: { ajusteNeto: 1 } }, 'cobro:efectivo:210000');
    const devuelta = await vendida('Ana Ya Devuelta', '12', [['efectivo', 210000]]);
    await ctx.db.transaction(async (tx) => {
      const [r] = await tx.insert(refund).values({ saleId: devuelta.saleId, method: 'efectivo', amountCents: 10000, status: 'hecho', classesEffect: 'dejar', note: 'Una parte', createdBy: gerencia.id, createdAt: NOW, doneAt: NOW }).returning({ id: refund.id });
      await tx.insert(cashMovement).values({ kind: 'devolucion', method: 'efectivo', amountCents: -10000, refundId: r.id, saleId: devuelta.saleId, createdBy: gerencia.id, createdAt: NOW });
    });
    await no(devuelta, { code: 'YA_DEVUELTA' }, 'cobro:efectivo:210000', 'devolucion:efectivo:-10000');
    const anulada = await vendida('Ana Anulada', '12', [['efectivo', 210000]]);
    const input = await cambio(anulada.saleId, { studentId: anulada.studentId, typeKey: 'ilimitado', pagos: [['efectivo', 130000]] });
    await anular(anulada.saleId, null);
    await expect(cambiarVenta(ctx.db, gerencia, input, NOW)).rejects.toMatchObject({ code: 'CAMBIO', actual: { estado: 'anulada' } });
    expect(await cuantasVentas(bea)).toBe(0);
  });

  it('pagada en línea, entregada o no, o con dinero que entró en línea: VENTA_EN_LINEA, al revisar y al guardar, y no mueve nada (D8)', async () => {
    const [studentId, bea] = [await makeStudent(ctx.db, 'Ana En Línea'), await makeStudent(ctx.db, 'Bea En Línea')];
    const abierta = (n: number) => ventaAbiertaDePrueba(ctx.db, { studentId, typeKey: '3', minutos: 15, now: NOW, pendiente: { referencia: `ch_ca_${n}` } });
    const sinPagar = await abierta(1);
    const datos = { saleId: sinPagar.saleId, ventaId: randomUUID(), studentId, typeKey: '12', pagos: lineas(['efectivo', 150000]), precioVisto: 210000, vioPaquete: { clases: 12, vigenciaDias: 30 }, vio: { pagos: [], reservas: [], esperas: [] } };
    await expect(cambiarVenta(ctx.db, gerencia, datos, NOW)).rejects.toThrow('No encontramos esa venta.'); // sin pagar, para Caja no existe
    await pagarEnLinea(sinPagar, 'ch_ca_1');
    // Pagada y sin su paquete todavía: se dice antes de buscarlo.
    const sinEntregar = await abierta(2);
    await ctx.db.transaction(async (tx) => {
      await tx.update(payment).set({ status: 'pagado', paidAt: NOW }).where(eq(payment.id, sinEntregar.paymentId!));
      await tx.update(sale).set({ status: 'pagada', paidAt: NOW }).where(eq(sale.id, sinEntregar.saleId));
    });
    // Cambiada en caja (3d): el dinero sigue siendo de la tarjeta.
    const deLinea = await abierta(3);
    await pagarEnLinea(deLinea, 'ch_ca_3');
    const cambiada = await ventaConTraspasoDePrueba(ctx.db, { viejaId: deLinea.saleId, typeKey: '12', diferencia: lineas(['efectivo', 150000]), now: NOW });
    for (const { saleId } of [sinPagar, sinEntregar, cambiada]) {
      const antes = await movs(saleId);
      for (const x of [{ studentId, typeKey: 'ilimitado', pagos: [['efectivo', 1]] }, { studentId: bea, typeKey: '12' }] as Cambio[]) {
        for (const f of [cambiar, revisar]) await expect(f(saleId, x)).rejects.toMatchObject({ code: 'VENTA_EN_LINEA', actual: { saleId, porQueNo: 'VENTA_EN_LINEA' } });
      }
      expect(await movs(saleId)).toEqual(antes);
      expect(await fila(saleId)).toMatchObject({ status: 'pagada', replacedBy: null });
    }
    expect(await cuantasVentas(bea)).toBe(0);
  });

  it('si el siguiente ya arrancó porque reservó todas las de este, CON_OTRO_PAQUETE; el que espera en la fila sí se cambia', async () => {
    const v = await vendida('Ana Dos A La Vez', '3', [['efectivo', 60000]]);
    const siguiente = await grantPackage(ctx.db, SISTEMA, { studentId: v.studentId, typeKey: '12' }, NOW);
    for (const d of ['2026-11-25', '2026-11-26', '2026-11-27']) await reservar(v.studentId, d);
    expect((await paquete(siguiente)).startsOn).toBe(HOY);
    await expect(cambiar(v.saleId, { studentId: v.studentId, typeKey: '12', pagos: [['efectivo', 150000]] })).rejects.toMatchObject({ code: 'CON_OTRO_PAQUETE' });
    await intacta(v.saleId, 'cobro:efectivo:60000');
    const bea = await makeStudent(ctx.db, 'Bea En Fila');
    const adelante = await grantPackage(ctx.db, SISTEMA, { studentId: bea, typeKey: '12' }, NOW);
    const w = await ventaDeCajaDePrueba(ctx.db, { studentId: bea, typeKey: '3', conRecibo: true, now: NOW });
    const detras = await grantPackage(ctx.db, SISTEMA, { studentId: bea, typeKey: '3' }, NOW);
    const r = await cambiar(w.saleId, { studentId: bea, typeKey: '12', pagos: [['efectivo', 150000]] });
    const nuevo = (await paqueteDeVenta(ctx.db, r.saleId))!;
    expect(nuevo).toMatchObject({ followsId: adelante, startsOn: '2026-12-24' });
    // Quien lo esperaba a él espera al nuevo.
    expect(await paquete(detras)).toMatchObject({ followsId: nuevo.id, voidedAt: null });
    await bien(v.studentId, bea);
  });

  it('quien puede anular pero no vender, o no puede ver la venta, no la cambia ni la pasa, y no se mueve nada', async () => {
    const v = await vendida('Ana Sin Permiso', '12', [['efectivo', 210000]]);
    const bea = await makeStudent(ctx.db, 'Bea Sin Permiso');
    const casos: Cambio[] = [{ studentId: v.studentId, typeKey: 'ilimitado', pagos: [['efectivo', 130000]] }, { studentId: bea, typeKey: '12' }];
    for (const permissions of [['caja.ingresos', 'caja.anular'], ['caja.ingresos', 'caja.anular', 'paquetes.cortesia'], ['caja.anular', 'paquetes.vender'], ['caja.ingresos', 'paquetes.vender']] as PermissionKey[][]) {
      const e = await makeEquipo(ctx.db, 'duena', { permissions });
      for (const x of casos) for (const f of [cambiar, revisar]) await expect(f(v.saleId, x, NOW, e), permissions.join()).rejects.toThrow(SIN_PERMISO);
    }
    // La de ayer, a quien solo ve las de hoy: tampoco, y se dice antes de mover nada (D16).
    const deAyer = await vendida('Ana De Ayer', '12', [['efectivo', 210000]], at('2026-11-22', '18:00'));
    const soloHoy = await makeEquipo(ctx.db, 'duena', { permissions: ['caja.hoy', 'caja.anular', 'paquetes.vender'] });
    for (const f of [cambiar, revisar]) await expect(f(deAyer.saleId, { studentId: deAyer.studentId, typeKey: 'ilimitado', pagos: [['efectivo', 130000]] }, NOW, soloHoy)).rejects.toThrow(SIN_PERMISO);
    for (const { saleId } of [v, deAyer]) await intacta(saleId, 'cobro:efectivo:210000');
  });

  it('una muestra no se cambia por un paquete normal si tiene otro en pie, CON_OTRO_PAQUETE; con el otro ya vencido, sí', async () => {
    const v = await vendida('Ana Muestra Y Más', 'muestra', [['efectivo', 15000]]);
    const otro = await grantPackage(ctx.db, SISTEMA, { studentId: v.studentId, typeKey: '3' }, NOW);
    const x: Cambio = { studentId: v.studentId, typeKey: '12', pagos: [['efectivo', 195000]] };
    await expect(cambiar(v.saleId, x)).rejects.toMatchObject({ code: 'CON_OTRO_PAQUETE' });
    await intacta(v.saleId, 'cobro:efectivo:15000');
    await ctx.db.update(studentPackage).set({ startsOn: '2026-10-01', expiresOn: '2026-10-31' }).where(eq(studentPackage.id, otro));
    const r = await cambiar(v.saleId, x);
    expect(r).toMatchObject({ que: '12 clases', anticipoCents: 15000 });
    await cadaPesoUnaVez(v.saleId, r.saleId);
  });
});

describe('revisar el cambio antes de recibir la diferencia (`revisarCambio`)', () => {
  it('si se puede, no contesta nada, no mueve nada y no espera a nadie; guardar después sale igual', async () => {
    const v = await vendida('Ana Revisa', '12', [['efectivo', 210000]]);
    const bea = await makeStudent(ctx.db, 'Bea Revisa');
    const x: Cambio = { studentId: v.studentId, typeKey: 'ilimitado', pagos: [['efectivo', 130000]] };
    expect(await revisar(v.saleId, x)).toBeUndefined();
    await revisar(v.saleId, { studentId: bea, typeKey: 'ilimitado' });
    // Sin candados: contesta aunque otra persona tenga la venta y a las dos alumnas tomadas.
    await ctx.newDb().transaction(async (tx) => {
      for (const id of [v.studentId, bea].sort()) await holdStudent(id)(tx);
      await bloquearVentas(tx, [v.saleId]);
      await revisar(v.saleId, x);
    });
    expect([await cuantasVentas(v.studentId), await cuantasVentas(bea)]).toEqual([1, 0]);
    await intacta(v.saleId, 'cobro:efectivo:210000');
    await cambiar(v.saleId, x);
  });

  it('no promete nada: si entre revisar y guardar corrigen la venta o sube el precio, al guardar se dice y no se cobra', async () => {
    const v = await vendida('Ana Entre Dos', '12', [['efectivo', 210000]]);
    const input = await cambio(v.saleId, { studentId: v.studentId, typeKey: 'ilimitado', pagos: [['efectivo', 130000]] });
    await revisarCambio(ctx.db, gerencia, sinCobro(input), NOW);
    await ctx.db.update(packageType).set({ priceCents: 350000 }).where(eq(packageType.key, 'ilimitado'));
    try {
      await expect(cambiarVenta(ctx.db, gerencia, input, NOW)).rejects.toThrow(PRECIO_CAMBIO);
    } finally {
      await ctx.db.update(packageType).set({ priceCents: 340000 }).where(eq(packageType.key, 'ilimitado'));
    }
    await corregir(v.saleId, [['terminal', 210000]]);
    await expect(cambiarVenta(ctx.db, gerencia, input, NOW)).rejects.toMatchObject({ code: 'CAMBIO', actual: { estado: 'corregida' } });
    expect(await cuantasVentas(v.studentId)).toBe(1);
  });

  it('dice que no con el mismo error que al guardar: otro paquete corriendo, vencido, en pausa, alguien más la cambió, otro precio, sin permiso', async () => {
    const v = await vendida('Ana Dos Revisa', '3', [['efectivo', 60000]]);
    await grantPackage(ctx.db, SISTEMA, { studentId: v.studentId, typeKey: '12' }, NOW);
    for (const d of ['2026-11-25', '2026-11-26', '2026-11-27']) await reservar(v.studentId, d);
    await expect(revisar(v.saleId, { studentId: v.studentId, typeKey: '12' })).rejects.toMatchObject({ code: 'CON_OTRO_PAQUETE' });
    await revisar(v.saleId, { studentId: await makeStudent(ctx.db, 'Bea Dos Revisa'), typeKey: '12' }); // a otra alumna, sí

    const vencida = await vendida('Ana Vencida Revisa', '12', [['efectivo', 210000]], at('2026-10-20', '12:00'));
    await expect(revisar(vencida.saleId, { studentId: vencida.studentId, typeKey: 'ilimitado' })).rejects.toMatchObject({ code: 'VENCIDO', actual: { vence: '2026-11-19', puede: { cambiar: false, anular: true } } });

    const w = await vendida('Ana Pausa Revisa', '12', [['efectivo', 210000]]);
    const visto = (await abrir(w.saleId)).vio;
    const sube: Cambio = { studentId: w.studentId, typeKey: 'ilimitado' };
    await expect(revisar(w.saleId, { ...sube, precioVisto: 330000 })).rejects.toThrow(PRECIO_CAMBIO);
    await expect(revisar(w.saleId, sube, NOW, await makeEquipo(ctx.db, 'duena', { permissions: ['caja.ingresos', 'caja.anular'] }))).rejects.toThrow(SIN_PERMISO);
    await corregir(w.saleId, [['terminal', 210000]]);
    await expect(revisar(w.saleId, { ...sube, vio: visto })).rejects.toMatchObject({ code: 'CAMBIO', actual: { estado: 'corregida' } });
    await ctx.db.insert(freezeRequest).values({ packageId: w.packageId, studentId: w.studentId, reason: 'viaje', fromDate: '2026-11-28', toDate: '2026-12-02', status: 'en_revision' });
    await expect(revisar(w.saleId, sube)).rejects.toMatchObject({ code: 'EN_PAUSA', actual: { pausa: 'pedida' } });
  });

  it('una muestra que cuesta más y ella ya tomó, o su cuenta de baja, se dice aquí y no después de cobrar', async () => {
    const v = await vendida('Ana Suelta', 'suelta', [['efectivo', 10000]]);
    const [ya, otraCuenta, baja] = [await makeStudent(ctx.db, 'Bea Ya'), await makeStudent(ctx.db, 'Bea Misma'), await makeStudent(ctx.db, 'Caro Baja')];
    await grantPackage(ctx.db, SISTEMA, { studentId: ya, typeKey: 'muestra' }, NOW);
    await ctx.db.update(student).set({ phone: '998 555 0177' }).where(inArray(student.id, [ya, otraCuenta]));
    await ctx.db.update(student).set({ active: false }).where(eq(student.id, baja));
    for (const f of [revisar, cambiar]) {
      const con = (studentId: string) => f(v.saleId, { studentId, typeKey: 'muestra', pagos: [['efectivo', 5000]] });
      await expect(con(ya)).rejects.toThrow(MUESTRA_UNA_VEZ);
      await expect(con(otraCuenta)).rejects.toThrow('Ya tomó la clase muestra con otra cuenta (mismo celular): Bea Ya.');
      await expect(con(baja)).rejects.toThrow(NO_ALUMNA);
    }
    await intacta(v.saleId, 'cobro:efectivo:10000');
  });

  it('la muestra que ya tomó otra cuenta con su celular se dice al revisar, también si esa cuenta es la que pierde la venta o si hay otra más', async () => {
    // Ana ya tomó su muestra y además pagó una clase suelta: pasársela a Bea, su otra cuenta, como muestra sería la segunda.
    const ana = await vendida('Ana Ya Tomó', 'suelta', [['efectivo', 10000]]);
    await grantPackage(ctx.db, SISTEMA, { studentId: ana.studentId, typeKey: 'muestra' }, NOW);
    const bea = await makeStudent(ctx.db, 'Bea De Ana');
    await ctx.db.update(student).set({ phone: '998 555 0161' }).where(inArray(student.id, [ana.studentId, bea]));
    // Tres cuentas y dos muestras: la de Abril, que se pasa, no cuenta; la de Berta, sí, aunque por nombre salga después.
    const [abril, berta] = [await vendida('Abril Tres', 'muestra', [['efectivo', 15000]]), await vendida('Berta Tres', 'muestra', [['efectivo', 15000]])];
    const carla = await makeStudent(ctx.db, 'Carla Tres');
    await ctx.db.update(student).set({ phone: '998 555 0162' }).where(inArray(student.id, [abril.studentId, berta.studentId, carla]));
    for (const f of [revisar, cambiar]) {
      await expect(f(ana.saleId, { studentId: bea, typeKey: 'muestra', pagos: [['efectivo', 5000]] })).rejects.toThrow('Ya tomó la clase muestra con otra cuenta (mismo celular): Ana Ya Tomó.');
      await expect(f(abril.saleId, { studentId: carla, typeKey: 'muestra' })).rejects.toThrow('Ya tomó la clase muestra con otra cuenta (mismo celular): Berta Tres.');
    }
    await intacta(ana.saleId, 'cobro:efectivo:10000');
    await intacta(abril.saleId, 'cobro:efectivo:15000');
  });

  it('si el lugar que le ofrecieron ya pasó de su hora, lo dice al revisar y no al guardar', async () => {
    const v = await vendida('Ana Oferta', '12', [['efectivo', 210000]]);
    const llena = await clase('2026-11-28');
    const [sale1] = await fillClass(ctx.db, llena, NOW);
    const w = await joinWaitlist(ctx.db, alumna(v.studentId), { studentId: v.studentId, classId: llena }, NOW);
    await cancelBooking(ctx.db, alumna(sale1.studentId), { studentId: sale1.studentId, bookingId: sale1.bookingId }, NOW);
    const [e] = await ctx.db.select().from(waitlistEntry).where(eq(waitlistEntry.id, w.entryId));
    expect(e.status).toBe('ofrecida');
    const luego = new Date(e.offerExpiresAt!.getTime() + 60_000);
    const x: Cambio = { studentId: v.studentId, typeKey: 'ilimitado', pagos: [['efectivo', 130000]], vio: (await abrir(v.saleId, luego)).vio };
    expect(x.vio!.esperas).toEqual([w.entryId]);
    await expect(revisar(v.saleId, x, luego)).rejects.toMatchObject({ code: 'CAMBIO', actual: { vio: { esperas: [] } } });
    await revisar(v.saleId, { ...x, vio: undefined }, luego);
    await cambiar(v.saleId, { ...x, vio: undefined }, luego);
  });
});

describe('pasarla a otra alumna (D10, D11)', () => {
  it('con el mismo paquete pasa como se vendió, aunque hoy cueste más, cueste menos o ya no se venda, sin cobrar ni regresar nada', async () => {
    const [tipo] = await ctx.db.select().from(packageType).where(eq(packageType.key, '12'));
    const hoyEs: [string, Partial<typeof packageType.$inferInsert>][] = [
      ['Subió', { priceCents: 250000, name: 'Doce', classes: 10, validityDays: 20 }],
      ['Bajó', { priceCents: 150000 }],
      ['Oculto', { visible: false }],
    ];
    for (const [nombre, cambios] of hoyEs) {
      const v = await vendida(`Ana ${nombre}`, '12', [['efectivo', 100000], ['terminal', 110000]]);
      const bea = await makeStudent(ctx.db, `Bea ${nombre}`);
      await ctx.db.update(packageType).set(cambios).where(eq(packageType.id, tipo.id));
      try {
        const input = await cambio(v.saleId, { studentId: bea, typeKey: '12' });
        expect(input).toMatchObject({ precioVisto: 210000, vioPaquete: { clases: 12, vigenciaDias: 30 }, pagos: [] });
        // Lo que no es de la venta no pasa: ni otro precio ni un cobro de más.
        await expect(cambiarVenta(ctx.db, gerencia, { ...input, precioVisto: 250000 }, NOW)).rejects.toThrow(PRECIO_CAMBIO);
        await expect(cambiarVenta(ctx.db, gerencia, { ...input, pagos: lineas(['efectivo', 40000]) }, NOW)).rejects.toThrow(PAGOS_NO_SUMAN);
        const r = await cambiarVenta(ctx.db, gerencia, input, NOW);
        expect(r).toMatchObject({ studentId: bea, que: '12 clases', clases: 12, vigenciaDias: 30, totalCents: 210000, anticipoCents: 210000, formas: [], recibo: { totalCents: 210000, cliente: `Bea ${nombre}` } });
        const copia = async (id: string) => {
          const [l] = await ctx.db.select().from(saleLine).where(eq(saleLine.saleId, id));
          return [l.packageTypeId, l.name, l.classes, l.validityDays, l.isTrial, l.listPriceCents, l.discountCents, l.totalCents];
        };
        expect(await copia(r.saleId)).toEqual(await copia(v.saleId));
        expect((await paqueteDeVenta(ctx.db, r.saleId))!).toMatchObject({ name: tipo.name, classes: 12, validityDays: 30 });
        expect(await movs(r.saleId)).toEqual([]);
        await cadaPesoUnaVez(v.saleId, r.saleId);
      } finally {
        await ctx.db.update(packageType).set({ priceCents: tipo.priceCents, name: tipo.name, classes: tipo.classes, validityDays: tipo.validityDays, visible: tipo.visible }).where(eq(packageType.id, tipo.id));
      }
    }
  });

  it('con otro paquete y a otra alumna a la vez: se cobra la diferencia una vez y cada quien queda con lo suyo', async () => {
    const v = await vendida('Ana Las Dos', '12', [['terminal', 210000]]);
    const bea = await makeStudent(ctx.db, 'Bea Las Dos');
    for (let i = 0; i < 2; i++) await reservar(v.studentId);
    // Lo reservado era de Ana: no cuenta contra las clases del nuevo.
    const r = await cambiar(v.saleId, { studentId: bea, typeKey: 'ilimitado', pagos: [['efectivo', 100000], ['terminal', 30000]] });
    expect(r).toMatchObject({ studentId: bea, que: 'Ilimitado', totalCents: 340000, anticipoCents: 210000, formas: lineas(['efectivo', 100000], ['terminal', 30000]), veniaDe: 'Ana Las Dos', reservas: [] });
    expect((await ctx.db.select().from(booking).where(eq(booking.studentId, v.studentId))).map((b) => b.status)).toEqual(['cancelada', 'cancelada']);
    await cadaPesoUnaVez(v.saleId, r.saleId);
    await elDia(HOY);
    await bien(v.studentId, bea);
  });

  it('una cortesía pasa con sus mismas clases, en $0 y sin recibo', async () => {
    const [ana, bea] = [await makeStudent(ctx.db, 'Ana Da Regalo'), await makeStudent(ctx.db, 'Bea Regalo')];
    const v = await ventaDeCajaDePrueba(ctx.db, { studentId: ana, typeKey: '3', cortesia: true, now: NOW });
    const input = await cambio(v.saleId, { studentId: bea, typeKey: '3' });
    expect(input.precioVisto).toBe(0);
    expect(await cambiarVenta(ctx.db, gerencia, input, NOW)).toMatchObject({ studentId: bea, cortesia: true, clases: 3, totalCents: 0, folio: null });
    // Es nueva para ella: su hoja «Te regalamos» sí le sale.
    expect(await ctx.db.select().from(cortesiaVista).where(eq(cortesiaVista.saleId, input.ventaId))).toEqual([]);
    expect(await balanceOf(ctx.db, v.packageId)).toBe(0);
    await bien(ana, bea);
  });

  it('le cancela lo reservado a la de antes, le da el paquete a la otra al final de su fila y no cobra de nuevo', async () => {
    const v = await vendida('Ana Pasa', '12', [['terminal', 210000]]);
    const [bea, caro] = [await makeStudent(ctx.db, 'Bea Recibe'), await makeStudent(ctx.db, 'Caro Espera')];
    const suyo = await grantPackage(ctx.db, SISTEMA, { studentId: bea, typeKey: '3' }, NOW);
    await grantPackage(ctx.db, SISTEMA, { studentId: caro, typeKey: '3' }, NOW);
    const b = await reservar(v.studentId);
    for (let i = 0; i < 4; i++) {
      const x = await makeStudent(ctx.db, `Llena P${i}`);
      await grantPackage(ctx.db, SISTEMA, { studentId: x, typeKey: '12' }, NOW);
      await book(ctx.db, alumna(x), { studentId: x, classId: b.classId }, NOW);
    }
    const deCaro = await joinWaitlist(ctx.db, alumna(caro), { studentId: caro, classId: b.classId }, NOW);
    // Y su lugar en otra lista, que solo este paquete cubría.
    const llena = await clase();
    await fillClass(ctx.db, llena, NOW);
    const deAna = await joinWaitlist(ctx.db, alumna(v.studentId), { studentId: v.studentId, classId: llena }, NOW);
    const { folio } = await abrir(v.saleId);
    const r = await cambiar(v.saleId, { studentId: bea, typeKey: '12' });
    expect(r).toMatchObject({ studentId: bea, nombre: 'Bea Recibe', veniaDe: 'Ana Pasa', anticipoCents: 210000, formas: [], reservas: [] });
    expect((await ctx.db.select().from(booking).where(eq(booking.id, b.bookingId)))[0].status).toBe('cancelada');
    expect([await estadoLista(deCaro.entryId), await estadoLista(deAna.entryId)]).toEqual(['ofrecida', 'retirada']);
    expect((await paqueteDeVenta(ctx.db, r.saleId))!).toMatchObject({ studentId: bea, followsId: suyo, startsOn: '2026-12-24' });
    expect(await balanceOf(ctx.db, v.packageId)).toBe(0);
    expect(await movs(r.saleId)).toEqual([]);
    // Para ella es nueva: su hoja sí le sale.
    expect(await ctx.db.select().from(ventaVista).where(eq(ventaVista.saleId, r.saleId))).toEqual([]);
    expect([await bitacora(v.studentId), await bitacora(bea)]).toEqual([[`Pasó la compra de Ana Pasa a Bea Recibe (${folio}, ahora ${r.folio})`], [`Le dio a Bea Recibe la compra de Ana Pasa: 12 clases (${folio}, ahora ${r.folio})`]]);
    await bien(v.studentId, bea, caro);
    // Anularla le regresa el dinero a quien la tiene, sin tocar a la de antes.
    const a = await anular(r.saleId, { formas: await regresoRecomendado(ctx.db, r.saleId) });
    expect(a).toMatchObject({ estado: 'anulada', studentId: bea, veniaDe: 'Ana Pasa', anulada: { regreso: lineas(['terminal', 210000]) }, devoluciones: [{ de: folio }] });
    await cadaPesoUnaVez(v.saleId, r.saleId);
    await bien(v.studentId, bea);
  });

  it('con su cuenta desactivada o la muestra ya tomada, no: todo queda como estaba', async () => {
    const v = await vendida('Ana Muestra', 'muestra', [['efectivo', 15000]]);
    const [baja, ya] = [await makeStudent(ctx.db, 'Bea Baja'), await makeStudent(ctx.db, 'Caro Ya')];
    await ctx.db.update(student).set({ active: false }).where(eq(student.id, baja));
    await grantPackage(ctx.db, SISTEMA, { studentId: ya, typeKey: 'muestra' }, NOW);
    await expect(cambiar(v.saleId, { studentId: baja, typeKey: 'muestra' })).rejects.toThrow(NO_ALUMNA);
    await expect(cambiar(v.saleId, { studentId: ya, typeKey: 'muestra' })).rejects.toThrow(MUESTRA_UNA_VEZ);
    await intacta(v.saleId, 'cobro:efectivo:15000');
    expect(await balanceOf(ctx.db, v.packageId)).toBe(1);
  });

  it('la muestra pasa a quien ya tiene paquete y empieza hoy, como al vendérsela; el suyo no se mueve', async () => {
    const v = await vendida('Ana Da Muestra', 'muestra', [['efectivo', 15000]]);
    const bea = await makeStudent(ctx.db, 'Bea Con Paquete');
    const suyo = await grantPackage(ctx.db, SISTEMA, { studentId: bea, typeKey: '12' }, NOW);
    const antes = await paquete(suyo);
    const r = await cambiar(v.saleId, { studentId: bea, typeKey: 'muestra' });
    expect(r).toMatchObject({ studentId: bea, enFila: false });
    expect((await paqueteDeVenta(ctx.db, r.saleId))!).toMatchObject({ followsId: null, startsOn: HOY });
    expect(await paquete(suyo)).toMatchObject({ startsOn: antes.startsOn, expiresOn: antes.expiresOn });
    await bien(bea);
  });

  it('la muestra sí pasa a su otra cuenta, con el mismo celular: la de antes ya no cuenta', async () => {
    const v = await vendida('Ana Dos Cuentas', 'muestra', [['efectivo', 15000]]);
    const suya = await makeStudent(ctx.db, 'Ana Otra Cuenta');
    await ctx.db.update(student).set({ phone: '998 555 0142' }).where(inArray(student.id, [v.studentId, suya]));
    await revisar(v.saleId, { studentId: suya, typeKey: 'muestra' });
    expect(await cambiar(v.saleId, { studentId: suya, typeKey: 'muestra' })).toMatchObject({ studentId: suya, clases: 1 });
    expect(await balanceOf(ctx.db, v.packageId)).toBe(0);
  });
});

describe('repetir y dos a la vez (D14, D15)', () => {
  it('el mismo envío dos veces deja una sola venta nueva; otro distinto recibe cómo quedó', async () => {
    const v = await vendida('Ana Doble', '12', [['efectivo', 210000]]);
    const input = await cambio(v.saleId, { studentId: v.studentId, typeKey: 'ilimitado', pagos: [['efectivo', 130000]] });
    const con = (x: typeof input) => () => cambiarVenta(ctx.newDb(), gerencia, x, NOW);
    const r = await overlap<VentaAbierta>(holdStudent(v.studentId), [con(input), con(input), con({ ...input, ventaId: randomUUID() })], { inOrder: true });
    expect(r.map((x) => x.status)).toEqual(['fulfilled', 'fulfilled', 'rejected']);
    expect(reason(r[2])).toMatchObject({ code: 'CAMBIO', actual: { estado: 'cambiada', reemplazadaPor: { saleId: input.ventaId } } });
    expect(await movs(input.ventaId)).toEqual(['cobro:efectivo:130000']);
    expect(await cuantasVentas(v.studentId)).toBe(2);
    // Con el mismo id y otra cosa no se da por hecho: ni otra forma, ni otra alumna, ni otro paquete, ni otro precio.
    const bea = await makeStudent(ctx.db, 'Bea Doble');
    for (const otra of [{ pagos: lineas(['terminal', 130000]) }, { studentId: bea }, { typeKey: '12' }, { precioVisto: 330000 }, { vioPaquete: { clases: 8, vigenciaDias: 30 } }]) {
      await expect(cambiarVenta(ctx.db, gerencia, { ...input, ...otra }, NOW), JSON.stringify(otra)).rejects.toMatchObject({ code: 'CAMBIO', actual: { reemplazadaPor: { saleId: input.ventaId } } });
    }
    await cadaPesoUnaVez(v.saleId, input.ventaId);
  });

  it('si la nueva ya se corrigió antes del reintento, dice cómo quedó, no que no se guardó; con el id de otra venta, VENTA_REPETIDA', async () => {
    const v = await vendida('Ana Reintento', '12', [['efectivo', 210000]]);
    const input = await cambio(v.saleId, { studentId: v.studentId, typeKey: 'ilimitado', pagos: [['efectivo', 130000]] });
    const r = await cambiarVenta(ctx.db, gerencia, input, NOW);
    await corregir(r.saleId, [['terminal', 130000]]);
    await expect(cambiarVenta(ctx.db, gerencia, input, NOW)).rejects.toMatchObject({ code: 'CAMBIO', actual: { estado: 'cambiada', reemplazadaPor: { saleId: r.saleId } } });
    expect(await movs(r.saleId)).toHaveLength(3); // el cobro, su anulación y el nuevo: nada más
    const [ajena, w] = [await vendida('Ana Ajena', '3', [['efectivo', 60000]]), await vendida('Ana Otro Id', '12', [['efectivo', 210000]])];
    for (const ventaId of [ajena.saleId, w.saleId]) await expect(cambiar(w.saleId, { studentId: w.studentId, typeKey: 'ilimitado', pagos: [['efectivo', 130000]], ventaId })).rejects.toThrow(VENTA_REPETIDA);
    await intacta(w.saleId, 'cobro:efectivo:210000');
  });

  it('si la nueva ya se anuló o se cambió otra vez, el reintento contesta con ella como está', async () => {
    const v = await vendida('Ana Reintento Anulada', '3', [['efectivo', 60000]]);
    const input = await cambio(v.saleId, { studentId: v.studentId, typeKey: '12', pagos: [['efectivo', 150000]] });
    const uno = await cambiarVenta(ctx.db, gerencia, input, NOW);
    const dos = await cambiar(uno.saleId, { studentId: v.studentId, typeKey: 'ilimitado', pagos: [['efectivo', 130000]] });
    expect(await cambiarVenta(ctx.db, gerencia, input, NOW)).toMatchObject({ saleId: uno.saleId, estado: 'cambiada', reemplazadaPor: { saleId: dos.saleId } });
    await anular(dos.saleId, { formas: await regresoRecomendado(ctx.db, dos.saleId) });
    expect(await cuantasVentas(v.studentId)).toBe(3);
    await cadaPesoUnaVez(v.saleId, uno.saleId, dos.saleId);
  });

  it('el mismo id para cambiar dos ventas distintas a la vez, o para vender: queda una, y la otra se dice en español', async () => {
    const [a, b] = [await vendida('Ana Mismo Id', '12', [['efectivo', 210000]]), await vendida('Bea Mismo Id', '12', [['efectivo', 210000]])];
    const ventaId = randomUUID();
    const x = async (v: typeof a) => cambio(v.saleId, { studentId: v.studentId, typeKey: 'ilimitado', pagos: [['efectivo', 130000]], ventaId });
    const [ia, ib] = [await x(a), await x(b)];
    const los2 = async (tx: Parameters<Parameters<typeof ctx.db.transaction>[0]>[0]) => {
      for (const id of [a.studentId, b.studentId].sort()) await holdStudent(id)(tx);
    };
    const r = await overlap<unknown>(los2, [() => cambiarVenta(ctx.newDb(), gerencia, ia, NOW), () => cambiarVenta(ctx.newDb(), gerencia, ib, NOW)]);
    expect(r.map((y) => y.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(r.map(reason).find(Boolean)).toMatchObject({ message: VENTA_REPETIDA });
    const perdio = r[0].status === 'rejected' ? a : b;
    await intacta(perdio.saleId, 'cobro:efectivo:210000');
    expect(await movs(ventaId)).toEqual(['cobro:efectivo:130000']);
    // Venderle con ese mismo id, tampoco.
    await expect(venderPaquete(ctx.db, recepcion, { studentId: perdio.studentId, ventaId, typeKey: '3', vio: await vioDe(ctx.db, '3'), pago: { cortesia: false, precioVisto: 60000, pagos: [{ method: 'efectivo', amountCents: 60000 }] } }, NOW)).rejects.toThrow(VENTA_REPETIDA);
  });

  it('cambia a las 11:59 PM y reintenta a las 12:01 AM: recibe la nueva y no se cobra otra vez; otra persona u otro envío, sin permiso', async () => {
    const [antes, despues] = [at(HOY, '23:59'), at('2026-11-24', '00:01')];
    const deHoy = () => makeEquipo(ctx.db, 'duena', { permissions: ['caja.hoy', 'caja.anular', 'paquetes.vender'] });
    const [ella, otra] = [await deHoy(), await deHoy()];
    const v = await vendida('Ana Medianoche', '12', [['efectivo', 210000]], antes);
    const input = await cambio(v.saleId, { studentId: v.studentId, typeKey: 'ilimitado', pagos: [['terminal', 130000]] }, antes);
    const r = await cambiarVenta(ctx.db, ella, input, antes);
    expect(await cambiarVenta(ctx.db, ella, input, despues)).toMatchObject({ saleId: input.ventaId, estado: 'normal', folio: r.folio, formas: lineas(['terminal', 130000]) });
    const no: [Equipo, typeof input][] = [[otra, input], [ella, { ...input, ventaId: randomUUID() }], [ella, { ...input, pagos: lineas(['efectivo', 130000]) }]];
    for (const [e, x] of no) await expect(cambiarVenta(ctx.db, e, x, despues)).rejects.toThrow(SIN_PERMISO);
    expect(await movs(input.ventaId)).toEqual(['cobro:terminal:130000']);
    // Contestar la repetición no abre la venta.
    await expect(abrir(input.ventaId, despues, ella)).rejects.toThrow(SIN_PERMISO);
    await cadaPesoUnaVez(v.saleId, input.ventaId);
  });

  it('dos cambios cruzados, de Ana a Bea y de Bea a Ana, no se traban y pasan a la primera, en los dos órdenes', async () => {
    for (const alReves of [false, true]) {
      const [a, b] = [await vendida(`Ana Cruza ${alReves}`, '12', [['efectivo', 210000]]), await vendida(`Bea Cruza ${alReves}`, '12', [['terminal', 210000]])];
      for (const x of [a, b]) await reservar(x.studentId);
      const [ia, ib] = [await cambio(a.saleId, { studentId: b.studentId, typeKey: '12' }), await cambio(b.saleId, { studentId: a.studentId, typeKey: '12' })];
      let vueltas = 0;
      const contando = () => {
        const db = ctx.newDb();
        const abre = db.transaction.bind(db);
        db.transaction = ((...args: Parameters<typeof abre>) => {
          if (args[1] === undefined) vueltas++; // las que escriben; las de leer van con su nivel
          return abre(...args);
        }) as typeof db.transaction;
        return db;
      };
      const ops = [() => cambiarVenta(contando(), gerencia, ia, NOW), () => cambiarVenta(contando(), gerencia, ib, NOW)];
      const r = await overlap<unknown>(holdStudent([a.studentId, b.studentId].sort()[0]), alReves ? ops.reverse() : ops, { inOrder: true });
      expect(r.map(reason)).toEqual([null, null]);
      expect(vueltas).toBe(2); // ninguna se repitió por un interbloqueo
      await cadaPesoUnaVez(a.saleId, ia.ventaId);
      await cadaPesoUnaVez(b.saleId, ib.ventaId);
      await bien(a.studentId, b.studentId);
    }
  });

  it('dos muestras que pasan a la vez a dos cuentas con el mismo celular: solo una', async () => {
    const [a, b] = [await vendida('Ana Muestra Vez', 'muestra', [['efectivo', 15000]]), await vendida('Bea Muestra Vez', 'muestra', [['efectivo', 15000]])];
    const [c1, c2] = [await makeStudent(ctx.db, 'Caro Uno'), await makeStudent(ctx.db, 'Caro Dos')];
    await ctx.db.update(student).set({ phone: '998 555 0188' }).where(inArray(student.id, [c1, c2]));
    const [ia, ib] = [await cambio(a.saleId, { studentId: c1, typeKey: 'muestra' }), await cambio(b.saleId, { studentId: c2, typeKey: 'muestra' })];
    const los2 = async (tx: Parameters<Parameters<typeof ctx.db.transaction>[0]>[0]) => {
      for (const id of [a.studentId, b.studentId, c1, c2].sort()) await holdStudent(id)(tx);
    };
    const r = await overlap<unknown>(los2, [() => cambiarVenta(ctx.newDb(), gerencia, ia, NOW), () => cambiarVenta(ctx.newDb(), gerencia, ib, NOW)]);
    expect(r.map((x) => x.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(String((r.map(reason).find(Boolean) as Error).message)).toMatch(/^Ya tomó la clase muestra con otra cuenta/);
    await intacta((r[0].status === 'rejected' ? a : b).saleId, 'cobro:efectivo:15000');
  });

  it('cambiar la suya por la muestra a la vez que se le vende a su otra cuenta: queda una sola, en los dos órdenes', async () => {
    for (const primero of ['cambiar', 'vender'] as const) {
      const ana = await vendida(`Ana Muestra O ${primero}`, 'suelta', [['efectivo', 10000]]);
      const bea = await makeStudent(ctx.db, `Bea Muestra O ${primero}`);
      await ctx.db.update(student).set({ phone: primero === 'cambiar' ? '998 555 0163' : '998 555 0164' }).where(inArray(student.id, [ana.studentId, bea]));
      const [input, vio, ventaId] = [await cambio(ana.saleId, { studentId: ana.studentId, typeKey: 'muestra', pagos: [['efectivo', 5000]] }), await vioDe(ctx.db, 'muestra'), randomUUID()];
      const cambia = (): Promise<unknown> => cambiarVenta(ctx.newDb(), gerencia, input, NOW);
      const vende = (): Promise<unknown> => venderPaquete(ctx.newDb(), recepcion, { studentId: bea, ventaId, typeKey: 'muestra', vio, pago: { cortesia: false, precioVisto: 15000, pagos: [{ method: 'efectivo', amountCents: 15000 }] } }, NOW);
      // El folio es lo último que se bloquea: la primera se detiene ahí con su paquete ya dado y sin confirmar.
      const r = await overlap((tx) => tx.select().from(folioCounter).where(eq(folioCounter.kind, 'pago')).for('update'), primero === 'cambiar' ? [cambia, vende] : [vende, cambia], { inOrder: true });
      expect(r.map((x) => x.status), primero).toEqual(['fulfilled', 'rejected']);
      expect(String((reason(r[1]) as Error).message), primero).toMatch(/muestra/);
      const vivas = (await ctx.db.select({ trial: packageType.isTrial, anulado: studentPackage.voidedAt }).from(studentPackage).innerJoin(packageType, eq(packageType.id, studentPackage.typeId)).where(inArray(studentPackage.studentId, [ana.studentId, bea]))).filter((p) => p.trial && !p.anulado);
      expect(vivas, primero).toHaveLength(1);
      if (primero === 'vender') await intacta(ana.saleId, 'cobro:efectivo:10000');
      else expect(await cuantasVentas(bea)).toBe(0);
    }
  });

  it('si a la vez eliminan el paquete nuevo, espera y dice que ya no se vende, no un error de la base', async () => {
    const [t] = await ctx.db.select().from(packageType).where(eq(packageType.key, '12'));
    await ctx.db.insert(packageType).values({ ...t, id: undefined, key: 'por-borrar', name: 'Por borrar', recommended: false });
    const v = await vendida('Ana Se Borra', '12', [['efectivo', 210000]]);
    const input = await cambio(v.saleId, { studentId: v.studentId, typeKey: 'por-borrar' });
    const r = await overlap<unknown>((tx) => tx.delete(packageType).where(eq(packageType.key, 'por-borrar')), [() => cambiarVenta(ctx.newDb(), gerencia, input, NOW)]);
    expect(reason(r[0])).toMatchObject({ message: 'Ese paquete ya no se vende.' });
    await intacta(v.saleId, 'cobro:efectivo:210000');
  });

  it('mientras la otra alumna reserva, los dos terminan y cada clase sale de su paquete', async () => {
    const v = await vendida('Ana A Bea', '12', [['efectivo', 210000]]);
    const bea = await makeStudent(ctx.db, 'Bea Reserva');
    await grantPackage(ctx.db, SISTEMA, { studentId: bea, typeKey: '3' }, NOW);
    const classId = await clase('2026-11-28');
    const input = await cambio(v.saleId, { studentId: bea, typeKey: '12' });
    const r = await overlap<unknown>(holdStudent(bea), [() => cambiarVenta(ctx.newDb(), gerencia, input, NOW), () => book(ctx.newDb(), alumna(bea), { studentId: bea, classId }, NOW)]);
    expect(r.map(reason)).toEqual([null, null]);
    await bien(bea);
  });

  it('a la vez que ella reserva: si reservó antes, CAMBIO y no se cobra; si se cambió antes, reserva con el paquete nuevo', async () => {
    for (const primero of ['reservar', 'cambiar'] as const) {
      const v = await vendida(`Ana Reserva Vez ${primero}`, '12', [['efectivo', 210000]]);
      const classId = await clase('2026-11-28');
      const input = await cambio(v.saleId, { studentId: v.studentId, typeKey: 'ilimitado', pagos: [['efectivo', 130000]] });
      const ops: Record<typeof primero, () => Promise<unknown>> = {
        cambiar: () => cambiarVenta(ctx.newDb(), gerencia, input, NOW),
        reservar: () => book(ctx.newDb(), alumna(v.studentId), { studentId: v.studentId, classId }, NOW),
      };
      const r = await overlap(holdStudent(v.studentId), primero === 'cambiar' ? [ops.cambiar, ops.reservar] : [ops.reservar, ops.cambiar], { inOrder: true });
      const [b] = await ctx.db.select().from(booking).where(eq(booking.studentId, v.studentId));
      expect(b.status).toBe('reservada');
      if (primero === 'cambiar') {
        expect(r.map(reason)).toEqual([null, null]);
        expect(b.packageId).toBe((await paqueteDeVenta(ctx.db, input.ventaId))!.id);
        await cadaPesoUnaVez(v.saleId, input.ventaId);
      } else {
        expect(reason(r[1])).toMatchObject({ code: 'CAMBIO', actual: { vio: { reservas: [b.id] } } });
        await intacta(v.saleId, 'cobro:efectivo:210000');
      }
      await bien(v.studentId);
    }
  });

  it('a la vez que ella cancela su clase, al cambiar y al pasarla: la clase regresa una sola vez', async () => {
    for (const aOtra of [false, true]) {
      for (const primero of ['cancelar', 'cambiar'] as const) {
        const caso = `${aOtra ? 'pasa' : 'cambia'}, primero ${primero}`;
        const v = await vendida(`Ana Cancela Vez ${caso}`, '12', [['efectivo', 210000]]);
        const b = await reservar(v.studentId, '2026-11-27');
        const bea = await makeStudent(ctx.db, `Bea Cancela Vez ${caso}`);
        const input = await cambio(v.saleId, aOtra ? { studentId: bea, typeKey: '12' } : { studentId: v.studentId, typeKey: 'ilimitado', pagos: [['efectivo', 130000]] });
        const ops: Record<typeof primero, () => Promise<unknown>> = {
          cambiar: () => cambiarVenta(ctx.newDb(), gerencia, input, NOW),
          cancelar: () => cancelBooking(ctx.newDb(), alumna(v.studentId), { studentId: v.studentId, bookingId: b.bookingId }, NOW),
        };
        const r = await overlap(holdClass(b.classId), primero === 'cambiar' ? [ops.cambiar, ops.cancelar] : [ops.cancelar, ops.cambiar], { inOrder: true });
        expect((await ctx.db.select().from(booking).where(eq(booking.id, b.bookingId)))[0].status, caso).toBe('cancelada');
        if (primero === 'cancelar') {
          expect(reason(r[1]), caso).toMatchObject({ code: 'CAMBIO', actual: { vio: { reservas: [] } } });
          await intacta(v.saleId, 'cobro:efectivo:210000');
          expect(await balanceOf(ctx.db, v.packageId), caso).toBe(12);
        } else {
          // Con el paquete nuevo la cancela ella; al pasarla ya la había cancelado el estudio.
          expect(r.map((x) => x.status), caso).toEqual(['fulfilled', aOtra ? 'rejected' : 'fulfilled']);
          expect(await balanceOf(ctx.db, v.packageId), caso).toBe(0);
          await cadaPesoUnaVez(v.saleId, input.ventaId);
        }
        await bien(v.studentId, bea);
      }
    }
  });

  it('a la vez que otra persona la corrige o la anula: gana la primera, la segunda recibe CAMBIO con cómo quedó y el dinero está una vez', async () => {
    for (const cual of ['corregir', 'anular'] as const) {
      for (const primero of ['cambiar', 'otra'] as const) {
        const caso = `${cual}, primero ${primero}`;
        const v = await vendida(`Ana Vez ${caso}`, '12', [['efectivo', 210000]]);
        const input = await cambio(v.saleId, { studentId: v.studentId, typeKey: 'ilimitado', pagos: [['efectivo', 130000]] });
        const cambia = () => cambiarVenta(ctx.newDb(), gerencia, input, NOW) as Promise<unknown>;
        const otra = (): Promise<unknown> =>
          cual === 'corregir'
            ? corregirPago(ctx.newDb(), recepcion, { saleId: v.saleId, correctionId: randomUUID(), pagos: lineas(['terminal', 210000]), vio: input.vio }, NOW)
            : anularVenta(ctx.newDb(), gerencia, { saleId: v.saleId, nota: 'Ya no quiso', regreso: { formas: lineas(['efectivo', 210000]) }, vio: input.vio }, NOW);
        const r = await overlap((tx) => bloquearVentas(tx, [v.saleId]), primero === 'cambiar' ? [cambia, otra] : [otra, cambia], { inOrder: true });
        expect(r.map((x) => x.status), caso).toEqual(['fulfilled', 'rejected']);
        const quedo = primero === 'cambiar' ? 'cambiada' : cual === 'corregir' ? 'corregida' : 'anulada';
        expect(reason(r[1]), caso).toMatchObject({ code: 'CAMBIO', actual: { estado: quedo } });
        if (primero === 'cambiar') await cadaPesoUnaVez(v.saleId, input.ventaId);
        else expect([await cuantasVentas(v.studentId), await disponible(v.saleId)], caso).toEqual([1, cual === 'corregir' ? 210000 : 0]);
        await bien(v.studentId);
      }
    }
  });
});

/* Los casos que `caja-dia` y `caja-cuadre` hacen con `ventaConTraspasoDePrueba`, aquí con el cambio de verdad. Días que nadie más usa. */
describe('el día y el cuadre, con cambios de verdad (D1, D2, D3)', () => {
  const vender = async (nombre: string, dia: string, hora = '10:00') => vendida(nombre, '3', [['efectivo', 60000]], at(dia, hora));
  const sube = (v: { saleId: string }, studentId: string, dia: string, hora: string, pagos: Pago[] = [['terminal', 150000]], typeKey = '12') => cambiar(v.saleId, { studentId, typeKey, pagos }, at(dia, hora));

  it('cambiada el mismo día cuenta una vez; otro día, cada quien en el suyo con su dinero, y el traspaso no suma', async () => {
    const [a, b] = [await vender('Ana Día', '2026-09-20', '09:00'), await vender('Bea Día', '2026-09-21', '09:00')];
    const a2 = await sube(a, a.studentId, '2026-09-20', '10:00');
    const b2 = await sube(b, b.studentId, '2026-09-22', '10:00');
    const formas = lineas(['terminal', 150000]);
    expect(await elDia('2026-09-20')).toMatchObject({ total: { cents: 210000, ventas: 1 }, ventas: [{ saleId: a2.saleId, estado: 'normal', anticipoCents: 60000, formas, pasoA: null, veniaDe: null }, { saleId: a.saleId, estado: 'cambiada', tocadaOtroDia: null }], cuadre: { noSuman: [] } });
    expect(await elDia('2026-09-21')).toMatchObject({ total: { cents: 60000, ventas: 1 }, ventas: [{ saleId: b.saleId, estado: 'cambiada', tocadaOtroDia: '2026-09-22' }], deOtroDia: [], cuadre: { formas: [{ totalCents: 60000, renglones: [{ cambiada: true, luego: null, motivo: null }] }, {}, {}], noSuman: [] } });
    const c = await elDia('2026-09-22');
    expect(c).toMatchObject({ total: { cents: 150000, ventas: 1 }, ventas: [{ saleId: b2.saleId }], deOtroDia: [] });
    expect(c.cuadre.noSuman.map((v) => [v.saleId, v.estado, v.anticipoCents, v.pagoAntesDias])).toEqual([[b2.saleId, 'normal', 60000, ['2026-09-21']]]);
    expect(c.cuadre.formas[1].renglones).toMatchObject([{ saleId: b2.saleId, montoCents: 150000, deCents: 210000, folio: b2.folio, motivo: null }]);
  });

  it('pasada a otra alumna otro día, sin diferencia: su día no se mueve y hoy no entra nada; cada una dice el nombre de la otra', async () => {
    const a = await vender('Ana Lucía', '2026-09-24');
    const karla = await makeStudent(ctx.db, 'Karla Sosa');
    const n = await cambiar(a.saleId, { studentId: karla, typeKey: '3' }, at('2026-09-25', '10:00'));
    expect(await elDia('2026-09-24')).toMatchObject({ total: { cents: 60000, ventas: 1 }, ventas: [{ saleId: a.saleId, pasoA: 'Karla Sosa', veniaDe: null }] });
    expect(await elDia('2026-09-25')).toMatchObject({ total: { cents: 0, ventas: 0 }, ventas: [{ saleId: n.saleId, pasoA: null, veniaDe: 'Ana Lucía', formas: [], anticipoCents: 60000 }], cuadre: { noSuman: [{ saleId: n.saleId, pagoAntesDias: ['2026-09-24'] }] } });
    const vieneDe = { saleId: a.saleId, nombre: 'Ana Lucía', por: gerencia.name, cuando: at('2026-09-25', '10:00').toISOString() };
    expect(await abrir(n.saleId)).toMatchObject({ vieneDe, reemplazadaPor: null });
    expect(await abrir(a.saleId)).toMatchObject({ vieneDe: null, reemplazadaPor: { saleId: n.saleId, alumna: 'Karla Sosa' } });
  });

  it('con dos cambios en días seguidos dice todos los días en que pagó; con los dos el mismo día, lo de antes sale una sola vez', async () => {
    const encadena = async (nombre: string, dias: [string, string, string]) => {
      const uno = await vender(nombre, dias[0]);
      const dos = await sube(uno, uno.studentId, dias[1], '11:00', [['efectivo', 150000]]);
      const tres = await sube(dos, uno.studentId, dias[2], '12:00', [['efectivo', 130000]], 'ilimitado');
      await cadaPesoUnaVez(uno.saleId, dos.saleId, tres.saleId);
      return { dos: dos.saleId, tres: tres.saleId };
    };
    const noSuman = async (dia: string) => (await elDia(dia)).cuadre.noSuman.map((v) => [v.saleId, v.estado, v.anticipoCents, v.pagoAntesDias]);
    const seguidos = await encadena('Eva Seguidos', ['2026-10-02', '2026-10-03', '2026-10-04']);
    expect(await noSuman('2026-10-04')).toEqual([[seguidos.tres, 'normal', 210000, ['2026-10-02', '2026-10-03']]]);
    const junto = await encadena('Fer Junto', ['2026-10-05', '2026-10-06', '2026-10-06']);
    expect(await noSuman('2026-10-06')).toEqual([[junto.dos, 'cambiada', 60000, ['2026-10-05']]]);
    expect((await elDia('2026-10-06')).total).toEqual({ cents: 280000, ventas: 1 });
    await encadena('Gaby Mismo Día', ['2026-10-09', '2026-10-09', '2026-10-09']);
    expect(await noSuman('2026-10-09')).toEqual([]);
    expect((await elDia('2026-10-09')).total).toEqual({ cents: 340000, ventas: 1 });
  });

  it('corregida otro día y después cambiada: cada día dice lo suyo', async () => {
    const v = await vender('Ana Corrige Día', '2026-10-12');
    await corregir(v.saleId, [['terminal', 60000]], at('2026-10-13', '10:00'));
    await sube(v, v.studentId, '2026-10-14', '10:00', [['efectivo', 150000]]);
    const de = async (dia: string) => (await elDia(dia)).cuadre.formas.flatMap((f) => f.renglones).map((r) => [r.montoCents, r.motivo, r.cambiada, r.luego]);
    expect(await de('2026-10-12')).toEqual([[60000, null, true, { que: 'corregida', dia: '2026-10-13' }]]);
    expect(await de('2026-10-13')).toEqual([[-60000, 'corregida', true, null], [60000, 'corregida', true, null]]);
    expect(await de('2026-10-14')).toEqual([[150000, null, false, null]]);
  });

  it('cambiada y anulada: otro día se queda en el suyo; el mismo día, sale con sus renglones y resta también lo de antes', async () => {
    const cambiada = async (nombre: string) => {
      const v = await vender(nombre, '2026-10-26');
      return (await sube(v, v.studentId, '2026-10-27', '10:00')).saleId;
    };
    const [otroDia, mismoDia] = [await cambiada('Caro Otro Día'), await cambiada('Dora Mismo Día')];
    await anular(otroDia, { formas: await regresoRecomendado(ctx.db, otroDia) }, at('2026-10-29', '10:00'));
    await anular(mismoDia, { formas: await regresoRecomendado(ctx.db, mismoDia) }, at('2026-10-27', '18:00'));
    const { cuadre: c, total } = await elDia('2026-10-27');
    expect(c.noSuman.map((v) => [v.saleId, v.estado, v.tocadaOtroDia, v.pagoAntesDias])).toEqual([[otroDia, 'anulada', '2026-10-29', ['2026-10-26']]]);
    const suyos = (saleId: string) => c.formas.flatMap((f) => f.renglones).filter((r) => r.saleId === saleId).map((r) => `${r.kind}:${r.montoCents}`).sort();
    expect([suyos(otroDia), suyos(mismoDia)]).toEqual([['cobro:150000'], ['cobro:150000', 'devolucion:-150000', 'devolucion:-60000']]);
    expect(total!.cents).toBe(150000 + 150000 - 210000);
  });

  it.each([1, 2, 3])('propiedad, semilla %i: vender, corregir, cambiar, pasar y anular al azar; cada peso una vez, cada día', async (semilla) => {
    let s = semilla * 7919;
    const r = () => {
      s = (s + 0x6d2b79f5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const uno = <T,>(xs: readonly T[]): T => xs[Math.floor(r() * xs.length)];
    const repartir = (total: number): Pago[] => {
      const [f, g] = [...(['efectivo', 'terminal', 'transferencia'] as const)].sort(() => r() - 0.5);
      return total === 0 ? [] : r() < 0.5 ? [[f, total]] : [[f, total - 10000], [g, 10000]];
    };
    const dias = ['03', '04', '05', '06'].map((d) => `2026-0${4 + semilla}-${d}`);
    const vivas: { saleId: string; studentId: string; typeKey: '3' | '12' | 'ilimitado'; cents: number }[] = [];
    const todas: string[] = [];
    const hechas = new Set<string>();
    for (const dia of dias) {
      for (let i = 0; i < 9; i++) {
        const now = at(dia, `${String(8 + i).padStart(2, '0')}:00`);
        const que = i < 2 || vivas.length === 0 ? 'vender' : uno(['corregir', 'cambiar', 'cambiar', 'pasar', 'pasar', 'anular']);
        hechas.add(que);
        if (que === 'vender') {
          const v = await vendida(`Azar ${semilla} ${dia} ${i}`, '3', repartir(60000), now);
          vivas.push({ saleId: v.saleId, studentId: v.studentId, typeKey: '3', cents: 60000 });
          todas.push(v.saleId);
          continue;
        }
        const v = uno(vivas);
        if (que === 'corregir') {
          const { formas } = await abrir(v.saleId, now);
          if (formas.length === 0) continue; // todo venía de antes
          const suma = sumaDe(formas);
          await corregir(v.saleId, formas.length === 1 && formas[0].method === 'efectivo' ? [['terminal', suma]] : [['efectivo', suma]], now).catch((e: { code?: string }) => {
            if (e.code !== 'SIN_CAMBIOS') throw e;
          });
        } else if (que === 'anular') {
          await anular(v.saleId, { formas: await regresoRecomendado(ctx.db, v.saleId) }, now);
          vivas.splice(vivas.indexOf(v), 1);
        } else {
          const caro = v.typeKey === '3' ? (['12', 210000] as const) : (['ilimitado', 340000] as const);
          const [typeKey, cents] = que === 'cambiar' && v.typeKey !== 'ilimitado' ? caro : ([v.typeKey, v.cents] as const);
          const studentId = que === 'pasar' || v.typeKey === 'ilimitado' ? await makeStudent(ctx.db, `Pasa ${semilla} ${dia} ${i}`) : v.studentId;
          const n = await cambiar(v.saleId, { studentId, typeKey, pagos: repartir(cents - v.cents) }, now);
          vivas.splice(vivas.indexOf(v), 1, { saleId: n.saleId, studentId, typeKey, cents });
          todas.push(n.saleId);
        }
      }
    }
    expect([...hechas].sort()).toEqual(['anular', 'cambiar', 'corregir', 'pasar', 'vender']);
    // Lo que entró en caja en todos los días es lo que hay en pie en las ventas vivas, que es su precio; en las demás, nada.
    let enCaja = 0;
    for (const dia of dias) enCaja += (await elDia(dia)).total!.cents;
    expect(enCaja).toBe(vivas.reduce((x, v) => x + v.cents, 0));
    const enPie = new Map(vivas.map((v) => [v.saleId, v.cents]));
    for (const id of todas) expect(await disponible(id)).toBe(enPie.get(id) ?? 0);
    // Y cada venta viva tiene un solo recibo vigente; las demás, ninguno de pago.
    const vigentes = await ctx.db.select().from(receipt).where(and(inArray(receipt.saleId, todas), eq(receipt.kind, 'pago'), eq(receipt.status, 'vigente')));
    expect(vigentes.map((x) => x.saleId).sort()).toEqual([...enPie.keys()].sort());
    expect((await ctx.db.select().from(auditLog).where(and(eq(auditLog.action, 'caja.cambiar'), like(auditLog.summary, `%Azar ${semilla} %`)))).length).toBeGreaterThan(0);
  });
});
