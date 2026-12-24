import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { student, studentHealth } from '@/db/schema';
import { getEmergencyContacts, saveEmergencyContact } from '@/lib/alumna/contacto-emergencia';
import { saveHealth, withdrawHealth } from '@/lib/alumna/health';
import { saludDe } from '@/lib/equipo/dia';
import { createTestDb } from './helpers/db';

const NOW = new Date('2026-12-15T15:00:00Z');
let db: Db;
let id: string;

beforeEach(async () => {
  db = await createTestDb();
  id = randomUUID();
  await db.insert(student).values({ id, name: 'Sofía', email: 'sofia@prueba.mx' });
});

const fila = async () => (await db.select({ n: student.emergencyName, t: student.emergencyPhone }).from(student).where(eq(student.id, id)))[0];

describe('el contacto de emergencia, en student', () => {
  it('guarda el nombre limpio y el celular con su lada', async () => {
    await saveEmergencyContact(db, id, { emergencyName: ' Laura Martínez ', emergencyPhone: '998 301 7722' }, NOW);
    expect(await fila()).toEqual({ n: 'Laura Martínez', t: '+52 998 301 7722' });
  });

  it('puede ir vacío (así se quita), pero no con un celular a medias ni un nombre de más de 80', async () => {
    await saveEmergencyContact(db, id, { emergencyName: 'Laura', emergencyPhone: '998 301 7722' }, NOW);
    await saveEmergencyContact(db, id, { emergencyName: ' ', emergencyPhone: '' }, NOW);
    expect(await fila()).toEqual({ n: '', t: '' });
    await expect(saveEmergencyContact(db, id, { emergencyName: 'Laura', emergencyPhone: '998 31' }, NOW)).rejects.toMatchObject({ field: 'emergencyPhone' });
    await expect(saveEmergencyContact(db, id, { emergencyName: 'x'.repeat(81), emergencyPhone: '998 301 7722' }, NOW)).rejects.toMatchObject({ field: 'emergencyName', message: 'Es muy largo. Usa hasta 80 letras.' });
    await expect(saveEmergencyContact(db, id, null, NOW)).rejects.toMatchObject({ message: 'Revisa los datos.' });
  });

  // «De qué nos sirve un cel sin nombre o un nombre sin manera de contactar» (usuario, 2026-12-16).
  it('nombre y celular van juntos: uno sin el otro no se guarda y el error va en el que falta', async () => {
    await saveEmergencyContact(db, id, { emergencyName: 'Laura', emergencyPhone: '998 301 7722' }, NOW);
    await expect(saveEmergencyContact(db, id, { emergencyName: 'Laura', emergencyPhone: '' }, NOW)).rejects.toMatchObject({ field: 'emergencyPhone', message: 'Escribe su celular.' });
    await expect(saveEmergencyContact(db, id, { emergencyName: '  ', emergencyPhone: '998 301 7722' }, NOW)).rejects.toMatchObject({ field: 'emergencyName', message: 'Escribe su nombre.' });
    // No se guardó nada: sigue el de antes.
    expect(await fila()).toEqual({ n: 'Laura', t: '+52 998 301 7722' });
  });

  it('lo que la 0028 copió a medias el equipo lo ve como está', async () => {
    await db.update(student).set({ emergencyName: '', emergencyPhone: '+52 998 301 7722' }).where(eq(student.id, id));
    expect((await getEmergencyContacts(db, [id])).get(id)).toEqual({ nombre: '', telefono: '+52 998 301 7722' });
  });

  it('sin cuenta, lo dice', async () => {
    await expect(saveEmergencyContact(db, 'nadie', { emergencyName: 'Laura', emergencyPhone: '998 301 7722' }, NOW)).rejects.toMatchObject({ message: 'No encontramos tu cuenta. Entra de nuevo.' });
  });

  it('borrar su salud no lo toca', async () => {
    await saveEmergencyContact(db, id, { emergencyName: 'Laura', emergencyPhone: '998 301 7722' }, NOW);
    await saveHealth(db, id, { hasInjury: false, injury: '', pregnant: false, consent: true }, NOW);
    expect(await withdrawHealth(db, id, NOW)).toBe(true);
    expect(await fila()).toEqual({ n: 'Laura', t: '+52 998 301 7722' });
  });

  it('el equipo lo ve aunque no haya llenado su salud, y no ve a quien no lo dio', async () => {
    const otra = randomUUID();
    await db.insert(student).values({ id: otra, name: 'Carla', email: 'carla@prueba.mx' });
    await saveEmergencyContact(db, id, { emergencyName: 'Laura', emergencyPhone: '998 301 7722' }, NOW);
    expect(await db.select().from(studentHealth)).toHaveLength(0);
    expect([...(await getEmergencyContacts(db, [id, otra])).keys()]).toEqual([id]);
    const s = await saludDe(db, [id, otra, id]);
    expect([...s.keys()]).toEqual([id]);
    expect(s.get(id)).toEqual({ lesion: null, embarazo: false, emergencia: { nombre: 'Laura', telefono: '+52 998 301 7722' } });
    expect(await saludDe(db, [])).toEqual(new Map());
  });
});

it('con la cuenta sin activar (se borró con la pantalla abierta) no guarda el contacto', async () => {
  await db.update(student).set({ active: false }).where(eq(student.id, id));
  await expect(saveEmergencyContact(db, id, { emergencyName: 'Laura', emergencyPhone: '998 301 7722' }, NOW)).rejects.toThrow('No encontramos tu cuenta. Entra de nuevo.');
  expect(await fila()).toEqual({ n: '', t: '' });
});
