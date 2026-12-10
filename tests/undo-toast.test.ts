import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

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

import { UNDO_MS, pauseUndoToasts, resumeUndoToasts, showAviso, showUndo } from '@/components/kit/undo-toast';
import { GENERIC_ERROR } from '@/lib/messages';

type Opts = { duration: number; action: { label: string; onClick: () => void } };
const last = () => calls.at(-1) as { msg: string; opts: Opts };
const flush = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => {
  calls.length = 0;
  success.mockClear();
  error.mockClear();
  resumeUndoToasts();
});

describe('showUndo', () => {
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

  it('con `done` como función, el aviso sale de lo que devolvió deshacer', async () => {
    showUndo('x', async () => ({ ok: true as const, data: { n: 2 } }), (d) => `Quedan ${d.n}`);
    last().opts.action.onClick();
    await flush();
    expect(success).toHaveBeenCalledWith('Quedan 2');
  });

  it('con el tipo «listo» sale con la palomita y el mismo «Deshacer»; sin él, como siempre', () => {
    const undo = async () => ({ ok: true as const, data: undefined });
    showUndo('Listo. Se agregó la clase.', undo, undefined, 'listo');
    expect(success).toHaveBeenCalledWith('Listo. Se agregó la clase.', expect.objectContaining({ duration: UNDO_MS, action: expect.objectContaining({ label: 'Deshacer' }) }));
    const n = success.mock.calls.length;
    showUndo('x', undo);
    expect(success.mock.calls).toHaveLength(n);
    expect(last()).toMatchObject({ msg: 'x', opts: { action: { label: 'Deshacer' } } });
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
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    resumeUndoToasts();
    vi.useRealTimers();
  });

  it('con foco queda sin límite y, si no corrió nada, al salir sigue con 7 s', async () => {
    showUndo('uno', async () => ({ ok: true as const, data: undefined }));
    const id = (last().opts as unknown as { id: string }).id;
    pauseUndoToasts();
    expect(last().opts).toMatchObject({ id, duration: Infinity });
  resumeUndoToasts();
    expect(last().opts).toMatchObject({ id, duration: UNDO_MS });
  });

  it('un aviso que ya cerró no se vuelve a emitir', async () => {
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

describe('el tiempo sigue donde iba', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(0);
  });
  afterEach(() => {
    resumeUndoToasts();
    vi.useRealTimers();
  });

  it('al salir el foco le queda lo que faltaba, no 7 s otra vez', () => {
    showUndo('seis', async () => ({ ok: true as const, data: undefined }));
    vi.advanceTimersByTime(3000);
    pauseUndoToasts();
    expect(last().opts.duration).toBe(Infinity);
    vi.advanceTimersByTime(10000);
    resumeUndoToasts();
    expect(last().msg).toBe('seis');
    expect(last().opts.duration).toBe(4000);
  });

  it('si casi se acababa, al salir le queda al menos 1 s', () => {
    showUndo('siete', async () => ({ ok: true as const, data: undefined }));
    vi.advanceTimersByTime(6500);
    pauseUndoToasts();
    resumeUndoToasts();
    expect(last().opts.duration).toBe(1000);
  });

  it('dos pausas seguidas descuentan solo lo que corrió', () => {
    showUndo('ocho', async () => ({ ok: true as const, data: undefined }));
    vi.advanceTimersByTime(2000);
    pauseUndoToasts();
    vi.advanceTimersByTime(5000);
    resumeUndoToasts();
    vi.advanceTimersByTime(1000);
    pauseUndoToasts();
    resumeUndoToasts();
    expect(last().opts.duration).toBe(4000);
  });

  it('un aviso que sale mientras está en pausa recibe 7 s al reanudar', () => {
    showUndo('nueve', async () => ({ ok: true as const, data: undefined }));
    pauseUndoToasts();
    // El foco sigue dentro de los avisos (aquí no hay navegador: se simula).
    vi.stubGlobal('document', { activeElement: { closest: () => ({}) } });
    try {
      showUndo('diez', async () => ({ ok: true as const, data: undefined }));
      expect(last()).toMatchObject({ msg: 'diez', opts: { duration: Infinity } });
      vi.advanceTimersByTime(5000);
      resumeUndoToasts();
      expect(last()).toMatchObject({ msg: 'diez', opts: { duration: UNDO_MS } });
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('showAviso (aviso con botón, p. ej. el «Listo» con «Publicar»)', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(0);
  });
  afterEach(() => {
    resumeUndoToasts();
    vi.useRealTimers();
  });
  type SOpts = { id: string; duration: number; action: { label: string; onClick: () => void } };
  const lastSuccess = () => success.mock.calls.at(-1) as [string, SOpts];

  it('el «Listo» sale con palomita, dura 7 s y se pausa y reanuda con el foco como el de Deshacer', () => {
    const publicar = vi.fn();
    showAviso('Listo. Sale en tu página cuando publiques.', { label: 'Publicar', onClick: publicar }, 'listo');
    const [msg, opts] = lastSuccess();
    expect(msg).toBe('Listo. Sale en tu página cuando publiques.');
    expect(opts).toMatchObject({ duration: UNDO_MS, action: { label: 'Publicar' } });
    vi.advanceTimersByTime(3000);
    pauseUndoToasts();
    expect(lastSuccess()[1]).toMatchObject({ id: opts.id, duration: Infinity });
    vi.advanceTimersByTime(20000);
    resumeUndoToasts();
    expect(lastSuccess()[1]).toMatchObject({ id: opts.id, duration: 4000 });
    expect(publicar).not.toHaveBeenCalled();
  });

  it('el botón corre una sola vez aunque se toque otra vez mientras el aviso se va', () => {
    const publicar = vi.fn();
    showAviso('Listo.', { label: 'Publicar', onClick: publicar }, 'listo');
    const { id, action } = lastSuccess()[1];
    action.onClick();
    action.onClick();
    expect(publicar).toHaveBeenCalledOnce();
    // Ya tocado, no revive al pausar y reanudar.
    const n = success.mock.calls.length;
    pauseUndoToasts();
    resumeUndoToasts();
    expect((success.mock.calls.slice(n) as [string, SOpts][]).some(([, o]) => o.id === id)).toBe(false);
  });

  it('sin tipo sale como el de Deshacer (sin palomita)', () => {
    showAviso('Aviso.', { label: 'Ver', onClick: vi.fn() });
    expect(last()).toMatchObject({ msg: 'Aviso.', opts: { duration: UNDO_MS, action: { label: 'Ver' } } });
  });

  it('Deshacer tocado dos veces deshace una sola vez', () => {
    const undo = vi.fn(async () => ({ ok: true as const, data: undefined }));
    showUndo('once', undo);
    last().opts.action.onClick();
    last().opts.action.onClick();
    expect(undo).toHaveBeenCalledOnce();
  });
});
