import { and, eq, isNull } from 'drizzle-orm';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { claveDe } from '@/app/panel/inicio/te-esperan-textos';
import type { Db } from '@/db';
import { auditLog, classSession, notification, studentNotification, teamMember } from '@/db/schema';
import { cancelClass } from '@/lib/booking/class-cancel';
import { changeClassCoach, moveClass } from '@/lib/booking/class-move';
import { NO_ENCONTRADA } from '@/lib/equipo/acceso';
import { candadoAviso, enterada, leerNoSeEntero, yaSeEntero } from '@/lib/equipo/inicio/no-se-entero';
import { claseParaEquipo } from '@/lib/equipo/dia';
import { conSinEnterarse, leerTeEsperan } from '@/lib/equipo/inicio/te-esperan';
import { leerReformers, previaSacar, sacarDeUso } from '@/lib/equipo/reformers';
import { book } from '@/lib/booking/book';
import { notifyStudent } from '@/lib/booking/core';
import { notices } from '@/lib/booking/notices';
import { reabrir } from '@/lib/booking/reabrir';
import { grantPackage } from '@/lib/booking/packages';
import { createTestDb } from './helpers/db';
import { SISTEMA, alumna, at, fillClass, makeClass, makeStudent, makeStudio, type Filled, type Studio } from './helpers/booking';
import { makeEquipo } from './helpers/equipo';

let db: Db;
let studio: Studio;
let cls: string;
let llena: Filled[];
let avisoId: string;
const NOW = at('2026-12-09', '10:00');
beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  cls = await makeClass(db, studio, '2026-12-09', '19:00');
  llena = await fillClass(db, cls, at('2026-12-08', '10:00'));
  await cancelClass(db, SISTEMA, { classId: cls }, at('2026-12-09', '09:00'));
  await db.update(studentNotification).set({ deliveredAt: NOW, emailResult: 'apagado', pushResult: 'apagado' }).where(eq(studentNotification.studentId, llena[0].studentId));
  // Solo el de «se canceló»: `book` también le dejó el de «reserva hecha».
  [{ id: avisoId }] = await db.select({ id: studentNotification.id }).from(studentNotification).where(and(eq(studentNotification.studentId, llena[0].studentId), eq(studentNotification.kind, 'clase_cancelada')));
});

/** El `visto` de la hoja «¿Sacar de uso…?» (su vista previa), que se manda al confirmar. */
async function vistoAlSacar(e: Parameters<typeof previaSacar>[1], reformerId: string): Promise<string> {
  const p = await previaSacar(db, e, reformerId, NOW);
  if (p.estado !== 'lista') throw new Error(`Sin vista previa: ${p.estado}`);
  return p.visto;
}

