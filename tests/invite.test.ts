import { eq } from 'drizzle-orm';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { account, user, verification } from '@/db/schema';
import { requestEmailChange } from '@/lib/accounts/email-change';
import { INVITACION_NO_SALIO, createMember, insertMember, listMembers, resendInvite, setMemberActive, volverAInvitar } from '@/lib/accounts/service';
import { createAuth, type Auth } from '@/lib/auth';
import type { EmailMessage } from '@/lib/email/drivers';
import { createInviteSender } from '@/lib/invite';
import { findResetLinkPerson } from '@/lib/reset-link';
import { syncCatalog } from '@/lib/permissions/service';
import { createTestDb, makeMember } from './helpers/db';

vi.mock('server-only', () => ({}));
// El correo que manda Better Auth: de mentira, y con `falla` truena como el proveedor, con el correo en el error.
const correo = vi.hoisted(() => ({ falla: false }));
vi.mock('@/lib/email', async (orig) => ({
  ...(await orig<typeof import('@/lib/email')>()),
  sendEmail: async (msg: { to: string }) => {
    if (correo.falla) throw Object.assign(new Error(`No se pudo mandar a ${msg.to}`), { status: 500, params: [msg.to] });
  },
}));
const { leerCuentaPersona } = await import('@/app/panel/usuarios/[id]/leer-cuenta');

const BASE = 'http://localhost:3000';
const linkOf = (text: string) => text.match(/\S*reset-password\/\S+/)![0];
let db: Db;
let auth: Auth;
const sent: EmailMessage[] = [];
const send = vi.fn(async (msg: EmailMessage) => { sent.push(msg); });

beforeAll(() => {
  process.env.BETTER_AUTH_URL = BASE;
});

beforeEach(async () => {
  db = await createTestDb();
  await syncCatalog(db);
  auth = createAuth(db);
  sent.length = 0;
  send.mockClear();
});

function tokenFrom(url: string) {
  const m = url.match(/\/api\/auth\/reset-password\/([A-Za-z0-9]{24})\?callbackURL=%2Fponer-contrasena$/);
  expect(m, url).not.toBeNull();
  return m![1];
}

describe('sendInvite', () => {
  it('manda la bienvenida con un enlace que Better Auth acepta para poner contraseña', async () => {
    const id = await insertMember(db, { name: 'Gaby', email: 'gaby@correo.mx', role: 'coach' }, null);
    await createInviteSender({ db, auth, send })('GABY@correo.mx ');

    expect(sent).toHaveLength(1);
    expect(sent[0].to).toBe('gaby@correo.mx');
    expect(sent[0].subject).toBe('Ya eres parte del equipo de LÜMA');
    const url = linkOf(sent[0].text);
    expect(url.startsWith(`${BASE}/api/auth/reset-password/`)).toBe(true);
    const token = tokenFrom(url);

    await auth.api.resetPassword({ body: { token, newPassword: 'gaby-nueva-123' } });
    const [u] = await db.select().from(user).where(eq(user.id, id));
    expect(u.emailVerified).toBe(true);
    const accounts = await db.select().from(account).where(eq(account.userId, id));
    expect(accounts).toMatchObject([{ providerId: 'credential', accountId: id }]);

    const res = await auth.api.signInEmail({ body: { email: 'gaby@correo.mx', password: 'gaby-nueva-123' } });
    expect(res.user.id).toBe(id);
  });

  it('a quien ya tiene contraseña le manda el texto de cambio', async () => {
    const id = await insertMember(db, { name: 'Gaby', email: 'gaby@correo.mx', role: 'coach' }, null);
    await db.update(user).set({ emailVerified: true }).where(eq(user.id, id));
    await createInviteSender({ db, auth, send })('gaby@correo.mx');
    expect(sent[0].subject).toBe('Cambia tu contraseña de LÜMA');
  });

  it('avisa si el correo no sale', async () => {
    await insertMember(db, { name: 'Gaby', email: 'gaby@correo.mx', role: 'coach' }, null);
    const failing = async () => { throw new Error('Resend respondió 500'); };
    await expect(createInviteSender({ db, auth, send: failing })('gaby@correo.mx')).rejects.toThrow('Resend respondió 500');
  });

  it('no manda nada a quien no existe o está desactivada', async () => {
    const sendInvite = createInviteSender({ db, auth, send });
    await expect(sendInvite('nadie@correo.mx')).rejects.toThrow('No encontramos a esa persona.');
    const id = await insertMember(db, { name: 'Gaby', email: 'gaby@correo.mx', role: 'coach' }, null);
    await db.update(user).set({ active: false }).where(eq(user.id, id));
    await expect(sendInvite('gaby@correo.mx')).rejects.toThrow('Primero reactiva a esta persona.');
    expect(send).not.toHaveBeenCalled();
  });

  it('el enlace se guarda con hash, no en texto', async () => {
    await insertMember(db, { name: 'Gaby', email: 'gaby@correo.mx', role: 'coach' }, null);
    await createInviteSender({ db, auth, send })('gaby@correo.mx');
    const token = tokenFrom(linkOf(sent[0].text));
    const rows = await db.select().from(verification);
    expect(rows).toHaveLength(1);
    expect(rows[0].identifier).not.toContain(token);
    expect(rows[0].identifier.startsWith('reset-password:')).toBe(false);
  });

  it('reenviar borra el enlace anterior (también con hash)', async () => {
    await insertMember(db, { name: 'Gaby', email: 'gaby@correo.mx', role: 'coach' }, null);
    const sender = createInviteSender({ db, auth, send });
    await sender('gaby@correo.mx');
    await sender('gaby@correo.mx');
    expect(await db.select().from(verification)).toHaveLength(1);
  });
});

