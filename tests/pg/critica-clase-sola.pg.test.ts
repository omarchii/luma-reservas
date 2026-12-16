import { eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { classSession } from '@/db/schema';
import { loadHorario } from '@/lib/alumna/horario';
import { book } from '@/lib/booking/book';
import { grantPackage } from '@/lib/booking/packages';
import { writeState } from '@/lib/system-state';
import { SISTEMA, alumna, at, makeClass, makeStudent, makeStudio, type Studio } from '../helpers/booking';
import { startRealPostgres } from './helpers';

/*
 * Crítica 1, F1, con Postgres real (spec §13). Una sola base para el archivo: cada caso usa su propio día.
 * NOW es lunes 23 nov: las alumnas ven hasta el 30; lo armado llega al 9 dic.
 */

let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
let studio: Studio;
const NOW = at('2026-11-23', '10:00');

beforeAll(async () => {
  ctx = await startRealPostgres();
  studio = await makeStudio(ctx.db);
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
