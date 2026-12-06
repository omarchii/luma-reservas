import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { student, studentNotification } from '@/db/schema';
import { cancelClass } from '@/lib/booking/class-cancel';
import { entregaDeAvisos } from '@/lib/equipo/entrega';
import { createTestDb } from './helpers/db';
import { SISTEMA, at, fillClass, makeClass, makeStudio, type Filled, type Studio } from './helpers/booking';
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
    expect(await entregaDeAvisos(db, await makeEquipo(db, 'duena'), { classId: otra, tipo: 'clase_cancelada' }, NOW)).toEqual([]);
    expect(await entregaDeAvisos(db, await makeEquipo(db, 'duena'), { classId: cls, tipo: 'coach_cambiada' }, NOW)).toEqual([]);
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
