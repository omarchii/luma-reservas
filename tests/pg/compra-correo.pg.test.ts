import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { mandarRecibosPendientes, type ArmarCorreoRecibo } from '@/lib/compra/correo-recibo';
import { at, makeStudent, makeStudio } from '../helpers/booking';
import { compraDePrueba, pagarCompraDePrueba } from '../helpers/compra';
import { startRealPostgres } from './helpers';

/*
 * N3 del 3b con Postgres real: el correo del recibo toma su fila con `FOR NO KEY UPDATE SKIP LOCKED` (spec 3b §8; cambios
 * al contrato, 9). Con dos vueltas del reloj a la vez, la segunda se salta el recibo que la primera está mandando.
 */

let ctx: Awaited<ReturnType<typeof startRealPostgres>>;
const NOW = at('2026-11-23', '10:00');

beforeAll(async () => {
  ctx = await startRealPostgres();
  await makeStudio(ctx.db);
});
afterEach(async () => ctx.closeExtras());
afterAll(async () => ctx?.stop());

async function pagadaEnLinea(studentId: string, cuando: Date, base: Db) {
  const c = await compraDePrueba(base, { studentId, typeKey: '12', now: cuando });
  expect(await pagarCompraDePrueba(base, c, cuando)).toMatchObject({ result: 'aplicado' });
  return c;
}
const armar: ArmarCorreoRecibo = ({ snapshot, liga, correo }) => ({ to: correo, subject: snapshot.folio, text: liga, html: liga });

describe('el correo del recibo con dos vueltas a la vez (spec 3b §8)', () => {
  it('SKIP LOCKED: con dos vueltas a la vez, el recibo sale una sola vez', async () => {
    await pagadaEnLinea(await makeStudent(ctx.db, 'Ana'), NOW, ctx.db);
    let soltar!: () => void;
    const espera = new Promise<void>((r) => (soltar = r));
    const enviados: string[] = [];
    const primero = mandarRecibosPendientes(ctx.newDb(), NOW, {
      armar,
      enviar: async (m) => {
        enviados.push(m.to);
        await espera;
      },
    });
    await vi.waitFor(() => expect(enviados).toHaveLength(1));
    expect(
      await mandarRecibosPendientes(ctx.newDb(), NOW, {
        armar,
        enviar: async (m) => {
          enviados.push(m.to);
        },
      }),
    ).toEqual({ mandados: 0, fallidos: 0 });
    soltar();
    expect(await primero).toEqual({ mandados: 1, fallidos: 0 });
    expect(enviados).toHaveLength(1);
    // Ya guardado: una tercera vuelta tampoco lo manda.
    expect(await mandarRecibosPendientes(ctx.newDb(), NOW, { armar, enviar: async () => {} })).toEqual({ mandados: 0, fallidos: 0 });
  });
});
