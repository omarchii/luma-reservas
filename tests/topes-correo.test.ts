import { randomUUID } from 'node:crypto';
import { eq, like } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { rateLimit, student, studentRateLimit } from '@/db/schema';
import { ALUMNA_AUTH_PATH, createAlumnaAuth } from '@/lib/alumna-auth';
import { anotarRespuesta } from '@/lib/email/cupo';
import { CODIGOS, CODIGOS_APARTE, ENLACES, apartarCodigoDeHoy, devolverEnlaceDeHoy, puedePedirEnlace, quedaEnlaceHoy, salidaDeCodigos, topeDeCambioDeCorreo, topeDeCodigo } from '@/lib/topes-correo';
import { createTestDb } from './helpers/db';

vi.mock('@/lib/email', () => ({ sendEmail: async () => undefined }));

/** 3 PM de Cancún. El día de Resend cambia a las 7 PM (0:00 UTC). */
const TARDE = new Date('2026-11-23T20:00:00Z');
const SIETE = new Date('2026-11-24T00:00:00Z');
const MIN = 60_000;
const mas = (d: Date, min: number) => new Date(d.getTime() + min * MIN);

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
});
afterEach(() => {
  vi.unstubAllEnvs();
});
const veces = async (n: number, f: (i: number) => Promise<boolean>) => {
  let si = 0;
  for (let i = 0; i < n; i++) if (await f(i)) si += 1;
  return si;
};
const codigoDeHoyLleno = async (...a: Parameters<typeof apartarCodigoDeHoy>) => (await apartarCodigoDeHoy(...a)).lleno;
const puedePedirCodigo = async (base: Parameters<typeof topeDeCodigo>[0], email: string, now?: Date) => (await topeDeCodigo(base, email, { now })) === null;
const nueva = (email: string) => db.insert(student).values({ id: randomUUID(), name: 'Ana', lastName: '', email, emailVerified: true });

describe('los números que decidió el usuario (2026-12-24; los de sin cuenta, 2026-12-28)', () => {
  it('son estos', () => {
    expect(CODIGOS).toEqual({ porCorreo15Min: 5, porCorreoAlDia: 10, alDia: 75, sinCuentaAlDia: 60 });
    expect(ENLACES).toEqual({ porCorreoPorHora: 3, porCorreoAlDia: 5, alDia: 10 });
  });
});

