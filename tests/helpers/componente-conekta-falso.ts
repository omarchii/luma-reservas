import { vi } from 'vitest';

/*
 * El Checkout Component de Conekta, de mentira: solo lo que dice su referencia (docs/referencia-del-checkout-component,
 * 2026-08-11) y un `document` en chico para su script. No llama a nadie. Cada prueba decide qué avisa y cuándo.
 */
type Avisos = Partial<Record<'onGetInfoSuccess' | 'onFinalizePayment' | 'onErrorPayment' | 'onChargeFailed' | 'onFormError' | 'onUpdateSubmitTrigger', (x?: unknown) => void>>;
export type Montaje = { config: Record<string, unknown>; callbacks: Avisos; options: Record<string, unknown> };
type Etiqueta = { src: string; crossOrigin: string | null; onload: (() => void) | null; onerror: (() => void) | null; remove: () => void };

export function componenteFalso(x: { enLinea?: boolean } = {}) {
  const montajes: Montaje[] = [];
  const guiones: Etiqueta[] = [];
  const quitados: Etiqueta[] = [];
  const oyentes = new Map<string, Set<() => void>>();
  const red = { onLine: x.enLinea ?? true };
  const limpiar = vi.fn();
  const ventana: Record<string, unknown> = {
    addEventListener: (n: string, f: () => void) => void (oyentes.get(n) ?? oyentes.set(n, new Set()).get(n)!).add(f),
    removeEventListener: (n: string, f: () => void) => void oyentes.get(n)?.delete(f),
  };
  vi.stubGlobal('window', ventana);
  vi.stubGlobal('navigator', red);
  vi.stubGlobal('document', {
    createElement: () => {
      const e: Etiqueta = { src: '', crossOrigin: null, onload: null, onerror: null, remove: () => void quitados.push(e) };
      return e;
    },
    head: { append: (e: Etiqueta) => void guiones.push(e) },
    getElementById: () => ({ replaceChildren: limpiar }),
  });
  const Integration = vi.fn((m: Montaje) => void montajes.push(m));
  const submit = vi.fn();
  return {
    montajes, guiones, quitados, red, submit, Integration, limpiar,
    /** El script llegó: deja su global y avisa. */
    llega: async () => {
      ventana.ConektaCheckoutComponents = { Integration };
      guiones.at(-1)!.onload?.();
      await vi.advanceTimersByTimeAsync(0);
    },
    falla: async () => {
      guiones.at(-1)!.onerror?.();
      await vi.advanceTimersByTimeAsync(0);
    },
    vuelveLaRed: async () => {
      red.onLine = true;
      oyentes.get('online')?.forEach((f) => f());
      await vi.advanceTimersByTimeAsync(0);
    },
    avisa: (n: keyof Avisos, dato?: unknown) => montajes.at(-1)!.callbacks[n]?.(dato),
    /** Lista para pagar: entrega su función de cobrar. */
    lista: () => montajes.at(-1)!.callbacks.onUpdateSubmitTrigger?.(submit),
  };
}