describe('la hoja', () => {
  it('trae a la alumna, su teléfono y lo que pasó; no a quien no puede', async () => {
    const r = await leerNoSeEntero(db, await makeEquipo(db, 'recepcion'), { avisoId }, NOW);
    expect(r).toMatchObject({ avisoId, que: 'clase_cancelada', alumna: { id: llena[0].studentId }, clase: { id: cls, time: '19:00', movidaDe: null } });
    expect(r.alumna).toHaveProperty('phone');
    // La coach, como en los demás boletos: con su nombre corto y su foto (aquí no tiene).
    expect(r.clase.coach).toMatchObject({ id: studio.coachId, photo: null });
    await expect(leerNoSeEntero(db, await makeEquipo(db, 'coach', { coachId: studio.coachId }), { avisoId }, NOW)).rejects.toThrow();
  });

  it('dice lo mismo que la tarjeta: si su último aviso de la clase sí le llegó, ya no hace falta avisarle', async () => {
    const otra = await makeClass(db, studio, '2026-12-10', '09:00');
    const [s] = await fillClass(db, otra, at('2026-12-08', '10:00'));
    await moveClass(db, SISTEMA, { classId: otra, time: '10:00' }, at('2026-12-08', '12:00'));
    await db.update(studentNotification).set({ deliveredAt: NOW, emailResult: 'apagado', pushResult: 'apagado' })
      .where(and(eq(studentNotification.studentId, s.studentId), eq(studentNotification.kind, 'clase_movida')));
    const [{ id: movida }] = await db.select({ id: studentNotification.id }).from(studentNotification)
      .where(and(eq(studentNotification.studentId, s.studentId), eq(studentNotification.kind, 'clase_movida')));
    const rec = await makeEquipo(db, 'recepcion');
    expect(await leerNoSeEntero(db, rec, { avisoId: movida }, NOW)).toMatchObject({ que: 'clase_movida', clase: { time: '10:00', movidaDe: '09:00' } });
    // Después le cambian la coach y ese aviso sí le llega: es el último, la tarjeta se va y la hoja tampoco sale.
    const [ross] = await db.insert(teamMember).values({ name: 'Ross', role: 'Instructora', kind: 'instructora', sortOrder: 2 }).returning();
    await changeClassCoach(db, SISTEMA, { classId: otra, coachId: ross.id }, at('2026-12-09', '07:00'));
    await db.update(studentNotification).set({ deliveredAt: NOW, emailResult: 'enviado' })
      .where(and(eq(studentNotification.studentId, s.studentId), eq(studentNotification.kind, 'coach_cambiada')));
    const tarjetas = (await leerTeEsperan(db, rec, NOW)).filter((t) => t.tipo === 'no_se_entero' && t.avisoId === movida);
    expect(tarjetas).toHaveLength(0);
    await expect(leerNoSeEntero(db, rec, { avisoId: movida }, NOW)).rejects.toThrow('Ya no hace falta avisarle.');
    expect(await yaSeEntero(db, rec, { avisoId: movida }, NOW)).toEqual({ hecho: false });
  });

  it('un id que no es de un aviso de clase: ya no hace falta avisarle', async () => {
    const rec = await makeEquipo(db, 'recepcion');
    await expect(leerNoSeEntero(db, rec, { avisoId: 'no-es-uuid' }, NOW)).rejects.toThrow('Ya no hace falta avisarle.');
    await notifyStudent(db, llena[0].studentId, notices.reservaHecha(llena[0].bookingId, { when: 'Mié 25 nov · 8:00 AM', time: '8:00 AM', coach: 'Gaby' }, llena[0].reformerNumber));
    const [{ id: reserva }] = await db.select({ id: studentNotification.id }).from(studentNotification)
      .where(and(eq(studentNotification.studentId, llena[0].studentId), eq(studentNotification.kind, 'reserva_hecha')));
    await expect(leerNoSeEntero(db, rec, { avisoId: reserva }, NOW)).rejects.toThrow('Ya no hace falta avisarle.');
  });
});

