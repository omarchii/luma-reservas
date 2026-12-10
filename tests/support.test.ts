import { eq } from 'drizzle-orm';
import { describe, expect, it, vi } from 'vitest';
import { teamMember } from '@/db/schema';
import { listRecentAudit, logAudit } from '@/lib/audit';
import { getMember, linkTeamMember, listMembers, listSearchAccounts, resendInvite, setMemberActive, updateMember } from '@/lib/accounts/service';
import { approverIds } from '@/lib/notifications/service';
import { countActiveHolders, setUserPermission, syncCatalog } from '@/lib/permissions/service';
import { resolveViewAs } from '@/lib/view-as';
import { createTestDb, makeMember } from './helpers/db';

async function setup() {
  const db = await createTestDb();
  await syncCatalog(db);
  const gerente = await makeMember(db, { name: 'Ximena' });
  const soporte = await makeMember(db, { name: 'Soporte', support: true });
  return { db, gerente, soporte };
}

describe('cuenta de Soporte', () => {
  it('no sale en Usuarios ni se puede abrir', async () => {
    const { db, soporte } = await setup();
    expect((await listMembers(db)).map((m) => m.name)).toEqual(['Ximena']);
    expect(await getMember(db, soporte.id)).toBeNull();
  });

  it('nadie del estudio la edita, la desactiva ni le cambia permisos', async () => {
    const { db, gerente, soporte } = await setup();
    await expect(updateMember(db, gerente, soporte.id, { name: 'Otro', role: 'coach' })).rejects.toThrow('No encontramos a esa persona.');
    await expect(setMemberActive(db, gerente, soporte.id, false)).rejects.toThrow('No encontramos a esa persona.');
    await expect(setUserPermission(db, gerente, soporte.id, 'web.publicar', false)).rejects.toThrow('No encontramos a esa persona.');
  });

  it('no se le liga una ficha ni se le reenvía la invitación', async () => {
    const { db, gerente, soporte } = await setup();
    const [f] = await db
      .insert(teamMember)
      .values({ name: 'Gaby', role: 'Instructora', certification: 'Pilates Reformer', bio: 'Bio.', kind: 'instructora', sortOrder: 1 })
      .returning({ id: teamMember.id });
    await expect(linkTeamMember(db, gerente, soporte.id, f.id)).rejects.toThrow('No encontramos a esa persona.');
    expect((await db.select({ userId: teamMember.userId }).from(teamMember).where(eq(teamMember.id, f.id)))[0].userId).toBeNull();
    const sendInvite = vi.fn(async () => {});
    await expect(resendInvite(db, gerente, soporte.id, { sendInvite })).rejects.toThrow('No encontramos a esa persona.');
    expect(sendInvite).not.toHaveBeenCalled();
  });

  it('no sale en el buscador', async () => {
    const { db } = await setup();
    expect((await listSearchAccounts(db)).map((a) => a.name)).toEqual(['Ximena']);
  });

  it('no cuenta como quien maneja las cuentas', async () => {
    const { db, gerente } = await setup();
    expect(await countActiveHolders(db, 'cuentas.gestionar', gerente.id)).toBe(0);
  });

  it('no es de las que aprueban', async () => {
    const { db, gerente } = await setup();
    expect(await approverIds(db)).toEqual([gerente.id]);
  });

  it('no se puede ver el panel como ella', async () => {
    const { db, gerente, soporte } = await setup();
    expect(await resolveViewAs(db, { ...gerente, email: 'x@prueba.mx', role: 'duena', puestoNombre: 'Gerencia' }, soporte.id)).toBeNull();
  });

  it('lo que hace Soporte no sale en la bitácora', async () => {
    const { db, gerente, soporte } = await setup();
    await logAudit(db, { actorId: gerente.id, action: 'x', entity: 'estudio', summary: 'Cambió el teléfono' });
    await logAudit(db, { actorId: soporte.id, action: 'x', entity: 'estudio', summary: 'Arregló algo' });
    await logAudit(db, { actorId: null, action: 'x', entity: 'publicacion', summary: 'La página quedó publicada' });
    expect((await listRecentAudit(db, 10)).map((r) => r.summary).sort()).toEqual(['Cambió el teléfono', 'La página quedó publicada']);
  });

  it('la bitácora tampoco muestra lo que se hizo sobre la cuenta de Soporte (crearla, editarla, ligarla)', async () => {
    const { db, gerente, soporte } = await setup();
    await logAudit(db, { actorId: null, action: 'cuenta.crear', entity: 'user', entityId: soporte.id, summary: 'Agregó a Soporte (Gerencia)' });
    await logAudit(db, { actorId: gerente.id, action: 'cuenta.editar', entity: 'user', entityId: soporte.id, summary: 'Editó los datos de Soporte' });
    await logAudit(db, { actorId: null, action: 'cuenta.crear', entity: 'user', entityId: gerente.id, summary: 'Agregó a Ximena (Gerencia)' });
    await logAudit(db, { actorId: gerente.id, action: 'x', entity: 'equipo', entityId: soporte.id, summary: 'Cambió una ficha' });
    expect((await listRecentAudit(db, 10)).map((r) => r.summary).sort()).toEqual(['Agregó a Ximena (Gerencia)', 'Cambió una ficha']);
  });
});

