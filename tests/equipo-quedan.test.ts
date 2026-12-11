import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { freezeRequest, student, studentPackage } from '@/db/schema';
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
    expect(await suyo(id)).toEqual({ tipo: 'sin-clases', otroDia: true });
    expect(await suyo(id, '2026-11-26')).toEqual({ tipo: 'ilimitado' });
  });

  it('sin paquete o vencido, sin clases; en pausa o que vence antes, sin clases para ese día', async () => {
    const regina = await con('Regina');
    const vencida = await con('Rita', '3', { startsOn: '2026-10-01', expiresOn: '2026-11-01' });
    const antes = await con('Rosa', '3', { expiresOn: '2026-11-24' });
    const pausa = await con('Renata', '3');
    await db.insert(freezeRequest).values({ studentId: pausa.id, packageId: pausa.paquete, fromDate: DIA, toDate: DIA, reason: 'viaje', status: 'aceptada' });
    const r = await quedanAlumnas(db, recepcion, [regina.id, vencida.id, antes.id, pausa.id], DIA, NOW);
    expect(r[regina.id]).toEqual({ tipo: 'sin-clases', otroDia: false });
    expect(r[vencida.id]).toEqual({ tipo: 'sin-clases', otroDia: false });
    expect(r[antes.id]).toEqual({ tipo: 'sin-clases', otroDia: true });
    expect(r[pausa.id]).toEqual({ tipo: 'sin-clases', otroDia: true });
  });

  it('la búsqueda lo trae con la fecha, para cada una el suyo; sin fecha, queda como siempre', async () => {
    const a = await con('Mariana Uno', '12');
    const b = await con('Mariana Dos', 'ilimitado');
    const c = await con('Mariana Tres');
    const r = await buscarAlumnas(db, recepcion, 'mariana', DIA, NOW);
    expect(Object.fromEntries(r.map((x) => [x.id, x.quedan]))).toEqual({
      [a.id]: { tipo: 'clases', paquete: '12 clases', quedan: 12 },
      [b.id]: { tipo: 'ilimitado' },
      [c.id]: { tipo: 'sin-clases', otroDia: false },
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
    for (const n of ['Sofía', 'Karla']) {
      const { id } = await con(n, '12');
      await joinWaitlist(db, alumna(id), { studentId: id, classId: cls }, NOW);
    }
    await cancelBooking(db, alumna(llena[0].studentId), { studentId: llena[0].studentId, bookingId: llena[0].bookingId }, at(DIA, '08:00'));
    // La oferta a la primera ya venció y el reloj no ha pasado.
    const luego = at(DIA, '12:00');
    const { avisara } = await paraMover(db, recepcion, cls, luego);
    const { notified } = await moveClass(db, SISTEMA, { classId: cls, time: '19:00' }, luego);
    expect(avisara.enEspera).toBeGreaterThan(0);
    expect(avisara.alumnas + avisara.enEspera).toBe(notified);
  });

  it('una clase que no existe o que no ve: no cuenta nada', async () => {
    const cls = await makeClass(db, studio, DIA, '08:00');
    await fillClass(db, cls, NOW);
    const otra = await makeEquipo(db, 'coach');
    expect(await paraMover(db, otra, cls, AYER)).toEqual({ delDia: [], avisara: { alumnas: 0, enEspera: 0 } });
    expect(await paraMover(db, recepcion, 'no-es-un-id', AYER)).toEqual({ delDia: [], avisara: { alumnas: 0, enEspera: 0 } });
  });
});