describe('en la clase cancelada: quién no se ha enterado', () => {
  const lee = async (e: Awaited<ReturnType<typeof makeEquipo>>, now = NOW) => (await conSinEnterarse(db, e, await claseParaEquipo(db, e, cls, now), now)).cancelada?.sinEnterarse ?? [];

  it('las mismas de «Te esperan», hasta «Ya se enteró» o hasta que empieza la clase', async () => {
    const rec = await makeEquipo(db, 'recepcion');
    const tarjetas = (await leerTeEsperan(db, rec, NOW)).flatMap((t) => (t.tipo === 'no_se_entero' ? [t.alumna.name] : []));
    expect(tarjetas).toHaveLength(1);
    expect((await lee(rec)).map((x) => x.name)).toEqual(tarjetas);
    expect(await lee(rec, at('2026-12-09', '19:00'))).toEqual([]);
    await yaSeEntero(db, rec, { avisoId }, NOW);
    expect(await lee(rec)).toEqual([]);
  });

  describe('cancelada, vuelta a abrir y cancelada otra vez', () => {
    const enInicio = async (e: Awaited<ReturnType<typeof makeEquipo>>) => (await leerTeEsperan(db, e, NOW)).flatMap((t) => (t.tipo === 'no_se_entero' ? [t.alumna.name] : []));
    const reservar = (studentId: string) => book(db, alumna(studentId), { studentId, classId: cls }, at('2026-12-09', '09:30'));
    const cancelarOtraVez = () => cancelClass(db, SISTEMA, { classId: cls }, at('2026-12-09', '09:40'));
    /** Los avisos de cancelación que aún no salen (los de la segunda): salen, y le llegan o no. */
    const salen = (studentId: string, emailResult: 'enviado' | 'apagado') =>
      db.update(studentNotification).set({ deliveredAt: NOW, emailResult, pushResult: 'apagado' })
        .where(and(eq(studentNotification.studentId, studentId), eq(studentNotification.kind, 'clase_cancelada'), isNull(studentNotification.deliveredAt)));
    beforeEach(async () => {
      // La hora del aviso la pone la base: los de la primera cancelación, a las 9:00.
      await db.update(studentNotification).set({ createdAt: at('2026-12-09', '09:00') }).where(eq(studentNotification.kind, 'clase_cancelada'));
      await db.update(classSession).set({ cancelOrigen: 'dia' }).where(eq(classSession.id, cls)); // la cerró el día: se puede volver a abrir
      await reabrir(db, SISTEMA, { date: '2026-12-09', parte: 'dia' }, at('2026-12-09', '09:20'));
    });

    it('quien perdió su lugar en la primera y no lo sabe sigue saliendo, una vez, junto a la de la segunda; hasta «Ya se enteró»', async () => {
      const rec = await makeEquipo(db, 'recepcion');
      const otra = await makeStudent(db, 'Sofía');
      await grantPackage(db, SISTEMA, { studentId: otra, typeKey: '12' }, at('2026-12-08', '10:00'));
      await reservar(otra);
      await cancelarOtraVez();
      await salen(otra, 'apagado');
      expect((await lee(rec)).map((x) => x.name)).toEqual(['Llena 1', 'Sofía']);
      expect((await enInicio(rec)).sort()).toEqual(['Llena 1', 'Sofía']);
      await yaSeEntero(db, rec, { avisoId }, NOW);
      expect((await lee(rec)).map((x) => x.name)).toEqual(['Sofía']);
      expect(await enInicio(rec)).toEqual(['Sofía']);
    });

    it('si volvió a reservar, ya no sale; si la segunda le llegó, tampoco', async () => {
      const rec = await makeEquipo(db, 'recepcion');
      await reservar(llena[0].studentId);
      expect(await enInicio(rec)).toEqual([]);
      await cancelarOtraVez();
      await salen(llena[0].studentId, 'enviado');
      expect(await lee(rec)).toEqual([]);
      expect(await enInicio(rec)).toEqual([]);
    });

    it('si volvió a reservar y la segunda no le llegó, sale una sola vez', async () => {
      const rec = await makeEquipo(db, 'recepcion');
      await reservar(llena[0].studentId);
      await cancelarOtraVez();
      await salen(llena[0].studentId, 'apagado');
      expect((await lee(rec)).map((x) => x.name)).toEqual(['Llena 1']);
      expect(await enInicio(rec)).toEqual(['Llena 1']);
    });
  });

  it('si esa lectura falla, la clase se abre igual, sin el renglón', async () => {
    const rec = await makeEquipo(db, 'recepcion');
    const c = await claseParaEquipo(db, rec, cls, NOW);
    const registro = vi.spyOn(console, 'error').mockImplementation(() => {});
    const rota = { select: () => { throw new Error('sin base'); } } as unknown as Db;
    expect(await conSinEnterarse(rota, rec, c, NOW)).toEqual(c);
    expect(registro).toHaveBeenCalledOnce();
    registro.mockRestore();
  });

  it('la coach, que no avisa, ve la clase cancelada sin nombres', async () => {
    expect(await lee(await makeEquipo(db, 'coach', { coachId: studio.coachId }))).toEqual([]);
  });
});

describe('«Ya se enteró»', () => {
  it('escribe en la bitácora una sola vez y nunca toca el leído de la alumna', async () => {
    const rec = await makeEquipo(db, 'recepcion');
    expect(await yaSeEntero(db, rec, { avisoId }, NOW)).toEqual({ hecho: true });
    expect(await yaSeEntero(db, rec, { avisoId }, NOW)).toEqual({ hecho: false }); // ya estaba quitada: no pasa nada
    const renglones = await db.select().from(auditLog).where(and(eq(auditLog.action, 'aviso.enterada'), eq(auditLog.entityId, avisoId)));
    expect(renglones).toHaveLength(1);
    expect(renglones[0]).toMatchObject({ entity: 'student_notification', actorId: rec.id });
    const [n] = await db.select({ readAt: studentNotification.readAt }).from(studentNotification).where(eq(studentNotification.id, avisoId));
    expect(n.readAt).toBeNull();
    // La tarjeta se va para todo el equipo.
    expect((await leerTeEsperan(db, await makeEquipo(db, 'duena'), NOW)).some((t) => t.tipo === 'no_se_entero')).toBe(false);
  });
  it('sin permiso, error; con la clase ya empezada, no hace nada', async () => {
    await expect(yaSeEntero(db, await makeEquipo(db, 'coach', { coachId: studio.coachId }), { avisoId }, NOW)).rejects.toThrow();
    expect(await yaSeEntero(db, await makeEquipo(db, 'recepcion'), { avisoId }, at('2026-12-09', '19:00'))).toEqual({ hecho: false });
    expect(await db.select().from(auditLog).where(eq(auditLog.action, 'aviso.enterada'))).toHaveLength(0);
  });
});

