import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { auditLog, classSession, diaAbierto, waitlistEntry } from '@/db/schema';
import { book } from '@/lib/booking/book';
import { grantPackage } from '@/lib/booking/packages';
import { abrirClaseSolaEquipo, cerrarClaseSolaEquipo } from '@/lib/equipo/abrir';
import { SIN_PERMISO, type Equipo } from '@/lib/equipo/acceso';
import { diaParaEquipo } from '@/lib/equipo/dia';
import { semanaParaEquipo } from '@/lib/equipo/semana';
import { createTestDb } from './helpers/db';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { makeEquipo } from './helpers/equipo';

/* «¿Abrir solo esta clase?» y «¿Cerrar esta clase?» desde el panel (crítica 1, F1; spec §12): `clases.ver_todas` y `clases.abrir`. */

const NOW = at('2026-11-23', '10:00');
let db: Db;
let studio: Studio;
let gerencia: Equipo;
let clase: string;
beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  gerencia = await makeEquipo(db, 'duena');
  clase = await makeClass(db, studio, '2026-12-03', '18:00');
});
const bitacora = () => db.select({ action: auditLog.action, entity: auditLog.entity, entityId: auditLog.entityId, summary: auditLog.summary, actorId: auditLog.actorId }).from(auditLog);

describe('abrir y cerrar una sola clase desde el panel', () => {
  it('Gerencia la abre: quién, cuándo y su renglón; un doble toque no deja otro', async () => {
    expect(await abrirClaseSolaEquipo(db, gerencia, { classId: clase }, NOW)).toEqual({ yaEstaba: false });
    expect((await db.select().from(classSession).where(eq(classSession.id, clase)))[0]).toMatchObject({ abiertaSolaAt: NOW, abiertaSolaPor: gerencia.id });
    expect(await abrirClaseSolaEquipo(db, gerencia, { classId: clase }, NOW)).toEqual({ yaEstaba: true });
    const renglones = await bitacora();
    expect(renglones).toHaveLength(1);
    expect(renglones[0]).toMatchObject({ action: 'clase.abrir_sola', actorId: gerencia.id });
    expect(renglones[0].summary).toMatch(/^Abrió antes la clase del .+ a las 6:00 PM$/);
  });

  it('la vuelve a cerrar, con su renglón', async () => {
    await abrirClaseSolaEquipo(db, gerencia, { classId: clase }, NOW);
    expect(await cerrarClaseSolaEquipo(db, gerencia, { classId: clase }, NOW)).toEqual({ yaEstaba: false });
    const renglones = await bitacora();
    expect(renglones.map((r) => r.action).sort()).toEqual(['clase.abrir_sola', 'clase.cerrar_sola']);
    expect(renglones.find((r) => r.action === 'clase.cerrar_sola')!.summary).toMatch(/^Cerró otra vez la clase del .+ a las 6:00 PM$/);
  });

  it('la bitácora guarda la clase como entidad, al abrir y al cerrar', async () => {
    await abrirClaseSolaEquipo(db, gerencia, { classId: clase }, NOW);
    await cerrarClaseSolaEquipo(db, gerencia, { classId: clase }, NOW);
    const renglones = await bitacora();
    expect(renglones).toHaveLength(2);
    for (const r of renglones) expect(r).toMatchObject({ entity: 'clase', entityId: clase });
  });

  it('un doble «Cerrar» responde que ya estaba y no deja otro renglón', async () => {
    await abrirClaseSolaEquipo(db, gerencia, { classId: clase }, NOW);
    expect(await cerrarClaseSolaEquipo(db, gerencia, { classId: clase }, NOW)).toEqual({ yaEstaba: false });
    expect(await cerrarClaseSolaEquipo(db, gerencia, { classId: clase }, NOW)).toEqual({ yaEstaba: true });
    expect((await bitacora()).filter((r) => r.action === 'clase.cerrar_sola')).toHaveLength(1);
  });

  it('una clase abierta sola que ya empezó no se cierra: «Esta clase ya empezó.»', async () => {
    await abrirClaseSolaEquipo(db, gerencia, { classId: clase }, NOW);
    await expect(cerrarClaseSolaEquipo(db, gerencia, { classId: clase }, at('2026-12-03', '18:30'))).rejects.toThrow('Esta clase ya empezó.');
    expect((await db.select().from(classSession).where(eq(classSession.id, clase)))[0].abiertaSolaAt).toEqual(NOW);
    expect((await bitacora()).filter((r) => r.action === 'clase.cerrar_sola')).toEqual([]);
  });

  it('Recepción y la coach no la abren ni la cierran', async () => {
    for (const e of [await makeEquipo(db, 'recepcion'), await makeEquipo(db, 'coach', { coachId: studio.coachId })]) {
      await expect(abrirClaseSolaEquipo(db, e, { classId: clase }, NOW)).rejects.toThrow(SIN_PERMISO);
      await expect(cerrarClaseSolaEquipo(db, e, { classId: clase }, NOW)).rejects.toThrow(SIN_PERMISO);
    }
    expect(await bitacora()).toEqual([]);
  });
});