// Un enlace guardado cuyo correo no salió haría que su cuenta dijera «La invitación se mandó hoy». Con el mandadero de verdad.
describe('si el correo de la invitación no sale, no queda como mandada', () => {
  const CORREO = 'gaby@correo.mx';
  const falla = async (msg: EmailMessage) => {
    throw Object.assign(new Error(`Resend respondió 500 a ${msg.to}`), { params: [msg.to] });
  };
  const bien = () => ({ sendInvite: createInviteSender({ db, auth, send }) });
  const mal = () => ({ sendInvite: createInviteSender({ db, auth, send: falla }) });
  const enlaces = (id: string) => db.select().from(verification).where(eq(verification.value, id));
  type Gerencia = Awaited<ReturnType<typeof makeMember>>;
  let gerencia: Gerencia;
  let registro: ReturnType<typeof vi.spyOn>;
  const dice = async (id: string) => (await leerCuentaPersona(db, gerencia, id))?.cuenta;

  beforeEach(async () => {
    gerencia = await makeMember(db, { name: 'Ximena' });
    registro = vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    // Nunca el correo de nadie en el registro del servidor.
    expect(JSON.stringify(registro.mock.calls)).not.toContain('@correo.mx');
    registro.mockRestore();
  });

  it('en la lista y en su cuenta: nunca salió, salió, venció y la nueva falló', async () => {
    const salio = async (id: string) => {
      const enLista = (await listMembers(db)).find((m) => m.id === id)?.invitationSent;
      expect((await dice(id))?.invitacion !== null).toBe(enLista); // las dos dicen lo mismo
      return enLista;
    };
    const { id } = await createMember(db, gerencia, { name: 'Gaby', email: CORREO, role: 'coach' }, mal());
    expect(await salio(id)).toBe(false);
    await resendInvite(db, gerencia, id, bien());
    expect(await salio(id)).toBe(true);
    await expect(resendInvite(db, gerencia, id, mal())).rejects.toThrow();
    expect(await salio(id)).toBe(true); // la de antes sí le llegó
    await db.update(verification).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(verification.value, id));
    await findResetLinkPerson(db, auth, 'x'.repeat(24)); // alguien abre un enlace: antes esto borraba los vencidos
    expect(await salio(id)).toBe(true);
    // Un cambio de correo pendiente no cuenta como invitación.
    await db.delete(verification);
    await db.insert(verification).values({ id: 'c1', identifier: 'h1', value: `cambio-correo:${id}:quien:otro@correo.mx`, expiresAt: new Date(Date.now() + 60_000) });
    expect(await salio(id)).toBe(false);
  });

  it('al agregarla: la cuenta se queda, sin enlace y sin decir que se mandó', async () => {
    const r = await createMember(db, gerencia, { name: 'Gaby', email: CORREO, role: 'coach' }, mal());
    expect(r.inviteSent).toBe(false);
    expect(await enlaces(r.id)).toEqual([]);
    expect(await dice(r.id)).toMatchObject({ estado: 'invitada', invitacion: null });

    // Al volver a mandarla, ya sí.
    await resendInvite(db, gerencia, r.id, bien());
    expect((await dice(r.id))?.invitacion).not.toBeNull();
  });

  it('al volver a mandarla: el enlace que sí le llegó sigue sirviendo, con su fecha; el que no salió, no queda', async () => {
    const { id } = await createMember(db, gerencia, { name: 'Gaby', email: CORREO, role: 'coach' }, bien());
    const token = tokenFrom(linkOf(sent[0].text));
    const antes = new Date(Date.now() - 3 * 3600_000);
    await db.update(verification).set({ createdAt: antes }).where(eq(verification.value, id));
    await expect(resendInvite(db, gerencia, id, mal())).rejects.toThrow();
    expect(await enlaces(id)).toMatchObject([{ createdAt: antes }]);
    expect(await findResetLinkPerson(db, auth, token)).toEqual({ name: 'Gaby', email: CORREO });

    // Si sale, el de antes ya no sirve y el nuevo sí.
    await resendInvite(db, gerencia, id, bien());
    expect(await findResetLinkPerson(db, auth, token)).toBeNull();
    expect(await findResetLinkPerson(db, auth, tokenFrom(linkOf(sent[1].text)))).toMatchObject({ email: CORREO });
  });

  it('dos a la vez: al menos uno de los correos que salieron trae un enlace que sirve', async () => {
    const { id } = await createMember(db, gerencia, { name: 'Gaby', email: CORREO, role: 'coach' }, bien());
    sent.length = 0;
    // Los dos leen y guardan antes de que salga cualquiera de los dos correos.
    let llegaron = 0;
    let soltar = () => {};
    const espera = new Promise<void>((ok) => (soltar = ok));
    const lento = createInviteSender({ db, auth, send: async (msg) => { if (++llegaron === 2) soltar(); await espera; await send(msg); } });
    await Promise.all([resendInvite(db, gerencia, id, { sendInvite: lento }), resendInvite(db, gerencia, id, { sendInvite: lento })]);
    const vivos = await Promise.all(sent.map((m) => findResetLinkPerson(db, auth, tokenFrom(linkOf(m.text)))));
    expect(sent).toHaveLength(2);
    expect(vivos.filter(Boolean).length).toBeGreaterThanOrEqual(1);
  });

  it('al volver a invitarla: queda activa, sin enlace y sin decir que se mandó', async () => {
    const { id } = await createMember(db, gerencia, { name: 'Gaby', email: CORREO, role: 'coach' }, bien());
    await setMemberActive(db, gerencia, id, false);
    await expect(volverAInvitar(db, gerencia, id, mal())).rejects.toThrow(INVITACION_NO_SALIO);
    expect(await enlaces(id)).toEqual([]);
    expect(await dice(id)).toMatchObject({ estado: 'invitada', invitacion: null });
  });

  it('al cambiarle el correo: el enlace al correo equivocado ya no sirve y el nuevo no cuenta como mandado', async () => {
    const { id } = await createMember(db, gerencia, { name: 'Gaby', email: CORREO, role: 'coach' }, bien());
    const token = tokenFrom(linkOf(sent[0].text));
    await expect(requestEmailChange(db, gerencia, id, { email: 'bien@correo.mx' }, { auth, send, ...mal() })).rejects.toThrow('la invitación no salió');
    expect(await enlaces(id)).toEqual([]);
    expect(await findResetLinkPerson(db, auth, token)).toBeNull();
    expect(await dice(id)).toMatchObject({ correo: 'bien@correo.mx', invitacion: null });
  });
});

