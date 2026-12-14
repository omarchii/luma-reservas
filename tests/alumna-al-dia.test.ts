import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FUERA_MINIMO, hastaMedianoche, ponerseAlDia, RUTAS_AL_DIA, tocaPonerseAlDia } from '@/lib/alumna/al-dia';

// 5a, F12 (decidido por el usuario: «sí, solita»): la app de la alumna vuelve a leer sus datos al volver a ella (pestaña o
// app instalada que regresa del fondo) tras un rato fuera y al pasar la medianoche de Cancún, sin nada nuevo que se vea.

/** Un `document` de juguete: se esconde y se vuelve a ver. */
function documento(visible = true) {
  const t = new EventTarget() as EventTarget & { visibilityState: DocumentVisibilityState };
  t.visibilityState = visible ? 'visible' : 'hidden';
  return t;
}
const verse = (doc: ReturnType<typeof documento>, visible: boolean) => {
  doc.visibilityState = visible ? 'visible' : 'hidden';
  doc.dispatchEvent(new Event('visibilitychange'));
};

/** Las 10:00 AM de Cancún del 14 de diciembre (UTC-5). */
const MANANA = new Date('2026-12-14T15:00:00Z');

let doc: ReturnType<typeof documento>;
let win: EventTarget;
let leer: ReturnType<typeof vi.fn<() => void>>;
let hay: ReturnType<typeof vi.fn<() => Promise<boolean>>>;
let hoja: boolean;
let dejar: () => void;

function arrancar() {
  dejar = ponerseAlDia({ leer, doc, win, hay, hayHojaAbierta: () => hoja });
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(MANANA);
  doc = documento();
  win = new EventTarget();
  leer = vi.fn();
  hay = vi.fn(async () => true);
  hoja = false;
});
afterEach(() => {
  dejar?.();
  vi.useRealTimers();
});

describe('hastaMedianoche (Cancún, UTC-5 fijo)', () => {
  it('cuenta hasta las 00:00 de Cancún, no las de UTC ni las del aparato', () => {
    expect(hastaMedianoche(Date.parse('2026-12-15T04:59:00Z'))).toBe(60_000); // 23:59 del 14 en Cancún
    expect(hastaMedianoche(Date.parse('2026-12-15T05:00:00Z'))).toBe(24 * 3_600_000); // justo las 00:00 del 15
    expect(hastaMedianoche(Date.parse('2026-12-14T15:00:00Z'))).toBe(14 * 3_600_000); // 10:00 AM
  });
});

describe('dónde se pone al día', () => {
  it('Reservar (el horario) y Mis clases; no donde se escribe algo (Mis datos, Tu salud) ni en otras', () => {
    expect(RUTAS_AL_DIA).toEqual(['/', '/mis-clases']);
    expect(tocaPonerseAlDia('/')).toBe(true);
    expect(tocaPonerseAlDia('/mis-clases')).toBe(true);
    expect(tocaPonerseAlDia('/cuenta/salud')).toBe(false);
    expect(tocaPonerseAlDia('/cuenta/datos')).toBe(false);
    expect(tocaPonerseAlDia('/mis-clases/cambiar')).toBe(false);
    expect(tocaPonerseAlDia('/clase/abc')).toBe(false);
  });
});

describe('al volver a la app', () => {
  it('tras un rato fuera (60 s o más) vuelve a leer, una vez', async () => {
    arrancar();
    verse(doc, false);
    await vi.advanceTimersByTimeAsync(FUERA_MINIMO);
    verse(doc, true);
    await vi.advanceTimersByTimeAsync(0);
    expect(leer).toHaveBeenCalledOnce();
  });

  it('un cambio de pestaña rápido no pide nada', async () => {
    arrancar();
    for (let i = 0; i < 5; i++) {
      verse(doc, false);
      await vi.advanceTimersByTimeAsync(20_000);
      verse(doc, true);
      await vi.advanceTimersByTimeAsync(1_000);
    }
    expect(leer).not.toHaveBeenCalled();
    expect(hay).not.toHaveBeenCalled();
  });

  it('si pasó la medianoche mientras estaba fuera, vuelve a leer aunque fuera un momento', async () => {
    vi.setSystemTime(new Date('2026-12-15T04:59:45Z')); // 23:59:45 en Cancún
    arrancar();
    verse(doc, false);
    await vi.advanceTimersByTimeAsync(30_000); // ya es el 15: la medianoche le tocó escondida y no leyó
    expect(leer).not.toHaveBeenCalled();
    verse(doc, true);
    await vi.advanceTimersByTimeAsync(0);
    expect(leer).toHaveBeenCalledOnce();
  });

  it('abierta en el fondo desde el principio (la app instalada que vuelve), cuenta desde que arrancó', async () => {
    doc = documento(false);
    arrancar();
    await vi.advanceTimersByTimeAsync(2 * FUERA_MINIMO);
    verse(doc, true);
    await vi.advanceTimersByTimeAsync(0);
    expect(leer).toHaveBeenCalledOnce();
  });
});

describe('a la medianoche de Cancún', () => {
  it('a la vista, vuelve a leer al pasar las 00:00, y la noche siguiente otra vez', async () => {
    vi.setSystemTime(new Date('2026-12-15T04:59:00Z')); // 23:59
    arrancar();
    await vi.advanceTimersByTimeAsync(59_000);
    expect(leer).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(5_000);
    expect(leer).toHaveBeenCalledOnce();
    await vi.advanceTimersByTimeAsync(24 * 3_600_000);
    expect(leer).toHaveBeenCalledTimes(2);
  });
});

describe('sin perder lo que tiene abierto', () => {
  it('con una hoja abierta espera a que se cierre', async () => {
    arrancar();
    verse(doc, false);
    await vi.advanceTimersByTimeAsync(2 * FUERA_MINIMO);
    hoja = true;
    verse(doc, true);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(leer).not.toHaveBeenCalled();
    hoja = false;
    await vi.advanceTimersByTimeAsync(10_000);
    expect(leer).toHaveBeenCalledOnce();
  });

  it('sin red no lee (Next cambiaría la página entera): lee cuando vuelve', async () => {
    hay.mockResolvedValue(false);
    arrancar();
    verse(doc, false);
    await vi.advanceTimersByTimeAsync(2 * FUERA_MINIMO);
    verse(doc, true);
    await vi.advanceTimersByTimeAsync(0);
    expect(hay).toHaveBeenCalled();
    expect(leer).not.toHaveBeenCalled();
    hay.mockResolvedValue(true);
    win.dispatchEvent(new Event('online'));
    await vi.advanceTimersByTimeAsync(0);
    expect(leer).toHaveBeenCalledOnce();
  });

  it('al dejarlo (otra pantalla), ya no lee nada', async () => {
    arrancar();
    dejar();
    verse(doc, false);
    await vi.advanceTimersByTimeAsync(2 * FUERA_MINIMO);
    verse(doc, true);
    await vi.advanceTimersByTimeAsync(24 * 3_600_000);
    expect(leer).not.toHaveBeenCalled();
  });
});
