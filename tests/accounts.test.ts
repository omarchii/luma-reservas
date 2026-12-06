import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { eq, sql } from 'drizzle-orm';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { auditLog, notification, profileChangeRequest, session, teamMember, user } from '@/db/schema';
import { createMember, getMember, insertMember, linkTeamMember, listLinkableTeamMembers, listMembers, resendInvite, setMemberActive, updateMember } from '@/lib/accounts/service';
import { UserFacingError, isConcurrencyFailure, isPgCode, isUniqueViolation } from '@/lib/errors';
import { countUnread, listNotifications } from '@/lib/notifications/service';
import { getUserPermissions, syncCatalog } from '@/lib/permissions/service';
import { submitProfileChange } from '@/lib/team/requests';
import { createTestDb, makeMember } from './helpers/db';

let db: Db;
const sendInvite = vi.fn(async (email: string) => { void email; });

beforeEach(async () => {
  db = await createTestDb();
  await syncCatalog(db);
  sendInvite.mockClear();
});

describe('createMember', () => {
  it('crea a la persona con sus permisos y le manda la invitación', async () => {
    const duena = await makeMember(db, { name: 'Ximena' });
    const { id, inviteSent } = await createMember(
      db, duena,
      { name: '  Gaby ', email: 'GABY@Correo.MX ', role: 'coach', permissions: ['estudio.ver', 'perfil.proponer'] },
      { sendInvite },
    );
    expect(inviteSent).toBe(true);
    expect(sendInvite).toHaveBeenCalledWith('gaby@correo.mx');
    const m = await getMember(db, id);
    expect(m).toMatchObject({ name: 'Gaby', email: 'gaby@correo.mx', role: 'coach', active: true, invitationPending: true });
    expect([...(await getUserPermissions(db, id))].sort()).toEqual(['estudio.ver', 'perfil.proponer']);
  });

  it('rechaza correos de más de 254 letras', async () => {
    const duena = await makeMember(db);
    const email = `${'a'.repeat(250)}@correo.mx`;
    await expect(createMember(db, duena, { name: 'Gaby', email, role: 'coach', permissions: [] }, { sendInvite })).rejects.toThrow('Revisa el correo');
    expect(sendInvite).not.toHaveBeenCalled();
  });

  it('rechaza listas de permisos más largas que el catálogo', async () => {
    const duena = await makeMember(db);
    const permissions = Array.from({ length: 50 }, () => 'estudio.ver');
    await expect(createMember(db, duena, { name: 'Gaby', email: 'gaby@correo.mx', role: 'coach', permissions }, { sendInvite })).rejects.toThrow('Revisa los datos.');
  });

  it('marca el error como del campo correo cuando se repite', async () => {
    const duena = await makeMember(db);
    const input = { name: 'Gaby', email: 'gaby@correo.mx', role: 'coach' as const, permissions: [] };
    await createMember(db, duena, input, { sendInvite });
    await expect(createMember(db, duena, input, { sendInvite })).rejects.toMatchObject({ field: 'email' });
  });

  it('no repite correos', async () => {
    const duena = await makeMember(db);
    const input = { name: 'Gaby', email: 'gaby@correo.mx', role: 'coach' as const, permissions: [] };
    await createMember(db, duena, input, { sendInvite });
    await expect(createMember(db, duena, input, { sendInvite })).rejects.toThrow('Ya hay una persona con ese correo.');
  });

  it('valida nombre y correo con mensajes simples', async () => {
    const duena = await makeMember(db);
    await expect(createMember(db, duena, { name: '', email: 'gaby@correo.mx', role: 'coach', permissions: [] }, { sendInvite })).rejects.toThrow('Escribe su nombre.');
    await expect(createMember(db, duena, { name: 'Gaby', email: 'gaby@', role: 'coach', permissions: [] }, { sendInvite })).rejects.toThrow('Revisa el correo, parece que le falta algo.');
  });

  it('si el correo falla, la persona queda creada y se avisa', async () => {
    const duena = await makeMember(db);
    const failing = vi.fn(async () => { throw new Error('sin red'); });
    const { id, inviteSent } = await createMember(db, duena, { name: 'Gaby', email: 'gaby@correo.mx', role: 'coach', permissions: [] }, { sendInvite: failing });
    expect(inviteSent).toBe(false);
    expect(await getMember(db, id)).not.toBeNull();
  });

  it('rechaza a quien no puede manejar cuentas', async () => {
    const coach = await makeMember(db, { role: 'coach' });
    await expect(createMember(db, coach, { name: 'X', email: 'x@correo.mx', role: 'coach', permissions: [] }, { sendInvite })).rejects.toThrow(UserFacingError);
  });
});

