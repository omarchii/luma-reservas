import { eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { student, studentAccount, studentSession, studentVerification } from '@/db/schema';
import { ALUMNA_AUTH_PATH, createAlumnaAuth, type AlumnaAuth } from '@/lib/alumna-auth';
import { createCodeLimiter } from '@/lib/alumna/code-limit';
import { guardarContrasena, revisarCorreoNuevo, type ContrasenaDeps } from '@/lib/alumna/contrasena';
import { revisarDePrueba } from '@/lib/alumna/contrasena-filtrada';
import { contrasenaQueSigue, hojaYaEntraste, yaEntrasteId } from '@/lib/alumna/contrasena-base';
import { createContrasenaLimites } from '@/lib/alumna/contrasena-limites';
import { PASE } from '@/lib/alumna/contrasena-textos';
import { holdStudent, overlapTools } from './overlap';
import { startRealPostgres, type RealPostgres } from './helpers';

// Lo mismo que tests/alumna-contrasena.test.ts, pero con Postgres de verdad: aquí sí corren a la vez dos conexiones.
const BASE = 'http://reservas.localhost:3000';
const emailSpy = vi.hoisted(() => vi.fn(async (msg: { to: string; subject: string; text: string }) => { void msg; }));
vi.mock('@/lib/email', () => ({ sendEmail: emailSpy }));

let ctx: RealPostgres;
const { overlap } = overlapTools(() => ctx);
let auth: AlumnaAuth;
let n = 0;

beforeAll(async () => {
  process.env.ALUMNA_HOST = 'reservas.localhost:3000';
  ctx = await startRealPostgres();
  auth = createAlumnaAuth(ctx.db);
});
afterEach(async () => {
  await ctx.closeExtras();
});
afterAll(async () => ctx?.stop());

function post(path: string, body: unknown, cookie?: string) {
  n += 1;
  return auth.handler(
    new Request(`${BASE}${ALUMNA_AUTH_PATH}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: BASE, 'x-real-ip': `10.2.${Math.floor(n / 250)}.${(n % 250) + 1}`, ...(cookie ? { cookie } : {}) },
      body: JSON.stringify(body),
    }),
  );
}
const cookieOf = (res: Response) => res.headers.get('set-cookie')!.split(';')[0];
const lastCode = () => emailSpy.mock.calls.at(-1)![0].text.match(/\b\d{6}\b/)![0];

async function entrar(email: string) {
  expect((await post('/email-otp/send-verification-otp', { email, type: 'sign-in' })).status).toBe(200);
  const res = await post('/sign-in/email-otp', { email, otp: lastCode() });
  expect(res.status).toBe(200);
  const cookie = cookieOf(res);
  const s = (await auth.api.getSession({ headers: new Headers({ cookie }) }))!;
  return { cookie, sessionId: s.session.id, alumnaId: s.user.id };
}
const credenciales = async (id: string) => (await ctx.db.select().from(studentAccount).where(eq(studentAccount.userId, id))).filter((c) => c.providerId === 'credential');
const sesiones = (id: string) => ctx.db.select().from(studentSession).where(eq(studentSession.userId, id));
const entrarConContrasena = (email: string, password: string) => post('/sign-in/email', { email, password });

const deps = (db = ctx.db): ContrasenaDeps => ({ auth, db, limites: createContrasenaLimites(), codigos: createCodeLimiter(), revisar: revisarDePrueba() });
type Quien = { alumnaId: string; sessionId: string };
const guardar = (q: Quien, password: string, enAlta = false, db = ctx.db) =>
  guardarContrasena(deps(db), { alumnaId: q.alumnaId, sessionId: q.sessionId, enAlta, raw: { password } });

describe('contraseña de la alumna con Postgres real', () => {
  it('1. dos guardados a la vez con el mismo pase: uno gana', async () => {
    const hoy = await entrar('carrera1@prueba.mx');
    // Otra conexión tiene la fila de la alumna: los dos guardados llegan al pase y a la fila, y esperan juntos.
    const r = await overlap(holdStudent(hoy.alumnaId), [() => guardar(hoy, 'Reformer2026'), () => guardar(hoy, 'Pilates2027', false, ctx.newDb())]);
    expect(r.filter((x) => x.status === 'fulfilled')).toHaveLength(1);
    const perdio = r.find((x) => x.status === 'rejected') as PromiseRejectedResult;
    expect(perdio.reason).toMatchObject({ field: PASE });
    expect(await credenciales(hoy.alumnaId)).toHaveLength(1);
  });

  it('2. dos sesiones con pase guardan a la vez: una sola fila credential y la segunda cuenta como cambio', async () => {
    const a = await entrar('carrera2@prueba.mx');
    const b = await entrar('carrera2@prueba.mx');
    const r = await overlap(holdStudent(a.alumnaId), [() => guardar(a, 'Reformer2026'), () => guardar(b, 'Pilates2027', false, ctx.newDb())]);
    expect(r.map((x) => x.status)).toEqual(['fulfilled', 'fulfilled']);
    const creadas = r.map((x) => (x as PromiseFulfilledResult<{ creada: boolean }>).value.creada);
    expect(creadas.filter(Boolean)).toHaveLength(1);
    expect(await credenciales(a.alumnaId)).toHaveLength(1);
    // La que contó como cambio cerró la sesión de la otra; queda una sola.
    expect(await sesiones(a.alumnaId)).toHaveLength(1);
  });

  it('3. el paso 2 de punta a punta en el servidor, sin correo «Creaste…»', async () => {
    const email = 'nueva3@prueba.mx';
    expect(await revisarCorreoNuevo(deps(), { raw: { email }, headers: new Headers({ 'x-real-ip': '10.8.8.8' }) })).toBe('libre');
    const hoy = await entrar(email);
    emailSpy.mockClear();
    expect(await guardar(hoy, 'Reformer2026', true)).toEqual({ creada: true });
    expect(await credenciales(hoy.alumnaId)).toHaveLength(1);
    expect((await entrarConContrasena(email, 'Reformer2026')).status).toBe(200);
    expect(emailSpy.mock.calls.map((c) => c[0].subject)).not.toContain('Creaste tu contraseña de LÜMA');
  });

  it('4. la carrera de §5.4: ya tenía contraseña y otra sesión; queda como cambio, cierra la otra y sale «Cambiaste…»', async () => {
    const email = 'tenia4@prueba.mx';
    const otra = await entrar(email);
    const hash = await (await auth.$context).password.hash('Vieja2026xx');
    await ctx.db.insert(studentAccount).values({ id: 'cred-4', accountId: otra.alumnaId, providerId: 'credential', userId: otra.alumnaId, password: hash });
    const hoy = await entrar(email);
    emailSpy.mockClear();
    expect(await guardar(hoy, 'Reformer2026', true)).toEqual({ creada: false });
    expect((await sesiones(hoy.alumnaId)).map((s) => s.id)).toEqual([hoy.sessionId]);
    expect(emailSpy.mock.calls.at(-1)![0].subject).toBe('Cambiaste tu contraseña de LÜMA');
    expect(await auth.api.getSession({ headers: new Headers({ cookie: otra.cookie }) })).toBeNull();
  });

  it('5. por HTTP, las rutas cerradas dan 404 y /sign-in/email no', async () => {
    for (const ruta of ['/sign-up/email', '/change-password', '/set-password', '/verify-password', '/email-otp/reset-password', '/email-otp/request-password-reset', '/email-otp/check-verification-otp', '/reset-password']) {
      expect((await post(ruta, { email: 'x@prueba.mx', password: 'Reformer2026', otp: '123456', name: 'X' })).status, ruta).toBe(404);
    }
    expect((await entrarConContrasena('nadie@prueba.mx', 'Reformer2026')).status).not.toBe(404);
  });

  it('6. la pausa con la contraseña correcta no crea fila en student_session', async () => {
    const email = 'pausa6@prueba.mx';
    const hoy = await entrar(email);
    await guardar(hoy, 'Reformer2026');
    await ctx.db.delete(studentSession).where(eq(studentSession.userId, hoy.alumnaId));
    await ctx.db.update(student).set({ active: false }).where(eq(student.id, hoy.alumnaId));
    const res = await entrarConContrasena(email, 'Reformer2026');
    expect(res.status).toBe(403);
    expect(await sesiones(hoy.alumnaId)).toEqual([]);
  });

  // T17-2: «ofrecida» se llena al enseñar «Crea tu contraseña» en el armazón (hojaYaEntraste), no al entrar.
  it('7. dos aparatos entraron con código y el armazón de los dos la va a enseñar a la vez: sale en uno solo', async () => {
    const a = await entrar('oferta7@prueba.mx');
    const b = await entrar('oferta7@prueba.mx');
    expect(await contrasenaQueSigue(ctx.db, { ...a, enAlta: false })).toBe('crear');
    expect(await contrasenaQueSigue(ctx.db, { ...b, enAlta: false })).toBe('crear');
    const r = await overlap(holdStudent(a.alumnaId), [() => hojaYaEntraste(ctx.db, a), () => hojaYaEntraste(ctx.newDb(), b)]);
    const hojas = r.map((x) => (x as PromiseFulfilledResult<string | null>).value);
    expect(hojas.filter((h) => h === 'crear')).toHaveLength(1);
    expect(hojas.filter((h) => h === null)).toHaveLength(1);
    const [{ v }] = await ctx.db.select({ v: student.passwordOfferedAt }).from(student).where(eq(student.id, a.alumnaId));
    expect(v).toBeInstanceOf(Date);
  });

  it('8. la misma sesión en dos pestañas a la vez: las dos la enseñan', async () => {
    const a = await entrar('oferta8@prueba.mx');
    expect(await contrasenaQueSigue(ctx.db, { ...a, enAlta: false })).toBe('crear');
    const r = await overlap(holdStudent(a.alumnaId), [() => hojaYaEntraste(ctx.db, a), () => hojaYaEntraste(ctx.newDb(), a)]);
    expect(r.map((x) => (x as PromiseFulfilledResult<string | null>).value)).toEqual(['crear', 'crear']);
  });

  it('9. ya ofrecida en otro aparato: compara sin esperar el candado; el que perdió borra su marca y no vuelve a preguntar', async () => {
    const a = await entrar('oferta9@prueba.mx');
    const b = await entrar('oferta9@prueba.mx');
    expect(await contrasenaQueSigue(ctx.db, { ...a, enAlta: false })).toBe('crear');
    expect(await contrasenaQueSigue(ctx.db, { ...b, enAlta: false })).toBe('crear');
    const marca = (q: Quien) => ctx.db.select().from(studentVerification).where(eq(studentVerification.identifier, yaEntrasteId(q.sessionId)));
    expect(await hojaYaEntraste(ctx.db, a)).toBe('crear');
    expect(await marca(b)).toHaveLength(1);

    // Otra conexión tiene tomada la fila de la alumna (como una carrera en curso): con `ofrecida` ya llena, ninguna de las
    // dos espera el candado. Si esperaran, no contestarían mientras la fila sigue tomada.
    let soltar!: () => void;
    const puerta = new Promise<void>((r) => (soltar = r));
    let tomada!: () => void;
    const tomando = new Promise<void>((r) => (tomada = r));
    const quien = ctx.newDb().transaction(async (tx) => {
      await holdStudent(a.alumnaId)(tx);
      tomada();
      await puerta;
    });
    await tomando;
    try {
      const esperaron = new Promise<'esperaron'>((r) => setTimeout(() => r('esperaron'), 5_000));
      expect(await Promise.race([hojaYaEntraste(ctx.db, b), esperaron])).toBeNull();
      // Recargar en el que la enseñó: sale otra vez (su marca guarda el mismo instante).
      expect(await Promise.race([hojaYaEntraste(ctx.db, a), esperaron])).toBe('crear');
    } finally {
      soltar();
      await quien;
    }
    expect(await marca(b)).toEqual([]);
    expect(await hojaYaEntraste(ctx.db, b)).toBeNull();
    expect(await marca(a)).toHaveLength(1);
  });
});
