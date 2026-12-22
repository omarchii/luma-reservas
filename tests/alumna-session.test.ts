import { inspect } from 'node:util';
import { eq, sql } from 'drizzle-orm';
import { notFound, redirect, unstable_rethrow } from 'next/navigation';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { setting, student, studentAccount, studentSession, studentVerification } from '@/db/schema';
import { ALUMNA_AUTH_PATH, SESSION_DAYS, createAlumnaAuth, type AlumnaAuth } from '@/lib/alumna-auth';
import { NO_SE_GUARDO } from '@/lib/alumna/contrasena-textos';
import { MUESTRA_YA_USADA, MuestraOtraCuentaError, muestraOtraCuenta } from '@/lib/booking/muestra';
import { DEFAULT_LEGAL_TEXTS, LEGAL_TEXTS_KEY } from '@/lib/legal/texts';
import { UserFacingError } from '@/lib/errors';
import { GENERIC_ERROR } from '@/lib/messages';
import { createTestDb } from './helpers/db';

// La sesión es la de verdad (Better Auth sobre una base en memoria); solo se reemplazan los encabezados de Next.
// redirect() y notFound() son los de Next: lanzan su error especial, que unstable_rethrow reconoce.
const state = vi.hoisted(() => ({ cookie: '', action: false, ruta: '' }));
const emailSpy = vi.hoisted(() => vi.fn(async (msg: { to: string; text: string }) => { void msg; }));
vi.mock('server-only', () => ({}));
vi.mock('@/lib/email', () => ({ sendEmail: emailSpy }));
vi.mock('next/headers', () => ({
  headers: async () =>
    new Headers({ ...(state.cookie ? { cookie: state.cookie } : {}), ...(state.action ? { 'next-action': 'abc123' } : {}), ...(state.ruta ? { 'x-alumna-ruta': state.ruta } : {}) }),
}));

/**
 * Que la promesa termine en un redirect() de Next hacia `path`. Es de Next si unstable_rethrow lo relanza; del formato
 * de su `digest` solo se busca la dirección.
 */
async function expectRedirect(p: Promise<unknown>, path: string) {
  const err = await p.then(
    () => { throw new Error('no redirigió'); },
    (e: unknown) => e,
  );
  expect(() => unstable_rethrow(err)).toThrow();
  expect(String((err as { digest?: unknown }).digest)).toContain(path);
}

const DAY = 86_400_000;

const BASE = 'http://reservas.localhost:3000';
// Con la versión de los textos que enseñó la pantalla, como la manda «¿Cómo te llamas?» (F10 de la revisión 5a).
const DATOS = { name: 'Sofía', lastName: 'Martínez', phone: '998 111 5530', birthDate: '1995-03-14', aceptaTerminos: true, versionVista: DEFAULT_LEGAL_TEXTS.version };
const g = globalThis as unknown as { __lumaDb?: Db; __lumaAlumnaAuth?: AlumnaAuth };

let db: Db;
let n = 0;

beforeAll(async () => {
  process.env.ALUMNA_HOST = 'reservas.localhost:3000';
});
afterAll(() => {
  g.__lumaDb = undefined;
  g.__lumaAlumnaAuth = undefined;
});

beforeEach(async () => {
  db = await createTestDb();
  g.__lumaDb = db;
  g.__lumaAlumnaAuth = createAlumnaAuth(db);
  state.cookie = '';
  state.action = false;
  state.ruta = '';
});

const { alumnaSessionId, getAlumna, getAlumnaYSesion, requireAlumna } = await import('@/lib/alumna/session');
const { runAlumnaAction, SESSION_CLOSED } = await import('@/lib/alumna/action');
const { saveProfileAction } = await import('@/app/alumna/_acciones/perfil');
const { entryStateAction } = await import('@/app/alumna/_acciones/entrada');
const { cerrarYaEntrasteAction, guardarContrasenaAction } = await import('@/app/alumna/_acciones/contrasena');
const { hojaYaEntraste } = await import('@/lib/alumna/contrasena-base');
const { saveHealthAction } = await import('@/app/alumna/_acciones/salud');
const { reservarAction } = await import('@/app/alumna/_acciones/horario');
const { markAllNoticesReadAction } = await import('@/app/alumna/_acciones/avisos');