describe('setMemberActive', () => {
  it('desactiva, cierra sus sesiones y se puede deshacer', async () => {
    const duena = await makeMember(db);
    const coach = await makeMember(db, { name: 'Gaby', role: 'coach' });
    await db.insert(session).values({ id: 's1', token: 't1', userId: coach.id, expiresAt: new Date(Date.now() + 60_000) });

    await setMemberActive(db, duena, coach.id, false);
    expect((await getMember(db, coach.id))?.active).toBe(false);
    expect(await db.select().from(session).where(eq(session.userId, coach.id))).toHaveLength(0);

    await setMemberActive(db, duena, coach.id, true);
    expect((await getMember(db, coach.id))?.active).toBe(true);
  });

  it('nadie se desactiva a sí misma', async () => {
    const duena = await makeMember(db);
    await expect(setMemberActive(db, duena, duena.id, false)).rejects.toThrow('No puedes desactivar tu propia cuenta.');
  });

  it('se puede desactivar a otra dueña si quien actúa sigue activa con el permiso', async () => {
    const a = await makeMember(db, { name: 'Ximena' });
    const b = await makeMember(db, { name: 'Valeria' });
    await setMemberActive(db, a, b.id, false);
    expect((await getMember(db, b.id))?.active).toBe(false);
  });

  it('una persona desactivada en la base ya no puede desactivar a nadie', async () => {
    const a = await makeMember(db, { name: 'Ximena' });
    const b = await makeMember(db, { name: 'Valeria' });
    const coach = await makeMember(db, { name: 'Gaby', role: 'coach' });
    await setMemberActive(db, a, b.id, false);
    // 'b' todavía trae el permiso en memoria, pero en la base ya está inactiva
    await expect(setMemberActive(db, b, coach.id, false)).rejects.toThrow(UserFacingError);
  });
});

describe('updateMember y resendInvite', () => {
  it('cambia nombre y rol sin tocar permisos', async () => {
    const duena = await makeMember(db);
    const coach = await makeMember(db, { name: 'Gaby', role: 'coach' });
    await updateMember(db, duena, coach.id, { name: 'Gabriela', role: 'recepcion' });
    expect(await getMember(db, coach.id)).toMatchObject({ name: 'Gabriela', role: 'recepcion' });
    expect([...(await getUserPermissions(db, coach.id))].sort()).toEqual(['clases.nota', 'clases.ver_propias', 'lista.pasar', 'perfil.proponer', 'salud.ver_propias']);
  });

  it('reenvía la invitación solo si no ha puesto contraseña', async () => {
    const duena = await makeMember(db);
    const { id } = await createMember(db, duena, { name: 'Gaby', email: 'gaby@correo.mx', role: 'coach', permissions: [] }, { sendInvite });
    await resendInvite(db, duena, id, { sendInvite });
    expect(sendInvite).toHaveBeenCalledTimes(2);
    await db.update(user).set({ emailVerified: true }).where(eq(user.id, id));
    await expect(resendInvite(db, duena, id, { sendInvite })).rejects.toThrow('Esta persona ya puso su contraseña.');
  });
});

describe('listMembers', () => {
  it('lista ordenado por nombre', async () => {
    await makeMember(db, { name: 'Vero' });
    await makeMember(db, { name: 'Angelia' });
    expect((await listMembers(db)).map((m) => m.name)).toEqual(['Angelia', 'Vero']);
  });
});

