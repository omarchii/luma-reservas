import type { PGlite } from '@electric-sql/pglite';
import { asc, eq, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import * as schema from '@/db/schema';
import { auditLog, diaAbierto, systemState, waitlistEntry } from '@/db/schema';
import { abrirSemana, deshacerSemana } from '@/lib/booking/abrir-dias';
import { book } from '@/lib/booking/book';
import { cancelBooking } from '@/lib/booking/cancel';
import { grantPackage } from '@/lib/booking/packages';
import * as abrir from '@/lib/equipo/abrir';
import { SIN_PERMISO, type Equipo } from '@/lib/equipo/acceso';
import { writeState } from '@/lib/system-state';
import { createTestDb } from './helpers/db';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio, type Studio } from './helpers/booking';
import { makeEquipo } from './helpers/equipo';

/** Al equipo no se le habla como a la alumna: ningún texto que le llegue dice «tu», «tus», «tienes» ni «te». */
const A_LA_ALUMNA = /\b(tu|tus|tienes|te)\b/i;

// Red general: todo mensaje que sale de abrir días y deshacer en este archivo se revisa (menos el del permiso).
const mensajes: string[] = [];
const red =
  <A extends unknown[], R>(fn: (...a: A) => Promise<R>) =>
  async (...a: A): Promise<R> => {
    try {
      return await fn(...a);
    } catch (err) {
      if (err instanceof Error && err.message !== SIN_PERMISO) mensajes.push(err.message);
      throw err;
    }
  };
const abrirDiaEquipo = red(abrir.abrirDiaEquipo);
const abrirSemanaEquipo = red(abrir.abrirSemanaEquipo);
const deshacerSemanaEquipo = red(abrir.deshacerSemanaEquipo);
let revisados = 0;
afterEach(() => {
  for (const m of mensajes.splice(0)) {
    revisados++;
    expect(m).not.toMatch(A_LA_ALUMNA);
  }
});
afterAll(() => expect(revisados).toBeGreaterThan(3)); // la red sí atrapó mensajes

const NOW = at('2026-11-25', '10:00'); // miércoles: las alumnas ven hasta el 2 dic; el reloj ya creó las clases hasta el 9 dic
let db: Db;
let studio: Studio;
let gerencia: Equipo;
/** Una clase a las 8:00 de cada día del 2 al 6 dic. */
const clase: Record<string, string> = {};
beforeEach(async () => {
  db = await createTestDb();
  studio = await makeStudio(db);
  gerencia = await makeEquipo(db, 'duena');
  for (const d of ['2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06']) clase[d] = await makeClass(db, studio, d, '08:00');
  // Lo que el reloj ya creó (hoy + `horizonteDias`): se abre hasta aquí (`armadoHasta`, tarea 6).
  await writeState(db, 'reservas.clases_hasta', '2026-12-09');
});

const abiertos = async () => db.select().from(diaAbierto).orderBy(asc(diaAbierto.localDate));
const bitacora = async (action: string) => (await db.select().from(auditLog)).filter((a) => a.action === action);
const conPaquete = async () => {
  const s = await makeStudent(db);
  await grantPackage(db, SISTEMA, { studentId: s, typeKey: '12' }, NOW);
  return s;
};

