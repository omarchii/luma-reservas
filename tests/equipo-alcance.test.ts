import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { student } from '@/db/schema';
import { SIN_PERMISO } from '@/lib/equipo/acceso';
import { cuantasAceptaran, cuantasUsanLaApp } from '@/lib/equipo/alcance';
import { at, makeStudent } from './helpers/booking';
import { createTestDb } from './helpers/db';
import { makeEquipo } from './helpers/equipo';

describe('a cuántas alumnas les llega lo que cambia', () => {
  it('las activas que ya aceptaron Términos y Privacidad; la hoja de textos la lee quien los guarda', async () => {
    const db = await createTestDb();
    const acepto = async (nombre: string, active = true) => {
      const id = await makeStudent(db, nombre);
      await db.update(student).set({ termsAcceptedAt: at('2026-12-01', '10:00'), active }).where(eq(student.id, id));
    };
    await acepto('Ana');
    await acepto('Bea');
    await acepto('Cami', false); // desactivada: no entra
    await makeStudent(db, 'Dani'); // aún no acepta: se los pide «¿Cómo te llamas?»
    expect(await cuantasUsanLaApp(db)).toBe(2);
    expect(await cuantasAceptaran(db, await makeEquipo(db, 'duena'))).toEqual({ alumnas: 2 });
    await expect(cuantasAceptaran(db, await makeEquipo(db, 'recepcion'))).rejects.toThrow(SIN_PERMISO);
  });
});
