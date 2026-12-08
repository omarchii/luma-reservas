import { randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { eq, sql } from 'drizzle-orm';
import type { Db } from '@/db';
import { auditLog, classSession, diaAbierto, setting } from '@/db/schema';
import { CambioMientrasError, MIENTRAS_LO_VEIAS, marcaDe } from '@/lib/ajustes/marca';
import { generateSessionsIfDue } from '@/lib/booking/clock';
import { diasAbiertos, veLaAlumna } from '@/lib/booking/dias-abiertos';
import { BOOKING_RULES_KEY, DEFAULT_BOOKING_RULES, getBookingRules, seedBookingRules } from '@/lib/booking/rules';
import { SIN_PERMISO, type Equipo } from '@/lib/equipo/acceso';
import * as horario from '@/lib/equipo/horario';
import { createTestDb } from './helpers/db';
import { makeEquipo } from './helpers/equipo';
import { LUNES, semanaDePrueba } from './helpers/horario';

/** Al equipo no se le habla como a la alumna: ningún texto que le llegue dice «tu», «tus», «tienes» ni «te». */
const A_LA_ALUMNA = /\b(tu|tus|tienes|te)\b/i;

// Red: todo mensaje de error de `guardarAbreDias` se revisa («No tienes permiso…» queda fuera: sale del permiso). La
// prueba de la bitácora rota llama al servicio sin la red (el error de Postgres trae el texto de la consulta).
const mensajes: string[] = [];
const guardarAbreDias = async (...a: Parameters<typeof horario.guardarAbreDias>) => {
  try {
    return await horario.guardarAbreDias(...a);
  } catch (err) {
    if (err instanceof Error && err.message !== SIN_PERMISO) mensajes.push(err.message);
    throw err;
  }
};
let revisados = 0;
afterEach(() => {
  for (const m of mensajes.splice(0)) {
    revisados++;
    expect(m).not.toMatch(A_LA_ALUMNA);
  }
});
afterAll(() => {
  expect(revisados).toBeGreaterThan(3); // la red sí atrapó mensajes
});

let db: Db;
let gerencia: Equipo;
beforeEach(async () => {
  db = await createTestDb();
  await semanaDePrueba(db); // el reloj ya creó del 7 al 21
  await seedBookingRules(db);
  gerencia = await makeEquipo(db, 'duena');
});

const fila = async () => (await db.select().from(setting).where(eq(setting.key, BOOKING_RULES_KEY)))[0];
const delDia = (fecha: string) => db.select().from(classSession).where(eq(classSession.localDate, fecha));

describe('cuántos días ven las alumnas', () => {
  it('subir: guarda el número sin tocar las demás reglas, no anota días y el reloj crea lo que falta', async () => {
    await db.update(setting).set({ value: { ...DEFAULT_BOOKING_RULES, cancelarHoras: 8 }, version: 3 }).where(eq(setting.key, BOOKING_RULES_KEY));
    const r = await guardarAbreDias(db, gerencia, { abreDias: 20, marca: marcaDe(7) }, LUNES);
    expect(r).toEqual({ abreDias: { valor: 20, hasta: '2026-12-27', marca: marcaDe(20) }, anotados: [] });
    expect(await getBookingRules(db)).toMatchObject({ abreDias: 20, cancelarHoras: 8 });
    expect(await fila()).toMatchObject({ version: 4, updatedBy: gerencia.id });
    expect(await db.select().from(diaAbierto)).toEqual([]);
    expect(await db.select().from(auditLog)).toEqual([
      expect.objectContaining({ actorId: gerencia.id, action: 'horario.dias', entity: 'horario', entityId: 'abreDias', summary: 'Cambió los días que ven las alumnas de 7 a 20' }),
    ]);
    expect(await delDia('2026-12-28')).toEqual([]);
    await generateSessionsIfDue(db, LUNES);
    // Lunes 28: Ross a las 8 y 9 AM, José a las 6, 7 y 8 PM.
    expect(await delDia('2026-12-28')).toHaveLength(5);
  });

  it('conserva otra regla ya cambiada y un cambio programado que todavía no llega', async () => {
    const valeDesde = { cancelarHoras: { dia: '2026-12-20', antes: 6 } };
    await db.update(setting).set({ value: { ...DEFAULT_BOOKING_RULES, pausaDiasMax: 20, valeDesde }, version: 3 }).where(eq(setting.key, BOOKING_RULES_KEY));
    await guardarAbreDias(db, gerencia, { abreDias: 20, marca: marcaDe(7) }, LUNES);
    expect(await getBookingRules(db)).toMatchObject({ abreDias: 20, pausaDiasMax: 20, valeDesde });
  });

  it('quita el cambio programado cuyo día ya pasó y deja lo demás', async () => {
    const valeDesde = { cancelarHoras: { dia: '2026-12-01', antes: 6 } };
    await db.update(setting).set({ value: { ...DEFAULT_BOOKING_RULES, pausaDiasMax: 20, valeDesde }, version: 3 }).where(eq(setting.key, BOOKING_RULES_KEY));
    await guardarAbreDias(db, gerencia, { abreDias: 20, marca: marcaDe(7) }, LUNES);
    const reglas = await getBookingRules(db);
    expect(reglas).toMatchObject({ abreDias: 20, pausaDiasMax: 20 });
    expect(reglas.valeDesde).toEqual({});
  });

  it('bajar: anota los días que se dejarían de ver, que siguen viéndose; bajar otra vez anota solo los nuevos', async () => {
    const r = await guardarAbreDias(db, gerencia, { abreDias: 3, marca: marcaDe(7) }, LUNES);
    expect(r).toEqual({ abreDias: { valor: 3, hasta: '2026-12-10', marca: marcaDe(3) }, anotados: ['2026-12-11', '2026-12-12', '2026-12-13', '2026-12-14'] });
    const filas = await db.select().from(diaAbierto);
    expect(filas.map((f) => f.localDate).sort()).toEqual(['2026-12-11', '2026-12-12', '2026-12-13', '2026-12-14']);
    expect(filas.every((f) => f.lote === null && f.por === null)).toBe(true);
    const rules = await getBookingRules(db);
    const abiertos = await diasAbiertos(db, '2026-12-07');
    expect(veLaAlumna('2026-12-14', '2026-12-07', rules, abiertos)).toBe(true);
    expect(veLaAlumna('2026-12-15', '2026-12-07', rules, abiertos)).toBe(false);
    const r2 = await guardarAbreDias(db, gerencia, { abreDias: 1, marca: marcaDe(3) }, LUNES);
    expect(r2.anotados).toEqual(['2026-12-09', '2026-12-10']);
    expect(await db.select().from(diaAbierto)).toHaveLength(6);
    expect((await db.select().from(auditLog)).map((a) => a.summary).sort()).toEqual([
      'Cambió los días que ven las alumnas de 3 a 1',
      'Cambió los días que ven las alumnas de 7 a 3',
    ]);
  });

  it('un día abierto con «toda la semana» que se anota al bajar ya no lo cierra su «Deshacer»', async () => {
    await db.insert(diaAbierto).values({ localDate: '2026-12-12', lote: randomUUID(), por: gerencia.id, createdAt: LUNES });
    await guardarAbreDias(db, gerencia, { abreDias: 3, marca: marcaDe(7) }, LUNES);
    const [f] = await db.select().from(diaAbierto).where(eq(diaAbierto.localDate, '2026-12-12'));
    expect(f).toMatchObject({ lote: null, por: gerencia.id });
  });

  it('dos personas a la vez: con la marca vieja no se guarda y se devuelve lo de ahora', async () => {
    await guardarAbreDias(db, gerencia, { abreDias: 3, marca: marcaDe(7) }, LUNES);
    const err = await guardarAbreDias(db, gerencia, { abreDias: 10, marca: marcaDe(7) }, LUNES).catch((x: unknown) => x);
    expect(err).toBeInstanceOf(CambioMientrasError);
    expect(err).toMatchObject({ code: 'conflict', message: MIENTRAS_LO_VEIAS, actual: { valor: 3, hasta: '2026-12-10', marca: marcaDe(3) } });
    expect((await getBookingRules(db)).abreDias).toBe(3);
  });

  it('igual que ahora: no cambia nada', async () => {
    const antes = (await fila()).version;
    expect(await guardarAbreDias(db, gerencia, { abreDias: 7, marca: marcaDe(7) }, LUNES)).toEqual({
      abreDias: { valor: 7, hasta: '2026-12-14', marca: marcaDe(7) }, anotados: [],
    });
    expect((await fila()).version).toBe(antes);
    expect(await db.select().from(auditLog)).toEqual([]);
  });

  it('sin la fila de las reglas, la crea con las de arranque y la cambia', async () => {
    await db.delete(setting).where(eq(setting.key, BOOKING_RULES_KEY));
    await guardarAbreDias(db, gerencia, { abreDias: 5, marca: marcaDe(7) }, LUNES);
    const f = await fila();
    expect(f.version).toBe(2);
    expect(f.value).toMatchObject({ abreDias: 5, cancelarHoras: DEFAULT_BOOKING_RULES.cancelarHoras });
  });

  it('de 1 a 60 días', async () => {
    for (const abreDias of [0, 61, 2.5, Number.NaN]) {
      await expect(guardarAbreDias(db, gerencia, { abreDias, marca: marcaDe(7) }, LUNES)).rejects.toMatchObject({ message: 'Elige de 1 a 60 días.', field: 'abreDias' });
    }
    expect((await getBookingRules(db)).abreDias).toBe(7);
  });

  it('todo o nada: si no se puede escribir la bitácora, no cambia el número ni se anotan días', async () => {
    // `not valid`: el `check` no revisa los renglones que ya están (si alguno ya escribió en la bitácora, el `alter` fallaría).
    await db.execute(sql`alter table audit_log add constraint sin_bitacora check (false) not valid`);
    await expect(horario.guardarAbreDias(db, gerencia, { abreDias: 3, marca: marcaDe(7) }, LUNES)).rejects.toThrow();
    expect((await getBookingRules(db)).abreDias).toBe(7);
    expect(await db.select().from(diaAbierto)).toEqual([]);
  });

  it('pide «Cambiar el horario y los reformers»', async () => {
    await expect(guardarAbreDias(db, await makeEquipo(db, 'recepcion'), { abreDias: 3, marca: marcaDe(7) }, LUNES)).rejects.toThrow(SIN_PERMISO);
  });
});
