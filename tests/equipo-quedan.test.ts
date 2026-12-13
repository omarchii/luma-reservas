import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { freezeRequest, packageType, reformer, setting, student, studentPackage, waitlistEntry } from '@/db/schema';
import { BOOKING_RULES_KEY, DEFAULT_BOOKING_RULES } from '@/lib/booking/rules';
import { book } from '@/lib/booking/book';
import { cancelBooking } from '@/lib/booking/cancel';
import { moveClass } from '@/lib/booking/class-move';
import { balanceOf } from '@/lib/booking/core';
import { grantPackage } from '@/lib/booking/packages';
import { joinWaitlist } from '@/lib/booking/waitlist';
import { paraMover } from '@/lib/equipo/para-mover';
import { buscarAlumnas, quedanAlumnas, reservarPorAlumna } from '@/lib/equipo/reservas';
import type { Equipo } from '@/lib/equipo/acceso';
import { createTestDb } from './helpers/db';
import { SISTEMA, alumna, at, fillClass, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { makeEquipo } from './helpers/equipo';

let db: Db;
let studio: Studio;
let recepcion: Equipo;
const NOW = at('2026-11-23', '10:00');
const DIA = '2026-11-25';
beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  recepcion = await makeEquipo(db, 'recepcion');
});

/** Una alumna con un paquete, y las fechas que se le pidan. */
async function con(nombre: string, typeKey?: string, fechas: { startsOn?: string; expiresOn?: string } = {}) {
  const id = await makeStudent(db, nombre);
  if (!typeKey) return { id, paquete: '' };
  const paquete = await grantPackage(db, SISTEMA, { studentId: id, typeKey }, NOW);
  if (fechas.startsOn || fechas.expiresOn) await db.update(studentPackage).set(fechas).where(eq(studentPackage.id, paquete));
  return { id, paquete };
}
const suyo = async (id: string, dia = DIA) => (await quedanAlumnas(db, recepcion, [id], dia, NOW))[id];

