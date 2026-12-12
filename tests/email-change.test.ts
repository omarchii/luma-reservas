import { randomUUID } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { auditLog, puesto, session, user, userPermission, verification } from '@/db/schema';
import { CORREO_SIN_INVITACION, canChangeEmail, confirmEmailChange, findEmailChange, pendingEmailChange, requestEmailChange } from '@/lib/accounts/email-change';
import { setMemberActive } from '@/lib/accounts/service';
import { createAuth, type Auth } from '@/lib/auth';
import type { EmailMessage } from '@/lib/email/drivers';
import { findResetLinkPerson } from '@/lib/reset-link';
import { limpiarEnlacesVencidos } from '@/lib/reset-tokens';
import { syncCatalog } from '@/lib/permissions/service';
import type { Actor } from '@/lib/permissions/service';
import { createTestDb, makeMember } from './helpers/db';

let db: Db;
let auth: Auth;
let gerente: Actor;
let soporte: Actor;
let coach: Actor;
const sent: EmailMessage[] = [];
const send = vi.fn(async (m: EmailMessage) => void sent.push(m));
const sendInvite = vi.fn(async () => {});
const deps = () => ({ auth, send, sendInvite });
const emailOf = async (id: string) => (await db.select().from(user).where(eq(user.id, id)))[0].email;
const tokenIn = (m: EmailMessage) => /confirmar-correo\?token=([A-Za-z0-9]{24})/.exec(m.text)![1];

beforeAll(() => {
  process.env.BETTER_AUTH_URL = 'http://localhost:3000';
});

beforeEach(async () => {
  db = await createTestDb();
  await syncCatalog(db);
  auth = createAuth(db);
  gerente = await makeMember(db, { name: 'Ximena' });
  soporte = await makeMember(db, { name: 'Soporte', support: true });
  coach = await makeMember(db, { name: 'Gaby', role: 'coach' });
  sent.length = 0;
  send.mockClear();
  sendInvite.mockClear();
});

describe('quién puede', () => {
  it('Gerencia cambia el de coach y recepción; el de Gerencia, solo Soporte; el propio y el de Soporte, nadie', async () => {
    const otra = await makeMember(db, { name: 'Angelina' });
    const recepcion = await makeMember(db, { role: 'recepcion' });
    expect(await canChangeEmail(db, gerente, coach.id)).toBe(true);
    expect(await canChangeEmail(db, gerente, recepcion.id)).toBe(true);
    expect(await canChangeEmail(db, gerente, otra.id)).toBe(false);
    expect(await canChangeEmail(db, soporte, otra.id)).toBe(true);
    expect(await canChangeEmail(db, gerente, gerente.id)).toBe(false);
    expect(await canChangeEmail(db, gerente, soporte.id)).toBe(false);
    expect(await canChangeEmail(db, coach, recepcion.id)).toBe(false);
    await expect(requestEmailChange(db, gerente, otra.id, { email: 'a@b.mx' }, deps())).rejects.toThrow('Para cambiar el correo de quien maneja las cuentas, contacta a Soporte.');
    await expect(requestEmailChange(db, coach, recepcion.id, { email: 'a@b.mx' }, deps())).rejects.toThrow('No tienes permiso');
    await expect(requestEmailChange(db, gerente, soporte.id, { email: 'a@b.mx' }, deps())).rejects.toThrow('No encontramos');
    expect(sent).toHaveLength(0);
  });

  it('quien maneja cuentas cuenta como Gerencia aunque su rol sea otro', async () => {
    const recepcion = await makeMember(db, { role: 'recepcion', permissions: ['cuentas.gestionar'] });
    expect(await canChangeEmail(db, gerente, recepcion.id)).toBe(false);
    // El mensaje no dice «Gerencia»: aquí es Recepción quien maneja las cuentas.
    await expect(requestEmailChange(db, gerente, recepcion.id, { email: 'a@b.mx' }, deps())).rejects.toThrow('Para cambiar el correo de quien maneja las cuentas, contacta a Soporte.');
  });

  it('por permiso, no por puesto (decisión 12): una Gerencia sin «Decidir quién entra al panel» la cambia quien maneja las cuentas', async () => {
    const sinCuentas = await makeMember(db, { name: 'Angelina', role: 'duena', permissions: ['estudio.ver'] });
    expect(await canChangeEmail(db, gerente, sinCuentas.id)).toBe(true);
  });

  it('un puesto agregado con ese permiso: su correo, solo Soporte; y él cambia el de las demás', async () => {
    await db.insert(puesto).values({ clave: 'p_redes00001', nombre: 'Redes', nombreComparar: 'redes' });
    const redes = await makeMember(db, { name: 'Lu', role: 'p_redes00001', permissions: ['cuentas.gestionar'] });
    expect(await canChangeEmail(db, gerente, redes.id)).toBe(false);
    expect(await canChangeEmail(db, soporte, redes.id)).toBe(true);
    expect(await canChangeEmail(db, redes, coach.id)).toBe(true);
  });

  it('sin puesto no maneja las cuentas, aunque lo tenga guardado: su correo lo cambia quien las maneja', async () => {
    const bety = await makeMember(db, { name: 'Bety', role: null, permissions: ['cuentas.gestionar'] });
    expect(await canChangeEmail(db, gerente, bety.id)).toBe(true);
  });
});

