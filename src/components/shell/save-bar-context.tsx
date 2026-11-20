'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { useUnsavedGuard } from '@/lib/hooks/use-unsaved-guard';

/** Lo que el armazón necesita para dibujar la barra. `onSave` y `onDiscard` son lo que hacen sus dos botones. */
export type SaveBarState = { dirty: boolean; saving: boolean; error: string | null; onSave: () => void; onDiscard: () => void } | null;

type Slot = {
  state: SaveBarState;
  set: (s: SaveBarState) => void;
  /** Veces que se intentó salir con cambios sin guardar (0 si no). La barra parpadea con cada una. */
  nudge: number;
  bump: () => void;
};

const Ctx = createContext<Slot>({ state: null, set: () => {}, nudge: 0, bump: () => {} });

/** Una sola barra por pantalla: la pantalla la registra; el armazón la dibuja (computadora) o cambia la barra flotante por ella (celular). */
export function SaveBarProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<SaveBarState>(null);
  const [nudge, setNudge] = useState(0);
  const set = useCallback((s: SaveBarState) => {
    setState(s);
    // Ya guardó o descartó: el "Guarda o descarta antes de salir" se va.
    if (!s?.dirty) setNudge(0);
  }, []);
  const bump = useCallback(() => setNudge((n) => n + 1), []);
  const value = useMemo(() => ({ state, set, nudge, bump }), [state, set, nudge, bump]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useSaveBarSlot = () => useContext(Ctx);

export const SAVED_FOR_PUBLISH = 'Guardado. Saldrá en tu página cuando publiques.';

/** Después de un guardado que falló, el foco va al primer campo marcado (cuando la pantalla ya pintó el error). */
function focusFirstInvalid() {
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      document.querySelector<HTMLElement>('main [aria-invalid="true"]')?.focus();
    }),
  );
}

export type UseSaveBarOptions = {
  /** Hay algo distinto de lo guardado. Solo entonces se ve la barra. */
  dirty: boolean;
  saving: boolean;
  /** Qué salió mal al guardar, para la barra (la pantalla marca además sus campos con aria-invalid). */
  error: string | null;
  /** Guarda todo. true: quedó guardado (la barra muestra el aviso). false: no se pudo (el foco va al primer campo con error). No debe lanzar: los errores de red también dan false con `error`. */
  onSave: () => Promise<boolean> | boolean;
  /** Regresa la pantalla a lo guardado. */
  onDiscard: () => void;
  /** El formulario de la pantalla: Guardar de la barra lo envía (así pasan los límites de LimitedField y `required`). */
  form?: React.RefObject<HTMLFormElement | null>;
  /** El aviso al guardar. Por omisión, "Guardado. Saldrá en tu página cuando publiques."; null para no mostrar ninguno. */
  savedMessage?: string | null;
};

/**
 * Una pantalla registra su barra de guardar. Contrato:
 * - Con `form`: el formulario lleva `onSubmit={bar.onSubmit}`. Guardar de la barra, ⌘S/Ctrl S y Enter en un
 *   campo envían el formulario; si un LimitedField se pasó, el envío se detiene ahí (aviso y foco en el campo).
 *   Si no, se llama a `onSave`.
 * - Sin `form`: Guardar llama directo a `onSave`; la pantalla revisa sus límites ella misma.
 * - Si `onSave` da true, la barra muestra el aviso de guardado. Si da false, la pantalla pone `error` y marca sus
 *   campos con aria-invalid: el foco va al primero.
 * - Ya trae el aviso de `beforeunload` (cerrar la pestaña); los enlaces del panel los detiene el armazón.
 */
export function useSaveBar(opts: UseSaveBarOptions) {
  const { set } = useSaveBarSlot();
  const latest = useRef(opts);
  useEffect(() => {
    latest.current = opts;
  });

  // Un doble clic (o Ctrl S dos veces) no guarda dos veces, aunque `saving` todavía no llegue.
  const inFlight = useRef(false);
  const commit = useCallback(async () => {
    const o = latest.current;
    if (o.saving || inFlight.current) return;
    inFlight.current = true;
    let ok: boolean;
    try {
      ok = await o.onSave();
    } finally {
      inFlight.current = false;
    }
    if (ok) {
      const msg = latest.current.savedMessage === undefined ? SAVED_FOR_PUBLISH : latest.current.savedMessage;
      if (msg) toast.success(msg);
    } else focusFirstInvalid();
  }, []);

  const onSubmit = useCallback(
    (e: React.FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      void commit();
    },
    [commit],
  );

  // Lo que hace el botón Guardar de la barra.
  const save = useCallback(() => {
    const form = latest.current.form?.current;
    // Con formulario se envía: si algo se pasó de su límite, LimitedField detiene el envío, avisa y lleva el foco.
    if (form) form.requestSubmit();
    else void commit();
  }, [commit]);
  const discard = useCallback(() => latest.current.onDiscard(), []);

  const { dirty, saving, error } = opts;
  useEffect(() => {
    set({ dirty, saving, error, onSave: save, onDiscard: discard });
  }, [set, dirty, saving, error, save, discard]);
  useEffect(() => () => set(null), [set]);

  useUnsavedGuard(dirty, { links: false });
  return { onSubmit, save };
}