describe('lo que lee el panel', () => {
  const laDelDia = async () => (await diaParaEquipo(db, gerencia, '2026-12-03', NOW)).find((c) => c.id === clase)!;
  const laDeLaSemana = async () =>
    (await semanaParaEquipo(db, gerencia, '2026-11-30', NOW)).dias.find((d) => d.fecha === '2026-12-03')!.clases.find((c) => c.id === clase)!;

  it('sin abrir: ni sola ni cerrable', async () => {
    expect(await laDelDia()).toMatchObject({ abiertaSola: false, cerrable: false });
    expect(await laDeLaSemana()).toMatchObject({ abiertaSola: false, cerrable: false });
  });
  it('abierta sola y sin nadie: cerrable; con una reserva, ya no', async () => {
    await abrirClaseSolaEquipo(db, gerencia, { classId: clase }, NOW);
    expect(await laDelDia()).toMatchObject({ abiertaSola: true, cerrable: true });
    expect(await laDeLaSemana()).toMatchObject({ abiertaSola: true, cerrable: true });
    const s = await makeStudent(db);
    await grantPackage(db, SISTEMA, { studentId: s, typeKey: '12' }, NOW);
    await book(db, alumna(s), { studentId: s, classId: clase }, NOW);
    expect(await laDelDia()).toMatchObject({ abiertaSola: true, cerrable: false });
    expect(await laDeLaSemana()).toMatchObject({ abiertaSola: true, cerrable: false });
  });
  it('con su día ya abierto es como las demás', async () => {
    await abrirClaseSolaEquipo(db, gerencia, { classId: clase }, NOW);
    await db.insert(diaAbierto).values({ localDate: '2026-12-03' });
    expect(await laDelDia()).toMatchObject({ abiertaSola: false, cerrable: false });
    expect(await laDeLaSemana()).toMatchObject({ abiertaSola: false, cerrable: false });
  });
  it('con alguien en la lista de espera activa no es cerrable; con la espera vencida o retirada, sí', async () => {
    await abrirClaseSolaEquipo(db, gerencia, { classId: clase }, NOW);
    const s = await makeStudent(db);
    const [e] = await db.insert(waitlistEntry).values({ classId: clase, studentId: s, status: 'esperando' }).returning({ id: waitlistEntry.id });
    expect(await laDelDia()).toMatchObject({ abiertaSola: true, cerrable: false });
    expect(await laDeLaSemana()).toMatchObject({ abiertaSola: true, cerrable: false });
    for (const status of ['vencida', 'retirada']) {
      await db.update(waitlistEntry).set({ status }).where(eq(waitlistEntry.id, e.id));
      expect(await laDelDia()).toMatchObject({ abiertaSola: true, cerrable: true });
      expect(await laDeLaSemana()).toMatchObject({ abiertaSola: true, cerrable: true });
    }
  });
  it('ya empezada no es cerrable', async () => {
    await abrirClaseSolaEquipo(db, gerencia, { classId: clase }, NOW);
    const despues = at('2026-12-03', '18:30');
    expect((await diaParaEquipo(db, gerencia, '2026-12-03', despues)).find((c) => c.id === clase)!.cerrable).toBe(false);
    expect((await semanaParaEquipo(db, gerencia, '2026-11-30', despues)).dias.find((d) => d.fecha === '2026-12-03')!.clases.find((c) => c.id === clase)!.cerrable).toBe(false);
  });
});
