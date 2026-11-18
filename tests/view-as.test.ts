import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { loadMember, type Member } from '@/lib/member';
import { syncCatalog } from '@/lib/permissions/service';
import { VIEW_AS_BLOCKED, VIEW_AS_SECONDS, assertWritable, readViewAs, resolveViewAs, signViewAs, type PanelSession } from '@/lib/view-as';
import { createTestDb, makeMember } from './helpers/db';

// runAction lee la sesión de Next: aquí se reemplaza por una sesión de prueba.
const session = vi.hoisted(() => ({ current: null as PanelSession | null }));
vi.mock('@/lib/session', () => ({
  requirePanelSession: async () => session.current,
  requireMember: async () => session.current && (session.current.viewed ?? session.current.real),
}));
const { runAction, runReadAction } = await import('@/lib/action-result');

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
  await syncCatalog(db);
});

describe('resolveViewAs', () => {
  it('quien maneja cuentas ve como otra persona activa', async () => {
    const duena = (await loadMember(db, (await makeMember(db)).id))!;
    const coach = await makeMember(db, { name: 'Gaby', role: 'coach' });
    const viewed = await resolveViewAs(db, duena, coach.id);
    expect(viewed).toMatchObject({ id: coach.id, name: 'Gaby' });
    expect([...viewed!.permissions].sort()).toEqual(['perfil.proponer']);
  });

  it('nadie más puede, ni como sí misma, ni con cuentas desactivadas', async () => {
    const duena = (await loadMember(db, (await makeMember(db)).id))!;
    const coach = (await loadMember(db, (await makeMember(db, { role: 'coach' })).id))!;
    const off = await makeMember(db, { active: false });
    expect(await resolveViewAs(db, coach, duena.id)).toBeNull();
    expect(await resolveViewAs(db, duena, duena.id)).toBeNull();
    expect(await resolveViewAs(db, duena, off.id)).toBeNull();
    expect(await resolveViewAs(db, duena, 'no-existe')).toBeNull();
    expect(await resolveViewAs(db, duena, undefined)).toBeNull();
  });

  it('si a la dueña le quitan el permiso, deja de ver como otra persona', async () => {
    const duena = (await loadMember(db, (await makeMember(db)).id))!;
    const coach = await makeMember(db, { role: 'coach' });
    const sinPermiso: Member = { ...duena, permissions: new Set([...duena.permissions].filter((k) => k !== 'cuentas.gestionar')) };
    expect(await resolveViewAs(db, sinPermiso, coach.id)).toBeNull();
  });
});

describe('cookie firmada', () => {
  const secret = 'secreto-de-prueba-con-mas-de-32-letras';
  const now = Date.UTC(2026, 10, 17, 12);

  it('vale para la misma sesión hasta que vence', () => {
    const v = signViewAs(secret, 'sesion-1', 'persona-1', now);
    expect(readViewAs(secret, 'sesion-1', v, now)).toBe('persona-1');
    expect(readViewAs(secret, 'sesion-1', v, now + (VIEW_AS_SECONDS - 1) * 1000)).toBe('persona-1');
    expect(readViewAs(secret, 'sesion-1', v, now + VIEW_AS_SECONDS * 1000)).toBeUndefined();
  });

  it('no sirve en otra sesión, con otro secreto ni modificada', () => {
    const v = signViewAs(secret, 'sesion-1', 'persona-1', now);
    expect(readViewAs(secret, 'sesion-2', v, now)).toBeUndefined();
    expect(readViewAs('otro-secreto-de-prueba-con-32-letras', 'sesion-1', v, now)).toBeUndefined();
    const [, exp, sig] = v.split('.');
    expect(readViewAs(secret, 'sesion-1', `persona-2.${exp}.${sig}`, now)).toBeUndefined();
    expect(readViewAs(secret, 'sesion-1', `persona-1.${Number(exp) + 3600}.${sig}`, now)).toBeUndefined();
    expect(readViewAs(secret, 'sesion-1', 'persona-1', now)).toBeUndefined();
    expect(readViewAs(secret, 'sesion-1', '', now)).toBeUndefined();
    expect(readViewAs(secret, 'sesion-1', undefined, now)).toBeUndefined();
    expect(readViewAs(secret, 'sesion-1', `persona-1.abc.${sig}`, now)).toBeUndefined();
  });
});

describe('en "Ver como" no se guarda nada', () => {
  async function sessions() {
    const real = (await loadMember(db, (await makeMember(db, { name: 'Ximena' })).id))!;
    const viewed = (await loadMember(db, (await makeMember(db, { name: 'Gaby', role: 'coach' })).id))!;
    return { real, viewed };
  }

  it('assertWritable da la cuenta real solo fuera de "Ver como"', async () => {
    const { real, viewed } = await sessions();
    expect(assertWritable({ real, viewed: null })).toBe(real);
    expect(() => assertWritable({ real, viewed })).toThrow(VIEW_AS_BLOCKED);
  });

  it('runAction no corre la acción y avisa', async () => {
    const { real, viewed } = await sessions();
    const fn = vi.fn(async () => 'hecho');
    session.current = { real, viewed };
    expect(await runAction(fn)).toEqual({ ok: false, message: VIEW_AS_BLOCKED, field: undefined, code: undefined });
    expect(fn).not.toHaveBeenCalled();

    session.current = { real, viewed: null };
    expect(await runAction(fn)).toEqual({ ok: true, data: 'hecho' });
    expect(fn).toHaveBeenCalledWith(real);
  });

  it('runReadAction lee con la persona vista y sus permisos', async () => {
    const { real, viewed } = await sessions();
    session.current = { real, viewed };
    const r = await runReadAction(async (m) => m.id);
    expect(r).toEqual({ ok: true, data: viewed.id });
  });
});
