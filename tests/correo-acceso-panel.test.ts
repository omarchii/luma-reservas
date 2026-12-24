import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { rateLimit, user, verification } from '@/db/schema';
import type { EmailMessage } from '@/lib/email/drivers';
import { ResendError } from '@/lib/email/fallas';
import { loadMember, type Member } from '@/lib/member';
import { syncCatalog } from '@/lib/permissions/service';
import type { PanelSession } from '@/lib/view-as';
import { createTestDb, makeMember } from './helpers/db';

/* Los enlaces que manda Gerencia: con una falla pasajera se reintentan mientras ella espera, y no gastan los topes. */

const state = vi.hoisted(() => ({ session: null as (PanelSession & { sessionId: string }) | null }));
vi.mock('@/lib/session', () => ({ requirePanelSession: async () => state.session, getPanelSession: async () => state.session }));
vi.mock('next/cache', () => ({ revalidatePath: () => {} }));
const emailSpy = vi.hoisted(() => vi.fn(async (msg: EmailMessage) => { void msg; }));
vi.mock('@/lib/email', () => ({ sendEmail: emailSpy }));

const { changeEmailAction, resendInviteAction } = await import('@/app/panel/usuarios/actions');

let db: Db;
let vero: { id: string };
beforeEach(async () => {
  vi.stubEnv('BETTER_AUTH_URL', 'http://localhost:3000');
  db = await createTestDb();
  await syncCatalog(db);
  Object.assign(globalThis, { __lumaDb: db, __lumaAuth: undefined });
  const gerencia = await makeMember(db, { name: 'Ximena' });
  vero = await makeMember(db, { name: 'Vero', role: 'recepcion' });
  state.session = { real: (await loadMember(db, gerencia.id)) as Member, viewed: null, viewAsEnded: false, sessionId: 's' };
  emailSpy.mockReset();
  emailSpy.mockImplementation(async () => undefined);
  emailSpy.mockRejectedValueOnce(new ResendError(503, null, 'caído'));
});
afterEach(() => {
  vi.unstubAllEnvs();
  Object.assign(globalThis, { __lumaDb: undefined, __lumaAuth: undefined });
});

const salioAlSegundo = async () => {
  expect(emailSpy).toHaveBeenCalledTimes(2);
  expect(emailSpy.mock.calls[0][0].idempotencyKey).toMatch(/^acceso-/);
  expect(emailSpy.mock.calls[1]).toEqual(emailSpy.mock.calls[0]);
  expect(await db.select().from(verification)).toHaveLength(1);
  expect(await db.select().from(rateLimit)).toEqual([]);
};

it('la invitación', async () => {
  await db.update(user).set({ emailVerified: false }).where(eq(user.id, vero.id));
  expect(await resendInviteAction(vero.id)).toMatchObject({ ok: true });
  await salioAlSegundo();
});

it('el enlace para confirmar el correo nuevo', async () => {
  await db.update(user).set({ emailVerified: true }).where(eq(user.id, vero.id));
  expect(await changeEmailAction(vero.id, 'vero.nueva@prueba.mx')).toMatchObject({ ok: true, data: 'por_confirmar' });
  expect(emailSpy.mock.calls[0][0].to).toBe('vero.nueva@prueba.mx');
  await salioAlSegundo();
});
