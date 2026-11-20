import { eq } from 'drizzle-orm';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { account, user, verification } from '@/db/schema';
import { insertMember } from '@/lib/accounts/service';
import { createAuth, type Auth } from '@/lib/auth';
import type { EmailMessage } from '@/lib/email/drivers';
import { createInviteSender } from '@/lib/invite';
import { findResetLinkPerson } from '@/lib/reset-link';
import { syncCatalog } from '@/lib/permissions/service';
import { createTestDb } from './helpers/db';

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
    const id = await insertMember(db, { name: 'Gaby', email: 'gaby@correo.mx', role: 'coach', permissions: [] }, null);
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
    const id = await insertMember(db, { name: 'Gaby', email: 'gaby@correo.mx', role: 'coach', permissions: [] }, null);
    await db.update(user).set({ emailVerified: true }).where(eq(user.id, id));
    await createInviteSender({ db, auth, send })('gaby@correo.mx');
    expect(sent[0].subject).toBe('Cambia tu contraseña de LÜMA');
  });

  it('avisa si el correo no sale', async () => {
    await insertMember(db, { name: 'Gaby', email: 'gaby@correo.mx', role: 'coach', permissions: [] }, null);
    const failing = async () => { throw new Error('Resend respondió 500'); };
    await expect(createInviteSender({ db, auth, send: failing })('gaby@correo.mx')).rejects.toThrow('Resend respondió 500');
  });

  it('no manda nada a quien no existe o está desactivada', async () => {
    const sendInvite = createInviteSender({ db, auth, send });
    await expect(sendInvite('nadie@correo.mx')).rejects.toThrow('No encontramos a esa persona.');
    const id = await insertMember(db, { name: 'Gaby', email: 'gaby@correo.mx', role: 'coach', permissions: [] }, null);
    await db.update(user).set({ active: false }).where(eq(user.id, id));
    await expect(sendInvite('gaby@correo.mx')).rejects.toThrow('Primero reactiva a esta persona.');
    expect(send).not.toHaveBeenCalled();
  });

  it('el enlace se guarda con hash, no en texto', async () => {
    await insertMember(db, { name: 'Gaby', email: 'gaby@correo.mx', role: 'coach', permissions: [] }, null);
    await createInviteSender({ db, auth, send })('gaby@correo.mx');
    const token = tokenFrom(linkOf(sent[0].text));
    const rows = await db.select().from(verification);
    expect(rows).toHaveLength(1);
    expect(rows[0].identifier).not.toContain(token);
    expect(rows[0].identifier.startsWith('reset-password:')).toBe(false);
  });

  it('reenviar borra el enlace anterior (también con hash)', async () => {
    await insertMember(db, { name: 'Gaby', email: 'gaby@correo.mx', role: 'coach', permissions: [] }, null);
    const sender = createInviteSender({ db, auth, send });
    await sender('gaby@correo.mx');
    await sender('gaby@correo.mx');
    expect(await db.select().from(verification)).toHaveLength(1);
  });
});

describe('findResetLinkPerson', () => {
  it('reconoce el enlace vivo y deja de reconocerlo al usarse o vencer', async () => {
    await insertMember(db, { name: 'Gaby López', email: 'gaby@correo.mx', role: 'coach', permissions: [] }, null);
    await createInviteSender({ db, auth, send })('gaby@correo.mx');
    const token = tokenFrom(linkOf(sent[0].text));

    expect(await findResetLinkPerson(auth, token)).toEqual({ name: 'Gaby López', email: 'gaby@correo.mx' });
    expect(await findResetLinkPerson(auth, 'x'.repeat(24))).toBeNull();
    expect(await findResetLinkPerson(auth, '')).toBeNull();
    expect(await findResetLinkPerson(auth, '../../etc')).toBeNull();

    await db.update(verification).set({ expiresAt: new Date(Date.now() - 1000) });
    expect(await findResetLinkPerson(auth, token)).toBeNull();
  });

  it('un enlace ya usado no sirve', async () => {
    await insertMember(db, { name: 'Gaby', email: 'gaby@correo.mx', role: 'coach', permissions: [] }, null);
    await createInviteSender({ db, auth, send })('gaby@correo.mx');
    const token = tokenFrom(linkOf(sent[0].text));
    await auth.api.resetPassword({ body: { token, newPassword: 'gaby-nueva-123' } });
    expect(await findResetLinkPerson(auth, token)).toBeNull();
  });
});
