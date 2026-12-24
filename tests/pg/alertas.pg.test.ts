import { afterAll, afterEach, beforeAll, expect, it } from 'vitest';
import { Cuenta, almacenEnBase, leer, type Registro } from '@/lib/alertas/cuenta';
import { startRealPostgres, type RealPostgres } from './helpers';

/* El reclamo del aviso de errores con conexiones de verdad a la vez (PGlite solo tiene una y las pone en fila). */
let ctx: RealPostgres;
beforeAll(async () => {
  ctx = await startRealPostgres();
});
afterEach(async () => ctx.closeExtras());
afterAll(async () => ctx?.stop());

it('ocho procesos a la vez con la misma falla: uno manda el correo y las demás veces se cuentan', async () => {
  const T0 = Date.parse('2026-12-28T15:00:00Z');
  const hora = new Date(T0).toISOString();
  const a: Registro = { modulo: 'pagos', tipo: 'Error', codigo: null, lugar: null, ruta: null, importante: true, veces: 1, desde: hora, ultima: hora };
  const almacen = almacenEnBase(() => ctx.db);
  const cuentas = Array.from({ length: 8 }, () => new Cuenta(almacen));
  const todas = await Promise.all(cuentas.map((c, i) => c.anotarYReclamar({ a }, T0, `${i}`)));
  expect(todas.filter((r) => r.envio)).toHaveLength(1);
  expect(cuentas.every((c) => c.alDia)).toBe(true);
  expect(leer(await almacen.leer())).toMatchObject({ enviados: [expect.any(String)], huellas: { a: { n: 7 } }, espera: {} });
});
