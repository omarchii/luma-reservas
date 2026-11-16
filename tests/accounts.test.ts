import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { session, user } from '@/db/schema';
import { createMember, getMember, listMembers, resendInvite, setMemberActive, updateMember } from '@/lib/accounts/service';
import { UserFacingError } from '@/lib/errors';
import { getUserPermissions, syncCatalog } from '@/lib/permissions/service';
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
    expect([...(await getUserPermissions(db, coach.id))].sort()).toEqual(['estudio.ver', 'perfil.proponer']);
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
