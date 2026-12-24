import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { booking, classSession, student, studentNotification, teamMember } from '@/db/schema';
import { book } from '@/lib/booking/book';
import { cancelBooking } from '@/lib/booking/cancel';
import { cancelClass } from '@/lib/booking/class-cancel';
import { changeClassCoach, moveClass } from '@/lib/booking/class-move';
import { entregaDeAvisos } from '@/lib/equipo/entrega';
import { leerReformers, previaSacar, sacarDeUso } from '@/lib/equipo/reformers';
import { createTestDb } from './helpers/db';
import { grantPackage } from '@/lib/booking/packages';
import { joinWaitlist, leaveWaitlist } from '@/lib/booking/waitlist';
import { SISTEMA, alumna, at, fillClass, makeClass, makeStudent, makeStudio, type Filled, type Studio } from './helpers/booking';
import { makeEquipo } from './helpers/equipo';

let db: Db;
let studio: Studio;
let cls: string;
let llena: Filled[];
const NOW = at('2026-11-23', '10:00');
beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  cls = await makeClass(db, studio, '2026-11-25', '08:00');
  llena = await fillClass(db, cls, NOW);
  await db.update(student).set({ phone: '+52 998 111 2222' }).where(eq(student.id, llena[1].studentId));
  await cancelClass(db, SISTEMA, { classId: cls }, NOW);
});

const marcar = (studentId: string, v: Partial<typeof studentNotification.$inferInsert>) =>
  db.update(studentNotification).set(v).where(eq(studentNotification.studentId, studentId));

/** El `visto` de la hoja «¿Sacar de uso…?» (su vista previa), que se manda al confirmar. */
async function vistoAlSacar(e: Parameters<typeof previaSacar>[1], reformerId: string): Promise<string> {
  const p = await previaSacar(db, e, reformerId, NOW);
  if (p.estado !== 'lista') throw new Error(`Sin vista previa: ${p.estado}`);
  return p.visto;
}