describe('ajustes', () => {
  it('desactivar dos veces deja una sola fila de auditoría', async () => {
    const duena = await makeMember(db);
    const coach = await makeMember(db, { name: 'Gaby', role: 'coach' });
    await setMemberActive(db, duena, coach.id, false);
    await setMemberActive(db, duena, coach.id, false);
    const rows = await db.select().from(auditLog).where(eq(auditLog.action, 'cuenta.desactivar'));
    expect(rows).toHaveLength(1);
  });

  it('permisos que no son lista dan un mensaje simple', async () => {
    const duena = await makeMember(db);
    await expect(
      createMember(db, duena, { name: 'Gaby', email: 'gaby@correo.mx', role: 'coach', permissions: 'x' as unknown as string[] }, { sendInvite }),
    ).rejects.toThrow('Revisa los datos.');
  });

  it('insertMember normaliza el correo antes de revisar duplicados', async () => {
    await insertMember(db, { name: 'G', email: 'g@x.mx', role: 'coach', permissions: [] }, null);
    await expect(insertMember(db, { name: 'G', email: 'G@X.MX', role: 'coach', permissions: [] }, null)).rejects.toThrow('Ya hay una persona con ese correo.');
  });

  it('isUniqueViolation reconoce el error real de la base y un objeto simple', async () => {
    const row = { id: 'u1', name: 'A', email: 'a@x.mx', role: 'coach', active: true, emailVerified: false };
    await db.insert(user).values(row);
    const err = await db.insert(user).values({ ...row, id: 'u2' }).then(() => null, (e: unknown) => e);
    expect(err).not.toBeNull();
    expect(isUniqueViolation(err)).toBe(true);
    expect(isUniqueViolation({ code: '23505' })).toBe(true);
    expect(isUniqueViolation({ code: '23503' })).toBe(false);
    expect(isUniqueViolation(new Error('x'))).toBe(false);
  });

  it('reconoce interbloqueos y choques de transacciones, también envueltos', () => {
    expect(isConcurrencyFailure({ code: '40P01' })).toBe(true);
    expect(isConcurrencyFailure(new Error('x', { cause: { code: '40001' } }))).toBe(true);
    expect(isConcurrencyFailure({ code: '23505' })).toBe(false);
    expect(isPgCode(new Error('x', { cause: { code: '23503' } }), '23503')).toBe(true);
  });
});

