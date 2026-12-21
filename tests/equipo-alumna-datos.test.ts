import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import type { Db } from '@/db';
import { auditLog, student } from '@/db/schema';
import { SIN_PERMISO } from '@/lib/equipo/acceso';
import { ALTA_REPETIDA, CORREO_EXISTE, alumnaPorCorreo, corregirDatos, darDeAlta, datosSchema, datosCambioSchema, idDeAlta } from '@/lib/equipo/alumna-datos';
import { STUDENT_ID } from '@/lib/validation';
import { createTestDb } from './helpers/db';
import { at, makeStudent, makeStudio } from './helpers/booking';
import { makeEquipo } from './helpers/equipo';

vi.mock('@/lib/email', async (orig) => ({ ...(await orig<typeof import('@/lib/email')>()), sendEmail: vi.fn(async () => {}) }));
const { sendEmail } = await import('@/lib/email');

const NOW = at('2026-11-23', '10:00');
const LUCIA = { name: ' Lucía ', lastName: 'Gómez', phone: '+52 9981115530', email: ' Lucia@Correo.MX ' };
let db: Db;
beforeEach(async () => {
  db = await createTestDb();
  await makeStudio(db);
  vi.mocked(sendEmail).mockClear();
});

describe('los datos que escribe el equipo', () => {
  it('limpia nombre y correo y acomoda el celular con su lada', () => {
    expect(datosSchema.parse(LUCIA)).toEqual({ name: 'Lucía', lastName: 'Gómez', phone: '+52 998 111 5530', email: 'lucia@correo.mx' });
    expect(datosSchema.parse({ ...LUCIA, phone: '+1 415 555 2671' }).phone).toBe('+1 415 555 2671');
  });
  it('los cuatro son obligatorios y el error dice cuál, hablándole al equipo', () => {
    const r = datosSchema.safeParse({ ...LUCIA, phone: '998' });
    expect(r.success).toBe(false);
    expect(r.error!.issues[0]).toMatchObject({ path: ['phone'], message: 'Revisa el celular: le faltan o le sobran números.' });
    expect(datosSchema.safeParse({ ...LUCIA, email: '' }).error!.issues[0].message).toBe('Escribe su correo.');
    expect(datosSchema.safeParse({ ...LUCIA, name: '' }).error!.issues[0].message).toBe('Escribe su nombre.');
    expect(datosSchema.safeParse({ ...LUCIA, name: 'a\u0000' }).success).toBe(false);
  });
  it('para corregir, cada campo es opcional', () => {
    expect(datosCambioSchema.parse({ phone: '9981115530' })).toEqual({ phone: '+52 998 111 5530' });
  });
});

describe('dar de alta', () => {
  it('Recepción la da de alta: id como los de Better Auth, sin verificar, sin términos, con la hora del servicio; queda en la bitácora', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const altaId = randomUUID();
    const { studentId } = await darDeAlta(db, recepcion, { altaId, datos: datosSchema.parse(LUCIA) }, NOW);
    expect(studentId).toMatch(STUDENT_ID);
    expect(studentId).toBe(idDeAlta(altaId));
    const [s] = await db.select().from(student).where(eq(student.id, studentId));
    expect(s).toMatchObject({ name: 'Lucía', email: 'lucia@correo.mx', phone: '+52 998 111 5530', emailVerified: false, termsAcceptedAt: null, memberSince: null, active: true });
    expect(s.createdAt).toEqual(NOW);
    expect(s.updatedAt).toEqual(NOW);
    const [a] = await db.select().from(auditLog);
    expect(a).toMatchObject({ actorId: recepcion.id, action: 'alumna.alta', entity: 'alumna', entityId: studentId, summary: 'Dio de alta a Lucía Gómez' });
  });
  it('el doble envío (mismo `altaId`) devuelve la misma alumna y no escribe otra vez', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const altaId = randomUUID();
    const datos = datosSchema.parse(LUCIA);
    const [x, y] = await Promise.all([darDeAlta(db, recepcion, { altaId, datos }, NOW), darDeAlta(db, recepcion, { altaId, datos }, NOW)]);
    expect(y.studentId).toBe(x.studentId);
    expect(await db.select().from(student)).toHaveLength(1);
    expect(await db.select().from(auditLog)).toHaveLength(1);
  });
  it('el mismo `altaId` con otro correo no devuelve a la alumna que ya existe', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const altaId = randomUUID();
    await darDeAlta(db, recepcion, { altaId, datos: datosSchema.parse(LUCIA) }, NOW);
    await expect(darDeAlta(db, recepcion, { altaId, datos: datosSchema.parse({ ...LUCIA, email: 'otra@correo.mx' }) }, NOW)).rejects.toThrow(ALTA_REPETIDA);
    expect(await db.select().from(student)).toHaveLength(1);
  });
  it('si el correo ya es de otra alumna, no guarda nada y lo dice con su código', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    await darDeAlta(db, recepcion, { altaId: randomUUID(), datos: datosSchema.parse(LUCIA) }, NOW);
    await expect(darDeAlta(db, recepcion, { altaId: randomUUID(), datos: datosSchema.parse({ ...LUCIA, email: 'LUCIA@correo.mx' }) }, NOW)).rejects.toMatchObject({
      message: CORREO_EXISTE, field: 'email', code: 'correo_existe',
    });
    expect(await db.select().from(student)).toHaveLength(1);
    expect(await alumnaPorCorreo(db, recepcion, 'lucia@correo.mx')).toMatchObject({ name: 'Lucía' });
  });
  it('la coach no da de alta', async () => {
    const coach = await makeEquipo(db, 'coach');
    await expect(darDeAlta(db, coach, { altaId: randomUUID(), datos: datosSchema.parse(LUCIA) }, NOW)).rejects.toThrow(SIN_PERMISO);
  });
});

