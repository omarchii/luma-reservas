import { randomUUID } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { student, studentSession } from '@/db/schema';
import { ALUMNA_AUTH_PATH, createAlumnaAuth, type AlumnaAuth } from '@/lib/alumna-auth';
import { authMessage } from '@/lib/alumna/auth-messages';
import { CODES_PER_STUDENT, SAME_EMAIL, confirmEmailChange, createEmailChangeLimiter, requestEmailChange } from '@/lib/alumna/email-change';
import { saveEmergencyContact } from '@/lib/alumna/contacto-emergencia';
import { getHealth, saveHealth, withdrawHealth } from '@/lib/alumna/health';
import { deliverPending } from '@/lib/avisos/entrega';
import { notifyStudent } from '@/lib/booking/core';
import { notices } from '@/lib/booking/notices';
import type { EmailMessage } from '@/lib/email/drivers';
import { UserFacingError } from '@/lib/errors';
import { createTestDb } from './helpers/db';

/*
 * Casos para romper el 2f-cuenta sin navegador: el cambio de correo (códigos, sesiones, los dos correos, el tope y
 * dos pestañas) y el borrado de los datos de salud. Los de navegador están en tests/e2e/casos-2f.alumna.ts.
 * Como en el 2d: un caso que pasa es un `it`; el que enseña un error va con `it.fails` y un comentario «ROMPE» (cuando
 * se arregle, la prueba se pone roja y se le quita el `.fails`); lo que la spec no deja claro va con `it.todo` y un
 * comentario «DUDA» (o «ROMPE», si es un error que aquí no se puede probar). La lista completa, con el porqué de cada
 * caso: research\revisiones\casos-2f-cuenta-2026-12-05.md (en luma-docs).
 */

vi.mock('server-only', () => ({}));
// El caso 8 mide a qué correo sale un aviso, no su vigencia: aquí todo aviso sirve una hora más (así «El estudio canceló
// tu clase», que sale siempre por correo, no necesita una clase de verdad).
vi.mock('@/lib/avisos/vigencia', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/avisos/vigencia')>()),
  deliverableUntil: async (_db: unknown, _n: unknown, now: Date) => new Date(now.getTime() + 3_600_000),
}));

const BASE = 'http://reservas.localhost:3000';
const VIEJO = 'sofia@prueba.mx';
const NUEVO = 'sofia.nueva@prueba.mx';
const OTRO = 'sofia.trabajo@prueba.mx';
const NO_COINCIDE = authMessage({ code: 'INVALID_OTP' });
const YA_NO_SIRVE = authMessage({ code: 'TOO_MANY_ATTEMPTS' });

type Mail = { to: string; subject: string; text: string; html?: string };
const emailSpy = vi.hoisted(() => vi.fn(async (msg: { to: string; subject: string; text: string; html?: string }) => { void msg; }));
vi.mock('@/lib/email', () => ({ sendEmail: emailSpy }));

let db: Db;
let auth: AlumnaAuth;
let n = 0;

beforeAll(() => {
  process.env.ALUMNA_HOST = 'reservas.localhost:3000';
});

beforeEach(async () => {
  db = await createTestDb();
  auth = createAlumnaAuth(db);
  emailSpy.mockReset();
  emailSpy.mockImplementation(async () => undefined);
});