describe('abrir ya un día', () => {
  it('solo ese día: las alumnas lo reservan y los de en medio siguen cerrados', async () => {
    expect(await abrirDiaEquipo(db, gerencia, { fecha: '2026-12-04', conIntermedios: false }, NOW)).toEqual({ dias: ['2026-12-04'] });
    expect(await abiertos()).toMatchObject([{ localDate: '2026-12-04', lote: null, por: gerencia.id }]);
    const s = await conPaquete();
    await expect(book(db, alumna(s), { studentId: s, classId: clase['2026-12-04'] }, NOW)).resolves.toMatchObject({ bookingId: expect.any(String) });
    await expect(book(db, alumna(s), { studentId: s, classId: clase['2026-12-03'] }, NOW)).rejects.toThrow(/se abre/);
    expect((await bitacora('dia.abrir'))[0]).toMatchObject({ entity: 'dia', entityId: '2026-12-04', actorId: gerencia.id, summary: 'Abrió antes el día 4 dic' });
  });

  it('con los de en medio: desde el día después del último que ya ven, sin repetir los ya abiertos', async () => {
    expect(await abrirDiaEquipo(db, gerencia, { fecha: '2026-12-05', conIntermedios: true }, NOW)).toEqual({ dias: ['2026-12-03', '2026-12-04', '2026-12-05'] });
    expect((await bitacora('dia.abrir'))[0].summary).toBe('Abrió antes 3 días: 3, 4 y 5 dic');
    expect(await abrirDiaEquipo(db, gerencia, { fecha: '2026-12-07', conIntermedios: true }, NOW)).toEqual({ dias: ['2026-12-06', '2026-12-07'] });
    expect((await abiertos()).map((d) => d.localDate)).toEqual(['2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07']);
  });

  it('salteado: abre uno suelto y luego otro con los de en medio, que se salta el ya abierto', async () => {
    await abrirDiaEquipo(db, gerencia, { fecha: '2026-12-04', conIntermedios: false }, NOW);
    expect(await abrirDiaEquipo(db, gerencia, { fecha: '2026-12-06', conIntermedios: true }, NOW)).toEqual({ dias: ['2026-12-03', '2026-12-05', '2026-12-06'] });
    // La bitácora dice los días que abrió, no un rango que pasaría por el 4 (revisión del plan, P1-M4).
    expect((await bitacora('dia.abrir')).map((a) => a.summary)).toEqual(['Abrió antes el día 4 dic', 'Abrió antes 3 días: 3, 5 y 6 dic']);
  });

  it('un día que ya ven, uno que ya pasó, uno sin clases armadas o una fecha que no existe, no', async () => {
    const pide = (fecha: string) => abrirDiaEquipo(db, gerencia, { fecha, conIntermedios: false }, NOW);
    await expect(pide('2026-12-02')).rejects.toThrow('Las alumnas ya ven ese día.');
    await expect(pide('2026-11-25')).rejects.toThrow('Las alumnas ya ven ese día.');
    await expect(pide('2026-11-24')).rejects.toThrow('Ese día ya pasó.');
    await expect(pide('2026-12-10')).rejects.toThrow('Ese día aún no tiene clases: se arman hasta el 9 dic.');
    await expect(pide('mañana')).rejects.toThrow('Revisa la fecha.');
    await pide('2026-12-09'); // el último día armado sí
    await expect(pide('2026-12-09')).rejects.toThrow('Las alumnas ya ven ese día.');
    expect((await abiertos()).map((d) => d.localDate)).toEqual(['2026-12-09']);
  });

  it('el último día armado es lo que el reloj ya creó, no hoy + horizonteDias (revisión del plan, P1-I2)', async () => {
    // El reloj solo llegó al 5 dic (por ejemplo, aún no da su vuelta tras subir `abreDias`): el 7 no se abre aunque hoy +
    // `horizonteDias` llegue al 9.
    await writeState(db, 'reservas.clases_hasta', '2026-12-05');
    await expect(abrirDiaEquipo(db, gerencia, { fecha: '2026-12-07', conIntermedios: false }, NOW)).rejects.toThrow('Ese día aún no tiene clases: se arman hasta el 5 dic.');
    expect((await abrirSemanaEquipo(db, gerencia, { lunes: '2026-11-30' }, NOW)).dias).toEqual(['2026-12-03', '2026-12-04', '2026-12-05']);
    await expect(abrirSemanaEquipo(db, gerencia, { lunes: '2026-12-07' }, NOW)).rejects.toThrow('Esa semana aún no tiene clases: se arman hasta el 5 dic.');
    // Sin nada creado (el reloj nunca corrió), no se abre nada.
    await db.delete(systemState).where(eq(systemState.key, 'reservas.clases_hasta'));
    await expect(abrirDiaEquipo(db, gerencia, { fecha: '2026-12-06', conIntermedios: false }, NOW)).rejects.toThrow('Ese día aún no tiene clases.');
    expect((await abiertos()).map((d) => d.localDate)).toEqual(['2026-12-03', '2026-12-04', '2026-12-05']);
  });

  it('si no se puede escribir la bitácora, no se abre', async () => {
    // `not valid`: la restricción no revisa los renglones que ya hubiera (como en `tests/equipo-reservas.test.ts`).
    await db.execute(sql`alter table audit_log add constraint sin_bitacora check (false) not valid`);
    await expect(abrir.abrirDiaEquipo(db, gerencia, { fecha: '2026-12-04', conIntermedios: false }, NOW)).rejects.toThrow();
    expect(await abiertos()).toEqual([]);
  });
});

