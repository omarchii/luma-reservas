import { afterAll, afterEach, beforeAll, expect, it } from 'vitest';
import type { Db } from '@/db';
import { ENTRE_CORREOS_MS, REPETIR_MS, olvidarCuenta, reclamar } from '@/lib/alertas/cuenta';
import { readState } from '@/lib/system-state';
import { startRealPostgres, type RealPostgres } from './helpers';

/* El reclamo del aviso de errores con conexiones de verdad a la vez (PGlite solo tiene una y las pone en fila). */
let ctx: RealPostgres;
beforeAll(async () => {
  ctx = await startRealPostgres();
});
afterEach(async () => ctx.closeExtras());
afterAll(async () => ctx?.stop());

it('ocho a la vez con la misma falla: uno la manda y las demás veces se cuentan', async () => {
  olvidarCuenta();
  const db: Db = ctx.db;
  const T0 = new Date('2026-12-28T15:00:00Z');
  const falla = [{ huella: 'a', veces: 1, reciente: true }];
  const todas = await Promise.all(Array.from({ length: 8 }, () => reclamar(db, falla, T0)));
  expect(todas.flatMap((d) => d.enviar)).toEqual([{ huella: 'a', veces: 1 }]);
  expect(await readState(db, 'alertas.errores')).toMatchObject({ enviados: 1, huellas: { a: { n: 7 } } });
  const despues = await reclamar(db, falla, new Date(T0.getTime() + REPETIR_MS + ENTRE_CORREOS_MS));
  expect(despues.enviar).toEqual([{ huella: 'a', veces: 8 }]);
});
