import { readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { inspect } from 'node:util';
import { eq, sql } from 'drizzle-orm';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { closeDb, createDb, type Db } from '@/db';
import { student, studentAccount, studentRateLimit, studentSession, studentVerification } from '@/db/schema';
import { ALUMNA_AUTH_ERRORS, ALUMNA_AUTH_PATH, createAlumnaAuth, getAlumnaAuth, type AlumnaAuth } from '@/lib/alumna-auth';
import { authMessage } from '@/lib/alumna/auth-messages';
import { createCodeLimiter } from '@/lib/alumna/code-limit';
import { guardarContrasena, revisarCorreoNuevo, type ContrasenaDeps } from '@/lib/alumna/contrasena';
import { contrasenaQueSigue, crearPase, hayPase, paseId } from '@/lib/alumna/contrasena-base';
import { FILTRADAS_TIEMPO_MS, createRevisarFiltrada, revisarDePrueba, type RevisarFiltrada } from '@/lib/alumna/contrasena-filtrada';
import { createContrasenaLimites, createFailLimiter } from '@/lib/alumna/contrasena-limites';
import { NO_SE_GUARDO, PASE } from '@/lib/alumna/contrasena-textos';
import { DEFAULT_LEGAL_TEXTS } from '@/lib/legal/texts';
import { GENERIC_ERROR } from '@/lib/messages';
import { CARPETA_MIGRACIONES, carpetaAntesDe } from '../helpers/migraciones';
import { holdStudent, overlapTools } from './overlap';
import { startRealPostgres, type RealPostgres } from './helpers';

/*
 * Casos para romper la contraseña de la alumna (T16 del plan 2026-12-15-alumna-contrasena; Fable). Los 14 del plan y los
 * que se sumaron (15 a 20), con Postgres de verdad, Better Auth de verdad y las acciones de servidor de verdad (solo se
 * reemplazan los encabezados de Next y el envío de correos). No repite lo que ya cubren tests/pg/contrasena.pg.test.ts y
 * tests/alumna-contrasena*.test.ts.
 *
 * Un caso que la app aguanta es un `it`. El que enseña un error va con `rompe` (es `it.fails`) y un comentario «ROMPE», con
 * el archivo y el renglón de la app: dice lo que debería pasar y hoy no pasa. La app no se arregla aquí; cuando se arregle,
 * vitest avisa y su `rompe` pasa a `it`. Para verlos fallar con su mensaje, CASOS_ROMPE=1 los corre como pruebas normales.
 * Los que necesitan navegador están en tests/e2e/casos-contrasena.alumna.ts.
 *
 * Todos los correos de este archivo terminan en @casos.mx: el caso 13 revisa que ninguno llegó al registro del servidor.
 */

type Correo = { to: string; subject: string; text: string };
const h = await vi.hoisted(async () => {
  const { AsyncLocalStorage } = await import('node:async_hooks');
  return { cabeceras: new AsyncLocalStorage<Headers>(), correos: [] as { to: string; subject: string; text: string }[] };
});
vi.mock('server-only', () => ({}));
vi.mock('@/lib/email', () => ({
  sendEmail: async (msg: Correo) => {
    h.correos.push(msg);
  },
}));
// Los encabezados de cada acción (su cookie, su IP) van por AsyncLocalStorage: dos acciones a la vez, cada una con los suyos.
vi.mock('next/headers', () => ({
  headers: async () => h.cabeceras.getStore() ?? new Headers(),
  cookies: async () => ({ set: () => undefined, get: () => undefined, delete: () => undefined }),
}));

/**
 * Un caso que hoy falla por la app: `it.fails`, salvo con CASOS_ROMPE=1 (corre como prueba normal y enseña por qué). Hoy
 * no queda ninguno (el último, el 15, se arregló el 2026-12-16); se queda para el que se sume.
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
const rompe = process.env.CASOS_ROMPE ? it : it.fails;

const BASE = 'http://reservas.localhost:3000';
const g = globalThis as unknown as { __lumaDb?: Db; __lumaAlumnaAuth?: AlumnaAuth; __lumaAlumnaLimites?: unknown };

let ctx: RealPostgres;
const { overlap, lockWaiters } = overlapTools(() => ctx);
/** La de la app: Better Auth y las acciones con los mismos límites (getAlumnaAuth y limitesDeLaAlumna). */
let app: AlumnaAuth;
/** Como en producción: bajo vitest, Better Auth apaga la revisión de origen y de callbackURL (isTest()); aquí se enciende. */
let prod: AlumnaAuth;
const abiertas: Db[] = [];

/** Lo que la app escribió en el registro del servidor durante todos los casos (caso 13). */
let registro: string[] = [];
/** Lo que nunca debe salir en el registro: las contraseñas que se usaron aquí. Códigos, hashes y correos se leen al final. */
const secretos = new Set<string>();
const NIVELES = ['log', 'info', 'warn', 'error', 'debug'] as const;

const { guardarContrasenaAction, pedirCodigoContrasenaAction, confirmarCodigoContrasenaAction, yaTieneContrasenaAction } = await import('@/app/alumna/_acciones/contrasena');
const { requestEmailChangeAction, confirmEmailChangeAction, pedirCodigoDeHoyAction, confirmarCodigoDeHoyAction } = await import('@/app/alumna/_acciones/correo');

beforeAll(async () => {
  process.env.ALUMNA_HOST = 'reservas.localhost:3000';
  ctx = await startRealPostgres();
  g.__lumaDb = ctx.db;
  g.__lumaAlumnaAuth = undefined;
  g.__lumaAlumnaLimites = undefined;
  app = getAlumnaAuth();
  prod = createAlumnaAuth(ctx.db);
  ((await prod.$context) as unknown as { skipOriginCheck: boolean }).skipOriginCheck = false;
  // Como lo escribiría Node: los textos tal cual y lo demás con inspect (un error sale con su mensaje y sus campos).
  for (const nivel of NIVELES) {
    vi.spyOn(console, nivel).mockImplementation((...args: unknown[]) => {
      registro.push(`${nivel}: ${args.map((a) => (typeof a === 'string' ? a : inspect(a, { depth: 6 }))).join(' ')}`);
    });
  }
});
afterEach(async () => {
  await ctx.closeExtras();
  // Todo el archivo usa una base: los topes de códigos del día empiezan de cero en cada caso.
  await ctx.db.delete(studentRateLimit);
});
afterAll(async () => {
  vi.restoreAllMocks();
  await Promise.allSettled(abiertas.map((d) => closeDb(d)));
  g.__lumaDb = undefined;
  g.__lumaAlumnaAuth = undefined;
  g.__lumaAlumnaLimites = undefined;
  await ctx?.stop();
});

let n = 0;
const ipNueva = () => `10.${40 + Math.floor(++n / 60_000)}.${Math.floor(n / 250) % 250}.${(n % 250) + 1}`;
let serie = 0;
const correoDe = (nombre: string) => `${nombre}-${++serie}@casos.mx`;

type Opts = { a?: AlumnaAuth; cookie?: string; ip?: string; headers?: Record<string, string>; raw?: string; method?: 'GET' | 'POST' };
function send(ruta: string, body: unknown, o: Opts = {}) {
  const method = o.method ?? 'POST';
  return (o.a ?? app).handler(
    new Request(`${BASE}${ALUMNA_AUTH_PATH}${ruta}`, {
      method,
      headers: { 'Content-Type': 'application/json', Origin: BASE, 'x-real-ip': o.ip ?? ipNueva(), ...(o.cookie ? { cookie: o.cookie } : {}), ...(o.headers ?? {}) },
      ...(method === 'GET' ? {} : { body: o.raw ?? JSON.stringify(body) }),
    }),
  );
}
const cookieOf = (res: Response) => res.headers.get('set-cookie')!.split(';')[0];
const codigoDe = async (res: Response) => ((await res.json()) as { code?: string }).code;
/** El último código que se le mandó a ese correo. */
const ultimoCodigo = (email: string) => h.correos.findLast((c) => c.to === email)!.text.match(/\b\d{6}\b/)![0];
const asuntosA = (email: string) => h.correos.filter((c) => c.to === email).map((c) => c.subject);

type Sesion = { cookie: string; sessionId: string; alumnaId: string; email: string };
const sesionDe = async (res: Response, email: string): Promise<Sesion> => {
  const cookie = cookieOf(res);
  const s = (await app.api.getSession({ headers: new Headers({ cookie }) }))!;
  return { cookie, sessionId: s.session.id, alumnaId: s.user.id, email };
};
/** Entra con código (la cuenta nace si no existe): la sesión trae el pase de 15 minutos. */
async function entrar(email: string): Promise<Sesion> {
  expect((await send('/email-otp/send-verification-otp', { email, type: 'sign-in' })).status).toBe(200);
  const res = await send('/sign-in/email-otp', { email, otp: ultimoCodigo(email) });
  expect(res.status).toBe(200);
  return sesionDe(res, email);
}
function entrarCon(email: string, password: string, o: Opts = {}) {
  secretos.add(password);
  return send('/sign-in/email', { email, password }, o);
}
/** Entra con la contraseña: una sesión sin pase. */
async function sesionCon(email: string, password: string): Promise<Sesion> {
  const res = await entrarCon(email, password);
  expect(res.status).toBe(200);
  return sesionDe(res, email);
}

const depsDe = (over: Partial<ContrasenaDeps> = {}): ContrasenaDeps => ({ auth: app, db: ctx.db, limites: createContrasenaLimites(), codigos: createCodeLimiter(), revisar: revisarDePrueba(), ...over });
/** El guardado, sin la acción (cuando el caso inyecta algo: el revisor de filtradas, por ejemplo). */
function guardar(q: Sesion, password: string, over: Partial<ContrasenaDeps> = {}) {
  secretos.add(password);
  return guardarContrasena(depsDe(over), { alumnaId: q.alumnaId, sessionId: q.sessionId, enAlta: false, raw: { password } });
}
/** Corre una acción de servidor como la alumna de esa cookie, con su IP. */
const accion = <T>(cookie: string, fn: () => Promise<T>) => h.cabeceras.run(new Headers({ cookie, 'next-action': 'casos-fable', 'x-real-ip': ipNueva() }), fn);
function guardarAccion(cookie: string, password: unknown, extra: Record<string, unknown> = {}) {
  if (typeof password === 'string') secretos.add(password);
  return accion(cookie, () => guardarContrasenaAction({ password, ...extra }));
}

const altaCompleta = (id: string) =>
  ctx.db
    .update(student)
    .set({ name: 'Sofía', lastName: 'Martínez', phone: '9981115530', birthDate: '1995-03-14', termsAcceptedAt: new Date(), termsVersion: DEFAULT_LEGAL_TEXTS.version, healthAskedAt: new Date() })
    .where(eq(student.id, id));
/** Una alumna con su alta terminada y, si se pide, con contraseña (creada con el pase de su primera entrada). */
async function alumnaLista(nombre: string, clave?: string): Promise<Sesion> {
  const s = await entrar(correoDe(nombre));
  await altaCompleta(s.alumnaId);
  if (clave) expect(await guardar(s, clave)).toEqual({ creada: true });
  return s;
}
const sinPase = (sessionId: string) => ctx.db.delete(studentVerification).where(eq(studentVerification.identifier, paseId(sessionId)));
const sesiones = async (id: string) => (await ctx.db.select({ id: studentSession.id }).from(studentSession).where(eq(studentSession.userId, id))).map((s) => s.id).sort();
const hashDe = async (id: string) => (await ctx.db.select().from(studentAccount).where(eq(studentAccount.userId, id))).filter((c) => c.providerId === 'credential').map((c) => c.password);
const viva = async (s: Sesion) => (await app.api.getSession({ headers: new Headers({ cookie: s.cookie }) })) !== null;
/** Como si hubiera pasado el minuto del límite de Better Auth (20 por minuto y por IP en /sign-in/email, en la base). */
const pasaElMinuto = () => ctx.db.delete(studentRateLimit);

/** Corre `fn` con lo que se escriba en el registro aparte (los casos que tiran la base a propósito no ensucian el del caso 13). */
async function conRegistroAparte(fn: () => Promise<void>): Promise<string> {
  const general = registro;
  registro = [];
  try {
    await fn();
    return registro.join('\n');
  } finally {
    registro = general;
  }
}
/**
 * Corre `fn` mientras otra conexión tiene la tabla `student` tomada (una migración, un respaldo, un reinicio a medias).
 * La conexión `lenta` espera el candado 300 ms y se rinde: lo que lea `student` falla con un error de la base.
 */
async function conLaBaseTrabada(fn: (lenta: Db) => Promise<void>) {
  const lenta = createDb(`${ctx.url}?options=-c%20lock_timeout%3D300`);
  abiertas.push(lenta);
  let soltar!: () => void;
  const puerta = new Promise<void>((r) => (soltar = r));
  let tomada!: () => void;
  const tomando = new Promise<void>((r) => (tomada = r));
  const quien = ctx.newDb().transaction(async (tx) => {
    await tx.execute(sql`lock table student in access exclusive mode`);
    tomada();
    await puerta;
  });
  await tomando;
  try {
    await fn(lenta);
  } finally {
    soltar();
    await quien;
  }
}

describe('casos de Fable de la contraseña de la alumna, con Postgres real', () => {
  // ───────────────────────── 1 · Entrar con la contraseña mientras otra pestaña la cambia
  it('1. tras el cambio, la vieja ya no entra, la sesión que la cambió sigue y las demás (también una abierta con la vieja) se cierran', async () => {
    const z = await alumnaLista('uno', 'Vieja2026xx');
    const conLaVieja = await sesionCon(z.email, 'Vieja2026xx');
    const hoy = await entrar(z.email);
    expect(await guardarAccion(hoy.cookie, 'Nueva2027xx')).toEqual({ ok: true, data: { creada: false } });
    expect((await entrarCon(z.email, 'Vieja2026xx')).status).toBe(401);
    expect((await entrarCon(z.email, 'Nueva2027xx')).status).toBe(200);
    expect(await viva(hoy)).toBe(true);
    expect(await viva(conLaVieja)).toBe(false);
    expect(await viva(z)).toBe(false);
  });

  /*
   * ROMPÍA (caso 1, a la vez; arreglado: el cambio toma primero la fila de la alumna, y al crear una sesión de
   * /sign-in/email, databaseHooks.session.create.after vuelve a comprobar lo que escribió con el hash de ese momento). Alguien entra con la contraseña vieja justo mientras ella la cambia: Better Auth lee el hash
   * viejo y lo comprueba (unos 100 ms de scrypt), en ese rato el cambio se guarda y borra «las demás» sesiones, y después
   * Better Auth crea la sesión de quien escribió la vieja. Esa sesión nace después del borrado y se queda 90 días: la spec
   * §9 dice que al cambiarla se cierran todas las demás y queda la de hoy. Quien ya sabe la vieja y repite entradas desde
   * varias IP mientras ella la cambia se queda adentro. Dónde: src/lib/alumna/contrasena.ts:105-107 (cambia el hash y borra
   * las sesiones que existen en ese instante) y src/lib/alumna-auth.ts:248-257 (el `after` de /sign-in/email no revisa si
   * la contraseña cambió entre comprobarla y abrir la sesión). Debería: no quedar ninguna sesión abierta con la vieja.
   */
  it('1b. una entrada con la vieja que se cruza con el cambio no deja una sesión viva', async () => {
    const z = await alumnaLista('uno-b', 'Vieja2026xx');
    const hoy = await entrar(z.email);
    let conLaVieja: Response | undefined;
    // El cambio llega primero a la fila de la alumna y espera; la entrada con la vieja ya comprobó el hash viejo y espera
    // al crear su sesión. Al soltar, pasa el cambio (borra las demás) y luego nace la sesión de la vieja.
    await overlap(
      holdStudent(z.alumnaId),
      [
        () => guardarAccion(hoy.cookie, 'Nueva2027xx'),
        async () => {
          conLaVieja = await entrarCon(z.email, 'Vieja2026xx');
          return undefined;
        },
      ],
      { inOrder: true },
    );
    expect((await entrarCon(z.email, 'Nueva2027xx')).status).toBe(200);
    // O no entró, o su sesión ya no vive: lo que no puede quedar es una sesión abierta con la contraseña vieja.
    const quedo = conLaVieja?.status === 200 && (await app.api.getSession({ headers: new Headers({ cookie: cookieOf(conLaVieja) }) })) !== null;
    expect(quedo).toBe(false);
  });

  // ───────────────────────── 2 · Dos «Guardar» seguidos
  it('2. dos «Guardar» a la vez con la misma sesión: un solo cambio, un solo «Cambiaste…», la sesión sigue y el segundo dice que el pase ya se usó', async () => {
    const z = await alumnaLista('dos', 'Vieja2026xx');
    const hoy = await entrar(z.email);
    const antes = asuntosA(z.email).length;
    const r = await overlap(holdStudent(z.alumnaId), [() => guardarAccion(hoy.cookie, 'Nueva2027xx'), () => guardarAccion(hoy.cookie, 'Nueva2027xx')]);
    const dichos = r.map((x) => (x.status === 'fulfilled' ? x.value : null));
    expect(dichos.filter((d) => d?.ok)).toEqual([{ ok: true, data: { creada: false } }]);
    // El que pierde no es un error de la contraseña: trae el campo del pase y la pantalla decide (Decidido 7). Que ella
    // no vea nada raro con un doble clic se revisa en el navegador (tests/e2e/casos-contrasena.alumna.ts).
    expect(dichos.filter((d) => d && !d.ok)).toEqual([{ ok: false, message: NO_SE_GUARDO, field: PASE }]);
    expect(asuntosA(z.email).slice(antes)).toEqual(['Cambiaste tu contraseña de LÜMA']);
    expect(await hashDe(z.alumnaId)).toHaveLength(1);
    expect(await viva(hoy)).toBe(true);
    expect((await entrarCon(z.email, 'Nueva2027xx')).status).toBe(200);
    // Lo que pregunta «Crea tu cuenta» tras un reintento que dice PASE: sí, ya tiene.
    expect(await accion(hoy.cookie, () => yaTieneContrasenaAction())).toBe(true);
  });

  // ───────────────────────── 3 · El pase de la sesión A con la cookie de la sesión B
  it('3. el pase es de una sola sesión: otra sesión de la misma alumna (entró con contraseña) no guarda, ni mandando el id de la que sí lo tiene', async () => {
    const z = await alumnaLista('tres', 'Vieja2026xx');
    const a = await entrar(z.email);
    const b = await sesionCon(z.email, 'Vieja2026xx');
    const hash = await hashDe(z.alumnaId);
    expect(await guardarAccion(b.cookie, 'Nueva2027xx')).toEqual({ ok: false, message: NO_SE_GUARDO, field: PASE });
    expect(await guardarAccion(b.cookie, 'Nueva2027xx', { sessionId: a.sessionId, alumnaId: z.alumnaId, enAlta: true })).toEqual({ ok: false, message: NO_SE_GUARDO, field: PASE });
    expect(await hashDe(z.alumnaId)).toEqual(hash);
    // El pase de A no se gastó con los intentos de B, y B sigue adentro.
    expect(await hayPase(ctx.db, a.sessionId, z.alumnaId)).toBe(true);
    expect(await viva(b)).toBe(true);
    expect(await guardarAccion(a.cookie, 'Nueva2027xx')).toEqual({ ok: true, data: { creada: false } });
    expect(await viva(b)).toBe(false);
  });

  // ───────────────────────── 4 · El código de Tu cuenta de una, con la sesión de otra
  it('4. el código de Tu cuenta de una alumna no le sirve a otra con su propia sesión, ni mandando el correo; sus intentos no gastan el código ajeno', async () => {
    const ana = await alumnaLista('cuatro-ana');
    const eva = await alumnaLista('cuatro-eva');
    await sinPase(ana.sessionId);
    await sinPase(eva.sessionId);
    expect((await accion(ana.cookie, () => pedirCodigoContrasenaAction())).ok).toBe(true);
    const codigo = ultimoCodigo(ana.email);
    expect(h.correos.findLast((c) => c.to === ana.email)!.subject).toContain('es tu código para tu contraseña de LÜMA');
    const noCoincide = { ok: false, message: authMessage({ code: 'INVALID_OTP' }), field: 'otp' };
    // Eva conoce el correo y el código de Ana: la acción usa el correo de SU sesión, mande lo que mande.
    for (const raw of [{ otp: codigo }, { otp: codigo, email: ana.email }, { otp: codigo, alumna: { id: ana.alumnaId, email: ana.email } }, { otp: codigo, sessionId: ana.sessionId }]) {
      expect(await accion(eva.cookie, () => confirmarCodigoContrasenaAction(raw))).toEqual(noCoincide);
    }
    expect(await hayPase(ctx.db, eva.sessionId, eva.alumnaId)).toBe(false);
    expect(await hayPase(ctx.db, ana.sessionId, ana.alumnaId)).toBe(false);
    expect(await guardarAccion(eva.cookie, 'DeEva2027xx')).toEqual({ ok: false, message: NO_SE_GUARDO, field: PASE });
    // Cuatro intentos de Eva (más que los 3 del código) y el de Ana sigue sirviendo, solo a Ana y solo en su sesión.
    expect(await accion(ana.cookie, () => confirmarCodigoContrasenaAction({ otp: codigo }))).toEqual({ ok: true, data: undefined });
    expect(await hayPase(ctx.db, ana.sessionId, ana.alumnaId)).toBe(true);
    expect(await hayPase(ctx.db, eva.sessionId, eva.alumnaId)).toBe(false);
    // Y por HTTP nadie pide ese código para un correo ajeno, ni otro tipo de código.
    const antes = h.correos.length;
    for (const type of ['forget-password', 'email-verification', 'change-email']) {
      expect((await send('/email-otp/send-verification-otp', { email: eva.email, type })).status, type).toBe(400);
    }
    expect(h.correos).toHaveLength(antes);
  });

  // ───────────────────────── 5 · Cambiar desde un aparato cuya sesión ya se borró
  it('5. cambiarla desde un aparato cuya sesión ya cerró otro cambio: «No pudimos guardarla…» y nada escrito, aunque su pase siga en la base', async () => {
    const z = await alumnaLista('cinco', 'Vieja2026xx');
    const a = await entrar(z.email);
    const b = await entrar(z.email);
    expect(await guardarAccion(a.cookie, 'DeA2027xxx')).toEqual({ ok: true, data: { creada: false } });
    const hash = await hashDe(z.alumnaId);
    const correos = h.correos.length;
    // El pase de B se fue con su sesión (caso 5b). Aunque siguiera en la base, B ya no es nadie: se le vuelve a poner.
    expect(await hayPase(ctx.db, b.sessionId, z.alumnaId)).toBe(false);
    await crearPase(ctx.db, b.sessionId, z.alumnaId);
    expect(await guardarAccion(b.cookie, 'DeB2027xxx')).toEqual({ ok: false, message: NO_SE_GUARDO });
    expect(await hashDe(z.alumnaId)).toEqual(hash);
    expect(h.correos).toHaveLength(correos);
    expect(await sesiones(z.alumnaId)).toEqual([a.sessionId]);
    expect((await entrarCon(z.email, 'DeA2027xxx')).status).toBe(200);
  });

  /*
   * ROMPÍA (caso 5, a la vez; arreglado: dentro de la transacción, ya con la fila de la alumna tomada, se revisa que la
   * sesión siga viva antes de gastar el pase, y al cambiarla se borran los pases de la alumna con sus sesiones). Dos aparatos con pase guardan una contraseña nueva al mismo tiempo (la cuenta ya tenía): las
   * dos acciones leen su sesión viva, el primero cambia y borra la sesión del segundo, y el segundo —cuya sesión ya no
   * existe— igual gasta su pase, cambia el hash otra vez y borra la sesión del primero. Los dos leen «Listo: contraseña
   * cambiada.», la cuenta se queda sin ninguna sesión y la contraseña que vale es la del segundo. El plan dice: desde un
   * aparato cuya sesión ya se borró, «No pudimos guardarla» sin escribir nada; la spec §9, que queda la de hoy. Dónde:
   * src/lib/alumna/contrasena.ts:90-107: dentro de la transacción (ya con la fila de la alumna tomada) no se revisa que la
   * sesión `input.sessionId` siga existiendo; el pase sobrevive a su sesión (contrasena-base.ts:36).
   */
  it('5b. dos cambios a la vez desde dos aparatos: gana uno, el otro no escribe y queda una sesión', async () => {
    const z = await alumnaLista('cinco-b', 'Vieja2026xx');
    const a = await entrar(z.email);
    const b = await entrar(z.email);
    const r = await overlap(holdStudent(z.alumnaId), [() => guardarAccion(a.cookie, 'DeA2027xxx'), () => guardarAccion(b.cookie, 'DeB2027xxx')], { inOrder: true });
    const dichos = r.map((x) => (x.status === 'fulfilled' ? x.value : null));
    expect(dichos.filter((d) => d?.ok)).toHaveLength(1);
    expect(await sesiones(z.alumnaId)).toHaveLength(1);
  });

  // ───────────────────────── 6 · La cuenta pasa a pausa entre el código y el guardar
  it('6. la cuenta pasa a pausa entre el código y el guardar (antes, o justo mientras guarda): no se escribe', async () => {
    const antes = await alumnaLista('seis');
    await ctx.db.update(student).set({ active: false }).where(eq(student.id, antes.alumnaId));
    expect(await guardarAccion(antes.cookie, 'Pausa2027xx')).toEqual({ ok: false, message: NO_SE_GUARDO });
    expect(await hashDe(antes.alumnaId)).toEqual([]);

    // La acción ya leyó la cuenta activa; la pausa se confirma mientras el guardado espera la fila.
    const mientras = await alumnaLista('seis-b');
    const r = await overlap((tx) => tx.update(student).set({ active: false }).where(eq(student.id, mientras.alumnaId)), [() => guardarAccion(mientras.cookie, 'Pausa2027xx')]);
    expect(r.map((x) => (x.status === 'fulfilled' ? x.value : null))).toEqual([{ ok: false, message: NO_SE_GUARDO }]);
    expect(await hashDe(mientras.alumnaId)).toEqual([]);
    expect((await entrarCon(mientras.email, 'Pausa2027xx')).status).toBe(401);
    // El código de Tu cuenta tampoco se le manda ni se le confirma a una cuenta en pausa.
    const correos = h.correos.length;
    expect((await accion(mientras.cookie, () => pedirCodigoContrasenaAction())).ok).toBe(false);
    expect(h.correos).toHaveLength(correos);
  });

  // ───────────────────────── 7 · Fallos repartidos
  it('7. fallos repartidos: 4 por correo a 5 correos desde una IP (20) no frenan ningún correo y sí a esa IP; 5 IPs con un fallo cada una sí frenan ese correo, y solo ese', async () => {
    const a7 = createAlumnaAuth(ctx.db, { fallos: createFailLimiter() });
    const real = await alumnaLista('siete', 'Reformer2026');
    const correos = [real.email, correoDe('siete-b'), correoDe('siete-c'), correoDe('siete-d'), correoDe('siete-e')];
    const ipDelEstudio = '10.200.0.7';
    for (let vuelta = 0; vuelta < 4; vuelta++) {
      for (const email of correos) {
        await pasaElMinuto();
        const res = await entrarCon(email, `mala-${vuelta}-xx`, { a: a7, ip: ipDelEstudio });
        expect(res.status, `${email} ${vuelta}`).toBe(401);
      }
    }
    await pasaElMinuto();
    // La IP llegó a 20: ni un correo nuevo ni la contraseña correcta pasan desde ahí.
    for (const [email, clave] of [[correoDe('siete-f'), 'mala-9-xxx'], [real.email, 'Reformer2026']]) {
      const res = await entrarCon(email, clave, { a: a7, ip: ipDelEstudio });
      expect(res.status).toBe(429);
      expect(await codigoDe(res)).toBe(ALUMNA_AUTH_ERRORS.tooManyTries);
    }
    // La IP frenada ya no gasta el cupo de los correos de otras (primero la IP): diez más contra el de ella no la frenan.
    for (let i = 0; i < 10; i++) {
      await pasaElMinuto();
      expect((await entrarCon(real.email, `mala-ip-${i}`, { a: a7, ip: ipDelEstudio })).status).toBe(429);
    }
    // Ningún correo quedó frenado con 4: desde su casa, con la correcta, entra (y eso borra sus fallos).
    expect((await entrarCon(real.email, 'Reformer2026', { a: a7 })).status).toBe(200);
    expect((await entrarCon(correos[1], 'mala-otra-ip', { a: a7 })).status).toBe(401);

    // Un fallo desde cada una de 5 IPs frena ESE correo (el tope por correo no mira la IP), exista o no, y a ningún otro.
    const victima = await alumnaLista('siete-v', 'Reformer2026');
    const nadie = correoDe('siete-nadie');
    for (const email of [victima.email, nadie]) {
      for (let i = 0; i < 5; i++) expect((await entrarCon(email, `mala-${i}-yy`, { a: a7 })).status).toBe(401);
      const sexto = await entrarCon(email, 'Reformer2026', { a: a7 });
      expect(sexto.status, email).toBe(429);
      expect(await codigoDe(sexto)).toBe(ALUMNA_AUTH_ERRORS.tooManyTries);
    }
    const ipSexta = '10.200.0.8';
    expect((await entrarCon(victima.email, 'Reformer2026', { a: a7, ip: ipSexta })).status).toBe(429);
    const otra = await alumnaLista('siete-o', 'Reformer2026');
    expect((await entrarCon(otra.email, 'Reformer2026', { a: a7, ip: ipSexta })).status).toBe(200);
    // Al tope, el código sigue abierto.
    expect((await entrar(victima.email)).alumnaId).toBe(victima.alumnaId);
  });

  // ───────────────────────── 8 · Mayúsculas y espacios: el mismo contador
  it('8. el correo con mayúsculas y espacios cuenta en el mismo contador: en Entrar, en el paso 1 y al pedir códigos', async () => {
    const a8 = createAlumnaAuth(ctx.db, { fallos: createFailLimiter(), codeLimiter: createCodeLimiter() });
    const z = await alumnaLista('ocho', 'Reformer2026');
    const MAYUS = z.email.toUpperCase();
    const mixto = z.email.replace('ocho', 'OcHo');
    // Con mayúsculas entra (Better Auth busca en minúsculas); con espacios no llega a comprobar nada (400), así que no sirve para adivinar.
    expect((await entrarCon(MAYUS, 'Reformer2026', { a: a8 })).status).toBe(200);
    for (const conEspacios of [` ${z.email}`, `${z.email} `, ` ${MAYUS} `]) {
      const res = await entrarCon(conEspacios, 'Reformer2026', { a: a8 });
      expect(res.status).toBe(400);
      expect(await codigoDe(res)).toBe('INVALID_EMAIL');
    }
    for (const email of [MAYUS, z.email, mixto, MAYUS, z.email]) expect((await entrarCon(email, 'mala-mala-1', { a: a8 })).status).toBe(401);
    for (const email of [z.email, MAYUS, mixto]) {
      const res = await entrarCon(email, 'Reformer2026', { a: a8 });
      expect(res.status, email).toBe(429);
      expect(await codigoDe(res)).toBe(ALUMNA_AUTH_ERRORS.tooManyTries);
    }

    // Paso 1 de Crea tu cuenta: la encuentra como venga escrita, y las cinco variantes gastan el mismo cupo.
    const limites = createContrasenaLimites();
    const paso1 = (email: string) => revisarCorreoNuevo(depsDe({ limites }), { raw: { email }, headers: new Headers({ 'x-real-ip': ipNueva() }) });
    for (const email of [MAYUS, ` ${z.email} `, mixto, `  ${MAYUS}`, z.email]) expect(await paso1(email), email).toBe('tiene-cuenta');
    expect(await paso1(z.email)).toBe('demasiadas');
    expect(await paso1(` ${MAYUS} `)).toBe('demasiadas');

    // El tope de códigos por correo (5 cada 15 minutos): las mayúsculas no abren otro cupo.
    const nuevo = correoDe('ocho-codigos');
    for (const email of [nuevo.toUpperCase(), nuevo, nuevo.replace('ocho', 'OCHO'), nuevo, nuevo.toUpperCase()]) {
      expect((await send('/email-otp/send-verification-otp', { email, type: 'sign-in' }, { a: a8 })).status, email).toBe(200);
    }
    for (const email of [nuevo, nuevo.toUpperCase()]) {
      const res = await send('/email-otp/send-verification-otp', { email, type: 'sign-in' }, { a: a8 });
      expect(res.status).toBe(429);
      expect(await codigoDe(res)).toBe(ALUMNA_AUTH_ERRORS.tooManyCodes);
    }
    // Y el código que llegó con mayúsculas abre la misma cuenta, una sola.
    expect(await ctx.db.select({ id: student.id }).from(student).where(sql`lower(${student.email}) = ${z.email}`)).toHaveLength(1);
  });

  // ───────────────────────── 9 · Más de 128 caracteres directo a la acción
  it('9. de 129 a 1,024 caracteres directo a la acción: «No pudimos guardarla…», sin campo, nada escrito y el pase sigue; con 128 justos guarda y entra', async () => {
    const z = await alumnaLista('nueve');
    for (const largo of [129, 200, 1024]) {
      expect(await guardarAccion(z.cookie, 'a'.repeat(largo)), String(largo)).toEqual({ ok: false, message: NO_SE_GUARDO });
    }
    expect(await hashDe(z.alumnaId)).toEqual([]);
    expect(await hayPase(ctx.db, z.sessionId, z.alumnaId)).toBe(true);
    // El tope es el mismo de los dos lados: lo más largo que se deja guardar es lo más largo que Better Auth deja entrar.
    const justa = `${'ñ'.repeat(120)}Zx9!Zx9!`;
    expect(justa).toHaveLength(128);
    expect(await guardarAccion(z.cookie, justa)).toEqual({ ok: true, data: { creada: true } });
    expect((await entrarCon(z.email, justa)).status).toBe(200);
    const pasada = await entrarCon(z.email, `${justa}x`);
    expect(pasada.status).toBe(400);
    expect(await codigoDe(pasada)).toBe('PASSWORD_TOO_LONG');
  });

  /*
   * ROMPÍA (caso 9, más allá de 1,024 o con otra cosa que un texto; arreglado: leerContrasena en contrasena.ts). Decidido 11: el servidor rechaza lo que pase de 128 con
   * «No pudimos guardarla. Intenta de nuevo.». Hasta 1,024 lo hace; con más (o con un número, una lista o nada) contesta
   * el texto de zod, en inglés y con el campo `password`: «Too big: expected string to have <=1024 characters», «Invalid
   * input: expected string, received number»… y la hoja lo pondría bajo el primer campo. Solo llega quien llama la acción
   * a mano (el campo trae `maxLength`), y no se escribe nada. Dónde: src/lib/alumna/contrasena.ts:39 (`z.string().max(1024)`
   * sin texto) con `parseInput` en :65 y :82, que devuelve el mensaje de zod tal cual (src/lib/validation.ts:10).
   */
  it('9b. más de 1,024 caracteres, o algo que no es un texto, también dicen «No pudimos guardarla…»', async () => {
    const z = await alumnaLista('nueve-b');
    try {
      for (const raw of ['a'.repeat(1025), 'a'.repeat(100_000), 12345678, ['Reformer2026'], null, undefined]) {
        const dicho = await guardarAccion(z.cookie, raw);
        expect(dicho.ok ? '' : dicho.message, typeof raw === 'string' ? `${raw.length} caracteres` : String(raw)).toBe(NO_SE_GUARDO);
      }
    } finally {
      // Pase lo que pase con el texto, nada se escribe.
      expect(await hashDe(z.alumnaId)).toEqual([]);
    }
  });

  // ───────────────────────── 10 · El servicio de filtradas tarda 10 s
  it('10. el servicio de filtradas no contesta, o contesta a medias y se queda callado: a los 3 s guarda de todos modos y lo anota sin la contraseña', async () => {
    // Un servidor de verdad y el `fetch` de verdad (solo cambia la dirección): el tiempo máximo lo pone la app.
    const servidor = createServer((req, res) => {
      if (req.url?.startsWith('/callado')) return; // nunca contesta
      res.writeHead(200, { 'Content-Type': 'text/plain' });
      res.write('0018A45C4D1DEF81644B54AB7F969B88D65:3\r\n'); // empieza y no termina
    });
    await new Promise<void>((r) => servidor.listen(0, '127.0.0.1', r));
    const puerto = (servidor.address() as AddressInfo).port;
    const revisor = (modo: string): RevisarFiltrada => createRevisarFiltrada({ fetch: (u, init) => fetch(`http://127.0.0.1:${puerto}/${modo}/${String(u).slice(-5)}`, init) });
    try {
      const callado = await alumnaLista('diez');
      const aMedias = await alumnaLista('diez-b');
      const antes = registro.length;
      const medir = async (q: Sesion, modo: string) => {
        const t0 = performance.now();
        const dicho = await guardar(q, 'Tardada2027x', { revisar: revisor(modo) });
        return { dicho, ms: performance.now() - t0 };
      };
      const [uno, dos] = await Promise.all([medir(callado, 'callado'), medir(aMedias, 'a-medias')]);
      for (const { dicho, ms } of [uno, dos]) {
        expect(dicho).toEqual({ creada: true });
        expect(ms).toBeGreaterThanOrEqual(FILTRADAS_TIEMPO_MS - 100);
        // Lo que dice FILTRADAS_TIEMPO_MS más el guardado (el hash y la transacción), con holgura para la máquina.
        expect(ms).toBeLessThan(FILTRADAS_TIEMPO_MS + 2500);
      }
      expect((await entrarCon(callado.email, 'Tardada2027x')).status).toBe(200);
      expect((await entrarCon(aMedias.email, 'Tardada2027x')).status).toBe(200);
      const anotado = registro.slice(antes).join('\n');
      expect(anotado.match(/\[contraseña\] no se pudo revisar si es conocida/g)).toHaveLength(2);
      expect(anotado).toMatch(/no respondió la revisión de conocidas: (TimeoutError|AbortError|DOMException)/);
      expect(anotado).not.toContain('Tardada2027x');
    } finally {
      servidor.closeAllConnections();
      servidor.close();
    }
  }, 30_000);

  // ───────────────────────── 11 · Rutas de Better Auth que no deben abrir nada
  it('11. con su cookie y con un código bueno de Tu cuenta, las rutas de Better Auth que ponen o cambian una contraseña no abren nada, se escriban como se escriban', async () => {
    const z = await alumnaLista('once', 'Reformer2026');
    await sinPase(z.sessionId);
    expect((await accion(z.cookie, () => pedirCodigoContrasenaAction())).ok).toBe(true);
    const codigo = ultimoCodigo(z.email);
    const alumnas = (await ctx.db.select({ id: student.id }).from(student)).length;
    const hash = await hashDe(z.alumnaId);
    const cuerpo = { email: z.email, name: 'Otra', password: 'Intrusa2027x', newPassword: 'Intrusa2027x', currentPassword: 'Reformer2026', revokeOtherSessions: true, otp: codigo, token: codigo };
    secretos.add('Intrusa2027x');
    const rutas = ['/sign-up/email', '/set-password', '/change-password', '/email-otp/reset-password', '/reset-password', '/request-password-reset', '/verify-password', '/email-otp/check-verification-otp', '/email-otp/request-password-reset', '/forget-password/email-otp'];
    const variantes = (r: string) => [r, `${r}/`, `/${r}`, r.toUpperCase(), `${r}?x=1`, `${r};x`, r.replace('/', '/./'), `/sign-in/..${r}`, r.replace(/[aeiou]/, (v) => `%${v.charCodeAt(0).toString(16)}`)];
    for (const ruta of rutas) {
      for (const v of variantes(ruta)) {
        for (const method of ['POST', 'GET'] as const) {
          const res = await send(v, cuerpo, { a: prod, cookie: z.cookie, method });
          expect(res.status, `${method} ${v}`).toBeGreaterThanOrEqual(400);
          expect(res.headers.get('set-cookie'), `${method} ${v}`).toBeNull();
        }
      }
    }
    // /sign-up/email con un correo nuevo tampoco crea a nadie.
    expect((await send('/sign-up/email', { ...cuerpo, email: correoDe('once-nueva') }, { a: prod })).status).toBe(404);
    // La única de «restablecer» que no está en la lista de cerradas es un GET que solo redirige: sin un token que nadie
    // puede crear no cambia nada, y no manda a otro sitio.
    for (const destino of ['https://evil.example/x', '//evil.example', '/\\evil.example']) {
      const res = await send(`/reset-password/${codigo}?callbackURL=${encodeURIComponent(destino)}`, undefined, { a: prod, method: 'GET' });
      expect(res.status, destino).toBe(403);
      expect(res.headers.get('location')).toBeNull();
    }
    const aSuSitio = await send(`/reset-password/${codigo}?callbackURL=${encodeURIComponent('/cuenta')}`, undefined, { a: prod, method: 'GET' });
    expect(aSuSitio.headers.get('location')).toBe(`${BASE}/cuenta?error=INVALID_TOKEN`);

    expect((await ctx.db.select({ id: student.id }).from(student)).length).toBe(alumnas);
    expect(await hashDe(z.alumnaId)).toEqual(hash);
    expect(await viva(z)).toBe(true);
    expect((await entrarCon(z.email, 'Intrusa2027x')).status).toBe(401);
    // Ni gastaron el código: sigue sirviendo donde debe, en la acción con su sesión.
    expect(await accion(z.cookie, () => confirmarCodigoContrasenaAction({ otp: codigo }))).toEqual({ ok: true, data: undefined });
  });

  // ───────────────────────── 12 · /sign-in/email con callbackURL o rememberMe raros
  it('12. /sign-in/email con un callbackURL hacia fuera: 403 y sin sesión; con uno de la app, entra y no sale del sitio', async () => {
    const z = await alumnaLista('doce', 'Reformer2026');
    const antes = await sesiones(z.alumnaId);
    for (const callbackURL of ['https://evil.example/x', '//evil.example', '/\\evil.example', '/%2F%2Fevil.example', '/\t/evil.example', 'javascript:alert(1)', `${BASE}@evil.example`, `${BASE}.evil.example/`]) {
      const res = await send('/sign-in/email', { email: z.email, password: 'Reformer2026', callbackURL }, { a: prod });
      expect(res.status, callbackURL).toBe(403);
      expect(res.headers.get('set-cookie'), callbackURL).toBeNull();
      expect(res.headers.get('location'), callbackURL).toBeNull();
    }
    for (const callbackURL of [123, { a: 1 }, ['/x']]) {
      expect((await send('/sign-in/email', { email: z.email, password: 'Reformer2026', callbackURL }, { a: prod })).status).toBe(400);
    }
    expect(await sesiones(z.alumnaId)).toEqual(antes);
    const res = await send('/sign-in/email', { email: z.email, password: 'Reformer2026', callbackURL: '/mis-clases' }, { a: prod });
    expect(res.status).toBe(200);
    expect(res.headers.get('location')).toBe('/mis-clases');
    expect(((await res.json()) as { url?: string }).url).toBe('/mis-clases');
  });

  /*
   * ROMPÍA (caso 12, `rememberMe`; arreglado: el `before` de /sign-in/email lo pone en true). La spec §9 y §5.1: entrar con contraseña abre una sesión de 90 días, como el código y
   * Google; la pantalla nunca manda `rememberMe`. Pero la ruta lo acepta: con `rememberMe: false` Better Auth abre una
   * sesión de 1 día, con cookie de sesión (sin Max-Age) y otra cookie `luma-alumna.dont_remember`. Solo se lo puede hacer
   * ella a sí misma (hay que mandar la petición a mano y saber la contraseña): no abre nada, pero la sesión no es la de
   * la spec. Dónde: src/lib/alumna-auth.ts:217-227 (el `before` de /sign-in/email deja pasar el cuerpo tal cual).
   */
  it('12b. /sign-in/email con rememberMe: false abre la misma sesión de 90 días', async () => {
    const z = await alumnaLista('doce-b', 'Reformer2026');
    const res = await send('/sign-in/email', { email: z.email, password: 'Reformer2026', rememberMe: false }, { a: prod });
    const cookies = res.headers.get('set-cookie') ?? '';
    // Entra como siempre (el `before` pone rememberMe en true): la sesión de 90 días, nunca la de un día.
    expect(res.status).toBe(200);
    // La fila se lee por el token de la respuesta, sin pasar por getSession (que, sin la cookie `dont_remember`, la renovaría).
    const { token } = (await res.json()) as { token: string };
    const [fila] = await ctx.db.select().from(studentSession).where(eq(studentSession.token, token));
    expect((fila.expiresAt.getTime() - Date.now()) / 86_400_000).toBeGreaterThan(89);
    expect(cookies).toContain('Max-Age=7776000');
    expect(cookies).not.toContain('dont_remember');
  });

  // ───────────────────────── 14 · La migración 0027 con alumnas, sesiones y códigos vivos
  it('14. la 0027 sobre una base en la 0026 con una alumna, su sesión abierta y un código pendiente: entra sola (espera a quien tenga la tabla), la sesión sigue y el código sirve', async () => {
    // Solo suma una columna vacía: sin valor de inicio, sin NOT NULL y sin tocar datos.
    expect(readFileSync(path.join(CARPETA_MIGRACIONES, '0027_contrasena-ofrecida.sql'), 'utf8').trim()).toBe('ALTER TABLE "student" ADD COLUMN "password_offered_at" timestamp with time zone;');

    // Lo vivo nace con Better Auth en la base de siempre y se copia, fila por fila, a una base detenida en la 0026.
    const z = await entrar(correoDe('catorce'));
    await altaCompleta(z.alumnaId);
    expect((await send('/email-otp/send-verification-otp', { email: z.email, type: 'sign-in' })).status).toBe(200);
    const pendiente = ultimoCodigo(z.email);
    const hasta0026 = carpetaAntesDe('contrasena-ofrecida');
    await ctx.db.execute(sql.raw('create database "viva0026"'));
    const url = ctx.url.replace(/\/luma$/, '/viva0026');
    const vieja = createDb(url);
    abiertas.push(vieja);
    try {
      await migrate(vieja, { migrationsFolder: hasta0026 });
      const copiar = async (tabla: string, donde: ReturnType<typeof sql>) => {
        const filas = (await ctx.db.execute<{ j: unknown }>(sql`select row_to_json(t) as j from ${sql.raw(tabla)} t where ${donde}`)).rows;
        // json_populate_record ignora lo que la tabla vieja no tiene (password_offered_at).
        for (const { j } of filas) await vieja.execute(sql`insert into ${sql.raw(tabla)} select * from json_populate_record(null::${sql.raw(tabla)}, ${JSON.stringify(j)}::json)`);
        return filas.length;
      };
      expect(await copiar('student', sql`t.id = ${z.alumnaId}`)).toBe(1);
      expect(await copiar('student_session', sql`t.student_id = ${z.alumnaId}`)).toBe(1);
      expect(await copiar('student_verification', sql`t.identifier = ${`sign-in-otp-${z.email}`}`)).toBe(1);
      const columna = async () => (await vieja.execute(sql`select 1 from information_schema.columns where table_name = 'student' and column_name = 'password_offered_at'`)).rows.length;
      expect(await columna()).toBe(0);

      // Mientras alguien tiene tomada la fila de la alumna (una reserva a medias), la migración espera; no falla.
      const otra = createDb(url);
      abiertas.push(otra);
      let soltar!: () => void;
      const puerta = new Promise<void>((r) => (soltar = r));
      let tomada!: () => void;
      const tomando = new Promise<void>((r) => (tomada = r));
      const reserva = otra.transaction(async (tx) => {
        await tx.execute(sql`select 1 from student where id = ${z.alumnaId} for update`);
        tomada();
        await puerta;
      });
      await tomando;
      const migrando = migrate(vieja, { migrationsFolder: CARPETA_MIGRACIONES });
      await lockWaiters(1);
      expect(await columna()).toBe(0);
      soltar();
      await reserva;
      await migrando;
      expect(await columna()).toBe(1);
      // Otra vez no hace nada.
      await migrate(vieja, { migrationsFolder: CARPETA_MIGRACIONES });

      // La app de hoy sobre esa base: la sesión de antes sigue, sin ofrecer; el código pendiente entra y deja su pase.
      const auth = createAlumnaAuth(vieja);
      const sesion = await auth.api.getSession({ headers: new Headers({ cookie: z.cookie }) });
      expect(sesion?.session.id).toBe(z.sessionId);
      expect(sesion?.user.id).toBe(z.alumnaId);
      expect(await vieja.select({ v: student.passwordOfferedAt, nombre: student.name, tel: student.phone }).from(student)).toEqual([{ v: null, nombre: 'Sofía', tel: '9981115530' }]);
      const res = await send('/sign-in/email-otp', { email: z.email, otp: pendiente }, { a: auth });
      expect(res.status).toBe(200);
      const nueva = (await auth.api.getSession({ headers: new Headers({ cookie: cookieOf(res) }) }))!;
      expect(nueva.user.id).toBe(z.alumnaId);
      expect(await contrasenaQueSigue(vieja, { alumnaId: z.alumnaId, sessionId: nueva.session.id, enAlta: false })).toBe('crear');
      secretos.add('Migrada2027x');
      expect(await guardarContrasena(depsDe({ auth, db: vieja }), { alumnaId: z.alumnaId, sessionId: nueva.session.id, enAlta: false, raw: { password: 'Migrada2027x' } })).toEqual({ creada: true });
      expect((await send('/sign-in/email', { email: z.email, password: 'Migrada2027x' }, { a: auth })).status).toBe(200);
      // Crear no cerró la sesión de antes de la migración.
      expect((await auth.api.getSession({ headers: new Headers({ cookie: z.cookie }) }))?.session.id).toBe(z.sessionId);
    } finally {
      rmSync(hasta0026, { recursive: true, force: true });
    }
  });

  // ───────────────────────── 15 · (se suma) La promesa de la spec §2 y el cambio de correo
  /*
   * ROMPÍA (se suma; arreglado con el caso 15 aprobado el 2026-12-16, ELECCIONES-ACCESO: si la sesión entró con contraseña,
   * cambiar el correo pide antes un código al correo de hoy; src/lib/alumna/email-change.ts, `exigirCodigoDeHoy`, y la
   * marca de la sesión en contrasena-base.ts). La spec §2 promete: «Entrar con contraseña o con Google no da
   * pase: así quien sepa la contraseña (o agarre un teléfono con la sesión abierta) no puede cambiarla sin el correo». Pero
   * Mis datos › Cambiar correo solo pide la sesión y un código al correo NUEVO (§11: «no hace falta tocar email-change.ts»).
   * Quien sabe la contraseña (la reusó en otro sitio que se filtró, por ejemplo) entra, cambia el correo de la cuenta al
   * suyo, pide el código de Tu cuenta (que ya le llega a él), pone otra contraseña y con eso cierra las sesiones de ella.
   * Ella recibe «Cambió tu correo de LÜMA» en el de antes, pero ya no puede entrar: su correo ya no es el de la cuenta (con
   * un código nacería una cuenta nueva y vacía) y su contraseña ya no vale. Antes de la contraseña, para entrar hacía
   * falta su correo; ahora basta su contraseña. Dónde: src/lib/alumna/email-change.ts:77-98 (ni pase, ni contraseña, ni
   * código al correo de hoy) junto con src/lib/alumna/contrasena.ts:134-156 (el código va al correo que la cuenta tenga en
   * ese momento). Debería: que en algún paso se pida algo que solo tiene la dueña del correo de antes.
   */
  it('15. quien solo sabe la contraseña (nunca tuvo su correo) no puede cambiarla ni quedarse con la cuenta', async () => {
    const ella = await alumnaLista('quince', 'DeElla2026x');
    const hash = await hashDe(ella.alumnaId);
    const intruso = await sesionCon(ella.email, 'DeElla2026x');
    // Sin pase, directo no puede (esto sí aguanta).
    expect(await guardarAccion(intruso.cookie, 'Intruso2027x')).toEqual({ ok: false, message: NO_SE_GUARDO, field: PASE });
    const suyo = correoDe('quince-intruso');
    await accion(intruso.cookie, () => requestEmailChangeAction({ newEmail: suyo }));
    const delCorreo = h.correos.findLast((c) => c.to === suyo)?.text.match(/\b\d{6}\b/)?.[0];
    if (delCorreo) await accion(intruso.cookie, () => confirmEmailChangeAction({ newEmail: suyo, otp: delCorreo }));
    await accion(intruso.cookie, () => pedirCodigoContrasenaAction());
    const deLaContrasena = h.correos.findLast((c) => c.to === suyo && c.subject.includes('para tu contraseña'))?.text.match(/\b\d{6}\b/)?.[0];
    if (deLaContrasena) await accion(intruso.cookie, () => confirmarCodigoContrasenaAction({ otp: deLaContrasena }));
    await guardarAccion(intruso.cookie, 'Intruso2027x');
    // Lo que promete la spec §2: la contraseña sigue siendo la de ella, y ella sigue adentro.
    expect(await hashDe(ella.alumnaId)).toEqual(hash);
    expect(await viva(ella)).toBe(true);
    // El caso 15: el cambio de correo no salió, y el código que lo destraba le llega a ella, no a él.
    expect(await accion(intruso.cookie, () => requestEmailChangeAction({ newEmail: suyo }))).toEqual({ ok: false, message: GENERIC_ERROR, field: 'newEmail', code: 'falta_codigo' });
    expect((await accion(intruso.cookie, () => pedirCodigoDeHoyAction())).ok).toBe(true);
    expect(h.correos.at(-1)?.to).toBe(ella.email);
    expect(h.correos.filter((c) => c.to === suyo)).toEqual([]);
  });

  it('15c. (caso 15) con la contraseña, el código al correo de hoy deja cambiar el correo y vale toda la sesión; la sesión con código no lo pide', async () => {
    const z = await alumnaLista('quince-c', 'Reformer2026');
    const q = await sesionCon(z.email, 'Reformer2026');
    const nuevo = correoDe('quince-c-nuevo');
    expect(await accion(q.cookie, () => requestEmailChangeAction({ newEmail: nuevo }))).toEqual({ ok: false, message: GENERIC_ERROR, field: 'newEmail', code: 'falta_codigo' });
    expect(await accion(q.cookie, () => confirmEmailChangeAction({ newEmail: nuevo, otp: '123456' }))).toEqual({ ok: false, message: GENERIC_ERROR, field: 'otp' });
    expect((await accion(q.cookie, () => pedirCodigoDeHoyAction())).ok).toBe(true);
    expect(asuntosA(z.email).at(-1)).toMatch(/^\d{6} es tu código para confirmar que eres tú$/);
    expect((await accion(q.cookie, () => confirmarCodigoDeHoyAction({ otp: ultimoCodigo(z.email) }))).ok).toBe(true);
    // Probado, pedirlo otra vez (otra pestaña) no manda nada.
    const antes = asuntosA(z.email).length;
    expect(await accion(q.cookie, () => pedirCodigoDeHoyAction())).toEqual({ ok: true, data: { pedido: false } });
    expect(asuntosA(z.email)).toHaveLength(antes);
    expect((await accion(q.cookie, () => requestEmailChangeAction({ newEmail: nuevo }))).ok).toBe(true);
    expect(await accion(q.cookie, () => confirmEmailChangeAction({ newEmail: nuevo, otp: ultimoCodigo(nuevo) }))).toEqual({ ok: true, data: { email: nuevo } });
    // La sesión de su primera entrada (con código) nunca lo pidió.
    const otro = correoDe('quince-c-otro');
    expect((await accion(z.cookie, () => requestEmailChangeAction({ newEmail: otro }))).ok).toBe(true);
  });

  it('15b. (se suma) tras cambiar ella su correo, la contraseña sigue: entra con el correo nuevo y la misma; con el de antes, «no coinciden»', async () => {
    const z = await alumnaLista('quince-b', 'Reformer2026');
    const nuevo = correoDe('quince-nuevo');
    expect((await accion(z.cookie, () => requestEmailChangeAction({ newEmail: nuevo }))).ok).toBe(true);
    expect((await accion(z.cookie, () => confirmEmailChangeAction({ newEmail: nuevo, otp: ultimoCodigo(nuevo) }))).ok).toBe(true);
    expect((await entrarCon(nuevo, 'Reformer2026')).status).toBe(200);
    const conElDeAntes = await entrarCon(z.email, 'Reformer2026');
    expect(conElDeAntes.status).toBe(401);
    expect(await codigoDe(conElDeAntes)).toBe('INVALID_EMAIL_OR_PASSWORD');
    // El código de Tu cuenta va al correo nuevo, no al de antes.
    await sinPase(z.sessionId);
    const antes = h.correos.length;
    expect((await accion(z.cookie, () => pedirCodigoContrasenaAction())).ok).toBe(true);
    expect(h.correos.slice(antes).map((c) => c.to)).toEqual([nuevo]);
  });

  // ───────────────────────── 16 · (se suma) Entrar desde otro sitio
  it('16. (se suma) otro sitio no puede meterla en una cuenta ajena: /sign-in/email con el origen de otro sitio (formulario o JSON) da 403 y no pone cookie', async () => {
    const z = await alumnaLista('dieciseis', 'Reformer2026');
    const antes = await sesiones(z.alumnaId);
    const formulario = `email=${encodeURIComponent(z.email)}&password=Reformer2026`;
    const json = JSON.stringify({ email: z.email, password: 'Reformer2026' });
    const FORM = 'application/x-www-form-urlencoded';
    const intentos: { raw: string; headers: Record<string, string> }[] = [
      { raw: formulario, headers: { 'Content-Type': FORM, Origin: 'https://evil.example' } },
      { raw: formulario, headers: { 'Content-Type': FORM, Origin: 'https://evil.example', 'Sec-Fetch-Site': 'cross-site', 'Sec-Fetch-Mode': 'navigate', 'Sec-Fetch-Dest': 'document' } },
      { raw: formulario, headers: { 'Content-Type': FORM, Origin: 'null' } },
      { raw: formulario, headers: { 'Content-Type': FORM, Origin: `${BASE}.evil.example` } },
      { raw: json, headers: { Origin: 'https://evil.example' } },
      { raw: json, headers: { Origin: 'https://evil.example', cookie: 'x=1' } },
    ];
    for (const { raw, headers } of intentos) {
      const res = await send('/sign-in/email', null, { a: prod, raw, headers });
      expect(res.status, JSON.stringify(headers)).toBe(403);
      expect(res.headers.get('set-cookie')).toBeNull();
    }
    // Un tipo de contenido que el navegador manda sin preguntar (text/plain) tampoco pasa.
    expect((await send('/sign-in/email', null, { a: prod, raw: json, headers: { 'Content-Type': 'text/plain' } })).status).toBe(415);
    expect(await sesiones(z.alumnaId)).toEqual(antes);
    // Desde la app, el mismo formulario sí entra.
    expect((await send('/sign-in/email', null, { a: prod, raw: formulario, headers: { 'Content-Type': FORM, 'Sec-Fetch-Site': 'same-origin', 'Sec-Fetch-Mode': 'cors' } })).status).toBe(200);
  });

  // ───────────────────────── 17 · (se suma) Una falla del servidor no es un fallo de ella
  /*
   * ROMPÍA (se suma; arreglado: lo apartado se anota en la petición y `handler` lo devuelve si el `after` no corrió). La spec §7: el límite de fallos «cuenta solo INVALID_EMAIL_OR_PASSWORD». El `before` aparta el intento
   * como fallo y el `after` lo devuelve si no fue un «no coinciden»; pero si la ruta truena con un error que no es de
   * Better Auth (la base no contesta: una migración, un reinicio), el `after` no corre y el intento se queda contado. Con
   * cinco entradas buenas durante una caída de la base, su correo queda frenado 15 minutos («Van varios intentos…») sin
   * haberse equivocado; y con 20 desde el wifi del estudio, todas las que salen por esa IP. Dónde:
   * src/lib/alumna-auth.ts:223 (`fallos.reserve`) y :248-257 (el `after`, que Better Auth no llama si el error no es un
   * APIError: node_modules/better-auth/dist/api/dispatch.mjs:252-262).
   */
  it('17. cinco entradas que fallan por la base (500) no cuentan como fallos de contraseña', async () => {
    const z = await alumnaLista('diecisiete', 'Reformer2026');
    const fallos = createFailLimiter();
    const buena = createAlumnaAuth(ctx.db, { fallos });
    const estados: number[] = [];
    await conRegistroAparte(() =>
      conLaBaseTrabada(async (lenta) => {
        const trabada = createAlumnaAuth(lenta, { fallos });
        for (let i = 0; i < 5; i++) estados.push((await entrarCon(z.email, 'Reformer2026', { a: trabada })).status);
      }),
    );
    expect(estados).toEqual([500, 500, 500, 500, 500]);
    // La base ya contesta y la contraseña es la correcta.
    expect((await entrarCon(z.email, 'Reformer2026', { a: buena })).status).toBe(200);
  });

  // ───────────────────────── 18 · (se suma) Qué revela Entrar (spec §13)
  it('18. (se suma) Entrar no dice si el correo existe: la misma respuesta (estado, cuerpo y encabezados) para los cuatro «no coinciden», y el mismo freno al sexto', async () => {
    const a18 = createAlumnaAuth(ctx.db, { fallos: createFailLimiter() });
    const con = await alumnaLista('dieciocho', 'Reformer2026');
    const sin = await alumnaLista('dieciocho-sin');
    const pausada = await alumnaLista('dieciocho-pausa', 'Reformer2026');
    await ctx.db.update(student).set({ active: false }).where(eq(student.id, pausada.alumnaId));
    const nadie = correoDe('dieciocho-nadie');
    const foto = async (res: Response) => ({ estado: res.status, cuerpo: await res.text(), encabezados: [...res.headers.keys()].sort().join(',') });
    const casos: [string, string][] = [[con.email, 'mala-mala-1'], [sin.email, 'Reformer2026'], [nadie, 'Reformer2026'], [pausada.email, 'mala-mala-1']];
    const fotos = [];
    for (const [email, clave] of casos) fotos.push(await foto(await entrarCon(email, clave, { a: a18 })));
    expect(fotos[0].estado).toBe(401);
    expect(fotos[0].encabezados).not.toContain('set-cookie');
    for (const f of fotos) expect(f).toEqual(fotos[0]);
    // La pausa solo se dice con la contraseña correcta.
    const laCorrecta = await entrarCon(pausada.email, 'Reformer2026', { a: a18 });
    expect(laCorrecta.status).toBe(403);
    expect(await codigoDe(laCorrecta)).toBe(ALUMNA_AUTH_ERRORS.inactive);
    // El freno cuenta por el correo escrito, exista o no: al sexto, lo mismo para los cuatro.
    const frenos = [];
    for (const [email] of casos) {
      for (let i = 0; i < 4; i++) await entrarCon(email, `mala-${i}-zz`, { a: a18 });
      frenos.push(await foto(await entrarCon(email, 'Reformer2026', { a: a18 })));
    }
    expect(frenos[0].estado).toBe(429);
    for (const f of frenos) expect(f).toEqual(frenos[0]);
  });

  // ───────────────────────── 19 · (se suma) Los límites de la app, compartidos de verdad
  it('19. (se suma) con los límites de la app (no inyectados): guardar la contraseña con la acción borra los fallos que contó /sign-in/email', async () => {
    const z = await alumnaLista('diecinueve', 'Vieja2026xx');
    for (let i = 0; i < 4; i++) expect((await entrarCon(z.email, `mala-${i}-ww`)).status).toBe(401);
    const hoy = await entrar(z.email);
    expect(await guardarAccion(hoy.cookie, 'Nueva2027xx')).toEqual({ ok: true, data: { creada: false } });
    for (let i = 0; i < 4; i++) expect((await entrarCon(z.email, `mala-${i}-vv`)).status).toBe(401);
    expect((await entrarCon(z.email, 'Nueva2027xx')).status).toBe(200);
  });

  // ───────────────────────── 13 · El registro del servidor (al final: revisa todos los casos de arriba)
  it('13. en el registro del servidor de todos los casos de arriba no hay ni una contraseña, ni un hash, ni un código, ni un correo, ni el token de una sesión', async () => {
    const todo = registro.join('\n');
    // Sí se anotó algo (si no, esta prueba no revisaría nada): los avisos de Better Auth y los de la revisión de conocidas.
    expect(todo).toContain('[alumna-auth] Invalid password');
    expect(todo).toContain('[contraseña] no se pudo revisar si es conocida');
    expect(todo).not.toMatch(/@casos\.mx/i);
    expect(secretos.size).toBeGreaterThan(15);
    for (const clave of secretos) expect(todo.includes(clave), 'una contraseña').toBe(false);
    const codigos = new Set(h.correos.flatMap((c) => c.text.match(/\b\d{6}\b/g) ?? []));
    expect(codigos.size).toBeGreaterThan(30);
    for (const codigo of codigos) expect(todo.includes(codigo), 'un código').toBe(false);
    const hashes = (await ctx.db.select({ p: studentAccount.password }).from(studentAccount)).flatMap((c) => (c.p ? [c.p, ...c.p.split(':')] : []));
    expect(hashes.length).toBeGreaterThan(20);
    for (const hash of hashes) expect(todo.includes(hash), 'un hash').toBe(false);
    for (const { t } of await ctx.db.select({ t: studentSession.token }).from(studentSession)) expect(todo.includes(t), 'un token').toBe(false);
  });

  /*
   * ROMPÍA (caso 13, cuando la base falla; arreglado: onAPIError.throw y `handler` anota solo errorSummary, y el logger
   * quita del texto las consultas y los correos). La spec §12: en el registro del servidor «nunca la contraseña, el hash, el código
   * ni el correo. Solo el tipo de error… El logger de Better Auth ya filtra». El logger sí filtra, pero no es el único que
   * escribe: si /sign-in/email truena con un error de la base (no un APIError), better-call hace
   * `console.error('# SERVER_ERROR: ', error)` con el error entero de Drizzle: la consulta y sus valores, y el valor es el
   * correo que ella escribió. Además, si ese texto trae «table», «column» o «relation» (un correo como contable@… o
   * …@airtable.com), Better Auth manda el mensaje entero como texto a su logger, y el de la app lo escribe tal cual
   * (`[alumna-auth] Failed query: … params: contable-…`). El camino ya existía con el código (/sign-in/email-otp); la
   * contraseña le suma /sign-in/email. (En /get-session no pasa: Better Auth envuelve ese error y el token no sale.) Dónde:
   * src/lib/alumna-auth.ts:200-206 (el `message` del logger pasa sin filtro) y src/app/api/alumna/auth/[...all]/route.ts:5-6
   * (nadie atrapa el error antes que node_modules/better-call/dist/router.mjs:93; la rama de «table» es `onError` en
   * node_modules/better-auth/dist/api/index.mjs:211-216).
   */
  it('13b. si la base falla a media entrada con contraseña, el registro no trae el correo que escribió', async () => {
    const cualquiera = await alumnaLista('registro', 'Reformer2026');
    const conTable = await alumnaLista('contable', 'Reformer2026');
    const estados: number[] = [];
    const anotado = await conRegistroAparte(() =>
      conLaBaseTrabada(async (lenta) => {
        const trabada = createAlumnaAuth(lenta);
        for (const z of [cualquiera, conTable]) estados.push((await entrarCon(z.email, 'Reformer2026', { a: trabada })).status);
      }),
    );
    expect(estados).toEqual([500, 500]);
    // Lo que sí puede ir: el tipo de error y el código de Postgres (55P03).
    expect(anotado).toContain('DrizzleQueryError');
    expect(anotado).not.toContain('Reformer2026');
    expect({ cualquiera: anotado.includes(cualquiera.email), conTable: anotado.includes(conTable.email) }).toEqual({ cualquiera: false, conTable: false });
  });
});
