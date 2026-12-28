import { randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '@/db';
import { rateLimit, student, studentRateLimit } from '@/db/schema';
import { CODIGOS, CODIGOS_APARTE, ENLACES, apartarCodigoDeHoy, puedePedirEnlace, quedaEnlaceHoy, topeDeCambioDeCorreo, topeDeCodigo } from '@/lib/topes-correo';
import { startRealPostgres, type RealPostgres } from './helpers';

/* Los topes de códigos y enlaces con Postgres de verdad: dos conexiones a la vez (dos servidores) cuentan en los mismos. */

const TARDE = new Date('2026-11-23T20:00:00Z');
const SIETE = new Date('2026-11-24T00:00:00Z');

const puedePedirCodigo = async (base: Parameters<typeof topeDeCodigo>[0], email: string, now?: Date) => (await topeDeCodigo(base, email, { now })) === null;

let ctx: RealPostgres;
let dos: [Db, Db];
beforeAll(async () => {
  ctx = await startRealPostgres();
});
beforeEach(async () => {
  await ctx.db.delete(studentRateLimit);
  await ctx.db.delete(rateLimit);
  await ctx.db.delete(student);
  dos = [ctx.newDb(), ctx.newDb()];
});
afterEach(async () => ctx.closeExtras());
afterAll(async () => ctx?.stop());

/** `n` a la vez, repartidas entre las dos conexiones. */
const alaVez = <T>(n: number, f: (db: Db, i: number) => Promise<T>) => Promise.all(Array.from({ length: n }, (_, i) => f(dos[i % 2], i)));
const cuantos = (r: boolean[]) => r.filter(Boolean).length;
const cuenta = async (key: string) => (await ctx.db.select().from(studentRateLimit)).find((f) => f.key === key)?.count;

describe('dos conexiones a la vez', () => {
  it('los de un correo no pasan de 5 cada 15 minutos ni de 3 enlaces por hora', async () => {
    expect(cuantos(await alaVez(40, (db) => puedePedirCodigo(db, 'sofia@prueba.mx', TARDE)))).toBe(CODIGOS.porCorreo15Min);
    expect(cuantos(await alaVez(40, (db) => puedePedirEnlace(db, 'gaby@prueba.mx', TARDE)))).toBe(ENLACES.porCorreoPorHora);
  });

  it('los del día no pasan de 75, 60 y 10, y los que no cupieron no gastan', async () => {
    const sin = await alaVez(80, (db, i) => apartarCodigoDeHoy(db, 'sign-in', `nueva${i}@prueba.mx`, TARDE));
    expect(sin.filter((r) => r.lleno === null)).toHaveLength(CODIGOS.sinCuentaAlDia);
    expect(await cuenta('correo:codigo:todas')).toBe(CODIGOS.sinCuentaAlDia);
    const resto = await alaVez(90, (db) => apartarCodigoDeHoy(db, 'change-email', 'x@prueba.mx', TARDE));
    expect(resto.filter((r) => r.lleno === null)).toHaveLength(CODIGOS.alDia - CODIGOS.sinCuentaAlDia);
    expect(await cuenta('correo:codigo:todas')).toBe(CODIGOS.alDia);
    expect(cuantos(await alaVez(30, (db) => quedaEnlaceHoy(db, TARDE)))).toBe(ENLACES.alDia);
  });

  it('los de una alumna al cambiar su correo y los de una conexión tampoco pasan', async () => {
    const cambio = await alaVez(40, (db, i) => topeDeCambioDeCorreo(db, 'ana', `nuevo${i}@prueba.mx`, { now: TARDE }));
    expect(cambio.filter((t) => t === null)).toHaveLength(CODIGOS_APARTE.cambioDeCorreoAlDia);
    const deUna = await alaVez(60, (db, i) => topeDeCodigo(db, `nueva${i}@prueba.mx`, { now: TARDE, ip: '187.1.1.1' }));
    expect(deUna.filter((t) => t === null)).toHaveLength(CODIGOS_APARTE.porConexionAlDia);
  });

  it('unos se devuelven mientras otros se apartan: la cuenta queda exacta', async () => {
    await ctx.db.insert(student).values({ id: randomUUID(), name: 'Ana', lastName: '', email: 'ana@prueba.mx', emailVerified: true });
    const r = await alaVez(60, async (db, i) => {
      const lugar = await apartarCodigoDeHoy(db, 'sign-in', 'ana@prueba.mx', TARDE);
      if (lugar.lleno !== null) throw new Error('sí cabía');
      if (i % 3 === 0) await lugar.devolver();
      return i % 3 !== 0;
    });
    expect(await cuenta('correo:codigo:todas')).toBe(cuantos(r));
  });

  it('en el cambio de día, los nuevos empiezan de cero y los de ayer que se devuelven no les restan', async () => {
    const ayer = await alaVez(20, (db) => apartarCodigoDeHoy(db, 'change-email', 'x@prueba.mx', new Date(SIETE.getTime() - 1)));
    await Promise.all([
      ...ayer.map((r) => (r.lleno === null ? r.devolver() : undefined)),
      alaVez(30, (db) => apartarCodigoDeHoy(db, 'change-email', 'x@prueba.mx', SIETE)),
    ]);
    expect(await cuenta('correo:codigo:todas')).toBe(30);
  });
});