describe('cambiar el correo', () => {
  it('no cambia hasta confirmar; al confirmar cierra sesiones, avisa al correo de antes y queda anotado', async () => {
    const before = await emailOf(coach.id);
    await db.insert(session).values({ id: randomUUID(), userId: coach.id, token: randomUUID(), expiresAt: new Date(Date.now() + 1e6) });
    expect(await requestEmailChange(db, gerente, coach.id, { email: ' Gaby.Nueva@Correo.mx ' }, deps())).toBe('por_confirmar');
    expect(sent[0].to).toBe('gaby.nueva@correo.mx');
    expect(await emailOf(coach.id)).toBe(before);
    expect(await pendingEmailChange(db, coach.id)).toBe('gaby.nueva@correo.mx');
    const token = tokenIn(sent[0]);
    // En la base no queda el enlace en claro.
    expect((await db.select().from(verification)).every((v) => !v.identifier.includes(token))).toBe(true);
    expect(await findEmailChange(db, auth, token)).toEqual({ name: 'Gaby', email: 'gaby.nueva@correo.mx' });

    await confirmEmailChange(db, auth, token, send);
    expect(await emailOf(coach.id)).toBe('gaby.nueva@correo.mx');
    expect(await db.select().from(session).where(eq(session.userId, coach.id))).toHaveLength(0);
    expect(sent[1].to).toBe(before);
    expect((await db.select().from(auditLog)).map((a) => a.summary)).toContain('Cambió el correo de Gaby');
    expect(await pendingEmailChange(db, coach.id)).toBeNull();
  });

  it('si el aviso al correo de antes no sale, el cambio queda y el registro del servidor no trae ningún correo', async () => {
    const before = await emailOf(coach.id);
    await requestEmailChange(db, gerente, coach.id, { email: 'uno@correo.mx' }, deps());
    const espia = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const falla = async (m: EmailMessage) => {
        throw Object.assign(new Error(`Failed query: select … params: ${m.to}`), { params: [m.to] });
      };
      expect(await confirmEmailChange(db, auth, tokenIn(sent[0]), falla)).toEqual({ email: 'uno@correo.mx' });
      expect(espia.mock.calls).toEqual([[`[correo] no salió el aviso de cambio de correo de la cuenta ${coach.id}`, 'Error']]);
      expect(JSON.stringify(espia.mock.calls)).not.toContain(before);
    } finally {
      espia.mockRestore();
    }
    expect(await emailOf(coach.id)).toBe('uno@correo.mx');
  });

  it('el enlace sirve una vez, y pedir otro anula el anterior', async () => {
    await requestEmailChange(db, gerente, coach.id, { email: 'uno@correo.mx' }, deps());
    await requestEmailChange(db, gerente, coach.id, { email: 'dos@correo.mx' }, deps());
    const [one, two] = sent.map(tokenIn);
    await expect(confirmEmailChange(db, auth, one, send)).rejects.toThrow('ya no sirve');
    await confirmEmailChange(db, auth, two, send);
    await expect(confirmEmailChange(db, auth, two, send)).rejects.toThrow('ya no sirve');
    for (const bad of [null, '', 'x', 'a'.repeat(24)]) expect(await findEmailChange(db, auth, bad)).toBeNull();
  });

  it('un enlace vencido no sirve', async () => {
    await requestEmailChange(db, gerente, coach.id, { email: 'uno@correo.mx' }, deps());
    await db.update(verification).set({ expiresAt: new Date(Date.now() - 1000) });
    await expect(confirmEmailChange(db, auth, tokenIn(sent[0]), send)).rejects.toThrow('ya no sirve');
    expect(await pendingEmailChange(db, coach.id)).toBeNull();
  });

  it('el correo de otra persona no se puede, ni si lo toman antes de confirmar', async () => {
    const otro = await emailOf(gerente.id);
    const err = await requestEmailChange(db, gerente, coach.id, { email: otro }, deps()).catch((e) => e);
    expect(err.field).toBe('email');
    await requestEmailChange(db, gerente, coach.id, { email: 'libre@correo.mx' }, deps());
    await db.update(user).set({ email: 'libre@correo.mx' }).where(eq(user.id, gerente.id));
    await expect(confirmEmailChange(db, auth, tokenIn(sent[0]), send)).rejects.toThrow('Ya hay una persona');
  });

  it('si quien lo pidió pierde el permiso, o la persona empieza a manejar las cuentas, el enlace deja de servir', async () => {
    await requestEmailChange(db, gerente, coach.id, { email: 'uno@correo.mx' }, deps());
    await db.insert(userPermission).values({ userId: coach.id, permissionKey: 'cuentas.gestionar' });
    await expect(confirmEmailChange(db, auth, tokenIn(sent[0]), send)).rejects.toThrow('ya no sirve');
    await db.delete(userPermission).where(and(eq(userPermission.userId, coach.id), eq(userPermission.permissionKey, 'cuentas.gestionar')));
    await requestEmailChange(db, gerente, coach.id, { email: 'dos@correo.mx' }, deps());
    await db.delete(userPermission).where(eq(userPermission.userId, gerente.id));
    await expect(confirmEmailChange(db, auth, tokenIn(sent[1]), send)).rejects.toThrow('ya no sirve');
  });

  it('desactivar la cuenta anula el enlace', async () => {
    await requestEmailChange(db, gerente, coach.id, { email: 'uno@correo.mx' }, deps());
    await setMemberActive(db, gerente, coach.id, false);
    await setMemberActive(db, gerente, coach.id, true);
    await expect(confirmEmailChange(db, auth, tokenIn(sent[0]), send)).rejects.toThrow('ya no sirve');
  });

  it('con la invitación pendiente, cambia de una vez y la invitación va al nuevo', async () => {
    await db.update(user).set({ emailVerified: false }).where(eq(user.id, coach.id));
    expect(await requestEmailChange(db, gerente, coach.id, { email: 'bien@correo.mx' }, deps())).toBe('invitacion');
    expect(await emailOf(coach.id)).toBe('bien@correo.mx');
    expect(sendInvite).toHaveBeenCalledWith('bien@correo.mx');
    expect(sent).toHaveLength(0);
  });

  it('con la invitación pendiente, si no sale, dice que el correo sí cambió', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    await db.update(user).set({ emailVerified: false }).where(eq(user.id, coach.id));
    const failing = { ...deps(), sendInvite: async () => Promise.reject(new Error('no salió a bien@correo.mx')) };
    await expect(requestEmailChange(db, gerente, coach.id, { email: 'bien@correo.mx' }, failing)).rejects.toThrow(CORREO_SIN_INVITACION);
    expect(await emailOf(coach.id)).toBe('bien@correo.mx');
    expect(JSON.stringify(error.mock.calls)).not.toContain('bien@correo.mx');
    error.mockRestore();
  });

  it('si el correo no sale, no queda nada por confirmar', async () => {
    const failing = { ...deps(), send: async () => Promise.reject(new Error('sin correo')) };
    await expect(requestEmailChange(db, gerente, coach.id, { email: 'uno@correo.mx' }, failing)).rejects.toThrow('sin correo');
    expect(await pendingEmailChange(db, coach.id)).toBeNull();
  });
});