describe('cuántas clases le quedan, al reservar por una alumna', () => {
  it('dice lo del paquete del que de verdad se descuenta: lo que anuncia es lo que queda al reservar', async () => {
    const { id, paquete } = await con('Ivonne', '12');
    const cls = await makeClass(db, studio, DIA, '08:00');
    expect(await suyo(id)).toEqual({ tipo: 'clases', paquete: '12 clases', quedan: 12 });
    await reservarPorAlumna(db, recepcion, { studentId: id, classId: cls }, NOW);
    expect(await balanceOf(db, paquete)).toBe(11);
    expect(await suyo(id)).toMatchObject({ quedan: 11 });
  });

  it('con dos paquetes no los suma: el que se usa ese día, y otro día puede ser otro', async () => {
    const { id, paquete } = await con('Ivonne', '3', { expiresOn: '2026-11-26' });
    const otro = await grantPackage(db, SISTEMA, { studentId: id, typeKey: '12' }, NOW);
    await db.update(studentPackage).set({ startsOn: '2026-11-20', expiresOn: '2026-12-20', followsId: null }).where(eq(studentPackage.id, otro));
    expect(await suyo(id)).toEqual({ tipo: 'clases', paquete: '3 clases', quedan: 3 });
    expect(await suyo(id, '2026-11-28')).toEqual({ tipo: 'clases', paquete: '12 clases', quedan: 12 });
    const r = await book(db, alumna(id), { studentId: id, classId: await makeClass(db, studio, DIA, '08:00') }, NOW);
    expect(r.packageId).toBe(paquete);
  });

  it('Ilimitado: no cuenta clases; con la de ese día ya tomada, ese día no le quedan y otro sí', async () => {
    const { id } = await con('Paola', 'ilimitado');
    expect(await suyo(id)).toEqual({ tipo: 'ilimitado' });
    await book(db, alumna(id), { studentId: id, classId: await makeClass(db, studio, DIA, '08:00') }, NOW);
    // Caso 2 del dinero (2026-12-12): un paquete nuevo esperaría en fila detrás del Ilimitado: la venta no le sirve ese día.
    // Y dice por qué (caso 11 del dinero, 2026-12-12): su Ilimitado es de una clase por día.
    expect(await suyo(id)).toEqual({ tipo: 'sin-clases', otroDia: true, ventaNoSirve: true, motivo: { tipo: 'ilimitado', porDia: 1 } });
    expect(await suyo(id, '2026-11-26')).toEqual({ tipo: 'ilimitado' });
  });

  it('sin paquete o vencido, sin clases; en pausa o que vence antes, sin clases para ese día', async () => {
    const regina = await con('Regina');
    const vencida = await con('Rita', '3', { startsOn: '2026-10-01', expiresOn: '2026-11-01' });
    const antes = await con('Rosa', '3', { expiresOn: '2026-11-24' });
    const pausa = await con('Renata', '3');
    await db.insert(freezeRequest).values({ studentId: pausa.id, packageId: pausa.paquete, fromDate: DIA, toDate: DIA, reason: 'viaje', status: 'aceptada' });
    const r = await quedanAlumnas(db, recepcion, [regina.id, vencida.id, antes.id, pausa.id], DIA, NOW);
    // `ventaNoSirve` (caso 2 del dinero): sin paquete o vencido, el nuevo empieza hoy y le sirve; el que vence antes, el nuevo
    // empieza al día siguiente y también le sirve; en pausa, el nuevo espera detrás de ese y no.
    expect(r[regina.id]).toEqual({ tipo: 'sin-clases', otroDia: false, ventaNoSirve: false, motivo: null });
    expect(r[vencida.id]).toEqual({ tipo: 'sin-clases', otroDia: false, ventaNoSirve: false, motivo: null });
    expect(r[antes.id]).toEqual({ tipo: 'sin-clases', otroDia: true, ventaNoSirve: false, motivo: null });
    expect(r[pausa.id]).toEqual({ tipo: 'sin-clases', otroDia: true, ventaNoSirve: true, motivo: { tipo: 'pausa' } });
  });

  it('la búsqueda lo trae con la fecha, para cada una el suyo; sin fecha, queda como siempre', async () => {
    const a = await con('Mariana Uno', '12');
    const b = await con('Mariana Dos', 'ilimitado');
    const c = await con('Mariana Tres');
    const r = await buscarAlumnas(db, recepcion, 'mariana', DIA, NOW);
    expect(Object.fromEntries(r.map((x) => [x.id, x.quedan]))).toEqual({
      [a.id]: { tipo: 'clases', paquete: '12 clases', quedan: 12 },
      [b.id]: { tipo: 'ilimitado' },
      [c.id]: { tipo: 'sin-clases', otroDia: false, ventaNoSirve: false, motivo: null },
    });
    expect((await buscarAlumnas(db, recepcion, 'mariana'))[0]).not.toHaveProperty('quedan');
  });

  it('no hace una consulta por alumna: con veinte, las mismas que con una', async () => {
    const cuenta = async (texto: string) => {
      let n = 0;
      const espia = new Proxy(db, {
        get(t, p, r) {
          if (p === 'select') n++;
          return Reflect.get(t, p, r);
        },
      });
      const filas = await buscarAlumnas(espia, recepcion, texto, DIA, NOW);
      return { n, filas: filas.length };
    };
    for (let i = 0; i < 20; i++) await con(`Lucía ${i}`, '12');
    await con('Única', '12');
    const una = await cuenta('única');
    const veinte = await cuenta('lucía');
    expect([una.filas, veinte.filas]).toEqual([1, 20]);
    expect(veinte.n).toBe(una.n);
  });

  it('uno por empezar: la venta no le sirve antes de que empiece (caso 2 del dinero); sin paquetes a la venta no se descarta', async () => {
    const porEmpezar = await con('Paula', '12', { startsOn: '2026-11-28', expiresOn: '2026-12-28' });
    expect(await suyo(porEmpezar.id)).toEqual({ tipo: 'sin-clases', otroDia: true, ventaNoSirve: true, motivo: { tipo: 'empieza', desde: '2026-11-28' } });
    const { id } = await con('Paola', 'ilimitado');
    await book(db, alumna(id), { studentId: id, classId: await makeClass(db, studio, DIA, '08:00') }, NOW);
    await db.update(packageType).set({ visible: false });
    expect(await suyo(id)).toEqual({ tipo: 'sin-clases', otroDia: true, ventaNoSirve: false, motivo: null });
  });

  it('solo a quien puede reservar por una alumna', async () => {
    const { id } = await con('Ivonne', '12');
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    await expect(quedanAlumnas(db, coach, [id], DIA, NOW)).rejects.toThrow('No tienes permiso');
  });

  it('una que no existe o dada de baja no dice nada', async () => {
    const { id } = await con('Ivonne', '12');
    await db.update(student).set({ active: false }).where(eq(student.id, id));
    expect(await quedanAlumnas(db, recepcion, [id, 'a'.repeat(32)], DIA, NOW)).toEqual({});
  });
});

