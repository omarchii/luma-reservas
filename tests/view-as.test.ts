import { createHmac } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { loadMember, type Member } from '@/lib/member';
import { syncCatalog } from '@/lib/permissions/service';
import {
  VIEW_AS_BLOCKED,
  VIEW_AS_COOKIE_SECONDS,
  VIEW_AS_ENDED,
  VIEW_AS_SECONDS,
  assertWritable,
  readViewAs,
  resolvePanelViewAs,
  resolveViewAs,
  signViewAs,
  type PanelSession,
} from '@/lib/view-as';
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
    expect([...viewed!.permissions].sort()).toEqual(['clases.nota', 'clases.ver_propias', 'lista.pasar', 'perfil.proponer', 'salud.ver_propias']);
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
  const none = { status: 'none' };

  it('vale para la misma sesión hasta que vence, y después se sabe que venció', () => {
    const v = signViewAs(secret, 'sesion-1', 'persona-1', now);
    expect(readViewAs(secret, 'sesion-1', v, now)).toEqual({ status: 'valid', targetId: 'persona-1' });
    expect(readViewAs(secret, 'sesion-1', v, now + (VIEW_AS_SECONDS - 1) * 1000)).toEqual({ status: 'valid', targetId: 'persona-1' });
    expect(readViewAs(secret, 'sesion-1', v, now + VIEW_AS_SECONDS * 1000)).toEqual({ status: 'expired', targetId: 'persona-1' });
  });

  it('la cookie dura más que la firma, para notar que venció', () => {
    expect(VIEW_AS_COOKIE_SECONDS).toBeGreaterThan(VIEW_AS_SECONDS);
  });

  it('no sirve en otra sesión, con otro secreto ni modificada', () => {
    const v = signViewAs(secret, 'sesion-1', 'persona-1', now);
    expect(readViewAs(secret, 'sesion-2', v, now)).toEqual(none);
    expect(readViewAs('otro-secreto-de-prueba-con-32-letras', 'sesion-1', v, now)).toEqual(none);
    const [, exp, sig] = v.split('.');
    expect(readViewAs(secret, 'sesion-1', `persona-2.${exp}.${sig}`, now)).toEqual(none);
    expect(readViewAs(secret, 'sesion-1', `persona-1.${Number(exp) + 3600}.${sig}`, now)).toEqual(none);
    expect(readViewAs(secret, 'sesion-1', 'persona-1', now)).toEqual(none);
    expect(readViewAs(secret, 'sesion-1', '', now)).toEqual(none);
    expect(readViewAs(secret, 'sesion-1', undefined, now)).toEqual(none);
    expect(readViewAs(secret, 'sesion-1', `persona-1.abc.${sig}`, now)).toEqual(none);
  });

  it('no firma con el secreto tal cual, sino con una llave propia', () => {
    const v = signViewAs(secret, 'sesion-1', 'persona-1', now);
    const [, exp, sig] = v.split('.');
    const raw = createHmac('sha256', secret).update(`sesion-1:persona-1:${exp}`).digest('base64url');
    expect(sig).not.toBe(raw);
  });
});

describe('Ver como que terminó solo', () => {
  it('sin cookie o de otra sesión: no hay Ver como', async () => {
    const duena = (await loadMember(db, (await makeMember(db)).id))!;
    expect(await resolvePanelViewAs(db, duena, { status: 'none' })).toEqual({ viewed: null, viewAsEnded: false });
  });

  it('vigente y con persona activa: se ve como ella', async () => {
    const duena = (await loadMember(db, (await makeMember(db)).id))!;
    const coach = await makeMember(db, { role: 'coach' });
    const r = await resolvePanelViewAs(db, duena, { status: 'valid', targetId: coach.id });
    expect(r.viewed?.id).toBe(coach.id);
    expect(r.viewAsEnded).toBe(false);
  });

  it('vencida, persona desactivada o dueña sin permiso: terminó y no deja guardar', async () => {
    const duena = (await loadMember(db, (await makeMember(db)).id))!;
    const coach = await makeMember(db, { role: 'coach' });
    const off = await makeMember(db, { active: false });
    const sinPermiso: Member = { ...duena, permissions: new Set() };
    const ended = { viewed: null, viewAsEnded: true };
    expect(await resolvePanelViewAs(db, duena, { status: 'expired', targetId: coach.id })).toEqual(ended);
    expect(await resolvePanelViewAs(db, duena, { status: 'valid', targetId: off.id })).toEqual(ended);
    expect(await resolvePanelViewAs(db, sinPermiso, { status: 'valid', targetId: coach.id })).toEqual(ended);
    expect(() => assertWritable({ real: duena, ...ended })).toThrow(VIEW_AS_ENDED);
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

  it('runAction tampoco guarda si Ver como terminó solo', async () => {
    const { real } = await sessions();
    const fn = vi.fn(async () => 'hecho');
    session.current = { real, viewed: null, viewAsEnded: true };
    expect(await runAction(fn)).toMatchObject({ ok: false, message: VIEW_AS_ENDED });
    expect(fn).not.toHaveBeenCalled();
  });

  it('runReadAction lee con la persona vista y sus permisos', async () => {
    const { real, viewed } = await sessions();
    session.current = { real, viewed };
    const r = await runReadAction(async (m) => m.id);
    expect(r).toEqual({ ok: true, data: viewed.id });
  });
});
