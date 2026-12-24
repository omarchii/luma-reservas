import { eq, like } from 'drizzle-orm';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { student, studentAccount, studentRateLimit, studentSession, studentVerification } from '@/db/schema';
import { authMessage } from '@/lib/alumna/auth-messages';
import { ALUMNA_COOKIE_PREFIX, ALUMNA_AUTH_PATH, createAlumnaAuth, type AlumnaAuth } from '@/lib/alumna-auth';
import { createCodeLimiter } from '@/lib/alumna/code-limit';
import { confirmarCodigoContrasena, cuandoDeAhora, guardarContrasena, pedirCodigoContrasena, revisarContrasenaNueva, revisarCorreoNuevo, type ContrasenaDeps } from '@/lib/alumna/contrasena';
import { contrasenaEscritaEnLaSesion, contrasenaQueSigue, crearPase, faltaCodigo, hayPase, hojaYaEntraste, paseId, quitarYaEntraste, sinCodigoId, yaEntrasteId } from '@/lib/alumna/contrasena-base';
import { revisarDePrueba } from '@/lib/alumna/contrasena-filtrada';
import { createContrasenaLimites } from '@/lib/alumna/contrasena-limites';
import { FILTRADA, MUY_CORTA, NO_SE_GUARDO, PASE } from '@/lib/alumna/contrasena-textos';
import { CORREO_INCOMPLETO } from '@/lib/alumna/correo-valido';
import { createTestDb } from './helpers/db';

// El arranque es el de tests/alumna-contrasena-auth.test.ts (la copia de alumna-auth.test.ts, con la IP en cada petición).
const BASE = 'http://reservas.localhost:3000';
const emailSpy = vi.hoisted(() => vi.fn(async (msg: { to: string; subject: string; text: string }) => { void msg; }));
vi.mock('@/lib/email', () => ({ sendEmail: emailSpy }));

let db: Db;
let auth: AlumnaAuth;
let limites: ReturnType<typeof createContrasenaLimites>;
let n = 0;

beforeAll(() => {
  process.env.ALUMNA_HOST = 'reservas.localhost:3000';
});

beforeEach(async () => {
  db = await createTestDb();
  auth = createAlumnaAuth(db);
  limites = createContrasenaLimites();
  emailSpy.mockClear();
});

afterEach(() => {
  delete process.env.GOOGLE_CLIENT_ID;
  delete process.env.GOOGLE_CLIENT_SECRET;
  delete process.env.ALUMNA_CODIGO_FIJO;
});

type Opts = { cookie?: string; ip?: string };

