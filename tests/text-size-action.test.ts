import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { getTextSize } from '@/lib/accounts/text-size';
import { loadMember, type Member } from '@/lib/member';
import { syncCatalog } from '@/lib/permissions/service';
import { VIEW_AS_BLOCKED } from '@/lib/view-as';
import { createTestDb, makeMember } from './helpers/db';

const state = vi.hoisted(() => ({ session: null as unknown }));
vi.mock('@/lib/session', () => ({
  requirePanelSession: async () => state.session,
  requireMember: async () => null,
}));
vi.mock('next/cache', () => ({ revalidatePath: () => {} }));

const { setTextSizeAction } = await import('@/app/panel/cuenta/text-size-action');

let db: Db;
beforeEach(async () => {
  db = await createTestDb();
  await syncCatalog(db);
  (globalThis as unknown as { __lumaDb?: Db }).__lumaDb = db;
});

const load = async (opts: Parameters<typeof makeMember>[1] = {}): Promise<Member> => (await loadMember(db, (await makeMember(db, opts)).id))!;

describe('setTextSizeAction', () => {
  it('guarda el tamaño de la persona con sesión', async () => {
    const a = await load();
    state.session = { real: a, viewed: null, viewAsEnded: false, sessionId: 's' };
    expect(await setTextSizeAction('mas-grande')).toEqual({ ok: true, data: 'mas-grande' });
    expect(await getTextSize(db, a.id)).toBe('mas-grande');
  });
  it('en "Ver como" no guarda nada', async () => {
    const a = await load();
    const b = await load({ role: 'coach' });
    state.session = { real: a, viewed: b, viewAsEnded: false, sessionId: 's' };
    expect(await setTextSizeAction('grande')).toMatchObject({ ok: false, message: VIEW_AS_BLOCKED });
    expect(await getTextSize(db, a.id)).toBe('normal');
    expect(await getTextSize(db, b.id)).toBe('normal');
  });
});