describe('códigos de un correo', () => {
  it('5 cada 15 minutos, sin importar mayúsculas ni espacios; otro correo tiene los suyos', async () => {
    expect(await veces(5, () => puedePedirCodigo(db, 'sofia@prueba.mx', TARDE))).toBe(5);
    expect(await puedePedirCodigo(db, ' Sofia@Prueba.MX ', mas(TARDE, 14))).toBe(false);
    expect(await puedePedirCodigo(db, 'ana@prueba.mx', TARDE)).toBe(true);
    expect(await puedePedirCodigo(db, 'sofia@prueba.mx', mas(TARDE, 15))).toBe(true);
  });

  it('10 al día, hasta que se renueva el cupo a las 7 PM; uno rechazado no gasta', async () => {
    expect(await veces(8, () => puedePedirCodigo(db, 'sofia@prueba.mx', TARDE))).toBe(5);
    expect(await veces(8, () => puedePedirCodigo(db, 'sofia@prueba.mx', mas(TARDE, 20)))).toBe(5);
    expect(await puedePedirCodigo(db, 'sofia@prueba.mx', mas(TARDE, 40))).toBe(false);
    expect(await puedePedirCodigo(db, 'sofia@prueba.mx', mas(SIETE, -1))).toBe(false);
    expect(await puedePedirCodigo(db, 'sofia@prueba.mx', SIETE)).toBe(true);
  });

  it('si no cupo por los del día, no gasta los de 15 minutos', async () => {
    await veces(5, () => puedePedirCodigo(db, 'sofia@prueba.mx', TARDE));
    await veces(5, () => puedePedirCodigo(db, 'sofia@prueba.mx', mas(TARDE, 20)));
    expect(await veces(5, () => puedePedirCodigo(db, 'sofia@prueba.mx', mas(SIETE, -2)))).toBe(0);
    expect(await veces(8, () => puedePedirCodigo(db, 'sofia@prueba.mx', SIETE))).toBe(5);
  });

  it('dice cuál se llenó: el de 15 minutos o el del día, con la hora en que se renueva', async () => {
    const pide = (now: Date, cabe?: boolean) => topeDeCodigo(db, 'sofia@prueba.mx', { now, cabe });
    await veces(5, async () => (await pide(TARDE)) === null);
    expect(await pide(TARDE)).toEqual({ cual: '15min' });
    await veces(5, async () => (await pide(mas(TARDE, 20))) === null);
    // Se llenaron los dos a la vez: manda el del día, porque esperar unos minutos no sirve.
    expect(await pide(mas(TARDE, 20))).toEqual({ cual: 'dia', hasta: SIETE });
    expect(await pide(mas(TARDE, 40))).toEqual({ cual: 'dia', hasta: SIETE });
    expect(await pide(SIETE)).toBeNull();
  });

  it('si ya no cupo en el límite en memoria no aparta nada, y también dice cuál', async () => {
    const pide = (now: Date) => topeDeCodigo(db, 'sofia@prueba.mx', { now, cabe: false });
    expect(await pide(TARDE)).toEqual({ cual: '15min' });
    expect(await db.select().from(studentRateLimit)).toEqual([]);
    await veces(5, () => puedePedirCodigo(db, 'sofia@prueba.mx', TARDE));
    await veces(5, () => puedePedirCodigo(db, 'sofia@prueba.mx', mas(TARDE, 20)));
    const antes = await db.select().from(studentRateLimit);
    expect(await pide(mas(TARDE, 21))).toEqual({ cual: 'dia', hasta: SIETE });
    expect(await pide(SIETE)).toEqual({ cual: '15min' });
    expect(await db.select().from(studentRateLimit)).toEqual(antes);
  });

  it('varios a la vez no pasan del tope', async () => {
    const r = await Promise.all(Array.from({ length: 20 }, () => puedePedirCodigo(db, 'sofia@prueba.mx', TARDE)));
    expect(r.filter(Boolean)).toHaveLength(5);
  });

  it('en la base no queda el correo, y con otra clave la marca es otra', async () => {
    vi.stubEnv('BETTER_AUTH_SECRET', 'una-clave-de-prueba-larga-y-al-azar');
    await puedePedirCodigo(db, 'sofia@prueba.mx', TARDE);
    const antes = await db.select().from(studentRateLimit);
    expect(antes).toHaveLength(2);
    expect(JSON.stringify(antes)).not.toMatch(/sofia|prueba\.mx/i);
    vi.stubEnv('BETTER_AUTH_SECRET', 'otra-clave-distinta-larga-y-al-azar');
    await puedePedirCodigo(db, 'sofia@prueba.mx', TARDE);
    expect(await db.select().from(studentRateLimit)).toHaveLength(4);
  });
});