describe('abrir ya toda la semana', () => {
  it('abre de lunes a domingo lo que falte, con un lote, y una segunda vez ya no hay nada', async () => {
    const r = await abrirSemanaEquipo(db, gerencia, { lunes: '2026-11-30' }, NOW);
    expect(r).toEqual({ lote: expect.any(String), dias: ['2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06'] });
    expect((await abiertos()).every((d) => d.lote === r.lote && d.por === gerencia.id)).toBe(true);
    expect((await bitacora('semana.abrir'))[0]).toMatchObject({ entity: 'dia', entityId: '2026-11-30', summary: 'Abrió antes la semana del 30 nov (4 días)' });
    await expect(abrirSemanaEquipo(db, gerencia, { lunes: '2026-11-30' }, NOW)).rejects.toThrow('Las alumnas ya ven toda esa semana.');
  });

  it('un día ya abierto suelto no entra al lote', async () => {
    await abrirDiaEquipo(db, gerencia, { fecha: '2026-12-04', conIntermedios: false }, NOW);
    const r = await abrirSemanaEquipo(db, gerencia, { lunes: '2026-11-30' }, NOW);
    expect(r.dias).toEqual(['2026-12-03', '2026-12-05', '2026-12-06']);
    expect((await abiertos()).find((d) => d.localDate === '2026-12-04')?.lote).toBeNull();
  });

  it('solo hasta el último día armado; y las semanas que no sirven', async () => {
    expect((await abrirSemanaEquipo(db, gerencia, { lunes: '2026-12-07' }, NOW)).dias).toEqual(['2026-12-07', '2026-12-08', '2026-12-09']);
    await expect(abrirSemanaEquipo(db, gerencia, { lunes: '2026-12-14' }, NOW)).rejects.toThrow('Esa semana aún no tiene clases: se arman hasta el 9 dic.');
    await expect(abrirSemanaEquipo(db, gerencia, { lunes: '2026-11-23' }, NOW)).rejects.toThrow('Las alumnas ya ven toda esa semana.');
    await expect(abrirSemanaEquipo(db, gerencia, { lunes: '2026-11-16' }, NOW)).rejects.toThrow('Esa semana ya pasó.');
    await expect(abrirSemanaEquipo(db, gerencia, { lunes: '2026-12-01' }, NOW)).rejects.toThrow('Revisa la semana.');
    await expect(abrirSemanaEquipo(db, gerencia, { lunes: 'lunes' }, NOW)).rejects.toThrow('Revisa la semana.');
  });
});

describe('deshacer la semana', () => {
  it('cierra los días sin reservas ni lista de espera; los demás se quedan, y una segunda vez ya se deshizo', async () => {
    const { lote } = await abrirSemanaEquipo(db, gerencia, { lunes: '2026-11-30' }, NOW);
    const s = await conPaquete();
    await book(db, alumna(s), { studentId: s, classId: clase['2026-12-04'] }, NOW);
    await db.insert(waitlistEntry).values({ classId: clase['2026-12-05'], studentId: await makeStudent(db) });
    expect(await deshacerSemanaEquipo(db, gerencia, { lote }, NOW)).toEqual({ cerrados: ['2026-12-03', '2026-12-06'], siguenAbiertos: ['2026-12-04', '2026-12-05'] });
    // Los que se quedan ya no son del lote: otro «Deshacer» no los cierra.
    expect(await abiertos()).toMatchObject([
      { localDate: '2026-12-04', lote: null },
      { localDate: '2026-12-05', lote: null },
    ]);
    expect((await bitacora('semana.abrir_deshacer'))[0]).toMatchObject({
      entity: 'dia',
      entityId: '2026-11-30',
      summary: 'Deshizo abrir antes la semana del 30 nov (2 días siguen abiertos: alguien ya reservó o espera lugar)',
    });
    const otra = await conPaquete();
    await expect(book(db, alumna(otra), { studentId: otra, classId: clase['2026-12-03'] }, NOW)).rejects.toThrow(/se abre/);
    await expect(deshacerSemanaEquipo(db, gerencia, { lote }, NOW)).rejects.toThrow('Eso ya se deshizo.');
  });

  it('una reserva ya cancelada también cuenta; sin nada, se cierran todos', async () => {
    const { lote } = await abrirSemanaEquipo(db, gerencia, { lunes: '2026-11-30' }, NOW);
    const s = await conPaquete();
    const { bookingId } = await book(db, alumna(s), { studentId: s, classId: clase['2026-12-06'] }, NOW);
    await cancelBooking(db, alumna(s), { studentId: s, bookingId }, NOW);
    expect(await deshacerSemanaEquipo(db, gerencia, { lote }, NOW)).toEqual({ cerrados: ['2026-12-03', '2026-12-04', '2026-12-05'], siguenAbiertos: ['2026-12-06'] });
    expect((await bitacora('semana.abrir_deshacer'))[0].summary).toBe('Deshizo abrir antes la semana del 30 nov (1 día sigue abierto: alguien ya reservó o espera lugar)');
    const otro = await abrirSemana(db, SISTEMA, { lunes: '2026-12-07' }, NOW);
    expect(await deshacerSemana(db, SISTEMA, { lote: otro.lote }, NOW)).toEqual({ cerrados: ['2026-12-07', '2026-12-08', '2026-12-09'], siguenAbiertos: [] });
  });

  it('no toca los días abiertos sueltos', async () => {
    await abrirDiaEquipo(db, gerencia, { fecha: '2026-12-04', conIntermedios: false }, NOW);
    const { lote } = await abrirSemanaEquipo(db, gerencia, { lunes: '2026-11-30' }, NOW);
    expect(await deshacerSemanaEquipo(db, gerencia, { lote }, NOW)).toEqual({ cerrados: ['2026-12-03', '2026-12-05', '2026-12-06'], siguenAbiertos: [] });
    expect((await bitacora('semana.abrir_deshacer'))[0].summary).toBe('Deshizo abrir antes la semana del 30 nov');
    expect(await abiertos()).toMatchObject([{ localDate: '2026-12-04', lote: null }]);
  });

  it('un lote que no existe o que no es uuid', async () => {
    await expect(deshacerSemanaEquipo(db, gerencia, { lote: 'x' }, NOW)).rejects.toThrow('Eso ya se deshizo.');
    await expect(deshacerSemanaEquipo(db, gerencia, { lote: '00000000-0000-4000-8000-000000000000' }, NOW)).rejects.toThrow('Eso ya se deshizo.');
  });
});