describe('quien tiene el permiso pero no ve la clase (de otra coach)', () => {
  it('la hoja dice el error, «Ya se enteró» no deja renglón y la tarjeta no sale', async () => {
    const [ross] = await db.insert(teamMember).values({ name: 'Ross', role: 'Instructora', kind: 'instructora', sortOrder: 2 }).returning();
    const otra = await makeEquipo(db, 'coach', { coachId: ross.id, permissions: ['clases.ver_propias', 'reservas.alumnas'] });
    await expect(leerNoSeEntero(db, otra, { avisoId }, NOW)).rejects.toThrow(NO_ENCONTRADA);
    await expect(yaSeEntero(db, otra, { avisoId }, NOW)).rejects.toThrow(NO_ENCONTRADA);
    expect(await db.select().from(auditLog).where(eq(auditLog.action, 'aviso.enterada'))).toHaveLength(0);
    expect((await leerTeEsperan(db, otra, NOW)).some((t) => t.tipo === 'no_se_entero')).toBe(false);
  });
});

describe('el id del aviso en mayúsculas', () => {
  it('es el mismo aviso: la hoja sale, el renglón lleva el id en minúsculas y el candado es el mismo', async () => {
    const rec = await makeEquipo(db, 'recepcion');
    const grande = avisoId.toUpperCase();
    expect(candadoAviso(grande)).toBe(candadoAviso(avisoId));
    expect(await leerNoSeEntero(db, rec, { avisoId: grande }, NOW)).toMatchObject({ avisoId });
    expect(await yaSeEntero(db, rec, { avisoId: grande }, NOW)).toEqual({ hecho: true });
    expect(await yaSeEntero(db, rec, { avisoId }, NOW)).toEqual({ hecho: false });
    const renglones = await db.select().from(auditLog).where(eq(auditLog.action, 'aviso.enterada'));
    expect(renglones.map((r) => r.entityId)).toEqual([avisoId]);
  });
});

describe('«Ya lo vi»', () => {
  const sinLeer = async (userId: string) => (await db.select().from(notification).where(and(eq(notification.userId, userId), isNull(notification.readAt)))).map((n) => n.id);
  const suTarjeta = async (e: Awaited<ReturnType<typeof makeEquipo>>) => (await leerTeEsperan(db, e, NOW)).flatMap((t) => (t.tipo === 'su_clase' ? [t] : []));

  it('marca leídos todos los avisos que enseña la tarjeta, y solo si son suyos', async () => {
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    const otra = await makeClass(db, studio, '2026-12-10', '09:00');
    await moveClass(db, SISTEMA, { classId: otra, time: '10:00' }, NOW);
    await moveClass(db, SISTEMA, { classId: otra, time: '11:00' }, NOW);
    const [{ notificationIds: avisoIds }] = await suTarjeta(coach);
    expect(avisoIds).toHaveLength(2);
    const antes = await sinLeer(coach.id);
    expect(await enterada(db, await makeEquipo(db, 'duena'), { avisoIds }, NOW)).toEqual({ hecho: false });
    expect(await enterada(db, coach, { avisoIds: ['no-es-uuid'] }, NOW)).toEqual({ hecho: false });
    expect(await sinLeer(coach.id)).toEqual(antes);
    expect(await enterada(db, coach, { avisoIds }, NOW)).toEqual({ hecho: true });
    expect(await sinLeer(coach.id)).toEqual(antes.filter((id) => !avisoIds.includes(id)));
    expect(await suTarjeta(coach)).toEqual([]);
  });

  it('llega otro cambio en medio: el nuevo sigue sin leer y sale como otra tarjeta', async () => {
    const coach = await makeEquipo(db, 'coach', { coachId: studio.coachId });
    const otra = await makeClass(db, studio, '2026-12-10', '09:00');
    await moveClass(db, SISTEMA, { classId: otra, time: '10:00' }, NOW);
    const [vista] = await suTarjeta(coach);
    await moveClass(db, SISTEMA, { classId: otra, time: '11:00' }, NOW);
    expect(await enterada(db, coach, { avisoIds: vista.notificationIds }, NOW)).toEqual({ hecho: true });
    const [nueva, ...mas] = await suTarjeta(coach);
    expect(mas).toEqual([]);
    expect(nueva).toMatchObject({ classId: otra, message: 'Tu clase de las 10:00 AM del jueves 10 pasó a las 11:00 AM.' });
    expect(nueva.notificationIds).toHaveLength(1);
    expect(vista.notificationIds).not.toContain(nueva.notificationIds[0]);
    expect(claveDe(nueva)).not.toBe(claveDe(vista)); // «Te esperan» esconde la que se quitó por su clave
  });
});