describe('códigos de todas en el día', () => {
  it('75 en total, hasta las 7 PM', async () => {
    await nueva('ana@prueba.mx');
    expect(await veces(80, async () => (await codigoDeHoyLleno(db, 'sign-in', 'ana@prueba.mx', TARDE)) === null)).toBe(75);
    expect(await codigoDeHoyLleno(db, 'sign-in', 'ana@prueba.mx', TARDE)).toBe('total');
    expect(await codigoDeHoyLleno(db, 'sign-in', 'ana@prueba.mx', SIETE)).toBeNull();
  });

  it('para entrar con un correo sin cuenta, 60; las que tienen cuenta y los demás códigos siguen', async () => {
    await nueva('ana@prueba.mx');
    expect(await veces(70, async (i) => (await codigoDeHoyLleno(db, 'sign-in', `nueva${i}@prueba.mx`, TARDE)) === null)).toBe(60);
    expect(await codigoDeHoyLleno(db, 'sign-in', 'otra@prueba.mx', TARDE)).toBe('sin cuenta');
    expect(await codigoDeHoyLleno(db, 'sign-in', 'Ana@prueba.mx', TARDE)).toBeNull();
    expect(await codigoDeHoyLleno(db, 'change-email', 'otra@prueba.mx', TARDE)).toBeNull();
    // Los que no se mandaron no gastan de los 75: van 62.
    const [total] = await db.select().from(studentRateLimit).where(like(studentRateLimit.key, '%todas%'));
    expect(total.count).toBe(62);
  });

  it('el que no salió devuelve su lugar en los dos totales, una sola vez', async () => {
    const cuentas = async () => Object.fromEntries((await db.select().from(studentRateLimit)).map((f) => [f.key, f.count]));
    await codigoDeHoyLleno(db, 'sign-in', 'una@prueba.mx', TARDE);
    const r = await apartarCodigoDeHoy(db, 'sign-in', 'otra@prueba.mx', TARDE);
    expect(await cuentas()).toEqual({ 'correo:codigo:sin-cuenta': 2, 'correo:codigo:todas': 2 });
    if (r.lleno !== null) throw new Error('sí cabía');
    await r.devolver();
    await r.devolver();
    expect(await cuentas()).toEqual({ 'correo:codigo:sin-cuenta': 1, 'correo:codigo:todas': 1 });
  });

  it('el de ayer que se devuelve ya entrado el día nuevo no le quita uno a hoy', async () => {
    const ayer = await apartarCodigoDeHoy(db, 'change-email', 'x@prueba.mx', mas(SIETE, -1));
    if (ayer.lleno !== null) throw new Error('sí cabía');
    await codigoDeHoyLleno(db, 'change-email', 'x@prueba.mx', SIETE);
    await ayer.devolver();
    expect((await db.select().from(studentRateLimit)).map((f) => f.count)).toEqual([1]);
  });

  it('con los 75 llenos, el de un correo sin cuenta no gasta de los 60', async () => {
    await veces(75, async () => (await codigoDeHoyLleno(db, 'change-email', 'x@prueba.mx', TARDE)) === null);
    expect(await codigoDeHoyLleno(db, 'sign-in', 'nueva@prueba.mx', TARDE)).toBe('total');
    const [sin] = await db.select().from(studentRateLimit).where(eq(studentRateLimit.key, 'correo:codigo:sin-cuenta'));
    expect(sin.count).toBe(0);
  });

  it('el aviso general: igual que la salida de correo, y además si se llenaron los 75 (de los 60 no dice nada)', async () => {
    expect(await salidaDeCodigos(db, TARDE)).toEqual({ sale: true });
    await veces(62, async (i) => (await codigoDeHoyLleno(db, 'sign-in', `nueva${i}@prueba.mx`, TARDE)) === null);
    expect(await salidaDeCodigos(db, TARDE)).toEqual({ sale: true });
    await veces(14, async () => (await codigoDeHoyLleno(db, 'change-email', 'x@prueba.mx', TARDE)) === null);
    expect(await salidaDeCodigos(db, TARDE)).toEqual({ sale: true });
    await codigoDeHoyLleno(db, 'change-email', 'x@prueba.mx', TARDE);
    expect(await salidaDeCodigos(db, TARDE)).toEqual({ sale: false, motivo: 'cupo', hasta: SIETE });
    expect(await salidaDeCodigos(db, SIETE)).toEqual({ sale: true });
    await anotarRespuesta(db, { a: SIETE, usados: null, falla: 'cuenta' });
    expect(await salidaDeCodigos(db, SIETE)).toMatchObject({ sale: false, motivo: 'falla' });
    // La hora es la de `salidaDeCorreo`, que no siempre es la renovación.
    await anotarRespuesta(db, { a: mas(SIETE, 1), usados: null, falla: 'cupo' });
    expect(await salidaDeCodigos(db, mas(SIETE, 2))).toEqual({ sale: false, motivo: 'cupo', hasta: mas(SIETE, 11) });
  });
});

describe('enlaces del equipo', () => {
  it('3 por hora y 5 al día para un correo, en la tabla del equipo', async () => {
    expect(await veces(4, () => puedePedirEnlace(db, 'gaby@correo.mx', TARDE))).toBe(3);
    expect(await veces(4, () => puedePedirEnlace(db, 'Gaby@correo.mx ', mas(TARDE, 60)))).toBe(2);
    expect(await puedePedirEnlace(db, 'gaby@correo.mx', mas(SIETE, -1))).toBe(false);
    expect(await puedePedirEnlace(db, 'gaby@correo.mx', mas(SIETE, 1))).toBe(true);
    expect(await db.select().from(studentRateLimit)).toEqual([]);
    expect(JSON.stringify(await db.select().from(rateLimit))).not.toContain('gaby');
  });

  it('10 al día entre todos', async () => {
    expect(await veces(12, () => quedaEnlaceHoy(db, TARDE))).toBe(10);
    expect(await quedaEnlaceHoy(db, SIETE)).toBe(true);
  });

  it('el que no salió devuelve su lugar del día', async () => {
    await veces(10, () => quedaEnlaceHoy(db, TARDE));
    await devolverEnlaceDeHoy(db, TARDE);
    expect(await veces(3, () => quedaEnlaceHoy(db, TARDE))).toBe(1);
  });

  it('si no cupo por los del día, no gasta los de la hora', async () => {
    await veces(3, () => puedePedirEnlace(db, 'gaby@correo.mx', TARDE));
    await veces(2, () => puedePedirEnlace(db, 'gaby@correo.mx', mas(TARDE, 60)));
    expect(await veces(3, () => puedePedirEnlace(db, 'gaby@correo.mx', mas(SIETE, -2)))).toBe(0);
    expect(await veces(4, () => puedePedirEnlace(db, 'gaby@correo.mx', SIETE))).toBe(3);
  });
});

