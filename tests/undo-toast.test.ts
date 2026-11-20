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

describe('pausa por foco', () => {
  it('con foco queda sin límite y al salir vuelve a 7 s', async () => {
    const { pauseUndoToasts, resumeUndoToasts } = await import('@/components/kit/undo-toast');
    showUndo('uno', async () => ({ ok: true as const, data: undefined }));
    const id = (last().opts as unknown as { id: string }).id;
    pauseUndoToasts();
    expect(last().opts).toMatchObject({ id, duration: Infinity });
    resumeUndoToasts();
    expect(last().opts).toMatchObject({ id, duration: UNDO_MS });
  });

  it('un aviso que ya cerró no se vuelve a emitir', async () => {
    const { pauseUndoToasts } = await import('@/components/kit/undo-toast');
    showUndo('dos', async () => ({ ok: true as const, data: undefined }));
    const o = last().opts as unknown as { onAutoClose: () => void };
    o.onAutoClose();
    const n = calls.length;
    pauseUndoToasts();
    const reissued = (calls.slice(n) as { msg: string }[]).some((c) => c.msg === 'dos');
    expect(reissued).toBe(false);
  });
});

describe('Deshacer pulsado', () => {
  it('no revive el aviso al pausar y reanudar', async () => {
    const { pauseUndoToasts, resumeUndoToasts } = await import('@/components/kit/undo-toast');
    resumeUndoToasts();
    showUndo('tres', async () => ({ ok: true as const, data: undefined }));
    last().opts.action.onClick();
    const n = calls.length;
    pauseUndoToasts();
    resumeUndoToasts();
    expect((calls.slice(n) as { msg: string }[]).some((c) => c.msg === 'tres')).toBe(false);
  });
});

describe('pausa y avisos que desaparecen', () => {
  it('al quedar sin avisos se quita la pausa', async () => {
    const { pauseUndoToasts, resumeUndoToasts } = await import('@/components/kit/undo-toast');
    resumeUndoToasts();
    showUndo('cuatro', async () => ({ ok: true as const, data: undefined }));
    pauseUndoToasts(); // foco dentro
    last().opts.action.onClick(); // el aviso se quita sin blur
    showUndo('cinco', async () => ({ ok: true as const, data: undefined }));
    expect(last().opts.duration).toBe(UNDO_MS);
    const n = calls.length;
    pauseUndoToasts(); // si seguía "pausado" esto no haría nada
    expect(calls.length).toBeGreaterThan(n);
    resumeUndoToasts();
  });
});