describe('corregir sus datos', () => {
  it('cambia nombre y celular; el correo, en minúsculas, sin verificar y avisándole al de antes', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const ana = await makeStudent(db, 'Ana');
    await db.update(student).set({ emailVerified: true }).where(eq(student.id, ana));
    const [antes] = await db.select().from(student).where(eq(student.id, ana));
    // Tal cual, sin pasar por el esquema: el servicio también lo limpia.
    await corregirDatos(db, recepcion, { studentId: ana, lastName: 'Ruiz', email: ' ANA@nuevo.mx ' }, NOW);
    const [s] = await db.select().from(student).where(eq(student.id, ana));
    expect(s).toMatchObject({ lastName: 'Ruiz', email: 'ana@nuevo.mx', emailVerified: false, updatedAt: NOW });
    expect(vi.mocked(sendEmail)).toHaveBeenCalledTimes(1);
    expect(vi.mocked(sendEmail).mock.calls[0][0].to).toBe(antes.email);
    const [a] = await db.select().from(auditLog);
    expect(a).toMatchObject({ action: 'alumna.datos', summary: 'Corrigió los datos de Ana Ruiz: apellido y correo' });
  });
  it('quitarle las mayúsculas a su correo lo guarda y no le avisa: es el mismo buzón', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const ana = await makeStudent(db, 'Ana');
    await db.update(student).set({ email: 'Ana.Prueba@correo.mx' }).where(eq(student.id, ana));
    await corregirDatos(db, recepcion, { studentId: ana, email: 'ana.prueba@correo.mx' }, NOW);
    const [s] = await db.select().from(student).where(eq(student.id, ana));
    expect(s.email).toBe('ana.prueba@correo.mx');
    expect(vi.mocked(sendEmail)).not.toHaveBeenCalled();
  });
  it('sin cambios no escribe; correo de otra: «Ese correo ya es de otra alumna.»; alumna que no existe', async () => {
    const recepcion = await makeEquipo(db, 'recepcion');
    const ana = await makeStudent(db, 'Ana');
    const bea = await makeStudent(db, 'Bea');
    const [b] = await db.select().from(student).where(eq(student.id, bea));
    await expect(corregirDatos(db, recepcion, { studentId: ana, email: b.email }, NOW)).rejects.toMatchObject({ code: 'correo_existe' });
    await expect(corregirDatos(db, recepcion, { studentId: ana, email: ` ${b.email.toUpperCase()} ` }, NOW)).rejects.toMatchObject({ code: 'correo_existe' });
    await expect(corregirDatos(db, recepcion, { studentId: ana }, NOW)).rejects.toThrow('No cambiaste nada.');
    await expect(corregirDatos(db, recepcion, { studentId: 'nadie', name: 'X' }, NOW)).rejects.toThrow('No encontramos a esa alumna.');
    expect(vi.mocked(sendEmail)).not.toHaveBeenCalled();
  });
});
