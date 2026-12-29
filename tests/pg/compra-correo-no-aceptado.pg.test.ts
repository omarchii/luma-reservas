import { eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, expect, it } from 'vitest';
import { notification, student } from '@/db/schema';
import { avisarCorreoNoAceptado } from '@/lib/compra/aviso-correo';
import { makeStudent } from '../helpers/booking';
import { makeEquipo } from '../helpers/equipo';
import { startRealPostgres } from './helpers';
import { overlapTools } from './overlap';

let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
beforeAll(async () => {
  ctx = await startRealPostgres();
});
afterEach(async () => ctx.closeExtras());
afterAll(async () => ctx?.stop());

const { overlap } = overlapTools(() => ctx);

it('dos avisos del mismo correo a la vez (Parte zk): la fila de la alumna los forma y queda uno', async () => {
  const { id: recepcion } = await makeEquipo(ctx.db, 'recepcion');
  const ana = await makeStudent(ctx.db, 'Ana');
  const now = new Date();
  const avisar = () => avisarCorreoNoAceptado(ctx.newDb(), { studentId: ana, createdAt: now }, now);
  const r = await overlap((tx) => tx.select({ id: student.id }).from(student).where(eq(student.id, ana)).for('update'), [avisar, avisar]);
  expect(r.map((x) => x.status)).toEqual(['fulfilled', 'fulfilled']);
  expect(await ctx.db.select({ userId: notification.userId }).from(notification)).toEqual([{ userId: recepcion }]);
});