// Con `disableCleanup` (auth.ts) Better Auth ya no borra lo vencido: aquí se borra todo, menos las invitaciones (de quien aún no pone contraseña).
describe('lo vencido que no es una invitación no se queda guardado', () => {
  const guardar = async (value: string, vence: number) => {
    const id = randomUUID();
    await db.insert(verification).values({ id, identifier: `h-${id}`, value, expiresAt: new Date(Date.now() + vence) });
    return id;
  };
  let vencido: string;
  let vigente: string;
  let invitacion: string;
  let olvido: string;
  let olvidoVigente: string;
  beforeEach(async () => {
    vencido = await guardar('cambio-correo:otra:quien:viejo@correo.mx', -1000);
    vigente = await guardar('cambio-correo:alguien:quien:nuevo@correo.mx', 60_000);
    await db.update(user).set({ emailVerified: false }).where(eq(user.id, coach.id));
    invitacion = await guardar(coach.id, -1000);
    // «Olvidé mi contraseña» de quien ya tiene una.
    const conContrasena = await makeMember(db, { role: 'recepcion' });
    await db.update(user).set({ emailVerified: true }).where(eq(user.id, conContrasena.id));
    olvido = await guardar(conContrasena.id, -1000);
    olvidoVigente = await guardar(conContrasena.id, 60_000);
  });
  const quedan = async () => new Set((await db.select({ id: verification.id }).from(verification)).map((v) => v.id));
  const seFue = async () => {
    const q = await quedan();
    expect([q.has(vencido), q.has(olvido)]).toEqual([false, false]);
    expect([q.has(vigente), q.has(olvidoVigente), q.has(invitacion)]).toEqual([true, true, true]);
  };
  const NADA = 'a'.repeat(24);

  it.each([
    ['abrir un enlace de contraseña', async () => void (await findResetLinkPerson(db, auth, NADA))],
    ['abrir el enlace desde el correo', async () => void (await auth.handler(new Request(`http://localhost:3000/api/auth/reset-password/${NADA}?callbackURL=%2Fponer-contrasena`)))],
    ['poner la contraseña', async () => void (await auth.api.resetPassword({ body: { token: NADA, newPassword: 'cualquiera-123' } }).catch(() => {}))],
    ['pedir otra contraseña', async () => void (await auth.api.requestPasswordReset({ body: { email: 'nadie@correo.mx', redirectTo: '/poner-contrasena' } }))],
    ['abrir un enlace de cambio de correo', async () => void (await findEmailChange(db, auth, NADA))],
    ['pedir un cambio de correo', async () => void (await requestEmailChange(db, gerente, (await makeMember(db, { role: 'recepcion' })).id, { email: 'otro@correo.mx' }, deps()))],
  ])('al %s: se van los vencidos de correo y de contraseña; los vigentes y la invitación vencida se quedan', async (_que, hacer) => {
    expect((await quedan()).has(vencido)).toBe(true);
    await hacer();
    await seFue();
  });

  it('si el borrado falla, lo principal sigue y el registro no trae ningún correo', async () => {
    const registro = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const where = vi.fn(() => Promise.reject(Object.assign(new Error('Failed query … params: viejo@prueba.mx'), { params: ['viejo@prueba.mx'] })));
      const rota = { select: db.select.bind(db), delete: () => ({ where }) };
      await expect(limpiarEnlacesVencidos(rota as never)).resolves.toBeUndefined();
      expect(where).toHaveBeenCalledOnce(); // falló el borrado, no otra cosa
      expect(registro).toHaveBeenCalledOnce();
      expect(JSON.stringify(registro.mock.calls)).not.toContain('@');
    } finally {
      registro.mockRestore();
    }
  });
});