describe('con lo demás de la tabla', () => {
  it('con el código fijo de las pruebas de navegador no estorban', async () => {
    vi.stubEnv('ALUMNA_CODIGO_FIJO', '482917');
    vi.stubEnv('ALUMNA_HOST', 'reservas.localhost:3000');
    expect(await veces(30, () => puedePedirCodigo(db, 'sofia@prueba.mx', TARDE))).toBe(30);
    expect(await veces(30, async () => (await codigoDeHoyLleno(db, 'sign-in', 'nueva@prueba.mx', TARDE)) === null)).toBe(30);
    expect(await veces(12, () => puedePedirEnlace(db, 'gaby@correo.mx', TARDE))).toBe(12);
    expect(await veces(12, () => quedaEnlaceHoy(db, TARDE))).toBe(12);
  });

  it('cuando Better Auth borra lo vencido de su tabla, los topes que siguen vivos se quedan y los de otro día se van', async () => {
    vi.stubEnv('ALUMNA_HOST', 'reservas.localhost:3000');
    const auth = createAlumnaAuth(db);
    const pedir = () =>
      auth.handler(
        new Request(`http://reservas.localhost:3000${ALUMNA_AUTH_PATH}/sign-in/email-otp`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Origin: 'http://reservas.localhost:3000', 'x-real-ip': '10.0.0.1' },
          body: JSON.stringify({ email: 'x@prueba.mx', otp: '000000' }),
        }),
      );
    await puedePedirCodigo(db, 'ayer@prueba.mx', new Date(Date.now() - 2 * 24 * 60 * MIN));
    await puedePedirCodigo(db, 'sofia@prueba.mx');
    const vivas = (await db.select().from(studentRateLimit)).filter((f) => f.lastRequest > Date.now()).map((f) => f.key).sort();
    expect(vivas).toHaveLength(2);
    await pedir();
    // La ventana de Better Auth para esa ruta ya venció: en la siguiente petición la abre de nuevo y limpia la tabla.
    const suya = like(studentRateLimit.key, '10.0.0.1%');
    const vencida = Date.now() - 60 * MIN;
    await db.update(studentRateLimit).set({ lastRequest: vencida }).where(suya);
    await db.insert(studentRateLimit).values({ id: 'vieja', key: 'otra|vieja', count: 1, lastRequest: vencida });
    await pedir();
    expect(await db.select().from(studentRateLimit).where(eq(studentRateLimit.id, 'vieja'))).toEqual([]);
    const quedan = (await db.select().from(studentRateLimit).where(like(studentRateLimit.key, 'correo:%'))).map((f) => f.key).sort();
    expect(quedan).toEqual(vivas);
  });
});

describe('códigos para cambiar el correo, por alumna', () => {
  const pide = (alumna: string, email: string, now: Date, cabe = true) => topeDeCambioDeCorreo(db, alumna, email, { now, cabe });
  const llenar = (alumna: string, now = TARDE) => veces(CODIGOS_APARTE.cambioDeCorreoAlDia, async (i) => (await pide(alumna, `${alumna}-${i}@prueba.mx`, now)) === null);

  it('10 al día sin importar a qué correo; los de otra alumna son aparte y se renuevan a las 7 PM', async () => {
    expect(CODIGOS_APARTE.cambioDeCorreoAlDia).toBe(10);
    expect(await llenar('ana')).toBe(10);
    expect(await pide('ana', 'uno-mas@prueba.mx', mas(TARDE, 60))).toEqual({ cual: 'dia', hasta: SIETE });
    expect(await pide('sofia', 'uno-mas@prueba.mx', TARDE)).toBeNull();
    expect(await pide('ana', 'uno-mas@prueba.mx', SIETE)).toBeNull();
  });

  it('con los suyos llenos no gasta los del correo nuevo', async () => {
    await llenar('ana');
    await veces(5, async () => (await pide('ana', 'nuevo@prueba.mx', TARDE)) === null);
    expect(await veces(5, () => puedePedirCodigo(db, 'nuevo@prueba.mx', TARDE))).toBe(5);
  });

  it('si el correo nuevo ya no tiene, dice cuál se llenó y ella no gasta uno', async () => {
    await veces(5, () => puedePedirCodigo(db, 'nuevo@prueba.mx', TARDE));
    expect(await pide('ana', 'nuevo@prueba.mx', TARDE)).toEqual({ cual: '15min' });
    expect(await llenar('ana')).toBe(10);
  });

  it('si no cupo en el límite en memoria no aparta nada, y con los suyos llenos dice el del día', async () => {
    expect(await pide('ana', 'nuevo@prueba.mx', TARDE, false)).toEqual({ cual: '15min' });
    expect(await db.select().from(studentRateLimit)).toEqual([]);
    await llenar('ana');
    expect(await pide('ana', 'nuevo@prueba.mx', TARDE, false)).toEqual({ cual: 'dia', hasta: SIETE });
  });

  it('varios a la vez no pasan del tope, y en la base no queda quién es', async () => {
    const r = await Promise.all(Array.from({ length: 25 }, (_, i) => pide('ana-id-123', `n${i}@prueba.mx`, TARDE)));
    expect(r.filter((t) => t === null)).toHaveLength(10);
    expect(JSON.stringify(await db.select().from(studentRateLimit))).not.toMatch(/ana-id-123|prueba\.mx/);
  });
});