describe('ficha del equipo', () => {
  async function ficha(name: string, userId: string | null = null) {
    const [row] = await db.insert(teamMember).values({ name, role: 'Instructora', kind: 'instructora', sortOrder: 1, userId }).returning({ id: teamMember.id });
    return row.id;
  }

  it('al agregar a una coach se liga con su ficha', async () => {
    const duena = await makeMember(db);
    const fichaId = await ficha('Gaby');
    const { id } = await createMember(db, duena, { name: 'Gaby', email: 'gaby@correo.mx', role: 'coach', permissions: ['perfil.proponer'], teamMemberId: fichaId }, { sendInvite });
    expect((await getMember(db, id))?.teamMember).toEqual({ id: fichaId, name: 'Gaby' });
  });

  it('Gerencia también se liga con su ficha, sin permisos de más', async () => {
    const duena = await makeMember(db);
    const fichaId = await ficha('Ximena');
    const { id } = await createMember(db, duena, { name: 'Ximena', email: 'ximena2@correo.mx', role: 'duena', permissions: ['estudio.ver'], teamMemberId: fichaId }, { sendInvite });
    const m = await getMember(db, id);
    expect(m?.teamMember).toEqual({ id: fichaId, name: 'Ximena' });
    expect(m?.permissions).toEqual(['estudio.ver']);
  });

  it('si la ficha ya es de otra persona, no crea la cuenta', async () => {
    const duena = await makeMember(db);
    const otra = await makeMember(db, { role: 'coach' });
    const fichaId = await ficha('Gaby', otra.id);
    await expect(
      createMember(db, duena, { name: 'Gaby', email: 'gaby@correo.mx', role: 'coach', permissions: [], teamMemberId: fichaId }, { sendInvite }),
    ).rejects.toThrow('Esa ficha ya está ligada a otra persona.');
    expect((await listMembers(db)).some((m) => m.email === 'gaby@correo.mx')).toBe(false);
    expect(sendInvite).not.toHaveBeenCalled();
  });

  it('una ficha que no existe o un id raro da un mensaje simple y no crea la cuenta', async () => {
    const duena = await makeMember(db);
    const base = { name: 'Gaby', email: 'gaby@correo.mx', role: 'coach' as const, permissions: [] };
    await expect(createMember(db, duena, { ...base, teamMemberId: 'no-es-un-id' }, { sendInvite })).rejects.toThrow('Elige su ficha de la lista.');
    await expect(createMember(db, duena, { ...base, teamMemberId: '00000000-0000-0000-0000-000000000000' }, { sendInvite })).rejects.toThrow('No encontramos esa ficha');
    expect((await listMembers(db)).some((m) => m.email === 'gaby@correo.mx')).toBe(false);
    expect(sendInvite).not.toHaveBeenCalled();
  });

  it('cambiar o quitar la ficha después', async () => {
    const duena = await makeMember(db);
    const coach = await makeMember(db, { name: 'Vero', role: 'coach' });
    const a = await ficha('Vero');
    const b = await ficha('Vero Catzin');
    await linkTeamMember(db, duena, coach.id, a);
    await linkTeamMember(db, duena, coach.id, b);
    expect((await getMember(db, coach.id))?.teamMember?.id).toBe(b);
    expect((await listLinkableTeamMembers(db)).map((t) => t.id)).toContain(a);
    expect((await listLinkableTeamMembers(db)).map((t) => t.id)).not.toContain(b);
    expect((await listLinkableTeamMembers(db, coach.id)).map((t) => t.id)).toEqual(expect.arrayContaining([a, b]));
    await linkTeamMember(db, duena, coach.id, null);
    expect((await getMember(db, coach.id))?.teamMember).toBeNull();
    const summaries = (await db.select().from(auditLog)).map((r) => r.summary);
    expect(summaries).toContain('Ligó la cuenta de Vero con la ficha de Vero Catzin');
    expect(summaries).toContain('Quitó la ficha del equipo de Vero');
  });

  it('una ficha quitada del equipo no sale para ligar ni se puede ligar', async () => {
    const duena = await makeMember(db);
    const coach = await makeMember(db, { name: 'Vero', role: 'coach' });
    const a = await ficha('Vero');
    await db.update(teamMember).set({ removedAt: new Date() }).where(eq(teamMember.id, a));
    expect((await listLinkableTeamMembers(db)).map((t) => t.id)).not.toContain(a);
    await expect(linkTeamMember(db, duena, coach.id, a)).rejects.toThrow('No encontramos esa ficha');
  });

  it('ligar a la misma ficha otra vez no anota nada', async () => {
    const duena = await makeMember(db);
    const coach = await makeMember(db, { name: 'Vero', role: 'coach' });
    const a = await ficha('Vero');
    await linkTeamMember(db, duena, coach.id, a);
    await linkTeamMember(db, duena, coach.id, a);
    await linkTeamMember(db, duena, coach.id, null);
    await linkTeamMember(db, duena, coach.id, null);
    expect((await db.select().from(auditLog)).map((r) => r.action)).toEqual(['cuenta.ligar_ficha', 'cuenta.quitar_ficha']);
  });

  it('no se puede tomar la ficha de otra persona ni ligar ids raros', async () => {
    const duena = await makeMember(db);
    const coach = await makeMember(db, { role: 'coach' });
    const otra = await makeMember(db, { role: 'coach' });
    const a = await ficha('Vero');
    const b = await ficha('Gaby', otra.id);
    await linkTeamMember(db, duena, coach.id, a);
    await expect(linkTeamMember(db, duena, coach.id, b)).rejects.toThrow('Esa ficha ya está ligada a otra persona.');
    // Nada cambió: sigue con su ficha.
    expect((await getMember(db, coach.id))?.teamMember?.id).toBe(a);
    await expect(linkTeamMember(db, duena, coach.id, 'no-es-un-id')).rejects.toThrow('Elige su ficha de la lista.');
    await expect(linkTeamMember(db, duena, 'no-existe', a)).rejects.toThrow('No encontramos a esa persona.');
  });

  it('al cambiar o quitar la ficha se retira la solicitud que la coach tenía abierta', async () => {
    const duena = await makeMember(db);
    const coach = await makeMember(db, { name: 'Vero', role: 'coach' });
    const a = await ficha('Vero');
    const b = await ficha('Vero Catzin');
    await linkTeamMember(db, duena, coach.id, a);
    const { id: reqId } = await submitProfileChange(db, coach, { bio: 'Bio nueva.', certification: '', photoId: null });
    expect(await countUnread(db, duena.id)).toBe(1);

    await linkTeamMember(db, duena, coach.id, b);
    const [r] = await db.select().from(profileChangeRequest).where(eq(profileChangeRequest.id, reqId));
    expect(r.status).toBe('retirada');
    expect(await countUnread(db, duena.id)).toBe(0);
    expect((await db.select().from(notification).where(eq(notification.refId, reqId))).every((n) => n.readAt)).toBe(true);
    expect((await db.select().from(auditLog)).map((x) => x.summary)).toContain('Se retiró la solicitud de cambio de Vero porque cambió la cuenta ligada a su ficha');

    // A la coach se le avisa para que la mande de nuevo.
    expect((await listNotifications(db, coach.id))[0]).toMatchObject({
      message: 'Tu solicitud de cambio se retiró porque cambió tu ficha del equipo. Puedes mandarla de nuevo.',
      href: '/panel/mi-perfil',
    });

    // Con la ficha nueva puede pedir otra vez; al quitarla también se retira.
    const { id: req2 } = await submitProfileChange(db, coach, { bio: 'Otra bio.', certification: '', photoId: null });
    await linkTeamMember(db, duena, coach.id, null);
    const [r2] = await db.select().from(profileChangeRequest).where(eq(profileChangeRequest.id, req2));
    expect(r2.status).toBe('retirada');
  });

  it('solo quien maneja cuentas puede ligar', async () => {
    const coach = await makeMember(db, { role: 'coach' });
    const a = await ficha('Vero');
    await expect(linkTeamMember(db, coach, coach.id, a)).rejects.toThrow('No tienes permiso');
  });
});

