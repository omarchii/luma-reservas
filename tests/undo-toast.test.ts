import { beforeEach, describe, expect, it, vi } from 'vitest';

const calls: unknown[] = [];
const { success, error } = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('sonner', () => ({
  toast: Object.assign(
    (msg: string, opts: unknown) => {
      calls.push({ msg, opts });
      return 1;
    },
    { error, success, dismiss: vi.fn() },
  ),
}));

import { UNDO_MS, showUndo } from '@/components/kit/undo-toast';
import { GENERIC_ERROR } from '@/lib/messages';

type Opts = { duration: number; action: { label: string; onClick: () => void } };
const last = () => calls.at(-1) as { msg: string; opts: Opts };
const flush = () => new Promise((r) => setTimeout(r, 0));

describe('showUndo', () => {
  beforeEach(() => {
    success.mockClear();
    error.mockClear();
  });

  it('dura 7 s y trae el botón Deshacer', async () => {
    const undo = vi.fn(async () => ({ ok: true as const, data: undefined }));
    showUndo('Moviste a Vero al lugar 2.', undo);
    const { msg, opts } = last();
    expect(UNDO_MS).toBe(7000);
    expect(msg).toBe('Moviste a Vero al lugar 2.');
    expect(opts.duration).toBe(7000);
    expect(opts.action.label).toBe('Deshacer');
    opts.action.onClick();
    expect(undo).toHaveBeenCalledOnce();
  });

  it('si deshacer sale bien, avisa que quedó como estaba', async () => {
    showUndo('x', async () => ({ ok: true as const, data: undefined }));
    last().opts.action.onClick();
    await flush();
    expect(success).toHaveBeenCalledWith('Listo, quedó como estaba.');
  });

  it('si deshacer falla con mensaje, lo muestra', async () => {
    showUndo('x', async () => ({ ok: false as const, message: 'Ya no se puede.' }));
    last().opts.action.onClick();
    await flush();
    expect(error).toHaveBeenCalledWith('Ya no se puede.');
  });

  it('si deshacer lanza error, muestra el mensaje genérico', async () => {
    showUndo('x', async () => {
      throw new Error('red');
    });
    last().opts.action.onClick();
    await flush();
    expect(error).toHaveBeenCalledWith(GENERIC_ERROR);
  });
});
