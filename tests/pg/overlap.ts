import { eq, sql } from 'drizzle-orm';
import type { Tx } from '@/db';
import { classSession, student } from '@/db/schema';
import type { RealPostgres } from './helpers';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Encimar operaciones de verdad en Postgres real. `getCtx` porque el Postgres se levanta en `beforeAll`. */
export function overlapTools(getCtx: () => RealPostgres) {
  /** Espera a que haya al menos `n` operaciones detenidas por un candado en Postgres. */
  async function lockWaiters(n: number) {
    const deadline = Date.now() + 15_000;
    for (;;) {
      const r = await getCtx().db.execute(sql`select count(*)::int as n from pg_stat_activity where wait_event_type = 'Lock'`);
      if ((r.rows[0] as { n: number }).n >= n) return;
      if (Date.now() > deadline) throw new Error('Las operaciones no llegaron a esperar el candado');
      await sleep(25);
    }
  }

  /**
   * Obliga a que las operaciones se encimen de verdad: otra conexión toma el candado (`hold`), se lanzan todas,
   * se espera a que cada una esté detenida por un candado en Postgres y solo entonces se suelta.
   * Con `inOrder`, cada operación se lanza cuando la anterior ya está detenida: Postgres las deja pasar en ese orden.
   */
  async function overlap<T>(hold: (tx: Tx) => Promise<unknown>, ops: (() => Promise<T>)[], opts: { inOrder?: boolean } = {}) {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    let held!: () => void;
    const holding = new Promise<void>((r) => (held = r));
    const holder = getCtx()
      .newDb()
      .transaction(async (tx) => {
        await hold(tx);
        held();
        await gate;
      });
    await holding;
    const runs: Promise<PromiseSettledResult<T>>[] = [];
    const launch = (op: () => Promise<T>) =>
      runs.push(
        op().then(
          (value) => ({ status: 'fulfilled', value }) as const,
          (reason: unknown) => ({ status: 'rejected', reason }) as const,
        ),
      );
    try {
      if (opts.inOrder) {
        for (const [i, op] of ops.entries()) {
          launch(op);
          await lockWaiters(i + 1);
        }
      } else {
        ops.forEach(launch);
        await lockWaiters(ops.length);
      }
    } finally {
      release();
      await holder;
    }
    return Promise.all(runs);
  }

  /**
   * Como `overlap` con `inOrder`, pero con un cambio en medio: otra conexión toma el candado, `antes` se forman detrás
   * (cada una ya leyó lo que lee antes del candado), luego corre `cambio` (en su propia conexión, sin esperar), luego se
   * forman `despues`, y solo entonces se suelta el candado.
   */
  async function conCambioEnMedio<T>(
    hold: (tx: Tx) => Promise<unknown>,
    antes: (() => Promise<T>)[],
    cambio: () => Promise<unknown>,
    despues: (() => Promise<T>)[],
  ): Promise<PromiseSettledResult<T>[]> {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    let held!: () => void;
    const holding = new Promise<void>((r) => (held = r));
    const holder = getCtx()
      .newDb()
      .transaction(async (tx) => {
        await hold(tx);
        held();
        await gate;
      });
    await holding;
    const runs: Promise<PromiseSettledResult<T>>[] = [];
    const launch = (op: () => Promise<T>) =>
      runs.push(
        op().then(
          (value) => ({ status: 'fulfilled', value }) as const,
          (err: unknown) => ({ status: 'rejected', reason: err }) as const,
        ),
      );
    try {
      for (const op of antes) {
        launch(op);
        await lockWaiters(runs.length);
      }
      await cambio();
      for (const op of despues) {
        launch(op);
        await lockWaiters(runs.length);
      }
    } finally {
      release();
      await holder;
    }
    return Promise.all(runs);
  }

  return { conCambioEnMedio, lockWaiters, overlap };
}

export const holdClass = (classId: string) => (tx: Tx) => tx.select({ id: classSession.id }).from(classSession).where(eq(classSession.id, classId)).for('update');
export const holdStudent = (studentId: string) => (tx: Tx) => tx.select({ id: student.id }).from(student).where(eq(student.id, studentId)).for('update');
export const reason = (r: PromiseSettledResult<unknown>) => (r.status === 'rejected' ? r.reason : null);