// `disableCleanup` (auth.ts): un enlace vencido se queda en la base, para saber que esa invitación sí salió.
describe('un enlace vencido se queda guardado, pero no sirve para nada', () => {
  const CORREO = 'gaby@correo.mx';
  const vencer = (id: string) => db.update(verification).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(verification.value, id));
  const enlaces = (id: string) => db.select().from(verification).where(eq(verification.value, id));
  async function invitada(email = CORREO) {
    const id = await insertMember(db, { name: 'Gaby', email, role: 'coach' }, null);
    await createInviteSender({ db, auth, send })(email);
    return { id, token: tokenFrom(linkOf(sent.at(-1)!.text)) };
  }
  /** A dónde manda el enlace del correo. */
  const abrir = async (token: string) => (await auth.handler(new Request(`${BASE}/api/auth/reset-password/${token}?callbackURL=%2Fponer-contrasena`))).headers.get('location');

  it('vencido: ni la pantalla ni la contraseña; y sigue en la base aunque alguien abra enlaces', async () => {
    const { id, token } = await invitada();
    expect(await abrir(token)).toContain(`token=${token}`);
    await vencer(id);
    auth = createAuth(db); // Better Auth limpiaba a lo más una vez por minuto: con otra instancia, lo haría al abrir
    expect(await abrir(token)).toContain('error=INVALID_TOKEN');
    expect(await findResetLinkPerson(db, auth, token)).toBeNull();
    await expect(auth.api.resetPassword({ body: { token, newPassword: 'gaby-nueva-123' } })).rejects.toThrow();
    expect(await db.select().from(account).where(eq(account.userId, id))).toEqual([]);
    const [u] = await db.select().from(user).where(eq(user.id, id));
    expect(u.emailVerified).toBe(false);
    expect(await enlaces(id)).toHaveLength(1);
  });

  it('ya usado: ni la pantalla ni otra contraseña, y no se queda', async () => {
    const { id, token } = await invitada();
    await auth.api.resetPassword({ body: { token, newPassword: 'gaby-nueva-123' } });
    expect(await abrir(token)).toContain('error=INVALID_TOKEN');
    expect(await findResetLinkPerson(db, auth, token)).toBeNull();
    await expect(auth.api.resetPassword({ body: { token, newPassword: 'otra-mas-12345' } })).rejects.toThrow();
    expect(await enlaces(id)).toEqual([]);
  });

  it('cambiar el correo y desactivar borran los de esa persona, también vencidos, y no los de otra', async () => {
    const gerencia = await makeMember(db, { name: 'Ximena' });
    const gaby = await invitada();
    const vero = await invitada('vero@correo.mx');
    const lu = await invitada('lu@correo.mx');
    for (const p of [gaby, vero, lu]) await vencer(p.id);
    await requestEmailChange(db, gerencia, gaby.id, { email: 'bien@correo.mx' }, { auth, send, sendInvite: async () => {} });
    expect(await enlaces(gaby.id)).toEqual([]);
    await setMemberActive(db, gerencia, vero.id, false);
    expect(await enlaces(vero.id)).toEqual([]);
    expect(await enlaces(lu.id)).toHaveLength(1);
  });

  it('«Olvidé mi contraseña» que no salió, o de una cuenta desactivada, no deja un enlace que cuente como invitación', async () => {
    const id = await insertMember(db, { name: 'Gaby', email: CORREO, role: 'coach' }, null);
    const pedir = () => auth.api.requestPasswordReset({ body: { email: CORREO, redirectTo: '/poner-contrasena' } });
    const registro = (['error', 'warn', 'info', 'log', 'debug'] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => {}));
    try {
      const bien = await pedir();
      await db.delete(verification);
      correo.falla = true;
      expect(await pedir()).toEqual(bien); // al navegador le contesta lo mismo
      await vi.waitFor(async () => expect(await enlaces(id)).toEqual([]));
      // Se anota una vez, de qué cuenta y qué tipo de error; nunca el correo.
      const anotado = registro.flatMap((r) => r.mock.calls);
      expect(anotado.filter((x) => String(x[0]).includes('no salió el correo'))).toEqual([[expect.stringContaining(id), 'Error 500']]);
      expect(anotado.map((x) => x.map((y) => (y instanceof Error ? `${y.message} ${y.stack}` : JSON.stringify(y))).join(' ')).join(' ')).not.toContain(CORREO);
    } finally {
      correo.falla = false;
      for (const r of registro) r.mockRestore();
    }
    await db.update(user).set({ active: false }).where(eq(user.id, id));
    await auth.api.requestPasswordReset({ body: { email: CORREO, redirectTo: '/poner-contrasena' } });
    await vi.waitFor(async () => expect(await enlaces(id)).toEqual([]));
  });
});

