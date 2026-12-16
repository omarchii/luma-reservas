import { and, eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { booking, classSession } from '@/db/schema';
import { loadHorario } from '@/lib/alumna/horario';
import { book } from '@/lib/booking/book';
import { diasAbiertos } from '@/lib/booking/dias-abiertos';
import { grantPackage } from '@/lib/booking/packages';
import { ALGUIEN_RESERVO_NO_SE_CIERRA } from '@/lib/booking/textos-abrir';
import { abrirClaseSolaEquipo, abrirDiaEquipo, abrirSemanaEquipo, cerrarClaseSolaEquipo, deshacerSemanaEquipo } from '@/lib/equipo/abrir';
import type { Equipo } from '@/lib/equipo/acceso';
import { writeState } from '@/lib/system-state';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio, type Studio } from '../helpers/booking';
import { makeEquipo } from '../helpers/equipo';
import { startRealPostgres } from './helpers';
import { holdClass, overlapTools, reason } from './overlap';

/*
 * Crítica 1, F1, con Postgres real (spec §13). Una sola base para el archivo: cada caso usa su propio día.
 * NOW es lunes 23 nov: las alumnas ven hasta el 30; lo armado llega al 9 dic.
 */

let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
let studio: Studio;
let gerencia: Equipo;
const { overlap } = overlapTools(() => ctx);
const NOW = at('2026-11-23', '10:00');

beforeAll(async () => {
  ctx = await startRealPostgres();
  studio = await makeStudio(ctx.db);
  gerencia = await makeEquipo(ctx.db, 'duena');
  await writeState(ctx.db, 'reservas.clases_hasta', '2026-12-09');
});
afterEach(async () => ctx?.closeExtras());
afterAll(async () => ctx?.stop());

async function conPaquete(nombre: string) {
  const id = await makeStudent(ctx.db, nombre);
  await grantPackage(ctx.db, SISTEMA, { studentId: id, typeKey: '12' }, NOW);
  return id;
}

describe('la alumna y una clase abierta sola (Postgres real)', () => {
  it('ve ese día solo con esa clase, la reserva y no reserva la otra de ese día', async () => {
    const sola = await makeClass(ctx.db, studio, '2026-12-03', '18:00');
    const otra = await makeClass(ctx.db, studio, '2026-12-03', '08:00');
    await ctx.db.update(classSession).set({ abiertaSolaAt: NOW }).where(eq(classSession.id, sola));
    const s = await conPaquete('Alumna Sola');
    const h = await loadHorario(ctx.db, s, NOW);
    expect(h.abiertos).toContain('2026-12-03');
    expect(h.days.find((d) => d.date === '2026-12-03')?.classes.map((c) => c.id)).toEqual([sola]);
    await expect(book(ctx.db, alumna(s), { studentId: s, classId: otra }, NOW)).rejects.toThrow('Esta clase se abre 7 días antes.');
    await expect(book(ctx.db, alumna(s), { studentId: s, classId: sola }, NOW)).resolves.toMatchObject({ bookingId: expect.any(String) });
  });
});

const laClase = async (id: string) => (await ctx.db.select().from(classSession).where(eq(classSession.id, id)))[0];

describe('cerrar una clase sola mientras alguien la reserva (Postgres real)', () => {
  it('en los dos órdenes: o se cierra sin la reserva, o se queda abierta con ella', async () => {
    for (const [primero, fecha] of [
      ['cerrar', '2026-12-04'],
      ['reservar', '2026-12-05'],
    ] as const) {
      const cls = await makeClass(ctx.db, studio, fecha, '18:00');
      await abrirClaseSolaEquipo(ctx.db, gerencia, { classId: cls }, NOW);
      const s = await conPaquete(`Reserva ${primero}`);
      const cerrar = () => cerrarClaseSolaEquipo(ctx.newDb(), gerencia, { classId: cls }, NOW);
      const reservar = () => book(ctx.newDb(), alumna(s), { studentId: s, classId: cls }, NOW);
      const r = await overlap<unknown>(holdClass(cls), primero === 'cerrar' ? [cerrar, reservar] : [reservar, cerrar], { inOrder: true });
      const reservas = await ctx.db.select().from(booking).where(and(eq(booking.classId, cls), eq(booking.status, 'reservada')));
      const sola = (await laClase(cls)).abiertaSolaAt !== null;
      // Nunca una reserva en una clase que la alumna ya no ve, ni una clase sola cerrada con alguien dentro.
      expect(sola, primero).toBe(reservas.length === 1);
      expect(r.map((x) => x.status), primero).toEqual(['fulfilled', 'rejected']);
      if (primero === 'cerrar') {
        expect((reason(r[1]) as Error).message).toBe('Esta clase se abre 7 días antes.');
        expect(sola).toBe(false);
      } else {
        expect((reason(r[1]) as Error).message).toBe(ALGUIEN_RESERVO_NO_SE_CIERRA);
        expect(sola).toBe(true);
      }
    }
  });
});

describe('lo de los días no toca la clase sola (Postgres real)', () => {
  it('«Abrir ya» un día no la cambia; con su día abierto ya no se cierra sola', async () => {
    const cls = await makeClass(ctx.db, studio, '2026-12-02', '18:00');
    await abrirClaseSolaEquipo(ctx.db, gerencia, { classId: cls }, NOW);
    const antes = await laClase(cls);
    await abrirDiaEquipo(ctx.db, gerencia, { fecha: '2026-12-02', conIntermedios: false }, at('2026-11-23', '11:00'));
    expect(await laClase(cls)).toMatchObject({ abiertaSolaAt: antes.abiertaSolaAt, abiertaSolaPor: gerencia.id, status: 'programada' });
    await expect(cerrarClaseSolaEquipo(ctx.db, gerencia, { classId: cls }, NOW)).rejects.toThrow('Las alumnas ya ven ese día.');
  });

  it('abrir la semana y su «Deshacer»: la clase sola sigue abierta sola, en pie, y la alumna la sigue viendo', async () => {
    const cls = await makeClass(ctx.db, studio, '2026-12-08', '18:00');
    await abrirClaseSolaEquipo(ctx.db, gerencia, { classId: cls }, NOW);
    const antes = await laClase(cls);
    const { lote, dias } = await abrirSemanaEquipo(ctx.db, gerencia, { lunes: '2026-12-07' }, NOW);
    expect(dias).toContain('2026-12-08');
    expect((await laClase(cls)).abiertaSolaAt).toEqual(antes.abiertaSolaAt);
    await deshacerSemanaEquipo(ctx.db, gerencia, { lote }, NOW);
    expect((await diasAbiertos(ctx.db, '2026-11-23')).has('2026-12-08')).toBe(false);
    // Sin horario de siempre para ese día, poner al día cancelaría una clase del horario sin alumnas: la sola no, ya la ven
    // (T0.3, `planDelDia`).
    expect(await laClase(cls)).toMatchObject({ abiertaSolaAt: antes.abiertaSolaAt, status: 'programada' });
    const s = await conPaquete('Semana sola');
    const h = await loadHorario(ctx.db, s, NOW);
    expect(h.days.find((d) => d.date === '2026-12-08')?.classes.map((c) => c.id)).toEqual([cls]);
  });
});