/** Cada petición con su IP (el límite de Better Auth es por IP). */
function post(path: string, body: unknown, headers: Record<string, string> = {}) {
  n += 1;
  return auth.handler(
    new Request(`${BASE}${ALUMNA_AUTH_PATH}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Origin: BASE, 'x-real-ip': `10.3.${Math.floor(n / 250)}.${(n % 250) + 1}`, ...headers },
      body: JSON.stringify(body),
    }),
  );
}
const mails = (): Mail[] => emailSpy.mock.calls.map((c) => c[0]);
const lastMail = () => mails().at(-1)!;
const lastCode = () => lastMail().text.match(/\b\d{6}\b/)![0];
const otroCodigo = (code: string) => (code === '111111' ? '222222' : '111111');

/** Entra con código (un aparato más) y devuelve los encabezados de esa sesión, como los recibe una acción de servidor. */
async function enter(email: string): Promise<Headers> {
  expect((await post('/email-otp/send-verification-otp', { email, type: 'sign-in' })).status).toBe(200);
  const res = await post('/sign-in/email-otp', { email, otp: lastCode() });
  expect(res.status).toBe(200);
  return new Headers({ cookie: res.headers.get('set-cookie')!.split(';')[0], 'x-real-ip': '10.9.9.9' });
}

/** Sofía con su sesión: quién es (como `Alumna`) y sus encabezados. */
async function sofia(correo = VIEJO, nombre = 'Sofía') {
  const headers = await enter(correo);
  const [row] = await db.select().from(student).where(eq(student.email, correo));
  await db.update(student).set({ name: nombre }).where(eq(student.id, row.id));
  const sessionId = (await auth.api.getSession({ headers }))!.session.id;
  return { headers, sessionId, who: { id: row.id, email: correo, name: nombre } };
}

const correoDe = async (id: string) => (await db.select({ email: student.email }).from(student).where(eq(student.id, id)))[0].email;
const pedir = (s: Awaited<ReturnType<typeof sofia>>, newEmail: string, limiter = createEmailChangeLimiter()) => requestEmailChange(auth, db, limiter, { who: s.who, sessionId: s.sessionId, raw: { newEmail }, headers: s.headers });
const confirmar = (s: Awaited<ReturnType<typeof sofia>>, newEmail: string, otp: string) => confirmEmailChange(auth, db, { who: s.who, sessionId: s.sessionId, raw: { newEmail, otp }, headers: s.headers });

describe('cambiar el correo: el código', () => {
  // Caso 1. Toca «Enviarme otro código» con el primero todavía vivo (llegó tarde, o lo pidió dos veces). En su bandeja
  // quedan dos códigos: si el nuevo no sirviera se quedaría atorada, y si los dos sirvieran habría el doble de intentos.
  it('reenviar con un código vivo: el de antes ya no sirve, el nuevo sí, y probar el de antes no lo quema', async () => {
    const s = await sofia();
    const limiter = createEmailChangeLimiter();
    await pedir(s, NUEVO, limiter);
    const primero = lastCode();
    let segundo = primero;
    // Dos códigos al azar pueden salir iguales (uno en un millón): se pide otro.
    while (segundo === primero) {
      await pedir(s, NUEVO, limiter);
      segundo = lastCode();
    }
    await expect(confirmar(s, NUEVO, primero)).rejects.toMatchObject({ message: NO_COINCIDE, field: 'otp' });
    expect(await correoDe(s.who.id)).toBe(VIEJO);
    expect(await confirmar(s, NUEVO, segundo)).toEqual({ email: NUEVO });
    expect(await correoDe(s.who.id)).toBe(NUEVO);
  });

  // Caso 2. Se equivocó tres veces y el código murió: «Enviarme otro código» tiene que sacarla de ahí. Si los intentos
  // gastados se heredaran al código nuevo, no podría cambiar su correo hasta 10 minutos después.
  it('con el código agotado, pedir otro la saca del atasco: el nuevo empieza con sus tres intentos', async () => {
    const s = await sofia();
    const limiter = createEmailChangeLimiter();
    await pedir(s, NUEVO, limiter);
    const agotado = lastCode();
    for (let i = 0; i < 3; i++) await expect(confirmar(s, NUEVO, otroCodigo(agotado))).rejects.toMatchObject({ message: NO_COINCIDE });
    await expect(confirmar(s, NUEVO, agotado)).rejects.toMatchObject({ message: YA_NO_SIRVE, field: 'otp' });
    await pedir(s, NUEVO, limiter);
    const nuevo = lastCode();
    // Dos intentos malos con el nuevo no lo matan.
    for (let i = 0; i < 2; i++) await expect(confirmar(s, NUEVO, otroCodigo(nuevo))).rejects.toMatchObject({ message: NO_COINCIDE });
    expect(await confirmar(s, NUEVO, nuevo)).toEqual({ email: NUEVO });
  });

  // Caso 3. El código prueba que ESE correo es de ESA alumna. Si sirviera para otro correo o para otra cuenta, alguien
  // con cuenta podría poner un correo ajeno como suyo, ya «verificado»: la dueña de ese correo entraría después (con
  // código o con Google, que une por correo verificado) a la cuenta de otra persona.
  it('el código solo sirve a quien lo pidió y para el correo que escribió', async () => {
    const s = await sofia();
    const barbara = await sofia('barbara@prueba.mx', 'Bárbara');
    await pedir(s, NUEVO);
    const code = lastCode();
    // Con el código de NUEVO no se queda con OTRO.
    await expect(confirmar(s, OTRO, code)).rejects.toMatchObject({ message: NO_COINCIDE, field: 'otp' });
    // Bárbara, con el código que le llegó a Sofía, no se queda con el correo nuevo de Sofía.
    await expect(confirmar(barbara, NUEVO, code)).rejects.toMatchObject({ message: NO_COINCIDE, field: 'otp' });
    expect(await correoDe(s.who.id)).toBe(VIEJO);
    expect(await correoDe(barbara.who.id)).toBe('barbara@prueba.mx');
    // Y a Sofía su código le sigue sirviendo: los intentos de arriba no eran contra el suyo.
    expect(await confirmar(s, NUEVO, code)).toEqual({ email: NUEVO });
  });
});

describe('cambiar el correo: las sesiones', () => {
  // Caso 4. Dejó su sesión abierta en un aparato que ya no es suyo (o se la robaron) y ahí alguien pide cambiar el
  // correo. Ella, desde su celular, toca «Cerrar en todos mis dispositivos». El código que ya salió no debe servir
  // con la sesión cerrada: si sirviera, perdería la cuenta aun después de cerrar todo.
  it('«Cerrar en todos mis dispositivos» entre pedir y confirmar: con la sesión cerrada el correo no cambia ni sale el aviso', async () => {
    const ajeno = await sofia();
    const suCelular = await enter(VIEJO);
    await pedir(ajeno, NUEVO);
    const code = lastCode();
    await auth.api.revokeSessions({ headers: suCelular });
    expect(await db.select().from(studentSession).where(eq(studentSession.userId, ajeno.who.id))).toHaveLength(0);
    emailSpy.mockClear();
    await expect(confirmar(ajeno, NUEVO, code)).rejects.toBeDefined();
    await expect(pedir(ajeno, OTRO)).rejects.toBeDefined();
    expect(await correoDe(ajeno.who.id)).toBe(VIEJO);
    expect(emailSpy).not.toHaveBeenCalled();
  });

  // Caso 5. Cambia el correo en la computadora; en el celular tiene la sesión abierta. La spec no cierra las demás
  // sesiones (solo «Cerrar en todos»): el celular sigue dentro, en la misma cuenta, y ya ve el correo nuevo.
  it('la sesión de su otro aparato sigue abierta después del cambio y ya trae el correo nuevo', async () => {
    const compu = await sofia();
    const celular = await enter(VIEJO);
    await pedir(compu, NUEVO);
    await confirmar(compu, NUEVO, lastCode());
    const s = await auth.api.getSession({ headers: celular });
    expect(s?.user).toMatchObject({ id: compu.who.id, email: NUEVO, emailVerified: true });
    // La de la computadora también sigue (su cookie de antes vale: el token no cambia).
    expect((await auth.api.getSession({ headers: compu.headers }))?.user.email).toBe(NUEVO);
  });

  // Caso 6. Lo que vale el cambio: al día siguiente entra en otro aparato con el correo nuevo y llega a SU cuenta.
  it('después del cambio, con el correo nuevo entra a la misma cuenta, no a una nueva', async () => {
    const s = await sofia();
    await pedir(s, NUEVO);
    await confirmar(s, NUEVO, lastCode());
    const otroAparato = await enter(NUEVO);
    expect((await auth.api.getSession({ headers: otroAparato }))?.user.id).toBe(s.who.id);
    expect(await db.select().from(student)).toHaveLength(1);
  });

  // Era una DUDA: después del cambio el correo de antes queda libre y Entrar crea la cuenta si el correo no existe; si
  // por costumbre (o porque el navegador se lo autocompleta) entra con el de antes, queda en una cuenta nueva y vacía.
  // Decidido por el usuario el 2026-12-05 (spec 2A, sección 11): el aviso que llega al correo de antes se lo dice.
  // Entrar sigue sin saber nada del correo de antes.
  it('el aviso al correo de antes le dice que con ese correo se crearía una cuenta aparte', async () => {
    const s = await sofia();
    await pedir(s, NUEVO);
    await confirmar(s, NUEVO, lastCode());
    const aviso = lastMail();
    expect(aviso.to).toBe(VIEJO);
    expect(aviso.text).toContain('Si entras con este, se crea una cuenta aparte.');
    expect(aviso.html).toContain('Si entras con este, se crea una cuenta');
    // Y sigue sin decir cuál es el nuevo (caso 7).
    expect(`${aviso.text}
${aviso.html}`).not.toContain(NUEVO);
  });
});

describe('cambiar el correo: lo que llega a cada correo', () => {
  // Caso 7. Los dos correos de la spec, mirados en el flujo entero y no plantilla por plantilla: al nuevo (que pudo
  // escribir mal y ser de un extraño) no le llega ni su nombre ni su correo de antes; al de antes (que pudo quedar en
  // manos de otra persona) no le llega cuál es el nuevo, y sí que lo demás sigue igual.
  it('al nuevo, el código sin su nombre ni su correo de antes; al de antes, el aviso sin el correo nuevo', async () => {
    const s = await sofia(VIEJO, 'Sofía Guadalupe');
    emailSpy.mockClear();
    await pedir(s, NUEVO);
    await confirmar(s, NUEVO, lastCode());
    expect(mails().map((m) => m.to)).toEqual([NUEVO, VIEJO]);
    const [codigo, aviso] = mails();
    const todo = (m: Mail) => `${m.subject}\n${m.text}\n${m.html ?? ''}`;
    expect(todo(codigo)).not.toContain('Guadalupe');
    expect(todo(codigo)).not.toContain(VIEJO);
    expect(aviso.subject).toBe('Cambió el correo de tu cuenta');
    expect(todo(aviso)).not.toContain(NUEVO);
    expect(aviso.text).toContain('Tus clases y tu paquete siguen igual.');
  });

  // Caso 8. El correo de antes ya no es suyo (por eso lo cambió). Un aviso que se le manda después, y uno que ya
  // estaba en fila desde antes del cambio, tienen que salir al correo nuevo: si no, sus avisos de clase los lee otra persona.
  it('los avisos por correo, también el que ya estaba en fila, salen al correo nuevo', async () => {
    // Desde la crítica del panel (F8) la pausa ya no va por correo: «El estudio canceló tu clase» sí, siempre.
    const cancelada = () => notices.claseCancelada(randomUUID(), { when: 'Mié 25 nov · 6:00 PM', time: '6:00 PM', coach: 'Gaby' });
    const s = await sofia();
    await notifyStudent(db, s.who.id, cancelada());
    await pedir(s, NUEVO);
    await confirmar(s, NUEVO, lastCode());
    await notifyStudent(db, s.who.id, cancelada());
    const enviados: EmailMessage[] = [];
    await deliverPending(db, new Date(), {
      sendEmail: async (m) => {
        enviados.push(m);
      },
      push: null,
      origin: 'https://reservas.lumapilates.mx',
      assetsBase: 'https://app.lumapilates.mx/correo',
      emailGapMs: 0,
    });
    expect(enviados.map((m) => m.to)).toEqual([NUEVO, NUEVO]);
  });
});

describe('cambiar el correo: el tope de códigos', () => {
  // Caso 9. Antes de atinarle escribe varias veces su mismo correo o uno al que le falta algo. Eso no manda nada, así
  // que no debe gastar el tope: si lo gastara, se quedaría 15 minutos sin poder cambiarlo por puros errores de dedo.
  it('equivocarse al escribirlo (su mismo correo, uno a medias) no gasta el tope', async () => {
    const s = await sofia();
    const limiter = createEmailChangeLimiter();
    for (let i = 0; i < CODES_PER_STUDENT + 2; i++) {
      await expect(pedir(s, ` ${VIEJO.toUpperCase()} `, limiter)).rejects.toMatchObject({ message: SAME_EMAIL });
      await expect(pedir(s, 'sofia.nueva@prueba', limiter)).rejects.toBeInstanceOf(UserFacingError);
    }
    emailSpy.mockClear();
    for (let i = 0; i < CODES_PER_STUDENT; i++) await pedir(s, NUEVO, limiter);
    expect(emailSpy).toHaveBeenCalledTimes(CODES_PER_STUDENT);
  });

  // Caso 10. Llegó al tope con un código todavía vivo en su bandeja: el aviso de «espera unos minutos» no debe
  // matar ese código. Con él todavía cambia su correo.
  it('al topar, el último código que le llegó sigue sirviendo', async () => {
    const s = await sofia();
    const limiter = createEmailChangeLimiter();
    for (let i = 0; i < CODES_PER_STUDENT; i++) await pedir(s, NUEVO, limiter);
    const ultimo = lastCode();
    await expect(pedir(s, NUEVO, limiter)).rejects.toMatchObject({ message: authMessage({ code: 'DEMASIADOS_CODIGOS' }) });
    expect(await confirmar(s, NUEVO, ultimo)).toEqual({ email: NUEVO });
  });
});

describe('cambiar el correo: dos pestañas', () => {
  // Caso 11. En una pestaña pide el código para un correo y en otra para otro (dudó cuál usar). Cada código vale para
  // su correo y pedir el segundo no mata el primero; gana el último que confirma, y el aviso de ese último cambio le
  // llega al correo que tenía en ese momento.
  it('pide para dos correos: cada código sigue vivo; el último que confirma es el que queda', async () => {
    const s = await sofia();
    const limiter = createEmailChangeLimiter();
    await pedir(s, NUEVO, limiter);
    const paraNuevo = lastCode();
    await pedir(s, OTRO, limiter);
    const paraOtro = lastCode();
    expect(await confirmar(s, NUEVO, paraNuevo)).toEqual({ email: NUEVO });
    // La segunda pestaña confirma después: la acción lee quién es de la base, ya con el correo nuevo.
    const ahora = { ...s, who: { ...s.who, email: NUEVO } };
    expect(await confirmar(ahora, OTRO, paraOtro)).toEqual({ email: OTRO });
    expect(await correoDe(s.who.id)).toBe(OTRO);
    expect(lastMail()).toMatchObject({ to: NUEVO, subject: 'Cambió el correo de tu cuenta' });
  });

  // Caso 12. Tiene la hoja del código abierta en dos pestañas para el mismo correo nuevo. Confirma en una; en la otra
  // escribe el mismo código. Su correo YA es ese y Better Auth contesta «Email is the same», sin código: antes salía
  // «Algo salió mal» bajo las casillas. Ahora `toUserError` (src/lib/alumna/email-change.ts) lo reconoce y dice
  // «Ese ya es tu correo.», como el primer paso (arreglado el 2026-12-05).
  it('confirmar en la otra pestaña el correo que ya quedó dice «Ese ya es tu correo.»', async () => {
    const s = await sofia();
    await pedir(s, NUEVO);
    const code = lastCode();
    await confirmar(s, NUEVO, code);
    const ahora = { ...s, who: { ...s.who, email: NUEVO } };
    await expect(confirmar(ahora, NUEVO, code)).rejects.toMatchObject({ message: SAME_EMAIL, field: 'otp' });
    await expect(confirmar(ahora, NUEVO, code)).rejects.toBeInstanceOf(UserFacingError);
    expect(await correoDe(s.who.id)).toBe(NUEVO);
  });
});

describe('borrar mis datos de salud', () => {
  const LESION_1 = 'Hernia lumbar L5 MARCA-UNO';
  const LESION_2 = 'Esguince de tobillo MARCA-DOS';
  const CONTACTO = 'Laura CONTACTO-MARCA';
  const salud = (injury: string) => ({ hasInjury: true, injury, pregnant: true, consent: true });

  /** Todo lo que hay en la base, tabla por tabla, como texto. */
  async function todaLaBase(): Promise<Map<string, string>> {
    const tablas = (await db.execute(sql`select table_name from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE'`)).rows as { table_name: string }[];
    const out = new Map<string, string>();
    for (const { table_name } of tablas) {
      const filas = (await db.execute(sql`select coalesce(json_agg(t)::text, '') as todo from ${sql.identifier(table_name)} t`)).rows as { todo: string }[];
      out.set(table_name, filas[0].todo);
    }
    return out;
  }

  // Caso 13. «No se pueden recuperar», dice la pregunta. Guardó una lesión, la corrigió por otra y luego borró: ninguna
  // de las dos puede quedar en ninguna tabla (ni en la de salud, ni en avisos, bitácora o lo que se sume después), y lo
  // de embarazo tampoco. El contacto de emergencia vive en `student` y no se toca.
  it('después de borrar, ni la lesión de ahora ni la de antes quedan en ninguna tabla; el contacto sí, solo en student', async () => {
    const id = randomUUID();
    await db.insert(student).values({ id, name: 'Sofía', email: VIEJO });
    await saveEmergencyContact(db, id, { emergencyName: CONTACTO, emergencyPhone: '998 112 2244' }, new Date('2026-11-25T15:00:00Z'));
    await saveHealth(db, id, salud(LESION_1), new Date('2026-11-25T15:00:00Z'));
    await saveHealth(db, id, salud(LESION_2), new Date('2026-11-26T15:00:00Z'));
    // La prueba sí encuentra lo guardado (si no, lo de abajo no probaría nada).
    expect([...(await todaLaBase())].filter(([, todo]) => todo.includes('MARCA-DOS')).map(([t]) => t)).toEqual(['student_health']);
    expect(await withdrawHealth(db, id, new Date('2026-12-02T15:00:00Z'))).toBe(true);
    const base = await todaLaBase();
    const conLesion = [...base].filter(([, todo]) => todo.includes('MARCA-UNO') || todo.includes('MARCA-DOS')).map(([t]) => t);
    expect(conLesion).toEqual([]);
    expect([...base].filter(([, todo]) => todo.includes('CONTACTO-MARCA')).map(([t]) => t)).toEqual(['student']);
    const fila = JSON.parse(base.get('student_health')!)[0];
    expect(fila).toMatchObject({ has_injury: null, injury: '', pregnant: null });
    expect(await getHealth(db, id)).toMatchObject({ hasInjury: null, injury: '', pregnant: null, consentAt: null });
  });

  // DUDA (para el usuario y las dueñas). La base tiene respaldo a un punto en el tiempo (Railway): lo borrado sigue en
  // los respaldos hasta que venzan. La pregunta dice «No se pueden recuperar»; el aviso de privacidad debería decir
  // cuánto tardan en salir de los respaldos, y nadie debe restaurar la salud de una alumna desde ahí.
  it.todo('DUDA: lo borrado sigue en los respaldos de la base hasta que vencen');

  // DUDA. Hoy nadie del equipo lee la salud (la ficha de la alumna y la lista de la coach son de la 2B). Cuando existan:
  // que usen solo `getHealth` (ya lo cuida tests/alumna-health.test.ts) y que una ficha abierta ANTES del borrado no
  // siga enseñando la lesión (lectura en cada vista, sin copia en la reserva ni en la lista de la clase).
  it.todo('DUDA (2B): la coach deja de ver lo borrado también en una ficha o lista que ya tenía abierta');
});

describe('«Escríbenos» sin WhatsApp en los datos del estudio', () => {
  // Caso 29. Sin WhatsApp en los datos del estudio, Mis datos pinta «¿Quieres borrar tu cuenta? Escríbenos» con
  // «Escríbenos» como texto suelto, sin liga (src/app/alumna/(app)/cuenta/datos/mis-datos-vista.tsx), y junto a «Ese
  // correo ya tiene una cuenta en LÜMA. Si es tuyo, escríbenos y lo vemos.» no sale nada
  // (src/app/alumna/(app)/cuenta/datos/hoja-correo.tsx). Se deja así (decidido por el usuario el 2026-12-05): el panel
  // exige el WhatsApp al guardar «Datos del estudio», así que solo pasa con la base sin sembrar o con la fila de contacto
  // dañada. Queda anotado por si algún día el WhatsApp deja de ser obligatorio: entonces tendría que ofrecer el correo o
  // el teléfono del estudio (`loadStudioContact` ya los trae), como Escríbenos (lectura 7 del plan), o no pintar la frase.
  it.todo('sin WhatsApp, «¿Quieres borrar tu cuenta? Escríbenos» queda sin liga (se deja así: el panel exige el WhatsApp)');
});