/** Cada petición con su IP (el límite de Better Auth es por IP), salvo que la prueba diga cuál. */
function send(method: 'GET' | 'POST', path: string, body?: unknown, opts: Opts = {}) {
  n += 1;
  return auth.handler(
    new Request(`${BASE}${ALUMNA_AUTH_PATH}${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        Origin: BASE,
        'x-real-ip': opts.ip ?? `10.1.${Math.floor(n / 250)}.${(n % 250) + 1}`,
        ...(opts.cookie ? { cookie: opts.cookie } : {}),
      },
      ...(method === 'POST' ? { body: JSON.stringify(body ?? {}) } : {}),
    }),
  );
}
const post = (path: string, body: unknown, opts: Opts = {}) => send('POST', path, body, opts);
const lastCode = () => emailSpy.mock.calls.at(-1)![0].text.match(/\b\d{6}\b/)![0];
const cookieOf = (res: Response) => res.headers.get('set-cookie')!.split(';')[0];

async function askCode(email: string) {
  const res = await post('/email-otp/send-verification-otp', { email, type: 'sign-in' });
  expect(res.status).toBe(200);
  return lastCode();
}
async function enter(email: string) {
  const res = await post('/sign-in/email-otp', { email, otp: await askCode(email) });
  expect(res.status).toBe(200);
  return res;
}

/** Una alumna con contraseña, como si la hubiera creado (hash con el hasheador de Better Auth). */
async function conContrasena(email: string, password: string) {
  await enter(email); // nace por código
  const [s] = await db.select({ id: student.id }).from(student).where(eq(student.email, email));
  const hash = await (await auth.$context).password.hash(password);
  await db.insert(studentAccount).values({ id: `cred-${s.id}`, accountId: s.id, providerId: 'credential', userId: s.id, password: hash });
  return s.id;
}

const deps = (over: Partial<ContrasenaDeps> = {}): ContrasenaDeps => ({ auth, db, limites, codigos: createCodeLimiter(), revisar: revisarDePrueba(), ...over });

/** Entra con código: la cookie, la sesión y la alumna (con el pase que deja el código). */
async function sesionPorCodigo(email: string) {
  const res = await enter(email);
  const cookie = cookieOf(res);
  const s = (await auth.api.getSession({ headers: new Headers({ cookie }) }))!;
  return { cookie, sessionId: s.session.id, alumnaId: s.user.id };
}
const sesiones = (id: string) => db.select().from(studentSession).where(eq(studentSession.userId, id));
const guardar = (q: { alumnaId: string; sessionId: string }, password: string, enAlta = false, d = deps()) =>
  guardarContrasena(d, { alumnaId: q.alumnaId, sessionId: q.sessionId, enAlta, raw: { password } });
describe('guardarContrasena', () => {
  it('crear: escribe la fila credential, no cierra sesiones, gasta el pase y entra con ella', async () => {
    await sesionPorCodigo('sofia@prueba.mx');
    const hoy = await sesionPorCodigo('sofia@prueba.mx');
    expect(await guardar(hoy, 'Reformer2026')).toEqual({ creada: true });
    expect(await sesiones(hoy.alumnaId)).toHaveLength(2);
    expect((await post('/sign-in/email', { email: 'sofia@prueba.mx', password: 'Reformer2026' })).status).toBe(200);
    await expect(guardar(hoy, 'Reformer2027')).rejects.toMatchObject({ message: NO_SE_GUARDO, field: PASE });
  });

  it('cambiar: cierra las otras sesiones y deja la de hoy; la vieja ya no entra', async () => {
    await conContrasena('sofia@prueba.mx', 'Reformer2026');
    const otra = await sesionPorCodigo('sofia@prueba.mx');
    const hoy = await sesionPorCodigo('sofia@prueba.mx');
    expect(await guardar(hoy, 'Pilates2027')).toEqual({ creada: false });
    expect((await sesiones(hoy.alumnaId)).map((s) => s.id)).toEqual([hoy.sessionId]);
    expect(await auth.api.getSession({ headers: new Headers({ cookie: otra.cookie }) })).toBeNull();
    expect((await post('/sign-in/email', { email: 'sofia@prueba.mx', password: 'Reformer2026' })).status).toBe(401);
    expect((await post('/sign-in/email', { email: 'sofia@prueba.mx', password: 'Pilates2027' })).status).toBe(200);
  });

  it('rechaza corta, más de 128 y muy conocida, sin gastar el pase', async () => {
    const hoy = await sesionPorCodigo('sofia@prueba.mx');
    await expect(guardar(hoy, 'luma1')).rejects.toMatchObject({ message: MUY_CORTA, field: 'password' });
    await expect(guardar(hoy, 'a'.repeat(129))).rejects.toMatchObject({ message: NO_SE_GUARDO });
    await expect(guardar(hoy, 'pilates123')).rejects.toMatchObject({ message: FILTRADA, field: 'password' });
    expect(await guardar(hoy, 'Reformer2026')).toEqual({ creada: true });
  });

  it('si el servicio de filtradas no responde, guarda y lo anota sin la contraseña (Decidido 2)', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const hoy = await sesionPorCodigo('sofia@prueba.mx');
    expect(await guardar(hoy, 'Reformer2026', false, deps({ revisar: async () => 'sin-respuesta' }))).toEqual({ creada: true });
    const anotado = warn.mock.calls.flat().join(' ');
    expect(anotado).toContain('[contraseña] no se pudo revisar si es conocida');
    expect(anotado).not.toContain('Reformer2026');
    warn.mockRestore();
  });

  it('en el alta no manda «Creaste…»; después sí (Decidido 9)', async () => {
    const a = await sesionPorCodigo('nueva@prueba.mx');
    emailSpy.mockClear();
    await guardar(a, 'Reformer2026', true);
    expect(emailSpy).not.toHaveBeenCalled();
    const b = await sesionPorCodigo('otra@prueba.mx');
    emailSpy.mockClear();
    await guardar(b, 'Reformer2026');
    expect(emailSpy.mock.calls.at(-1)![0].subject).toBe('Creaste tu contraseña de LÜMA');
  });
});

describe('la hoja que sigue tras entrar (contrasenaQueSigue)', () => {
  it('sin contraseña: «crear» una sola vez; con contraseña: «cambiar» cada vez; con alta pendiente: nada y descarta el pase', async () => {
    const a = await sesionPorCodigo('sofia@prueba.mx');
    expect(await contrasenaQueSigue(db, { ...a, enAlta: false })).toBe('crear');
    expect(await hojaYaEntraste(db, a)).toBe('crear'); // el armazón la enseña
    const b = await sesionPorCodigo('sofia@prueba.mx');
    expect(await contrasenaQueSigue(db, { ...b, enAlta: false })).toBeNull();
    await conContrasena('ana@prueba.mx', 'Reformer2026');
    const c = await sesionPorCodigo('ana@prueba.mx');
    expect(await contrasenaQueSigue(db, { ...c, enAlta: false })).toBe('cambiar');
    const c2 = await sesionPorCodigo('ana@prueba.mx');
    expect(await contrasenaQueSigue(db, { ...c2, enAlta: false })).toBe('cambiar');
    const d = await sesionPorCodigo('eva@prueba.mx');
    expect(await contrasenaQueSigue(db, { ...d, enAlta: true })).toBeNull();
    await expect(guardar(d, 'Reformer2026', true)).rejects.toMatchObject({ field: PASE });
  });

  it('entrar con contraseña no da pase: no sale ninguna hoja', async () => {
    await conContrasena('ana@prueba.mx', 'Reformer2026');
    const res = await post('/sign-in/email', { email: 'ana@prueba.mx', password: 'Reformer2026' });
    const s = (await auth.api.getSession({ headers: new Headers({ cookie: cookieOf(res) }) }))!;
    expect(await contrasenaQueSigue(db, { alumnaId: s.user.id, sessionId: s.session.id, enAlta: false })).toBeNull();
  });
});

/*
 * El fondo de «Ya entraste» (plan acceso-fondo-ya-entraste, opción A, 2026-12-16): tras el código, Entrar va a donde iba y
 * el armazón de la app abre la hoja. La marca dice «enseña la hoja» a ESA sesión y a ese pase; no da permiso de nada.
 */
describe('la marca de «Ya entraste» (hojaYaEntraste)', () => {
  const marcas = () => db.select().from(studentVerification).where(like(studentVerification.identifier, 'ya-entraste:%'));
  const vencerPase = (sessionId: string) =>
    db.update(studentVerification).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(studentVerification.identifier, paseId(sessionId)));

  it('«crear» y «cambiar» dejan la marca de esa sesión; sin hoja, no', async () => {
    const a = await sesionPorCodigo('sofia@prueba.mx');
    expect(await contrasenaQueSigue(db, { ...a, enAlta: false })).toBe('crear');
    expect((await marcas()).map((m) => m.identifier)).toEqual([yaEntrasteId(a.sessionId)]);
    expect(await hojaYaEntraste(db, a)).toBe('crear');
    const b = await sesionPorCodigo('sofia@prueba.mx'); // ya se le ofreció: nada
    expect(await contrasenaQueSigue(db, { ...b, enAlta: false })).toBeNull();
    expect(await hojaYaEntraste(db, b)).toBeNull();
    await conContrasena('ana@prueba.mx', 'Reformer2026');
    const c = await sesionPorCodigo('ana@prueba.mx');
    expect(await contrasenaQueSigue(db, { ...c, enAlta: false })).toBe('cambiar');
    expect(await hojaYaEntraste(db, c)).toBe('cambiar');
    const d = await sesionPorCodigo('eva@prueba.mx');
    expect(await contrasenaQueSigue(db, { ...d, enAlta: true })).toBeNull();
    expect(await hojaYaEntraste(db, d)).toBeNull();
    expect(await marcas()).toHaveLength(2);
  });

  // T17-2 (spec §3 y §5.2): «ofrecida» se llena al enseñar la hoja, no al entrar. Si la alumna se fue a otra página y el pase
  // venció sin que la hoja saliera, la siguiente entrada con código se la ofrece.
  const ofrecida = async (alumnaId: string) => (await db.select({ v: student.passwordOfferedAt }).from(student).where(eq(student.id, alumnaId)))[0].v;

  it('«ofrecida» se marca cuando el armazón enseña «crear», no al entrar; recargar la enseña otra vez', async () => {
    const a = await sesionPorCodigo('sofia@prueba.mx');
    expect(await contrasenaQueSigue(db, { ...a, enAlta: false })).toBe('crear');
    expect(await ofrecida(a.alumnaId)).toBeNull();
    expect(await hojaYaEntraste(db, a)).toBe('crear');
    const primera = await ofrecida(a.alumnaId);
    expect(primera).toBeInstanceOf(Date);
    expect(await hojaYaEntraste(db, a)).toBe('crear');
    expect(await ofrecida(a.alumnaId)).toEqual(primera);
  });

  it('si el pase vence sin que la hoja salga, no queda ofrecida: la siguiente entrada con código la ofrece', async () => {
    const a = await sesionPorCodigo('sofia@prueba.mx');
    expect(await contrasenaQueSigue(db, { ...a, enAlta: false })).toBe('crear');
    await vencerPase(a.sessionId);
    expect(await hojaYaEntraste(db, a)).toBeNull();
    expect(await ofrecida(a.alumnaId)).toBeNull();
    const b = await sesionPorCodigo('sofia@prueba.mx');
    expect(await contrasenaQueSigue(db, { ...b, enAlta: false })).toBe('crear');
    expect(await hojaYaEntraste(db, b)).toBe('crear');
  });

  it('dos aparatos entran antes de enseñarla: solo la enseña el primero que llega al armazón, y ese la sigue enseñando', async () => {
    const a = await sesionPorCodigo('sofia@prueba.mx');
    const b = await sesionPorCodigo('sofia@prueba.mx');
    expect(await contrasenaQueSigue(db, { ...a, enAlta: false })).toBe('crear');
    expect(await contrasenaQueSigue(db, { ...b, enAlta: false })).toBe('crear');
    expect(await hojaYaEntraste(db, b)).toBe('crear');
    expect(await hojaYaEntraste(db, a)).toBeNull();
    expect(await hojaYaEntraste(db, b)).toBe('crear');
  });

  it('con «cambiar» no toca «ofrecida»', async () => {
    await conContrasena('ana@prueba.mx', 'Reformer2026');
    const c = await sesionPorCodigo('ana@prueba.mx');
    const antes = await ofrecida(c.alumnaId);
    await contrasenaQueSigue(db, { ...c, enAlta: false });
    expect(await hojaYaEntraste(db, c)).toBe('cambiar');
    expect(await ofrecida(c.alumnaId)).toEqual(antes);
  });

  it('la marca lleva el pase y vence con él; no trae correo, código ni contraseña', async () => {
    const a = await sesionPorCodigo('sofia@prueba.mx');
    await contrasenaQueSigue(db, { ...a, enAlta: false });
    const [pase] = await db.select().from(studentVerification).where(eq(studentVerification.identifier, paseId(a.sessionId)));
    const [m] = await marcas();
    expect(m).toMatchObject({ value: pase.id, expiresAt: pase.expiresAt });
    expect(JSON.stringify(m)).not.toContain('sofia@prueba.mx');
  });

  it('sin hoja: con el pase vencido, gastado al guardar, en otra sesión, con otra alumna o tras el código de Tu cuenta', async () => {
    const a = await sesionPorCodigo('sofia@prueba.mx');
    await contrasenaQueSigue(db, { ...a, enAlta: false });
    await vencerPase(a.sessionId);
    expect(await hojaYaEntraste(db, a)).toBeNull();

    await conContrasena('ana@prueba.mx', 'Reformer2026');
    const b = await sesionPorCodigo('ana@prueba.mx');
    await contrasenaQueSigue(db, { ...b, enAlta: false });
    const otra = await sesionPorCodigo('ana@prueba.mx'); // la misma alumna en otro aparato, con su propio pase
    expect(await hojaYaEntraste(db, otra)).toBeNull();
    const eva = await sesionPorCodigo('eva@prueba.mx');
    expect(await hojaYaEntraste(db, { sessionId: b.sessionId, alumnaId: eva.alumnaId })).toBeNull();
    expect(await hojaYaEntraste(db, b)).toBe('cambiar');
    // El código de Tu cuenta deja otro pase en la misma sesión: no es el de «Ya entraste».
    await crearPase(db, b.sessionId, b.alumnaId);
    expect(await hojaYaEntraste(db, b)).toBeNull();

    const c = await sesionPorCodigo('mia@prueba.mx');
    await contrasenaQueSigue(db, { ...c, enAlta: false });
    expect(await guardar(c, 'Reformer2026')).toEqual({ creada: true });
    expect(await hojaYaEntraste(db, c)).toBeNull();
    // Al gastar, descartar o dar otro pase, su marca se va con él.
    expect((await marcas()).map((m) => m.identifier)).toEqual([yaEntrasteId(a.sessionId)]);
  });

  it('al cambiar la contraseña se van los pases de sus otras sesiones y sus marcas', async () => {
    await conContrasena('ana@prueba.mx', 'Reformer2026');
    const otra = await sesionPorCodigo('ana@prueba.mx');
    await contrasenaQueSigue(db, { ...otra, enAlta: false });
    const hoy = await sesionPorCodigo('ana@prueba.mx');
    await contrasenaQueSigue(db, { ...hoy, enAlta: false });
    expect(await marcas()).toHaveLength(2);
    expect(await guardar(hoy, 'Pilates2027')).toEqual({ creada: false });
    expect(await marcas()).toHaveLength(0);
  });

  it('quitarYaEntraste la borra (la ✕ o el guardado) y no toca las otras marcas ni el pase', async () => {
    const a = await sesionPorCodigo('sofia@prueba.mx');
    await contrasenaQueSigue(db, { ...a, enAlta: false });
    await db.insert(studentVerification).values({ id: 'sin-cod', identifier: sinCodigoId(a.sessionId), value: a.alumnaId, expiresAt: new Date('9999-12-31T00:00:00Z') });
    await quitarYaEntraste(db, a.sessionId);
    expect(await hojaYaEntraste(db, a)).toBeNull();
    expect(await hayPase(db, a.sessionId, a.alumnaId)).toBe(true);
    expect(await faltaCodigo(db, a.sessionId, a.alumnaId)).toBe(true);
    // Recargar después de la ✕ con «Tu contraseña nueva» (el pase sigue vivo): ya no sale.
    expect(await marcas()).toHaveLength(0);
  });
});

/*
 * T17-5: tras el código de «Crea tu cuenta», el primer guardado se queda sin respuesta y el reintento dice PASE. Solo cuenta
 * como guardada si la contraseña se escribió en esta sesión; una que ya tenía de antes no (si no, daría «creada» sin
 * haber escrito la nueva).
 */
describe('¿se escribió la contraseña en esta sesión? (contrasenaEscritaEnLaSesion)', () => {
  it('sin contraseña, no; guardada en esta sesión, sí', async () => {
    const a = await sesionPorCodigo('sofia@prueba.mx');
    expect(await contrasenaEscritaEnLaSesion(db, a)).toBe(false);
    expect(await guardar(a, 'Reformer2026')).toEqual({ creada: true });
    expect(await contrasenaEscritaEnLaSesion(db, a)).toBe(true);
  });

  it('una que ya tenía de antes de esta sesión, no', async () => {
    await conContrasena('ana@prueba.mx', 'Reformer2026');
    await new Promise((r) => setTimeout(r, 5));
    const a = await sesionPorCodigo('ana@prueba.mx');
    expect(await contrasenaEscritaEnLaSesion(db, a)).toBe(false);
    // La cambia en esta sesión: ahora sí.
    expect(await guardar(a, 'Pilates2027')).toEqual({ creada: false });
    expect(await contrasenaEscritaEnLaSesion(db, a)).toBe(true);
  });

  it('con otra sesión o sin sesión, no', async () => {
    const a = await sesionPorCodigo('sofia@prueba.mx');
    expect(await guardar(a, 'Reformer2026')).toEqual({ creada: true });
    expect(await contrasenaEscritaEnLaSesion(db, { alumnaId: a.alumnaId, sessionId: 'no-existe' })).toBe(false);
  });
});

describe('Tu cuenta: el código de la contraseña', () => {
  it('pide el código forget-password, lo confirma (y lo borra), deja el pase y guarda', async () => {
    const hoy = await sesionPorCodigo('sofia@prueba.mx');
    await db.delete(studentVerification).where(eq(studentVerification.identifier, paseId(hoy.sessionId))); // sin el pase del código de entrar
    const alumna = { id: hoy.alumnaId, email: 'sofia@prueba.mx' };
    emailSpy.mockClear();
    await pedirCodigoContrasena(deps(), { alumna, headers: new Headers({ 'x-real-ip': '10.3.3.3' }) });
    const msg = emailSpy.mock.calls.at(-1)![0];
    expect(msg.subject).toMatch(/^\d{6} es tu código para tu contraseña de LÜMA$/);
    const otp = msg.text.match(/\b\d{6}\b/)![0];
    await confirmarCodigoContrasena(deps(), { alumna, sessionId: hoy.sessionId, raw: { otp } });
    expect(await db.select().from(studentVerification).where(eq(studentVerification.identifier, 'forget-password-otp-sofia@prueba.mx'))).toEqual([]);
    expect(await guardar(hoy, 'Reformer2026')).toEqual({ creada: true });
  });
});

describe('paso 1: revisarCorreoNuevo', () => {
  it('libre, tiene cuenta, en pausa y correo incompleto', async () => {
    const h = new Headers({ 'x-real-ip': '10.4.4.4' });
    expect(await revisarCorreoNuevo(deps(), { raw: { email: 'nueva@prueba.mx' }, headers: h })).toBe('libre');
    const { alumnaId } = await sesionPorCodigo('sofia@prueba.mx');
    expect(await revisarCorreoNuevo(deps(), { raw: { email: ' Sofia@Prueba.mx ' }, headers: h })).toBe('tiene-cuenta');
    await db.update(student).set({ active: false }).where(eq(student.id, alumnaId));
    expect(await revisarCorreoNuevo(deps(), { raw: { email: 'sofia@prueba.mx' }, headers: h })).toBe('en-pausa');
    await expect(revisarCorreoNuevo(deps(), { raw: { email: 'sofia@prueba' }, headers: h })).rejects.toMatchObject({ field: 'email' });
  });

  it('lo que no es un correo, mandado directo a la acción, dice el texto de la app (nunca el de zod)', async () => {
    const h = new Headers({ 'x-real-ip': '10.4.4.5' });
    for (const raw of [{ email: `${'a'.repeat(250)}@prueba.mx` }, { email: 12345 }, { email: ['sofia@prueba.mx'] }, { email: null }, {}, null, 'sofia@prueba.mx']) {
      await expect(revisarCorreoNuevo(deps(), { raw, headers: h }), JSON.stringify(raw)).rejects.toMatchObject({ message: CORREO_INCOMPLETO, field: 'email' });
    }
  });
});


const credenciales = (id: string) => db.select().from(studentAccount).where(eq(studentAccount.userId, id));
const caducar = (sessionId: string) =>
  db.update(studentVerification).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(studentVerification.identifier, paseId(sessionId)));

describe('guardarContrasena: casos de la spec §14', () => {
  it('1. con la cuenta en pausa rechaza, no escribe credential y el pase sigue', async () => {
    const hoy = await sesionPorCodigo('sofia@prueba.mx');
    await db.update(student).set({ active: false }).where(eq(student.id, hoy.alumnaId));
    await expect(guardar(hoy, 'Reformer2026')).rejects.toMatchObject({ message: NO_SE_GUARDO });
    expect((await credenciales(hoy.alumnaId)).filter((c) => c.providerId === 'credential')).toEqual([]);
    expect(await hayPase(db, hoy.sessionId, hoy.alumnaId)).toBe(true);
  });

  it('2. el pase de otra sesión no sirve; el de la alumna X con el id de la Y da PASE', async () => {
    const a = await sesionPorCodigo('sofia@prueba.mx');
    const b = await sesionPorCodigo('sofia@prueba.mx');
    expect(await guardar({ alumnaId: a.alumnaId, sessionId: a.sessionId }, 'Reformer2026')).toEqual({ creada: true });
    await expect(guardar(a, 'Reformer2027')).rejects.toMatchObject({ field: PASE });
    expect(await hayPase(db, b.sessionId, b.alumnaId)).toBe(true);
    expect(await guardar(b, 'Pilates2027')).toEqual({ creada: false });
    await expect(guardar(b, 'Pilates2028')).rejects.toMatchObject({ field: PASE });
    const x = await sesionPorCodigo('x@prueba.mx');
    const y = await sesionPorCodigo('y@prueba.mx');
    await expect(guardar({ alumnaId: y.alumnaId, sessionId: x.sessionId }, 'Reformer2026')).rejects.toMatchObject({ field: PASE });
    expect(await hayPase(db, x.sessionId, x.alumnaId)).toBe(true);
  });

  it('3. el pase vence', async () => {
    const hoy = await sesionPorCodigo('sofia@prueba.mx');
    await caducar(hoy.sessionId);
    await expect(guardar(hoy, 'Reformer2026')).rejects.toMatchObject({ field: PASE });
  });

  it('4. Google sigue entrando: tras crear la contraseña siguen las dos filas', async () => {
    const hoy = await sesionPorCodigo('sofia@prueba.mx');
    await db.insert(studentAccount).values({ id: 'g-1', accountId: 'g-123', providerId: 'google', userId: hoy.alumnaId });
    await guardar(hoy, 'Reformer2026');
    expect((await credenciales(hoy.alumnaId)).map((c) => c.providerId).sort()).toEqual(['credential', 'google']);
  });

  it('10. borra los fallos de entrar de ese correo (límites compartidos)', async () => {
    const compartidos = createContrasenaLimites();
    auth = createAlumnaAuth(db, { fallos: compartidos.fallos });
    const hoy = await sesionPorCodigo('sofia@prueba.mx');
    await guardar(hoy, 'Reformer2026', false, deps({ limites: compartidos }));
    const otra = await sesionPorCodigo('sofia@prueba.mx');
    for (let i = 0; i < 5; i++) expect((await post('/sign-in/email', { email: 'sofia@prueba.mx', password: `mala-${i}-xx` })).status).toBe(401);
    expect((await post('/sign-in/email', { email: 'sofia@prueba.mx', password: 'Reformer2026' })).status).toBe(429);
    await guardar(otra, 'Pilates2027', false, deps({ limites: compartidos }));
    expect((await post('/sign-in/email', { email: 'sofia@prueba.mx', password: 'Pilates2027' })).status).toBe(200);
  });
});

describe('Tu cuenta: pedir y confirmar el código (casos 5 a 7)', () => {
  const mismaIp = () => new Headers({ 'x-real-ip': '10.5.5.5' });
  const alumnaDe = async (email: string) => {
    const hoy = await sesionPorCodigo(email);
    return { hoy, alumna: { id: hoy.alumnaId, email } };
  };

  it('5. el sexto en 15 minutos da DEMASIADOS_CODIGOS y no manda correo; el correo dice crear o cambiar', async () => {
    const { alumna } = await alumnaDe('sofia@prueba.mx');
    await db.delete(studentRateLimit); // sin contar el de entrar
    const d = deps();
    emailSpy.mockClear();
    await pedirCodigoContrasena(d, { alumna, headers: mismaIp() });
    expect(emailSpy.mock.calls.at(-1)![0].text).toContain('crear tu contraseña');
    for (let i = 0; i < 4; i++) await pedirCodigoContrasena(d, { alumna, headers: mismaIp() });
    const enviados = emailSpy.mock.calls.length;
    await expect(pedirCodigoContrasena(d, { alumna, headers: mismaIp() })).rejects.toMatchObject({ message: authMessage({ code: 'DEMASIADOS_CODIGOS' }) });
    expect(emailSpy.mock.calls.length).toBe(enviados);
    await conContrasena('ana@prueba.mx', 'Reformer2026');
    emailSpy.mockClear();
    await pedirCodigoContrasena(deps(), { alumna: { id: 'x', email: 'ana@prueba.mx' }, headers: mismaIp() });
    expect(emailSpy.mock.calls.at(-1)![0].text).toContain('cambiar tu contraseña');
  });

  async function pedir(alumna: { id: string; email: string }, d = deps()) {
    emailSpy.mockClear();
    await pedirCodigoContrasena(d, { alumna, headers: mismaIp() });
    return lastCode();
  }

  it('6. código mal, tres mal y el bueno ya no sirve, vencido, y el undécimo sin llamar al plugin', async () => {
    const { hoy, alumna } = await alumnaDe('sofia@prueba.mx');
    const d = deps();
    const bueno = await pedir(alumna, d);
    const malo = bueno === '000000' ? '111111' : '000000';
    const confirmar = (otp: string) => confirmarCodigoContrasena(d, { alumna, sessionId: hoy.sessionId, raw: { otp } });
    await expect(confirmar(malo)).rejects.toMatchObject({ message: authMessage({ code: 'INVALID_OTP' }), field: 'otp' });
    await expect(confirmar(malo)).rejects.toMatchObject({ message: authMessage({ code: 'INVALID_OTP' }), field: 'otp' });
    await expect(confirmar(malo)).rejects.toMatchObject({ message: authMessage({ code: 'INVALID_OTP' }), field: 'otp' });
    await expect(confirmar(bueno)).rejects.toMatchObject({ message: authMessage({ code: 'TOO_MANY_ATTEMPTS' }), field: 'otp' });

    const nuevo = await pedir(alumna, d);
    await db.update(studentVerification).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(studentVerification.identifier, 'forget-password-otp-sofia@prueba.mx'));
    await expect(confirmar(nuevo)).rejects.toMatchObject({ message: authMessage({ code: 'OTP_EXPIRED' }), field: 'otp' });

    const espia = vi.spyOn(auth.api, 'checkVerificationOTP');
    const d2 = deps({ limites: createContrasenaLimites() });
    const intenta = () => confirmarCodigoContrasena(d2, { alumna, sessionId: hoy.sessionId, raw: { otp: malo } });
    for (let i = 0; i < 10; i++) await expect(intenta()).rejects.toMatchObject({ field: 'otp' });
    expect(espia).toHaveBeenCalledTimes(10);
    await expect(intenta()).rejects.toMatchObject({ message: authMessage({ code: 'TOO_MANY_ATTEMPTS' }), field: 'otp' });
    expect(espia).toHaveBeenCalledTimes(10);
    espia.mockRestore();
  });

  it('7. el código de entrar no sirve como el de contraseña, ni al revés', async () => {
    const { hoy, alumna } = await alumnaDe('sofia@prueba.mx');
    const d = deps();
    const deEntrar = await askCode('sofia@prueba.mx');
    await expect(confirmarCodigoContrasena(d, { alumna, sessionId: hoy.sessionId, raw: { otp: deEntrar } })).rejects.toMatchObject({ message: authMessage({ code: 'INVALID_OTP' }), field: 'otp' });
    const deContrasena = await pedir(alumna, d);
    const res = await post('/sign-in/email-otp', { email: 'sofia@prueba.mx', otp: deContrasena });
    expect(res.status).toBe(400);
    expect(((await res.json()) as { code?: string }).code).toBe('INVALID_OTP');
  });

  it('8. lo que no es un código de 6 números, mandado directo a la acción, dice el texto de la app (nunca el de zod)', async () => {
    const { hoy, alumna } = await alumnaDe('sofia@prueba.mx');
    const d = deps();
    for (const raw of [{ otp: '12345' }, { otp: 123456 }, { otp: ['123456'] }, { otp: null }, {}, null, '123456']) {
      await expect(confirmarCodigoContrasena(d, { alumna, sessionId: hoy.sessionId, raw }), JSON.stringify(raw)).rejects.toMatchObject({ message: authMessage({ code: 'INVALID_OTP' }), field: 'otp' });
    }
  });
});

describe('revisarCorreoNuevo y revisarContrasenaNueva: casos 8 y 9', () => {
  const h = (ip: string) => new Headers({ 'x-real-ip': ip });

  it('8. cuenta por Google sin sesión y cuenta del estudio dan tiene-cuenta; el sexto del mismo correo y el límite de IP dan demasiadas', async () => {
    await db.insert(student).values({ id: 'g1', name: 'Gala', email: 'gala@prueba.mx', emailVerified: true });
    await db.insert(studentAccount).values({ id: 'ga1', accountId: 'g-123', providerId: 'google', userId: 'g1' });
    await db.insert(student).values({ id: 'e1', name: 'Estudio', email: 'estudio@prueba.mx' });
    const d = deps();
    expect(await revisarCorreoNuevo(d, { raw: { email: 'gala@prueba.mx' }, headers: h('10.6.0.1') })).toBe('tiene-cuenta');
    expect(await revisarCorreoNuevo(d, { raw: { email: 'estudio@prueba.mx' }, headers: h('10.6.0.2') })).toBe('tiene-cuenta');
    for (let i = 0; i < 4; i++) expect(await revisarCorreoNuevo(d, { raw: { email: 'libre@prueba.mx' }, headers: h(`10.6.1.${i}`) })).toBe('libre');
    expect(await revisarCorreoNuevo(d, { raw: { email: 'libre@prueba.mx' }, headers: h('10.6.1.9') })).toBe('libre');
    expect(await revisarCorreoNuevo(d, { raw: { email: 'libre@prueba.mx' }, headers: h('10.6.1.10') })).toBe('demasiadas');
    const d2 = deps({ limites: createContrasenaLimites() });
    for (let i = 0; i < 20; i++) await revisarCorreoNuevo(d2, { raw: { email: `u${i}@prueba.mx` }, headers: h('10.6.2.2') });
    expect(await revisarCorreoNuevo(d2, { raw: { email: 'otro@prueba.mx' }, headers: h('10.6.2.2') })).toBe('demasiadas');
  });

  it('9. corta, filtrada y, con el límite de IP agotado, regresa ok sin llamar al revisor', async () => {
    const d = deps();
    const ip = h('10.6.3.3');
    await expect(revisarContrasenaNueva(d, { raw: { password: 'luma1' }, headers: ip })).rejects.toMatchObject({ message: MUY_CORTA, field: 'password' });
    await expect(revisarContrasenaNueva(d, { raw: { password: 'pilates123' }, headers: ip })).rejects.toMatchObject({ message: FILTRADA, field: 'password' });
    const revisor = vi.fn(async () => 'limpia' as const);
    const d2 = deps({ revisar: revisor, limites: createContrasenaLimites() });
    for (let i = 0; i < 30; i++) expect(await revisarContrasenaNueva(d2, { raw: { password: 'Reformer2026' }, headers: ip })).toBe('ok');
    expect(revisor).toHaveBeenCalledTimes(30);
    expect(await revisarContrasenaNueva(d2, { raw: { password: 'Reformer2026' }, headers: ip })).toBe('ok');
    expect(revisor).toHaveBeenCalledTimes(30);
  });
});


describe('entrar con Google no deja pase (§14)', () => {
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');

  it('la vuelta de Google abre sesión y no escribe ningún pase de contraseña', async () => {
    const email = 'gala@prueba.mx';
    process.env.GOOGLE_CLIENT_ID = 'id-de-prueba';
    process.env.GOOGLE_CLIENT_SECRET = 'secreto-de-prueba';
    auth = createAlumnaAuth(db);
    const google = (await auth.$context).socialProviders.find((p) => p.id === 'google')!;
    const idToken = `${b64({ alg: 'none' })}.${b64({ sub: `g-${email}`, email, email_verified: true, name: 'Gala Prueba' })}.`;
    google.validateAuthorizationCode = async () => ({ accessToken: 'acceso', idToken });
    const started = await post('/sign-in/social', { provider: 'google', callbackURL: '/entrar' });
    const state = new URL(((await started.json()) as { url: string }).url).searchParams.get('state')!;
    const cookie = started.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
    const res = await auth.handler(
      new Request(`${BASE}${ALUMNA_AUTH_PATH}/callback/google?${new URLSearchParams({ state, code: 'codigo' })}`, { headers: { cookie, 'x-real-ip': '10.9.1.1' } }),
    );
    expect(res.headers.getSetCookie().some((c) => c.startsWith(`${ALUMNA_COOKIE_PREFIX}.session_token=`) && !/=;|Max-Age=0/i.test(c))).toBe(true);
    expect(await db.select().from(studentSession)).toHaveLength(1);
    const pases = (await db.select().from(studentVerification)).filter((v) => v.identifier.startsWith('contrasena:'));
    expect(pases).toEqual([]);
  });
});

it('«Cuándo» con la hora de Cancún', () => {
  expect(cuandoDeAhora(new Date('2026-12-16T01:12:00Z'))).toBe('Martes 15 de diciembre, 8:12 PM');
});