describe('findResetLinkPerson', () => {
  it('reconoce el enlace vivo y deja de reconocerlo al usarse o vencer', async () => {
    await insertMember(db, { name: 'Gaby López', email: 'gaby@correo.mx', role: 'coach' }, null);
    await createInviteSender({ db, auth, send })('gaby@correo.mx');
    const token = tokenFrom(linkOf(sent[0].text));

    expect(await findResetLinkPerson(db, auth, token)).toEqual({ name: 'Gaby López', email: 'gaby@correo.mx' });
    expect(await findResetLinkPerson(db, auth, 'x'.repeat(24))).toBeNull();
    expect(await findResetLinkPerson(db, auth, '')).toBeNull();
    expect(await findResetLinkPerson(db, auth, '../../etc')).toBeNull();

    await db.update(verification).set({ expiresAt: new Date(Date.now() - 1000) });
    expect(await findResetLinkPerson(db, auth, token)).toBeNull();
  });

  it('un enlace ya usado no sirve', async () => {
    await insertMember(db, { name: 'Gaby', email: 'gaby@correo.mx', role: 'coach' }, null);
    await createInviteSender({ db, auth, send })('gaby@correo.mx');
    const token = tokenFrom(linkOf(sent[0].text));
    await auth.api.resetPassword({ body: { token, newPassword: 'gaby-nueva-123' } });
    expect(await findResetLinkPerson(db, auth, token)).toBeNull();
  });
});
