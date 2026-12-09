import { eq, inArray } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { student, studentPackage } from '@/db/schema';
import { MuestraOtraCuentaError } from '@/lib/booking/muestra';
import { grantPackage } from '@/lib/booking/packages';
import { SISTEMA, at, makeStudent, makeStudio } from '../helpers/booking';
import { startRealPostgres } from './helpers';
import { holdStudent, overlapTools, reason } from './overlap';

let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
beforeAll(async () => {
  ctx = await startRealPostgres();
  await makeStudio(ctx.db);
});
afterEach(async () => ctx.closeExtras());
afterAll(async () => ctx?.stop());

const { overlap } = overlapTools(() => ctx);
const NOW = at('2026-11-23', '10:00');

describe('la clase muestra, una vez por celular, con dos a la vez (menor 4 de la revisión de la rama de la 2b)', () => {
  it('dos cuentas con el mismo celular (con otro formato) toman la muestra a la vez: solo una la recibe', async () => {
    const ana = await makeStudent(ctx.db, 'Ana');
    const otra = await makeStudent(ctx.db, 'Ana');
    await ctx.db.update(student).set({ phone: '+52 998 214 5530' }).where(eq(student.id, ana));
    await ctx.db.update(student).set({ phone: '529982145530' }).where(eq(student.id, otra));
    // Las dos se detienen al bloquear a su alumna y salen juntas: ninguna ha escrito cuando la otra revisa.
    const r = await overlap(
      async (tx) => {
        await holdStudent(ana)(tx);
        await holdStudent(otra)(tx);
      },
      [() => grantPackage(ctx.newDb(), SISTEMA, { studentId: ana, typeKey: 'muestra' }, NOW), () => grantPackage(ctx.newDb(), SISTEMA, { studentId: otra, typeKey: 'muestra' }, NOW)],
    );
    expect(r.filter((x) => x.status === 'fulfilled')).toHaveLength(1);
    expect(r.map(reason).filter((e) => e !== null)).toEqual([expect.any(MuestraOtraCuentaError)]);
    expect(await ctx.db.select({ id: studentPackage.id }).from(studentPackage).where(inArray(studentPackage.studentId, [ana, otra]))).toHaveLength(1);
  });

  it('con celulares distintos no se esperan: las dos la reciben', async () => {
    const bea = await makeStudent(ctx.db, 'Bea');
    const cris = await makeStudent(ctx.db, 'Cris');
    await ctx.db.update(student).set({ phone: '9981110001' }).where(eq(student.id, bea));
    await ctx.db.update(student).set({ phone: '9981110002' }).where(eq(student.id, cris));
    const r = await overlap(
      async (tx) => {
        await holdStudent(bea)(tx);
        await holdStudent(cris)(tx);
      },
      [() => grantPackage(ctx.newDb(), SISTEMA, { studentId: bea, typeKey: 'muestra' }, NOW), () => grantPackage(ctx.newDb(), SISTEMA, { studentId: cris, typeKey: 'muestra' }, NOW)],
    );
    expect(r.map((x) => x.status)).toEqual(['fulfilled', 'fulfilled']);
  });
});