describe('los avisos de sacar un reformer de uso (menor 5 de la revisión de la rama de la 2b)', () => {
  it('«El estudio canceló tu reserva» y «Cambiamos tu lugar» que no le llegaron: tarjeta, hoja y «Ya se enteró»', async () => {
    const llenaOtra = await fillClass(db, await makeClass(db, studio, '2026-12-10', '19:00'), at('2026-12-08', '10:00'));
    const sinLugar = llenaOtra.find((x) => x.reformerNumber === 1)!.studentId;
    const conLugar = await makeStudent(db, 'Bea');
    await grantPackage(db, SISTEMA, { studentId: conLugar, typeKey: '12' }, at('2026-12-08', '10:00'));
    const c3 = await makeClass(db, studio, '2026-12-10', '09:00');
    await book(db, alumna(conLugar), { studentId: conLugar, classId: c3, reformerId: studio.reformers[0].id }, at('2026-12-08', '10:00'));
    const gerencia = await makeEquipo(db, 'duena');
    const uno = (await leerReformers(db, gerencia, NOW)).reformers.find((r) => r.number === 1)!;
    expect(await sacarDeUso(db, gerencia, { reformerId: uno.id, visto: await vistoAlSacar(gerencia, uno.id) }, NOW)).toMatchObject({ movidas: 1, canceladas: 1 });
    for (const s of [sinLugar, conLugar]) await db.update(studentNotification).set({ deliveredAt: NOW, emailResult: 'apagado', pushResult: 'apagado' }).where(eq(studentNotification.studentId, s));

    const rec = await makeEquipo(db, 'recepcion');
    const tarjetas = (await leerTeEsperan(db, rec, NOW)).flatMap((x) => (x.tipo === 'no_se_entero' ? [x] : []));
    expect(tarjetas.filter((t) => t.alumna.id === sinLugar).map((t) => t.que)).toEqual(['reserva_cancelada']);
    expect(tarjetas.filter((t) => t.alumna.id === conLugar).map((t) => [t.que, t.clase.id])).toEqual([['lugar_cambiado', c3]]);

    const cancelada = tarjetas.find((t) => t.alumna.id === sinLugar)!.avisoId;
    const movida = tarjetas.find((t) => t.alumna.id === conLugar)!.avisoId;
    expect(await leerNoSeEntero(db, rec, { avisoId: cancelada }, NOW)).toMatchObject({ que: 'reserva_cancelada', alumna: { id: sinLugar }, clase: { time: '19:00' } });
    expect(await leerNoSeEntero(db, rec, { avisoId: movida }, NOW)).toMatchObject({ que: 'lugar_cambiado', alumna: { id: conLugar }, clase: { id: c3, time: '09:00' } });
    expect(await yaSeEntero(db, rec, { avisoId: cancelada }, NOW)).toEqual({ hecho: true });
    expect(await yaSeEntero(db, rec, { avisoId: movida }, NOW)).toEqual({ hecho: true });
    const renglones = await db.select({ summary: auditLog.summary }).from(auditLog).where(eq(auditLog.action, 'aviso.enterada'));
    const nombre = `Llena ${llenaOtra.findIndex((x) => x.studentId === sinLugar) + 1}`;
    expect(renglones.map((r) => r.summary).sort()).toEqual(['Le avisó a Bea de la clase en la que cambió su reformer de las 9:00 AM', `Le avisó a ${nombre} de la clase en la que se canceló su reserva de las 7:00 PM`]);
  });
});