describe('códigos por conexión', () => {
  const MAX = CODIGOS_APARTE.porConexionAlDia;
  const pide = (email: string, ip?: string, now = TARDE, cabe = true) => topeDeCodigo(db, email, { now, ip, cabe });
  const llenar = (ip: string) => veces(MAX + 5, async (i) => (await pide(`llena${i}@prueba.mx`, ip)) === null);
  const LLENA = { cual: 'dia', hasta: SIETE };

  it('45 al día desde una conexión, tenga cuenta el correo o no; otra sigue, y se renuevan a las 7 PM', async () => {
    expect(MAX).toBe(45);
    await nueva('ana@prueba.mx');
    expect(await llenar('187.1.1.1')).toBe(45);
    expect(await pide('ana@prueba.mx', '187.1.1.1')).toEqual(LLENA);
    expect(await pide('otra@prueba.mx', '187.1.1.1')).toEqual(LLENA);
    expect(await pide('otra@prueba.mx', '187.1.1.2')).toBeNull();
    expect(await pide('otra@prueba.mx', '187.1.1.1', SIETE)).toBeNull();
  });

  it('los de cambiar el correo cuentan en los mismos; si no cupo, ella no gasta uno suyo', async () => {
    const cambia = (i: number, ip?: string) => topeDeCambioDeCorreo(db, 'ana', `n${i}@prueba.mx`, { now: TARDE, ip });
    await llenar('187.1.1.1');
    expect(await cambia(0, '187.1.1.1')).toEqual(LLENA);
    expect(await veces(12, async (i) => (await cambia(i, '187.1.1.2')) === null)).toBe(10);
    expect(await veces(MAX, async (i) => (await pide(`m${i}@prueba.mx`, '187.1.1.2')) === null)).toBe(MAX - 10);
  });

  it('con los de la conexión llenos no gasta los del correo, y si el correo ya no tiene no gasta los de la conexión', async () => {
    await llenar('187.1.1.1');
    await veces(5, async () => (await pide('una@prueba.mx', '187.1.1.1')) === null);
    expect(await veces(8, async () => (await pide('una@prueba.mx', '187.1.1.2')) === null)).toBe(5);
    expect(await veces(MAX, async (i) => (await pide(`m${i}@prueba.mx`, '187.1.1.2')) === null)).toBe(MAX - 5);
  });

  it('si no cupo en el límite en memoria no aparta nada, y con los de la conexión llenos dice el del día', async () => {
    expect(await pide('una@prueba.mx', '187.1.1.1', TARDE, false)).toEqual({ cual: '15min' });
    expect(await db.select().from(studentRateLimit)).toEqual([]);
    await llenar('187.1.1.1');
    expect(await pide('una@prueba.mx', '187.1.1.1', TARDE, false)).toEqual(LLENA);
  });

  it('una red de IPv6 es una sola conexión; sin una IP que sirva no se cuenta', async () => {
    expect(await veces(MAX + 5, async (i) => (await pide(`a${i}@prueba.mx`, `2806:10ae:1:2::${(i + 1).toString(16)}`)) === null)).toBe(MAX);
    expect(await pide('otra@prueba.mx', '2806:10ae:1:3::1')).toBeNull();
    expect(await veces(MAX + 5, async (i) => (await pide(`b${i}@prueba.mx`, i % 2 ? 'local' : undefined)) === null)).toBe(MAX + 5);
  });

  it('varios a la vez no pasan del tope, y en la base no queda la IP', async () => {
    const r = await Promise.all(Array.from({ length: 60 }, (_, i) => pide(`c${i}@prueba.mx`, '187.1.1.1')));
    expect(r.filter((t) => t === null)).toHaveLength(MAX);
    expect(JSON.stringify(await db.select().from(studentRateLimit))).not.toContain('187.1.1.1');
  });
});
