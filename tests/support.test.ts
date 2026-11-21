import { describe, expect, it } from 'vitest';
import { listRecentAudit, logAudit } from '@/lib/audit';
import { getMember, listMembers, setMemberActive, updateMember } from '@/lib/accounts/service';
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
    expect(await resolveViewAs(db, { ...gerente, email: 'x@prueba.mx', role: 'duena' }, soporte.id)).toBeNull();
  });

  it('lo que hace Soporte no sale en la bitácora', async () => {
    const { db, gerente, soporte } = await setup();
    await logAudit(db, { actorId: gerente.id, action: 'x', entity: 'estudio', summary: 'Cambió el teléfono' });
    await logAudit(db, { actorId: soporte.id, action: 'x', entity: 'estudio', summary: 'Arregló algo' });
    await logAudit(db, { actorId: null, action: 'x', entity: 'publicacion', summary: 'La página quedó publicada' });
    expect((await listRecentAudit(db, 10)).map((r) => r.summary).sort()).toEqual(['Cambió el teléfono', 'La página quedó publicada']);
  });
});