describe('aviso a la coach cuando cambia su ficha', () => {
  async function fichaLibre(name: string) {
    const [t] = await db.insert(teamMember).values({ name, role: 'Instructora', kind: 'instructora', sortOrder: 1 }).returning({ id: teamMember.id });
    return t.id;
  }
  const AVISO = 'Tu solicitud de cambio se retiró porque cambió tu ficha del equipo. Puedes mandarla de nuevo.';

  it('al quitarle la ficha le llega el aviso, solo a ella', async () => {
    const duena = await makeMember(db);
    const coach = await makeMember(db, { name: 'Vero', role: 'coach' });
    await linkTeamMember(db, duena, coach.id, await fichaLibre('Vero'));
    await submitProfileChange(db, coach, { bio: 'Bio nueva.', certification: '', photoId: null });
    await linkTeamMember(db, duena, coach.id, null);
    const avisos = await listNotifications(db, coach.id);
    expect(avisos).toHaveLength(1);
    expect(avisos[0]).toMatchObject({ message: AVISO, href: '/panel/mi-perfil', readAt: null });
    expect((await listNotifications(db, duena.id)).some((n) => n.message === AVISO)).toBe(false);
  });

  it('si la cuenta que la pidió ya no está activa, no se le avisa', async () => {
    const duena = await makeMember(db);
    const vieja = await makeMember(db, { name: 'Vero', role: 'coach' });
    const nueva = await makeMember(db, { name: 'Vero nueva', role: 'coach' });
    const t = await fichaLibre('Vero');
    await linkTeamMember(db, duena, vieja.id, t);
    const { id: reqId } = await submitProfileChange(db, vieja, { bio: 'Bio nueva.', certification: '', photoId: null });
    // Una solicitud que quedó abierta de una cuenta que ya no está (sin pasar por setMemberActive).
    await db.update(user).set({ active: false }).where(eq(user.id, vieja.id));
    await db.update(teamMember).set({ userId: null }).where(eq(teamMember.id, t));
    await linkTeamMember(db, duena, nueva.id, t);
    const [r] = await db.select().from(profileChangeRequest).where(eq(profileChangeRequest.id, reqId));
    expect(r.status).toBe('retirada');
    expect(await countUnread(db, vieja.id)).toBe(0);
  });
});

