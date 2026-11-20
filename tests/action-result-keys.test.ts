import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/session', () => ({ requireMember: vi.fn(), requirePanelSession: vi.fn() }));
vi.mock('@/lib/view-as', () => ({ assertWritable: vi.fn() }));

import { toActionError } from '@/lib/action-result';
import { ConflictError } from '@/lib/errors';

describe('toActionError con choque de varios grupos', () => {
  it('lleva las claves que chocaron', () => {
    const r = toActionError(Object.assign(new ConflictError(), { keys: ['redes'] }));
    expect(r).toMatchObject({ ok: false, code: 'conflict', conflictKeys: ['redes'] });
  });
  it('sin claves no agrega el campo', () => {
    expect(toActionError(new ConflictError())).not.toHaveProperty('conflictKeys');
  });
});