describe('deshacer la semana: el orden de los candados', () => {
  it('toma el candado de los días, bloquea las clases de esos días y solo después revisa reservas y lista de espera y cierra', async () => {
    // Quien reserva bloquea la clase y luego lee `diasAbiertos` (`dias-abiertos.ts`): si «Deshacer» revisara antes de
    // bloquear, una reserva podría entrar entre su revisión y su borrado y quedar en un día que las alumnas ya no ven.
    const { lote } = await abrirSemanaEquipo(db, gerencia, { lunes: '2026-11-30' }, NOW);
    const consultas: string[] = [];
    const client = (db as unknown as { $client: PGlite }).$client;
    const conRegistro = drizzle({ client, schema, logger: { logQuery: (q, params) => void consultas.push(`${q} ${JSON.stringify(params)}`) } }) as unknown as Db;
    expect(await deshacerSemanaEquipo(conRegistro, gerencia, { lote }, NOW)).toEqual({ cerrados: ['2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06'], siguenAbiertos: [] });

    const donde = (re: RegExp) => consultas.flatMap((q, i) => (re.test(q) ? [i] : []));
    const candadoDias = donde(/luma:dias-abiertos/);
    const candadosDelDia = donde(/luma:clases\.mover:/);
    const bloqueos = donde(/from "class_session".* for no key update/);
    const revisiones = [...donde(/from "booking"/), ...donde(/from "waitlist_entry"/)];
    const cierres = donde(/^(delete from|update) "dia_abierto"/);
    expect(candadoDias).toHaveLength(1);
    expect(candadosDelDia).toHaveLength(4);
    expect(bloqueos).toHaveLength(4); // una clase en cada uno de los 4 días del lote
    expect(revisiones).toHaveLength(2);
    expect(cierres.length).toBeGreaterThan(0);
    expect(candadoDias[0]).toBeLessThan(Math.min(...candadosDelDia));
    expect(Math.max(...candadosDelDia)).toBeLessThan(Math.min(...bloqueos));
    expect(Math.max(...bloqueos)).toBeLessThan(Math.min(...revisiones));
    expect(Math.max(...revisiones)).toBeLessThan(Math.min(...cierres));
  });
});

describe('quién puede', () => {
  it('Recepción y la coach no abren días ni deshacen', async () => {
    const { lote } = await abrirSemana(db, SISTEMA, { lunes: '2026-11-30' }, NOW);
    for (const e of [await makeEquipo(db, 'recepcion'), await makeEquipo(db, 'coach', { coachId: studio.coachId })]) {
      await expect(abrirDiaEquipo(db, e, { fecha: '2026-12-07', conIntermedios: false }, NOW)).rejects.toThrow(SIN_PERMISO);
      await expect(abrirSemanaEquipo(db, e, { lunes: '2026-12-07' }, NOW)).rejects.toThrow(SIN_PERMISO);
      await expect(deshacerSemanaEquipo(db, e, { lote }, NOW)).rejects.toThrow(SIN_PERMISO);
    }
    expect((await abiertos()).map((d) => d.localDate)).toEqual(['2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06']);
    expect((await abiertos()).every((d) => d.por === null)).toBe(true); // abierto por el sistema
    expect(await db.select().from(auditLog).where(eq(auditLog.action, 'semana.abrir'))).toEqual([]);
  });
});