describe('desactivar a una coach con solicitud abierta', () => {
  it('retira su solicitud y cierra los avisos, sin avisarle a ella', async () => {
    const duena = await makeMember(db);
    const coach = await makeMember(db, { name: 'Vero', role: 'coach' });
    await db.insert(teamMember).values({ name: 'Vero', role: 'Instructora', kind: 'instructora', sortOrder: 1, userId: coach.id });
    const { id: reqId } = await submitProfileChange(db, coach, { bio: 'Bio nueva.', certification: '', photoId: null });
    expect(await countUnread(db, duena.id)).toBe(1);

    await setMemberActive(db, duena, coach.id, false);
    const [r] = await db.select().from(profileChangeRequest).where(eq(profileChangeRequest.id, reqId));
    expect(r.status).toBe('retirada');
    expect(await countUnread(db, duena.id)).toBe(0);
    expect(await countUnread(db, coach.id)).toBe(0);
    expect((await db.select().from(auditLog)).map((x) => x.summary)).toContain('Se retiró la solicitud de cambio de Vero porque se desactivó su cuenta');
    // La ficha sigue ligada: al reactivarla, puede volver a pedir.
    expect((await getMember(db, coach.id))?.teamMember?.name).toBe('Vero');
  });
});

describe('ligar ficha y permisos en la base', () => {
  it('quien perdió el permiso en la base ya no puede ligar', async () => {
    const duena = await makeMember(db);
    const coach = await makeMember(db, { role: 'coach' });
    const [t] = await db.insert(teamMember).values({ name: 'Vero', role: 'Instructora', kind: 'instructora', sortOrder: 1 }).returning({ id: teamMember.id });
    await db.update(user).set({ active: false }).where(eq(user.id, duena.id));
    await expect(linkTeamMember(db, duena, coach.id, t.id)).rejects.toThrow(UserFacingError);
    expect((await getMember(db, coach.id))?.teamMember).toBeNull();
  });

  it('listMembers y getMember traen el último ingreso guardado en la cuenta (las sesiones no cuentan)', async () => {
    const a = await makeMember(db);
    const b = await makeMember(db, { name: 'Vero', role: 'coach' });
    const saved = new Date('2026-11-17T08:00:00Z'), newer = new Date('2026-11-19T09:00:00Z');
    await db.update(user).set({ lastSignInAt: saved }).where(eq(user.id, a.id));
    await db.insert(session).values({ id: 's1', token: 't1', userId: b.id, expiresAt: new Date('2027-01-01'), createdAt: newer, updatedAt: newer });
    const list = await listMembers(db);
    expect(list.find((m) => m.id === a.id)?.lastSignInAt?.toISOString()).toBe(saved.toISOString());
    expect(list.find((m) => m.id === b.id)?.lastSignInAt).toBeNull();
    expect((await getMember(db, a.id))?.lastSignInAt?.toISOString()).toBe(saved.toISOString());
    expect((await getMember(db, b.id))?.lastSignInAt).toBeNull();
  });

  it('la migración 0009 llena el último ingreso con la sesión más nueva de cada persona', async () => {
    const a = await makeMember(db);
    const b = await makeMember(db, { name: 'Vero', role: 'coach' });
    const t1 = new Date('2026-11-18T10:00:00Z'), t2 = new Date('2026-11-19T09:00:00Z');
    await db.insert(session).values([
      { id: 's1', token: 't1', userId: a.id, expiresAt: new Date('2027-01-01'), createdAt: t1, updatedAt: t1 },
      { id: 's2', token: 't2', userId: a.id, expiresAt: new Date('2027-01-01'), createdAt: t2, updatedAt: t2 },
    ]);
    const file = readFileSync(join(process.cwd(), 'drizzle', '0009_ultimo-ingreso.sql'), 'utf8');
    const backfill = file.split('--> statement-breakpoint')[1];
    await db.execute(sql.raw(backfill));
    expect((await getMember(db, a.id))?.lastSignInAt?.toISOString()).toBe(t2.toISOString());
    expect((await getMember(db, b.id))?.lastSignInAt).toBeNull();
  });
});