function post(path: string, body: unknown) {
  n += 1;
  return g.__lumaAlumnaAuth!.handler(
    new Request(`${BASE}${ALUMNA_AUTH_PATH}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: BASE, 'x-real-ip': `10.2.0.${(n % 250) + 1}` },
      body: JSON.stringify(body),
    }),
  );
}

/** Entra con un código, como en la pantalla, y deja su cookie para las siguientes «peticiones». */
async function enter(email = 'sofia@prueba.mx', extra: Record<string, unknown> = {}) {
  await post('/email-otp/send-verification-otp', { email, type: 'sign-in' });
  const otp = emailSpy.mock.calls.at(-1)![0].text.match(/\b\d{6}\b/)![0];
  const res = await post('/sign-in/email-otp', { email, otp, ...extra });
  expect(res.status).toBe(200);
  state.cookie = res.headers.get('set-cookie')!.split(';')[0];
  return (await db.select().from(student).where(eq(student.email, email)))[0].id;
}

function consoleSpies() {
  const spies = (['error', 'warn', 'log', 'info'] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => undefined));
  return {
    text: () => spies.flatMap((s) => s.mock.calls.flat()).map((a) => inspect(a, { depth: 5 })).join('\n'),
    restore: () => spies.forEach((s) => s.mockRestore()),
  };
}

describe('la alumna de la sesión', () => {
  it('sin sesión no hay nadie', async () => {
    expect(await getAlumna()).toBeNull();
    // Sin una pantalla a la que regresar, a Entrar sola (al terminar, el horario).
    await expectRedirect(requireAlumna(), ';/entrar;');
  });

  /*
   * F7 de la revisión 5a (decisión del usuario, 2026-12-14): la liga del correo o del aviso abre Mis clases en un navegador
   * sin sesión; al entrar regresa ahí, no al horario. Las siete pantallas que piden cuenta con requireAlumna.
   */
  it('sin sesión, a Entrar con a dónde iba; al entrar regresa ahí', async () => {
    const pantallas = ['/mis-clases', '/mis-clases/cambiar/b1', '/mis-clases/cambiar/b1/c2', '/mis-clases/camino', '/mis-clases/camino/lista', '/congelar', '/cuenta', '/cuenta/datos', '/cuenta/salud', '/mis-clases?dia=2026-12-14#hoy', '/comprar?paquete=12'];
    for (const ruta of pantallas) {
      state.ruta = ruta;
      await expectRedirect(requireAlumna(), `;/entrar?volver=${encodeURIComponent(ruta)};`);
    }
    // Lo de Next (`_rsc`) no viaja en la dirección.
    state.ruta = '/cuenta?_rsc=1x2y';
    await expectRedirect(requireAlumna(), `;/entrar?volver=${encodeURIComponent('/cuenta')};`);
    // Nada fuera de la app ni de regreso a Entrar: a Entrar sola, y de ahí al horario.
    for (const ruta of ['//otro.mx', '/\\otro.mx', 'https://otro.mx', '/%2e%2e//otro.mx', '/entrar?volver=/cuenta', '/api/alumna/x', '/panel', '/', '']) {
      state.ruta = ruta;
      await expectRedirect(requireAlumna(), ';/entrar;');
    }
    // Ya con sesión, Entrar la regresa a la pantalla de la liga.
    await enter();
    expect(await saveProfileAction(DATOS)).toEqual({ ok: true, data: undefined });
    await db.update(student).set({ healthAskedAt: new Date() });
    const { default: EntrarPage } = await import('@/app/alumna/entrar/page');
    await expectRedirect(EntrarPage({ searchParams: Promise.resolve({ volver: '/mis-clases' }) }), ';/mis-clases;');
    // La liga del sitio web a comprar: llega con su paquete.
    await expectRedirect(EntrarPage({ searchParams: Promise.resolve({ volver: '/comprar?paquete=12' }) }), ';/comprar?paquete=12;');
    await expectRedirect(EntrarPage({ searchParams: Promise.resolve({ volver: 'https://otro.mx' }) }), ';/;');
  });

  it('con sesión la lee de la base, con el paso que le falta', async () => {
    const id = await enter();
    expect(await getAlumna()).toMatchObject({ id, email: 'sofia@prueba.mx', firstTime: { key: 'datos', n: 1, of: 2 } });
  });

  it('el id de la sesión de esta petición, el mismo que está en la base', async () => {
    expect(await alumnaSessionId()).toBeNull();
    const id = await enter();
    const [s] = await db.select().from(studentSession).where(eq(studentSession.userId, id));
    expect(await alumnaSessionId()).toBe(s.id);
  });

  it('una cuenta desactivada deja de ser alguien en la siguiente petición, aunque su sesión siga en la base', async () => {
    const id = await enter();
    expect(await getAlumna()).not.toBeNull();
    await db.update(student).set({ active: false }).where(eq(student.id, id));
    expect(await getAlumna()).toBeNull();
    await expectRedirect(requireAlumna(), '/entrar');
    expect(await runAlumnaAction(async () => 'hecho', { allowIncomplete: true })).toEqual({ ok: false, message: SESSION_CLOSED });
    expect(await entryStateAction()).toBeNull();
  });

  it('mientras le falte un paso de la primera vez, las pantallas con cuenta la mandan a Entrar', async () => {
    await enter();
    await expectRedirect(requireAlumna(), ';/entrar;');
    expect(await saveProfileAction(DATOS)).toEqual({ ok: true, data: undefined });
    await expectRedirect(requireAlumna(), ';/entrar;'); // falta Conócete
    await db.update(student).set({ healthAskedAt: new Date() });
    expect(await requireAlumna()).toMatchObject({ name: 'Sofía', firstTime: null });
  });

  it('con la primera vez a medias y una liga a Mis clases: primero sus pasos en Entrar, y al terminar de regreso ahí (F7)', async () => {
    await enter();
    state.ruta = '/mis-clases';
    const volver = `;/entrar?volver=${encodeURIComponent('/mis-clases')};`;
    await expectRedirect(requireAlumna(), volver);
    // Entrar no la deja pasar: abre su paso y guarda a dónde iba para el final.
    const { default: EntrarPage } = await import('@/app/alumna/entrar/page');
    const conPasos = (await EntrarPage({ searchParams: Promise.resolve({ volver: '/mis-clases' }) })) as { props: Record<string, unknown> };
    expect(conPasos.props).toMatchObject({ next: '/mis-clases', start: { step: { key: 'datos' } } });
    expect(await saveProfileAction(DATOS)).toEqual({ ok: true, data: undefined });
    await expectRedirect(requireAlumna(), volver); // falta Conócete
    const conocete = (await EntrarPage({ searchParams: Promise.resolve({ volver: '/mis-clases' }) })) as { props: Record<string, unknown> };
    expect(conocete.props).toMatchObject({ next: '/mis-clases', start: { step: { key: 'conocete' } } });
    await db.update(student).set({ healthAskedAt: new Date() });
    await expectRedirect(EntrarPage({ searchParams: Promise.resolve({ volver: '/mis-clases' }) }), ';/mis-clases;');
  });

  it('con la primera vez a medias, Términos y privacidad sí abre (las ligas de la casilla); lo demás la manda a Entrar', async () => {
    await enter();
    const { default: AppLayout } = await import('@/app/alumna/(app)/layout');
    for (const ruta of ['/cuenta/politicas', '/cuenta/politicas?ver=privacidad']) {
      state.ruta = ruta;
      // Sin armazón: solo la página.
      expect(await AppLayout({ children: 'la página' })).toBe('la página');
    }
    for (const ruta of ['/cuenta', '/cuenta/politicas/otra', '/mis-clases?ver=/cuenta/politicas']) {
      state.ruta = ruta;
      await expectRedirect(AppLayout({ children: null }), `/entrar?volver=${encodeURIComponent(ruta)}`);
    }
  });

  it('con Términos o Privacidad cambiados de fondo y sin aceptar, las pantallas con cuenta la mandan a aceptarlos (bloque 6)', async () => {
    await enter();
    expect(await saveProfileAction(DATOS)).toEqual({ ok: true, data: undefined });
    await db.update(student).set({ healthAskedAt: new Date() });
    expect(await requireAlumna()).toMatchObject({ firstTime: null, textosPendientes: false });
    const value = { ...DEFAULT_LEGAL_TEXTS, version: '2026-12-08', fondos: [{ documento: 'terminos', version: '2026-12-08', desde: '2026-12-08', cambiaron: ['Introducción'] }] };
    await db.insert(setting).values({ key: LEGAL_TEXTS_KEY, value }).onConflictDoUpdate({ target: setting.key, set: { value } });
    await expectRedirect(requireAlumna(), '/textos');
    // Las pantallas que leen con getAlumna también: el armazón de la app la manda ahí, y de regreso a donde iba.
    const { default: AppLayout } = await import('@/app/alumna/(app)/layout');
    await expectRedirect(AppLayout({ children: null }), '/textos');
    state.ruta = '/mis-clases';
    await expectRedirect(AppLayout({ children: null }), `/textos?volver=${encodeURIComponent('/mis-clases')}`);
    expect(await runAlumnaAction(async () => 'hecho')).toEqual({ ok: false, message: 'Primero acepta los textos que cambiaron.' });
    expect(await runAlumnaAction(async () => 'hecho', { allowTextosPendientes: true })).toEqual({ ok: true, data: 'hecho' });
  });
});

describe('la renovación de la sesión', () => {
  // En una página del servidor Better Auth renovaría la sesión en la base, pero la cookie no se puede escribir ahí:
  // la base diría 90 días más y la cookie se vencería. La cookie la renueva el navegador (RefreshAlumnaSession).
  it('en una página no se pide renovar; en una acción de servidor, sí', async () => {
    await enter();
    const spy = vi.spyOn(g.__lumaAlumnaAuth!.api, 'getSession');
    await getAlumna();
    expect(spy.mock.calls.at(-1)![0]).toMatchObject({ query: { disableRefresh: true } });
    state.action = true;
    await getAlumna();
    expect(spy.mock.calls.at(-1)![0]).not.toHaveProperty('query.disableRefresh', true);
    spy.mockRestore();
  });

  it('una sesión de hace días no se alarga en la base desde una página', async () => {
    const id = await enter();
    const old = new Date(Date.now() + (SESSION_DAYS - 3) * DAY);
    await db.update(studentSession).set({ expiresAt: old }).where(eq(studentSession.userId, id));
    expect(await getAlumna()).not.toBeNull();
    const [s] = await db.select().from(studentSession).where(eq(studentSession.userId, id));
    expect(s.expiresAt.getTime()).toBe(old.getTime());
  });

  it('desde una acción de servidor, sí (ahí la cookie sí se escribe)', async () => {
    const id = await enter();
    await db.update(studentSession).set({ expiresAt: new Date(Date.now() + (SESSION_DAYS - 3) * DAY) }).where(eq(studentSession.userId, id));
    state.action = true;
    expect(await getAlumna()).not.toBeNull();
    const [s] = await db.select().from(studentSession).where(eq(studentSession.userId, id));
    expect(Math.round((s.expiresAt.getTime() - Date.now()) / DAY)).toBe(SESSION_DAYS);
  });

  it('si su sesión se borra a media renovación (salió en otra pestaña), no hay nadie: no es una falla', async () => {
    const id = await enter();
    await db.update(studentSession).set({ expiresAt: new Date(Date.now() + (SESSION_DAYS - 3) * DAY) }).where(eq(studentSession.userId, id));
    const { internalAdapter } = await g.__lumaAlumnaAuth!.$context;
    const update = internalAdapter.updateSession;
    // Entre leer la sesión y renovarla, otra petición la borra: Better Auth responde 401.
    const spy = vi.spyOn(internalAdapter, 'updateSession').mockImplementation(async (...args) => {
      await db.delete(studentSession).where(eq(studentSession.userId, id));
      return update(...args);
    });
    state.action = true;
    const out = consoleSpies();
    let got: unknown;
    let logged: string;
    try {
      got = await getAlumna().catch((e: unknown) => e);
      logged = out.text();
      expect(spy).toHaveBeenCalled();
    } finally {
      out.restore();
      spy.mockRestore();
    }
    expect(got).toBeNull();
    expect(logged).not.toContain('no se pudo leer la sesión');
  });

  it('un error de Next (redirect, notFound) al leer la sesión sigue su camino', async () => {
    const spy = vi.spyOn(g.__lumaAlumnaAuth!.api, 'getSession').mockImplementationOnce(() => redirect('/otra'));
    try {
      await expectRedirect(getAlumna(), '/otra');
    } finally {
      spy.mockRestore();
    }
  });
});

describe('si la base falla al leer la sesión', () => {
  it('al registro no llega el token y el error que sigue no lo trae', async () => {
    await enter();
    const token = decodeURIComponent(state.cookie.split('=')[1]).split('.')[0];
    await db.execute(sql`alter table student_session rename column token to token_x`);
    const out = consoleSpies();
    const err = await getAlumna().then(
      () => null,
      (e: unknown) => e,
    );
    const logged = out.text();
    out.restore();
    expect(err).toBeInstanceOf(Error);
    expect(inspect(err, { depth: 5 })).not.toContain(token);
    expect(logged).toContain('42703');
    expect(logged).not.toContain(token);
  });
});

describe('las acciones de la alumna', () => {
  it('redirect() y notFound() dentro de una acción siguen siendo de Next, no un error genérico', async () => {
    await enter();
    await expectRedirect(runAlumnaAction(async () => redirect('/clase/1'), { allowIncomplete: true }), '/clase/1');
    const missing = await runAlumnaAction(async () => notFound(), { allowIncomplete: true }).then(
      () => { throw new Error('notFound() no llegó a Next'); },
      (e: unknown) => e,
    );
    expect(() => unstable_rethrow(missing)).toThrow();
  });

  it('sin sus datos completos solo corre la que los guarda', async () => {
    await enter();
    expect(await runAlumnaAction(async () => 'hecho')).toEqual({ ok: false, message: 'Primero completa tus datos.' });
    expect(await runAlumnaAction(async () => 'hecho', { allowIncomplete: true })).toEqual({ ok: true, data: 'hecho' });
  });

  /*
   * F8 de la revisión 5a: con sus datos guardados pero sin contestar Conócete, las pantallas la mandan a Entrar (layout y
   * requireAlumna); las acciones dicen lo mismo. Solo corren las del paso: Conócete › Guardar y volver a guardar sus datos.
   */
  it('con sus datos guardados pero sin Conócete, solo corren las de la primera vez: reservar no', async () => {
    const id = await enter();
    expect(await saveProfileAction(DATOS)).toEqual({ ok: true, data: undefined });
    expect(await getAlumna()).toMatchObject({ profileComplete: true, firstTime: { key: 'conocete' } });
    const espera = { ok: false, message: 'Primero completa tus datos.' };
    expect(await runAlumnaAction(async () => 'hecho')).toEqual(espera);
    expect(await reservarAction({ classId: 'x' })).toEqual(espera);
    expect(await markAllNoticesReadAction()).toEqual(espera);
    expect(await saveProfileAction(DATOS)).toEqual({ ok: true, data: undefined });
    expect(await saveHealthAction({ hasInjury: false, injury: '', pregnant: false, consent: true })).toEqual({ ok: true, data: undefined });
    expect((await db.select().from(student).where(eq(student.id, id)))[0].healthAskedAt).not.toBeNull();
    // Ya terminó la primera vez: lo demás corre.
    expect(await runAlumnaAction(async () => 'hecho')).toEqual({ ok: true, data: 'hecho' });
    expect(await markAllNoticesReadAction()).toEqual({ ok: true, data: 0 });
  });

  it('Conócete › Guardar tampoco corre antes de Tus datos', async () => {
    await enter();
    expect(await saveHealthAction({ hasInjury: false, injury: '', pregnant: false, consent: true })).toEqual({ ok: false, message: 'Primero completa tus datos.' });
  });

  it('un error para ella sale tal cual, con su campo', async () => {
    await enter();
    expect(await saveProfileAction({ ...DATOS, phone: '998 21' })).toEqual({ ok: false, message: 'A tu celular le faltan números: son 10.', field: 'phone' });
    // Sin la casilla de Términos (D-62), tampoco: el servidor no se fía de la pantalla.
    expect(await saveProfileAction({ ...DATOS, aceptaTerminos: false })).toEqual({ ok: false, message: 'Marca la casilla para crear tu cuenta.', field: 'aceptaTerminos' });
    expect(await getAlumna()).toMatchObject({ name: '', firstTime: { key: 'datos' } });
    expect(await runAlumnaAction(async () => { throw new UserFacingError('Ya no hay lugar.', 'lugar'); }, { allowIncomplete: true })).toEqual({ ok: false, message: 'Ya no hay lugar.', field: 'lugar' });
  });

  it('la muestra ya tomada con otra cuenta de su celular: a ella no le llega el nombre de esa cuenta', async () => {
    await enter();
    const otra = new MuestraOtraCuentaError({ id: 'x', nombre: 'Ana López' });
    // Aunque alguien le hubiera cambiado el texto, a la alumna le sale el suyo.
    otra.message = muestraOtraCuenta('Ana López');
    expect(await runAlumnaAction(async () => { throw otra; }, { allowIncomplete: true })).toEqual({ ok: false, message: MUESTRA_YA_USADA });
  });

  it('si la base falla al guardar sus datos, al registro no llega nada de lo que escribió', async () => {
    await enter();
    // Una regla que rechaza su celular: la base responde con un error que trae la consulta y sus valores.
    await db.execute(sql`alter table student add constraint prueba_falla check (phone is distinct from '+52 998 111 5530')`);
    const out = consoleSpies();
    const res = await saveProfileAction(DATOS);
    const logged = out.text();
    out.restore();
    expect(res).toEqual({ ok: false, message: GENERIC_ERROR });
    expect(logged).toContain('datos personales');
    expect(logged).toContain('23514');
    for (const v of ['Sofía', 'Martínez', '998 111 5530', '1995-03-14', 'sofia@prueba.mx']) expect(logged).not.toContain(v);
  });

  it('con datos de salud, solo el tipo de error', async () => {
    await enter();
    const out = consoleSpies();
    const res = await runAlumnaAction(async () => { throw new Error('lesión de rodilla'); }, { allowIncomplete: true, sensitive: true });
    const logged = out.text();
    out.restore();
    expect(res).toEqual({ ok: false, message: GENERIC_ERROR });
    expect(logged).not.toContain('rodilla');
  });
});

describe('guardar la contraseña sin sesión', () => {
  it('sin cookie: «No pudimos guardarla…» y nada escrito (spec, §5.7.1)', async () => {
    state.action = true;
    expect(await guardarContrasenaAction({ password: 'Reformer2026' })).toEqual({ ok: false, message: NO_SE_GUARDO });
    expect(await db.select().from(studentAccount)).toEqual([]);
  });

  it('con la sesión ya borrada (otro aparato cambió la contraseña): lo mismo, sin escribir ni gastar el pase', async () => {
    const id = await enter('sofia@prueba.mx');
    const pases = await db.select().from(studentVerification);
    await db.delete(studentSession).where(eq(studentSession.userId, id));
    state.action = true;
    expect(await guardarContrasenaAction({ password: 'Reformer2026' })).toEqual({ ok: false, message: NO_SE_GUARDO });
    expect(await db.select().from(studentAccount).where(eq(studentAccount.providerId, 'credential'))).toEqual([]);
    expect(await db.select().from(studentVerification)).toEqual(pases);
  });
});

describe('después de entrar', () => {
  it('dice qué paso le falta; con Google el nombre llega completo y se reparte', async () => {
    await enter('sofia@prueba.mx', { name: 'Sofía Martínez López' });
    expect(await entryStateAction()).toEqual({ step: { key: 'datos', name: 'Tus datos', n: 1, of: 2, pages: ['Tus datos'] }, email: 'sofia@prueba.mx', name: 'Sofía', lastName: 'Martínez López', phone: null, terminosAceptados: false });
  });

  it('manda el celular que ya tiene su cuenta (el de Acuity) solo a ella, y guardarlo sin tocarlo lo deja igual', async () => {
    const otra = await enter('ana@ejemplo.mx');
    await db.update(student).set({ phone: '+52 998 111 0001' }).where(eq(student.id, otra));
    const id = await enter('sofia@prueba.mx');
    expect(await entryStateAction()).toMatchObject({ email: 'sofia@prueba.mx', phone: null });
    for (const phone of ['+52 998 111 0001', '+1 305 555 0142']) {
      await db.update(student).set({ phone }).where(eq(student.id, id));
      const estado = await entryStateAction();
      expect(estado).toMatchObject({ step: { key: 'datos' }, phone });
      expect(await saveProfileAction({ ...DATOS, phone: estado!.phone! })).toEqual({ ok: true, data: undefined });
      expect((await db.select().from(student).where(eq(student.id, id)))[0].phone).toBe(phone);
      await db.update(student).set({ termsAcceptedAt: null }).where(eq(student.id, id));
    }
    // Sin sesión, nada.
    state.cookie = '';
    expect(await entryStateAction()).toBeNull();
  });

  it('con Google también le toca la casilla: llega con nombre, pero sin haber aceptado los Términos', async () => {
    const id = await enter('sofia@prueba.mx', { name: 'Sofía Martínez López' });
    // Aunque su cuenta ya trajera todo lo demás, sin aceptar sigue en Tus datos.
    await db.update(student).set({ lastName: 'Martínez', phone: '+52 998 111 5530', birthDate: '1995-03-14', healthAskedAt: new Date() }).where(eq(student.id, id));
    expect(await entryStateAction()).toMatchObject({ step: { key: 'datos' }, terminosAceptados: false });
    // Si ya aceptó y le falta un dato, se lo pide sin la casilla.
    await db.update(student).set({ termsAcceptedAt: new Date(), phone: null }).where(eq(student.id, id));
    expect(await entryStateAction()).toMatchObject({ step: { key: 'datos' }, terminosAceptados: true });
  });

  it('la hoja de la contraseña: con el alta pendiente no sale; ya completa y por código, «crear» una sola vez, en el armazón', async () => {
    const hoja = async () => {
      const yo = await getAlumnaYSesion();
      return yo ? hojaYaEntraste(db, { sessionId: yo.sessionId, alumnaId: yo.alumna.id }) : null;
    };
    const id = await enter('sofia@prueba.mx');
    expect(await entryStateAction()).toMatchObject({ step: { key: 'datos' } });
    expect(await hoja()).toBeNull();
    // El pase de esta sesión ya se descartó: aunque termine el alta, en esta sesión no sale.
    await db.update(student).set({ name: 'Sofía', lastName: 'Martínez', phone: '+52 998 111 5530', birthDate: '1995-03-14', healthAskedAt: new Date(), termsAcceptedAt: new Date() }).where(eq(student.id, id));
    expect(await entryStateAction()).toMatchObject({ step: null });
    expect(await hoja()).toBeNull();
    await enter('sofia@prueba.mx');
    expect(await entryStateAction()).not.toHaveProperty('contrasena');
    // Entrar todavía no la marca como ofrecida: se marca cuando el armazón la enseña (spec §3 y §5.2, T17-2).
    const ofrecida = async () => (await db.select({ v: student.passwordOfferedAt }).from(student).where(eq(student.id, id)))[0].v;
    expect(await ofrecida()).toBeNull();
    // Ya no la pinta Entrar: la abre el armazón de la app, en la página a la que iba, mientras dure el pase (recargar).
    expect(await hoja()).toBe('crear');
    expect(await ofrecida()).toBeInstanceOf(Date);
    expect(await hoja()).toBe('crear');
    // La ✕: ya no sale al recargar.
    state.action = true;
    await cerrarYaEntrasteAction();
    state.action = false;
    expect(await hoja()).toBeNull();
  });

  it('la ✕ de «Ya entraste» solo quita la marca de su propia sesión; sin sesión, nada', async () => {
    await enter('ana@prueba.mx');
    await db.update(student).set({ name: 'Ana', lastName: 'Ruiz', phone: '+52 998 111 5531', birthDate: '1995-03-14', healthAskedAt: new Date(), termsAcceptedAt: new Date() });
    await enter('ana@prueba.mx');
    await entryStateAction();
    const ana = (await getAlumnaYSesion())!;
    await enter('ana@prueba.mx'); // otro aparato: su marca no se toca
    state.action = true;
    await cerrarYaEntrasteAction();
    expect(await hojaYaEntraste(db, { sessionId: ana.sessionId, alumnaId: ana.alumna.id })).toBe('crear');
    state.cookie = '';
    await cerrarYaEntrasteAction();
    expect(await hojaYaEntraste(db, { sessionId: ana.sessionId, alumnaId: ana.alumna.id })).toBe('crear');
  });

  it('si la base falla al ver la hoja de la contraseña, sigue a donde iba sin la hoja (T17-3)', async () => {
    const id = await enter('eva@prueba.mx');
    await db.update(student).set({ name: 'Eva', lastName: 'Luna', phone: '+52 998 111 5532', birthDate: '1995-03-14', healthAskedAt: new Date(), termsAcceptedAt: new Date() }).where(eq(student.id, id));
    await enter('eva@prueba.mx');
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await db.execute(sql`alter table student_verification rename to student_verification_fuera`);
    let anotado = '';
    try {
      expect(await entryStateAction()).toMatchObject({ step: null, email: 'eva@prueba.mx' });
      anotado = error.mock.calls.flat().join(' ');
    } finally {
      await db.execute(sql`alter table student_verification_fuera rename to student_verification`);
      error.mockRestore();
    }
    expect(anotado).toContain('[alumna] no se pudo ver la hoja de la contraseña');
  });

  it('sin sesión, nada', async () => {
    expect(await entryStateAction()).toBeNull();
  });
});