describe('a cuántas avisa mover una clase (`paraMover`)', () => {
  const AYER = at('2026-11-24', '10:00');
  it('las que tienen lugar y las de la fila: la misma suma que avisa el servidor', async () => {
    const cls = await makeClass(db, studio, DIA, '08:00');
    await fillClass(db, cls, NOW);
    for (const n of ['Sofía', 'Karla']) {
      const { id } = await con(n, '12');
      await joinWaitlist(db, alumna(id), { studentId: id, classId: cls }, NOW);
    }
    const p = await paraMover(db, recepcion, cls, AYER);
    expect(p.avisara).toEqual({ alumnas: 5, enEspera: 2 });
    expect(p.delDia.map((c) => c.id)).toEqual([cls]);
    const { notified } = await moveClass(db, SISTEMA, { classId: cls, time: '09:00' }, AYER);
    expect(notified).toBe(7);
  });

  it('con una oferta que ya venció y otra recién hecha, sigue siendo la misma suma', async () => {
    const cls = await makeClass(db, studio, DIA, '18:00');
    const llena = await fillClass(db, cls, NOW);
    const fila: string[] = [];
    for (const n of ['Sofía', 'Karla']) {
      const { id } = await con(n, '12');
      fila.push((await joinWaitlist(db, alumna(id), { studentId: id, classId: cls }, NOW)).entryId);
    }
    const suLugar = async (entryId: string) => (await db.select().from(waitlistEntry).where(eq(waitlistEntry.id, entryId)))[0];
    await cancelBooking(db, alumna(llena[0].studentId), { studentId: llena[0].studentId, bookingId: llena[0].bookingId }, at(DIA, '08:00'));
    // La oferta a la primera ya venció y el reloj no ha pasado.
    const luego = at(DIA, '12:00');
    const oferta = await suLugar(fila[0]);
    expect(oferta.status).toBe('ofrecida');
    expect(oferta.offerExpiresAt!.getTime()).toBeLessThan(luego.getTime());
    expect((await suLugar(fila[1])).status).toBe('esperando');
    const { avisara } = await paraMover(db, recepcion, cls, luego);
    const { notified } = await moveClass(db, SISTEMA, { classId: cls, time: '19:00' }, luego);
    // Al mover, la de la primera se venció y se le hizo otra a la segunda.
    expect((await suLugar(fila[0])).status).toBe('vencida');
    expect((await suLugar(fila[1])).status).toBe('ofrecida');
    expect(avisara).toEqual({ alumnas: 4, enEspera: 1 });
    expect(notified).toBe(5);
  });

  it('una oferta vencida cuyo reformer salió de uso: sin otro libre vuelve a esperar y se le avisa; con otro libre, se vence', async () => {
    for (const hayOtro of [false, true]) {
      const dia = hayOtro ? '2026-11-27' : DIA;
      const cls = await makeClass(db, studio, dia, '18:00');
      const llena = await fillClass(db, cls, at(dia, '00:30'));
      const { id } = await con('Sofía', '12');
      const { entryId } = await joinWaitlist(db, alumna(id), { studentId: id, classId: cls }, at(dia, '01:00'));
      await cancelBooking(db, alumna(llena[0].studentId), { studentId: llena[0].studentId, bookingId: llena[0].bookingId }, at(dia, '08:00'));
      const [oferta] = await db.select().from(waitlistEntry).where(eq(waitlistEntry.id, entryId));
      expect(oferta.status).toBe('ofrecida');
      await db.update(reformer).set({ inUse: false }).where(eq(reformer.id, oferta.reformerId!));
      if (hayOtro) await db.insert(reformer).values({ number: 9 });
      const luego = at(dia, '12:00');
      const { avisara } = await paraMover(db, recepcion, cls, luego);
      const { notified } = await moveClass(db, SISTEMA, { classId: cls, time: '19:00' }, luego);
      const [queda] = await db.select().from(waitlistEntry).where(eq(waitlistEntry.id, entryId));
      expect(queda.status).toBe(hayOtro ? 'vencida' : 'esperando');
      expect(avisara).toEqual({ alumnas: 4, enEspera: hayOtro ? 0 : 1 });
      expect(notified).toBe(avisara.alumnas + avisara.enEspera);
      await db.update(reformer).set({ inUse: true }).where(eq(reformer.id, oferta.reformerId!));
    }
  });

  it('una clase que no existe o que no ve: no cuenta nada', async () => {
    const cls = await makeClass(db, studio, DIA, '08:00');
    await fillClass(db, cls, NOW);
    const otra = await makeEquipo(db, 'coach');
    const nada = { delDia: [], avisara: { alumnas: 0, enEspera: 0 }, sinCuenta: false, cierraMinutos: 0 };
    expect(await paraMover(db, otra, cls, AYER)).toEqual(nada);
    expect(await paraMover(db, recepcion, 'no-es-un-id', AYER)).toEqual(nada);
  });

  it('trae el cierre de la reserva (para tachar en la tira) y si su coach no tiene cuenta (bloque 8, puntos 10 y 13)', async () => {
    await db.insert(setting).values({ key: BOOKING_RULES_KEY, value: { ...DEFAULT_BOOKING_RULES, cierraMinutos: 60 } });
    const cls = await makeClass(db, studio, DIA, '08:00');
    expect(await paraMover(db, recepcion, cls, AYER)).toMatchObject({ sinCuenta: true, cierraMinutos: 60 });
    await makeEquipo(db, 'coach', { coachId: studio.coachId });
    expect(await paraMover(db, recepcion, cls, AYER)).toMatchObject({ sinCuenta: false });
  });
});