describe('a quién le llegó el aviso de la clase cancelada', () => {
  it('le llegó por algún canal, no le llegó por ninguno, o todavía se está mandando', async () => {
    await marcar(llena[0].studentId, { deliveredAt: NOW, emailResult: 'enviado', pushResult: 'sin_aparato' });
    await marcar(llena[1].studentId, { deliveredAt: NOW, emailResult: 'apagado', pushResult: 'apagado' });
    const r = await entregaDeAvisos(db, await makeEquipo(db, 'duena'), { classId: cls, tipo: 'clase_cancelada' }, NOW);
    const de = (id: string) => r.find((x) => x.alumna.id === id)!;
    expect(de(llena[0].studentId).estado).toBe('le_llego');
    expect(de(llena[1].studentId)).toMatchObject({ estado: 'no_le_llego', alumna: { phone: '+52 998 111 2222' } });
    expect(de(llena[2].studentId).estado).toBe('enviando');
    expect(r.map((x) => x.estado)).toEqual(['no_le_llego', 'enviando', 'enviando', 'enviando', 'le_llego']); // primero las que no
  });

  it('un aviso de antes de los envíos (entregado, sin resultado por canal) no cuenta como «no le llegó»', async () => {
    // Migración 0019: los avisos que ya había quedaron entregados con los dos resultados vacíos (plan del 2e-avisos).
    await marcar(llena[0].studentId, { deliveredAt: NOW, emailResult: null, pushResult: null });
    const r = await entregaDeAvisos(db, await makeEquipo(db, 'duena'), { classId: cls, tipo: 'clase_cancelada' }, NOW);
    expect(r.find((x) => x.alumna.id === llena[0].studentId)!.estado).toBe('de_antes');
    expect(r.filter((x) => x.estado === 'no_le_llego')).toHaveLength(0);
  });

  it('solo los avisos de esta clase y de ese tipo', async () => {
    const otra = await makeClass(db, studio, '2026-11-26', '08:00');
    // Reserva en la otra clase una alumna que ya tiene «cancelada:» de la primera: la clave la deja fuera.
    await book(db, alumna(llena[0].studentId), { studentId: llena[0].studentId, classId: otra }, NOW);
    expect(await entregaDeAvisos(db, await makeEquipo(db, 'duena'), { classId: otra, tipo: 'clase_cancelada' }, NOW)).toEqual([]);
    expect(await entregaDeAvisos(db, await makeEquipo(db, 'duena'), { classId: cls, tipo: 'coach_cambiada' }, NOW)).toEqual([]);
  });

  it('dos avisos de la misma alumna y clase: gana el último', async () => {
    // La coach cambió dos veces con la clase en pie: para «Cambió tu coach» solo cuentan las reservas en pie.
    await db.update(classSession).set({ status: 'programada', cancelledAt: null }).where(eq(classSession.id, cls));
    await db.update(booking).set({ status: 'reservada', cancelledAt: null }).where(eq(booking.id, llena[0].bookingId));
    const base = { studentId: llena[0].studentId, kind: 'coach_cambiada', title: 'Cambió tu coach', href: '/mis-clases' };
    await db.insert(studentNotification).values([
      { ...base, dedupeKey: `coach:${llena[0].bookingId}:1`, createdAt: at('2026-11-23', '09:00'), deliveredAt: NOW, emailResult: 'enviado', pushResult: 'enviado' },
      { ...base, dedupeKey: `coach:${llena[0].bookingId}:2`, createdAt: at('2026-11-23', '09:30'), deliveredAt: NOW, emailResult: 'fallo', pushResult: 'fallo' },
    ]);
    const r = await entregaDeAvisos(db, await makeEquipo(db, 'duena'), { classId: cls, tipo: 'coach_cambiada' }, NOW);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ estado: 'no_le_llego', correo: 'fallo', app: 'fallo' });
  });

  it('cómo cuenta cada combinación de canales', async () => {
    await marcar(llena[0].studentId, { deliveredAt: NOW, emailResult: 'no_hizo_falta', pushResult: 'enviado' });
    await marcar(llena[1].studentId, { deliveredAt: NOW, emailResult: 'fallo', pushResult: 'enviado' });
    await marcar(llena[2].studentId, { deliveredAt: NOW, emailResult: 'vencido', pushResult: 'vencido' });
    // El push ya salió y la vuelta no ha terminado (el correo va en camino): ya le llegó.
    await marcar(llena[3].studentId, { deliveredAt: null, emailResult: null, pushResult: 'enviado' });
    const r = await entregaDeAvisos(db, await makeEquipo(db, 'duena'), { classId: cls, tipo: 'clase_cancelada' }, NOW);
    const de = (i: number) => r.find((x) => x.alumna.id === llena[i].studentId)!.estado;
    expect([de(0), de(1), de(2), de(3), de(4)]).toEqual(['le_llego', 'le_llego', 'no_le_llego', 'le_llego', 'enviando']);
  });

  it('mientras se reintenta su correo (falló y sigue pendiente), no le ha llegado; al salir, sí', async () => {
    await marcar(llena[0].studentId, { deliveredAt: null, emailResult: 'fallo', pushResult: 'sin_aparato' });
    await marcar(llena[1].studentId, { deliveredAt: null, emailResult: 'fallo', pushResult: 'enviado' });
    const e = await makeEquipo(db, 'duena');
    const de = async (i: number) => (await entregaDeAvisos(db, e, { classId: cls, tipo: 'clase_cancelada' }, NOW)).find((x) => x.alumna.id === llena[i].studentId)!.estado;
    expect([await de(0), await de(1)]).toEqual(['no_le_llego', 'le_llego']);
    await marcar(llena[0].studentId, { deliveredAt: NOW, emailResult: 'enviado' });
    expect(await de(0)).toBe('le_llego');
  });

  it('dos alumnas con el mismo nombre: las ordena el apellido', async () => {
    await db.update(student).set({ name: 'Ana', lastName: 'Zeta' }).where(eq(student.id, llena[2].studentId));
    await db.update(student).set({ name: 'Ana', lastName: 'Alba' }).where(eq(student.id, llena[3].studentId));
    const r = await entregaDeAvisos(db, await makeEquipo(db, 'duena'), { classId: cls, tipo: 'clase_cancelada' }, NOW);
    expect(r.map((x) => `${x.alumna.name} ${x.alumna.lastName}`.trim())).toEqual(['Ana Alba', 'Ana Zeta', 'Llena 1', 'Llena 2', 'Llena 5']);
  });

  it('Recepción lo ve; una coach no (ni la de la clase)', async () => {
    expect(await entregaDeAvisos(db, await makeEquipo(db, 'recepcion'), { classId: cls, tipo: 'clase_cancelada' }, NOW)).toHaveLength(5);
    await expect(entregaDeAvisos(db, await makeEquipo(db, 'coach'), { classId: cls, tipo: 'clase_cancelada' }, NOW)).rejects.toThrow('No encontramos esa clase.');
    const suya = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    await expect(entregaDeAvisos(db, suya, { classId: cls, tipo: 'clase_cancelada' }, NOW)).rejects.toThrow('No tienes permiso');
  });

  it('una clase que no existe o un id que no es de clase: no la encuentra', async () => {
    const e = await makeEquipo(db, 'duena');
    await expect(entregaDeAvisos(db, e, { classId: 'nada', tipo: 'clase_cancelada' }, NOW)).rejects.toThrow('No encontramos esa clase.');
    await expect(entregaDeAvisos(db, e, { classId: '00000000-0000-4000-8000-000000000000', tipo: 'clase_cancelada' }, NOW)).rejects.toThrow('No encontramos esa clase.');
  });
});

