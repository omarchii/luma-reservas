import { randomUUID } from 'node:crypto';
import { inArray, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { studentNotification } from '@/db/schema';
import type { DeliveryDeps } from '@/lib/avisos/entrega';
import { notifyStudent } from '@/lib/booking/core';
import { notices } from '@/lib/booking/notices';
import { makeStudent } from '../helpers/booking';
import { startRealPostgres } from './helpers';

vi.mock('server-only', () => ({}));
// Estas pruebas miden que dos vueltas a la vez no repitan un correo, no la vigencia: aquí todo aviso sirve una hora más.
vi.mock('@/lib/avisos/vigencia', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/avisos/vigencia')>()),
  deliverableUntil: async (_db: unknown, _n: unknown, now: Date) => new Date(now.getTime() + 3_600_000),
}));
const { BATCH, deliverPending } = await import('@/lib/avisos/entrega');

let ctx: Awaited<ReturnType<typeof startRealPostgres>>;

beforeAll(async () => {
  ctx = await startRealPostgres();
});
afterAll(async () => ctx?.stop());

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Un correo lento a propósito: así las dos vueltas se enciman de verdad. */
function slowEmail() {
  const sent: string[] = [];
  const deps: DeliveryDeps = {
    sendEmail: async (m) => {
      await sleep(25);
      sent.push(m.to);
    },
    push: null,
    origin: 'https://reservas.lumapilates.mx',
    assetsBase: 'https://app.lumapilates.mx/correo',
  };
  return { sent, deps };
}

/**
 * `n` alumnas nuevas, cada una con «El estudio canceló tu clase» en la bandeja (sale siempre por correo; desde la crítica
 * del panel, F8, la pausa ya no). Devuelve sus ids.
 */
async function pendingNotices(n: number, label: string): Promise<string[]> {
  const ids: string[] = [];
  for (let i = 0; i < n; i++) {
    const s = await makeStudent(ctx.db, `${label} ${i}`);
    await notifyStudent(ctx.db, s, notices.claseCancelada(randomUUID(), { when: 'Mié 25 nov · 6:00 PM', time: '6:00 PM', coach: 'Gaby' }));
    ids.push(s);
  }
  return ids;
}

describe('dos vueltas de envíos a la vez', () => {
  it('cada aviso sale una sola vez', async () => {
    await pendingNotices(8, 'Envío');
    const { sent, deps } = slowEmail();
    const now = new Date('2026-11-23T17:00:00Z');
    const [a, b] = await Promise.all([deliverPending(ctx.db, now, deps), deliverPending(ctx.newDb(), now, deps)]);
    expect(a + b).toBe(8);
    expect(sent).toHaveLength(8);
    expect(new Set(sent).size).toBe(8);
    const rows = await ctx.db.select().from(studentNotification);
    expect(rows.every((r) => r.deliveredAt && r.emailResult === 'enviado')).toBe(true);
  });

  it('aunque las dos tomen los pendientes en el mismo instante', async () => {
    // Sin esto, la primera vuelta suele tomar todo antes de que la segunda empiece. Otra conexión detiene la tabla:
    // las dos tomas quedan esperando en Postgres y, al soltarla, compiten por los mismos renglones. Son más de los que
    // toma una vuelta: si salen todos, las dos mandaron a la vez.
    const total = BATCH + 10;
    const students = await pendingNotices(total, 'Choque');
    const { sent, deps } = slowEmail();
    const now = new Date('2026-11-23T17:05:00Z');
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    let held!: () => void;
    const holding = new Promise<void>((r) => (held = r));
    const holder = ctx.newDb().transaction(async (tx) => {
      await tx.execute(sql`lock table student_notification in share mode`);
      held();
      await gate;
    });
    // Si detener la tabla falla, la prueba falla enseguida en vez de esperar su límite.
    await Promise.race([holding, holder]);
    const runs = Promise.all([deliverPending(ctx.newDb(), now, deps), deliverPending(ctx.newDb(), now, deps)]);
    // Si salta el límite de abajo, el rechazo de las vueltas no queda sin atender (el `await runs` sigue fallando).
    runs.catch(() => {});
    try {
      const deadline = Date.now() + 15_000;
      for (;;) {
        const r = await ctx.db.execute(
          sql`select count(*)::int as n from pg_locks where relation = 'student_notification'::regclass and not granted`,
        );
        if ((r.rows[0] as { n: number }).n >= 2) break;
        if (Date.now() > deadline) throw new Error('Las dos vueltas no llegaron a esperar la tabla');
        await sleep(25);
      }
    } finally {
      release();
      await holder;
    }
    const [a, b] = await runs;
    // El reparto depende de quién gane la carrera; solo importa que las dos mandaron y que salió todo.
    expect(a).toBeGreaterThan(0);
    expect(b).toBeGreaterThan(0);
    expect(a + b).toBe(total);
    expect(sent).toHaveLength(total);
    expect(new Set(sent).size).toBe(total);
    const rows = await ctx.db.select().from(studentNotification).where(inArray(studentNotification.studentId, students));
    expect(rows).toHaveLength(total);
    expect(rows.every((r) => r.deliveredAt && r.emailResult === 'enviado')).toBe(true);
  });
});
