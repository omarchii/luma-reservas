import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { systemState } from '@/db/schema';
import { anotarFallaDeAcceso, anotarRespuesta, correosDeHoy, esperaPorCupo, FRENOS, salidaDeCorreo } from '@/lib/email/cupo';
import { createTestDb } from './helpers/db';

/** 3 PM de Cancún del 23 de noviembre: 8 PM UTC. El día de Resend cambia a las 7 PM de Cancún. */
const TARDE = new Date('2026-11-23T20:00:00Z');
const SIETE = new Date('2026-11-24T00:00:00Z');
const mas = (d: Date, min: number) => new Date(d.getTime() + min * 60_000);

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
});

const salio = (usados: number | null, a = TARDE) => anotarRespuesta(db, { a, usados, falla: null });

describe('cuántos correos van hoy', () => {
  it('sin dato, null, y nada espera', async () => {
    expect(await correosDeHoy(db, TARDE)).toBeNull();
    expect(await esperaPorCupo(db, 'recibo', TARDE)).toBe(false);
    expect(await salidaDeCorreo(db, TARDE)).toEqual({ sale: true });
  });

  it('guarda lo último que dijo Resend; a las 7 PM de Cancún ya no vale', async () => {
    await salio(12);
    await salio(13, mas(TARDE, 1));
    expect(await correosDeHoy(db, mas(TARDE, 2))).toBe(13);
    expect(await correosDeHoy(db, SIETE)).toBeNull();
  });

  it('una respuesta anterior que se guarda tarde no pisa a la más nueva', async () => {
    await salio(13, mas(TARDE, 1));
    await salio(12);
    expect(await correosDeHoy(db, mas(TARDE, 2))).toBe(13);
  });

  it('una respuesta sin el dato no borra el que había', async () => {
    await salio(40);
    await salio(null, mas(TARDE, 1));
    expect(await correosDeHoy(db, mas(TARDE, 2))).toBe(40);
  });

  it('justo al cambiar el día no guarda el conteo: todavía puede ser el de ayer', async () => {
    await salio(97, new Date(SIETE.getTime() + 5_000));
    expect(await correosDeHoy(db, mas(SIETE, 5))).toBeNull();
    await salio(3, mas(SIETE, 5));
    expect(await correosDeHoy(db, mas(SIETE, 6))).toBe(3);
  });
});

describe('quién espera', () => {
  it('el recibo desde 70 y el recordatorio desde 85', async () => {
    expect(FRENOS).toEqual({ recibo: 70, recordatorio: 85 });
    await salio(69);
    expect(await esperaPorCupo(db, 'recibo', TARDE)).toBe(false);
    await salio(70, mas(TARDE, 1));
    expect(await esperaPorCupo(db, 'recibo', mas(TARDE, 1))).toBe(true);
    expect(await esperaPorCupo(db, 'recordatorio', mas(TARDE, 1))).toBe(false);
    await salio(85, mas(TARDE, 2));
    expect(await esperaPorCupo(db, 'recordatorio', mas(TARDE, 2))).toBe(true);
    expect(await esperaPorCupo(db, 'recibo', SIETE)).toBe(false);
  });

  it('si Resend dijo que se acabó el cupo, esperan aunque no haya conteo', async () => {
    await anotarRespuesta(db, { a: TARDE, usados: null, falla: 'cupo' });
    expect(await esperaPorCupo(db, 'recordatorio', TARDE)).toBe(true);
    expect(await esperaPorCupo(db, 'recordatorio', SIETE)).toBe(false);
  });
});

describe('¿están saliendo los correos?', () => {
  it('cupo agotado: no, hasta las 7 PM; un correo que sale después lo quita', async () => {
    await anotarRespuesta(db, { a: TARDE, usados: null, falla: 'cupo' });
    expect(await salidaDeCorreo(db, mas(TARDE, 1))).toEqual({ sale: false, motivo: 'cupo', hasta: SIETE });
    expect(await salidaDeCorreo(db, SIETE)).toEqual({ sale: true });
    await salio(5, mas(TARDE, 2));
    expect(await salidaDeCorreo(db, mas(TARDE, 3))).toEqual({ sale: true });
  });

  it('rechazado por cupo en la primera hora del día: se vuelve a ver en 10 minutos, no al día siguiente', async () => {
    await anotarRespuesta(db, { a: mas(SIETE, 1), usados: null, falla: 'cupo' });
    expect(await salidaDeCorreo(db, mas(SIETE, 2))).toEqual({ sale: false, motivo: 'cupo', hasta: mas(SIETE, 11) });
    expect(await salidaDeCorreo(db, mas(SIETE, 11))).toEqual({ sale: true });
    expect(await esperaPorCupo(db, 'recordatorio', mas(SIETE, 11))).toBe(false);
  });

  it('con 100 gastados ya se sabe que el siguiente no sale', async () => {
    await salio(100);
    expect(await salidaDeCorreo(db, TARDE)).toEqual({ sale: false, motivo: 'cupo', hasta: SIETE });
  });

  it('una falla de la cuenta o un acceso que no salió: no, por 5 minutos: después se vuelve a intentar', async () => {
    await anotarRespuesta(db, { a: TARDE, usados: null, falla: 'cuenta' });
    expect(await salidaDeCorreo(db, mas(TARDE, 4))).toEqual({ sale: false, motivo: 'falla', hasta: mas(TARDE, 5) });
    expect(await salidaDeCorreo(db, mas(TARDE, 5))).toEqual({ sale: true });
    await anotarFallaDeAcceso(db, mas(TARDE, 40));
    expect(await salidaDeCorreo(db, mas(TARDE, 41))).toMatchObject({ sale: false, motivo: 'falla' });
  });

  it('un correo mal escrito o una falla que se reintenta no dicen nada del sistema', async () => {
    await anotarRespuesta(db, { a: TARDE, usados: 8, falla: 'correo' });
    await anotarRespuesta(db, { a: mas(TARDE, 1), usados: null, falla: 'pasajera' });
    expect(await salidaDeCorreo(db, mas(TARDE, 1))).toEqual({ sale: true });
    expect(await correosDeHoy(db, mas(TARDE, 1))).toBe(8);
  });

  it('una falla pasajera no tapa el aviso de cupo que ya estaba', async () => {
    await anotarRespuesta(db, { a: TARDE, usados: null, falla: 'cupo' });
    await anotarFallaDeAcceso(db, mas(TARDE, 1));
    expect(await salidaDeCorreo(db, mas(TARDE, 2))).toMatchObject({ motivo: 'cupo' });
  });

  it('lo guardado no trae ningún correo ni persona', async () => {
    await salio(8);
    await anotarFallaDeAcceso(db, mas(TARDE, 1));
    const [fila] = await db.select().from(systemState).where(eq(systemState.key, 'correo.salida'));
    expect(Object.keys(fila.value as object).sort()).toEqual(['a', 'dia', 'falla', 'usados']);
    expect(JSON.stringify(fila.value)).not.toContain('@');
  });
});