describe('a quién le llegó «Cambió tu coach»', () => {
  it('si después se movió la clase, ese aviso quedó reemplazado por «Tu clase cambió de hora»: no sale en la lista', async () => {
    const otra = await makeClass(db, studio, '2026-11-26', '08:00');
    const enOtra = await fillClass(db, otra, NOW);
    const [mary] = await db.insert(teamMember).values({ name: 'Mary Tere', role: 'Instructora', kind: 'instructora', sortOrder: 2 }).returning();
    await changeClassCoach(db, SISTEMA, { classId: otra, coachId: mary.id }, at('2026-11-24', '10:00'));
    const duena = await makeEquipo(db, 'duena');
    expect(await entregaDeAvisos(db, duena, { classId: otra, tipo: 'coach_cambiada' }, at('2026-11-24', '10:01'))).toHaveLength(5);
    await moveClass(db, SISTEMA, { classId: otra, time: '09:00' }, at('2026-11-24', '10:02'));
    expect(await entregaDeAvisos(db, duena, { classId: otra, tipo: 'coach_cambiada' }, at('2026-11-24', '10:03'))).toEqual([]);
    // Un cambio de coach después del movimiento sí sale.
    await changeClassCoach(db, SISTEMA, { classId: otra, coachId: studio.coachId }, at('2026-11-24', '10:04'));
    const r = await entregaDeAvisos(db, duena, { classId: otra, tipo: 'coach_cambiada' }, at('2026-11-24', '10:05'));
    expect(r.map((x) => x.alumna.id).sort()).toEqual(enOtra.map((x) => x.studentId).sort());
  });
});

describe('a quién le llegó «Cambió la hora de la clase» (la fila de espera; revisión final, importante 4)', () => {
  it('solo a quien sigue en la fila, con los mismos estados que las reservas', async () => {
    const otra = await makeClass(db, studio, '2026-11-26', '08:00');
    await fillClass(db, otra, NOW);
    const enFila: { id: string; entryId: string }[] = [];
    for (const [name, lastName] of [
      ['Rosa', 'Zamora'],
      ['Rosa', 'Alcántara'],
      ['Eva', 'Mendoza'],
      ['Luz', 'Ortiz'],
    ]) {
      const id = await makeStudent(db, name);
      await db.update(student).set({ lastName }).where(eq(student.id, id));
      await grantPackage(db, SISTEMA, { studentId: id, typeKey: '12' }, NOW);
      const { entryId } = await joinWaitlist(db, alumna(id), { studentId: id, classId: otra }, NOW);
      enFila.push({ id, entryId });
    }
    await moveClass(db, SISTEMA, { classId: otra, time: '09:00' }, at('2026-11-24', '10:00'));
    const [zamora, alcantara, eva, luz] = enFila;
    await marcar(zamora.id, { deliveredAt: NOW, emailResult: 'apagado', pushResult: 'sin_aparato' });
    await marcar(alcantara.id, { deliveredAt: NOW, emailResult: 'apagado', pushResult: 'sin_aparato' });
    await marcar(eva.id, { deliveredAt: NOW, pushResult: 'enviado' });
    // Luz sale de la fila después del aviso: ya no se le tiene que avisar de otra forma.
    await leaveWaitlist(db, alumna(luz.id), { studentId: luz.id, entryId: luz.entryId }, at('2026-11-24', '10:05'));
    const duena = await makeEquipo(db, 'duena');
    const r = await entregaDeAvisos(db, duena, { classId: otra, tipo: 'espera_movida' }, at('2026-11-24', '10:10'));
    expect(r.map((x) => [x.alumna.lastName, x.estado])).toEqual([
      ['Alcántara', 'no_le_llego'],
      ['Zamora', 'no_le_llego'],
      ['Mendoza', 'le_llego'],
    ]);
    // Las de la clase (reservas) no salen aquí: su aviso es otro.
    expect(r.every((x) => enFila.some((f) => f.id === x.alumna.id))).toBe(true);
    // Recepción también lo ve; la coach no.
    expect(await entregaDeAvisos(db, await makeEquipo(db, 'recepcion'), { classId: otra, tipo: 'espera_movida' }, at('2026-11-24', '10:10'))).toHaveLength(3);
    const suya = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    await expect(entregaDeAvisos(db, suya, { classId: otra, tipo: 'espera_movida' }, at('2026-11-24', '10:10'))).rejects.toThrow('No tienes permiso');
  });
});

