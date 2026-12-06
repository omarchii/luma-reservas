import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/session', () => ({ requireMember: vi.fn(), requirePanelSession: vi.fn() }));
vi.mock('@/lib/view-as', () => ({ assertWritable: vi.fn() }));

import { toActionError } from '@/lib/action-result';
import { ConflictError, UserFacingError } from '@/lib/errors';

describe('toActionError con choque de varios grupos', () => {
  it('lleva las claves que chocaron', () => {
    const r = toActionError(Object.assign(new ConflictError(), { keys: ['redes'] }));
    expect(r).toMatchObject({ ok: false, code: 'conflict', conflictKeys: ['redes'] });
  });
  it('sin claves no agrega el campo', () => {
    expect(toActionError(new ConflictError())).not.toHaveProperty('conflictKeys');
  });
});

describe('toActionError con «ya es tarde» (revisión de la tarea 14)', () => {
  it('lleva el código para que la pantalla vuelva a preguntar con «tarde»', async () => {
    const { CancelChangedError } = await import('@/lib/booking/cancel');
    const r = toActionError(new CancelChangedError(6));
    expect(r).toMatchObject({ ok: false, code: 'ya_es_tarde' });
    expect(r.message).toContain('6 horas');
  });
  it('un error común no lleva código', () => {
    expect(toActionError(new UserFacingError('Revisa los datos.'))).toEqual({ ok: false, message: 'Revisa los datos.', field: undefined, code: undefined });
  });
});