describe('a quién le llegó el aviso de sacar un reformer de uso (menor 5 de la revisión de la rama de la 2b)', () => {
  it('«El estudio canceló tu reserva» a quien se quedó sin lugar y «Cambiamos tu lugar» a quien pasó a otro', async () => {
    const llenaOtra = await fillClass(db, await makeClass(db, studio, '2026-11-26', '19:00'), NOW);
    const sinLugar = llenaOtra.find((x) => x.reformerNumber === 1)!.studentId;
    const conLugar = await makeStudent(db, 'Bea');
    await grantPackage(db, SISTEMA, { studentId: conLugar, typeKey: '12' }, NOW);
    const c3 = await makeClass(db, studio, '2026-11-26', '09:00');
    await book(db, alumna(conLugar), { studentId: conLugar, classId: c3, reformerId: studio.reformers[0].id }, NOW);
    const gerencia = await makeEquipo(db, 'duena');
    const uno = (await leerReformers(db, gerencia, NOW)).reformers.find((r) => r.number === 1)!;
    await sacarDeUso(db, gerencia, { reformerId: uno.id, visto: await vistoAlSacar(gerencia, uno.id) }, NOW);
    await marcar(sinLugar, { deliveredAt: NOW, emailResult: 'apagado', pushResult: 'apagado' });
    await marcar(conLugar, { deliveredAt: NOW, emailResult: 'enviado', pushResult: 'apagado' });
    const claseDe = async (studentId: string) => (await db.select({ c: booking.classId }).from(booking).where(eq(booking.studentId, studentId)))[0].c;
    const r1 = await entregaDeAvisos(db, gerencia, { classId: await claseDe(sinLugar), tipo: 'reserva_cancelada' }, NOW);
    expect(r1.map((x) => [x.alumna.id, x.estado])).toEqual([[sinLugar, 'no_le_llego']]);
    const r2 = await entregaDeAvisos(db, gerencia, { classId: c3, tipo: 'lugar_cambiado' }, NOW);
    expect(r2.map((x) => [x.alumna.id, x.estado])).toEqual([[conLugar, 'le_llego']]);
  });

  it('si después volvió a reservar esa misma clase, su «El estudio canceló tu reserva» ya no cuenta (H-2 de la revisión de t-rama)', async () => {
    const c = await makeClass(db, studio, '2026-11-26', '19:00');
    const llenaOtra = await fillClass(db, c, NOW);
    const sinLugar = llenaOtra.find((x) => x.reformerNumber === 1)!.studentId;
    const gerencia = await makeEquipo(db, 'duena');
    const uno = (await leerReformers(db, gerencia, NOW)).reformers.find((r) => r.number === 1)!;
    await sacarDeUso(db, gerencia, { reformerId: uno.id, visto: await vistoAlSacar(gerencia, uno.id) }, NOW);
    await marcar(sinLugar, { deliveredAt: NOW, emailResult: 'apagado', pushResult: 'apagado' });
    const lista = async () => (await entregaDeAvisos(db, gerencia, { classId: c, tipo: 'reserva_cancelada' }, NOW)).map((x) => x.alumna.id);
    expect(await lista()).toEqual([sinLugar]);
    // Otra cancela a tiempo y ella toma ese lugar: ya está anotada en la clase.
    const otra = llenaOtra.find((x) => x.studentId !== sinLugar)!;
    await cancelBooking(db, alumna(otra.studentId), { studentId: otra.studentId, bookingId: otra.bookingId, expected: 'a_tiempo' }, NOW);
    await book(db, alumna(sinLugar), { studentId: sinLugar, classId: c }, NOW);
    expect(await lista()).toEqual([]);
  });
});
