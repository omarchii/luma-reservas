'use client';

import { createContext, useCallback, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { useUnsavedGuard } from '@/lib/hooks/use-unsaved-guard';

/**
 * Lo que el armazón necesita para dibujar la barra. `onSave` y `onDiscard` son lo que hacen sus dos botones.
 * `owner` es quién la registró (useSaveBar): al desmontarse, una pantalla solo borra su propia barra.
 */
export type SaveBarState = { dirty: boolean; saving: boolean; error: string | null; onSave: () => void; onDiscard: () => void; owner?: string; labels?: SaveBarLabels } | null;

/** Textos propios de una pantalla para la barra (por ejemplo, la coach "manda" en vez de "guardar"). */
export type SaveBarLabels = { text?: string; save?: string; saving?: string };

type SetSaveBar = (next: SaveBarState | ((prev: SaveBarState) => SaveBarState)) => void;

type Slot = {
  state: SaveBarState;
  set: SetSaveBar;
  /** Veces que se intentó salir con cambios sin guardar (0 si no). La barra parpadea con cada una. */
  nudge: number;
  bump: () => void;
};

const Ctx = createContext<Slot>({ state: null, set: () => {}, nudge: 0, bump: () => {} });

/**
 * Una sola barra por pantalla: la pantalla la registra; el armazón la dibuja (computadora) o cambia la barra
 * flotante por ella (celular).
 */
export function SaveBarProvider({ children }: { children: React.ReactNode }) {
  const [state, set] = useState<SaveBarState>(null);
  const [nudge, setNudge] = useState(0);
  // Ya guardó o descartó: el "Guarda o descarta antes de salir" se va.
  if (!state?.dirty && nudge !== 0) setNudge(0);
  const bump = useCallback(() => setNudge((n) => n + 1), []);
  const value = useMemo(() => ({ state, set, nudge, bump }), [state, nudge, bump]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useSaveBarSlot = () => useContext(Ctx);

export const SAVED_FOR_PUBLISH = 'Guardado. Saldrá en tu página cuando publiques.';

/** Marca del botón Guardar de la barra: ahí va el foco si un guardado falla sin campo marcado. */
export const SAVE_BUTTON_ATTR = 'data-savebar-save';

/**
 * Después de un guardado que falló, el foco va al primer campo marcado (cuando la pantalla ya pintó el error);
 * si no hay ninguno (por ejemplo, sin internet), al botón Guardar de la barra, junto al mensaje.
 */
function focusFirstInvalid() {
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      // Primero el campo con error; si no hay, un aviso que pide decidir algo (data-savebar-focus, p. ej. el de
      // cambio ajeno); si tampoco, Guardar.
      const target = document.querySelector<HTMLElement>('main [aria-invalid="true"]') ?? document.querySelector<HTMLElement>('main [data-savebar-focus]') ?? document.querySelector<HTMLElement>(`[${SAVE_BUTTON_ATTR}]`);
      target?.focus();
    }),
  );
}

export type UseSaveBarOptions = {
  /** Hay algo distinto de lo guardado. Solo entonces se ve la barra (y solo entonces se guarda). */
  dirty: boolean;
  saving: boolean;
  /** Qué salió mal al guardar, para la barra (la pantalla marca además sus campos con aria-invalid). */
  error: string | null;
  /**
   * Guarda todo. true: quedó guardado (la barra muestra el aviso). false: no se pudo (el foco va al primer
   * campo con error, o a Guardar). Si lanza, cuenta como false: la pantalla debe poner `error` igual.
   */
  onSave: () => Promise<boolean> | boolean;
  /** Regresa la pantalla a lo guardado. */
  onDiscard: () => void;
  /** El formulario de la pantalla: Guardar de la barra lo envía (así pasan los límites de LimitedField y `required`). */
  form?: React.RefObject<HTMLFormElement | null>;
  /** El aviso al guardar. Por omisión, "Guardado. Saldrá en tu página cuando publiques."; null para no mostrar ninguno. */
  savedMessage?: string | null;
  /** Textos de la barra si no son los de guardar: "Cambios sin mandar", "Mandar a revisión", "Mandando…". */
  labels?: SaveBarLabels;
};

/**
 * Una pantalla registra su barra de guardar: una por pantalla (si otra la registra a la vez, en desarrollo se
 * avisa en la consola y gana la última). Contrato:
 * - Con `form`: el formulario lleva `onSubmit={bar.onSubmit}`. Guardar de la barra y ⌘S/Ctrl S llaman a
 *   `form.requestSubmit()`: si un LimitedField se pasó, el envío se detiene ahí (aviso y foco en el campo);
 *   si no, se llama a `onSave`. La pantalla no necesita botón de enviar propio; sin él, Enter en un campo
 *   no guarda (el navegador solo envía con Enter si hay un solo campo o un botón de enviar).
 * - Sin `form`: Guardar llama directo a `onSave`; la pantalla revisa sus límites ella misma.
 * - Si `onSave` da true, la barra muestra el aviso de guardado. Si da false (o lanza), la pantalla pone `error`
 *   y marca sus campos con aria-invalid: el foco va al primero, o a Guardar si no hay ninguno.
 * - Sin cambios (`dirty` false) o guardando, Guardar no hace nada.
 * - Ya trae el aviso de `beforeunload` (cerrar la pestaña); los enlaces del panel los detiene el armazón.
 */
export function useSaveBar(opts: UseSaveBarOptions) {
  const { set } = useSaveBarSlot();
  const owner = useId();
  const latest = useRef(opts);
  useLayoutEffect(() => {
    latest.current = opts;
  });

  // Un doble clic (o Ctrl S dos veces) no guarda dos veces, aunque `saving` todavía no llegue.
  const inFlight = useRef(false);
  const commit = useCallback(async () => {
    const o = latest.current;
    if (!o.dirty || o.saving || inFlight.current) return;
    inFlight.current = true;
    let ok = false;
    try {
      ok = await o.onSave();
    } catch (err) {
      console.error('No se pudo guardar', err);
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
    const o = latest.current;
    if (!o.dirty || o.saving) return;
    const form = o.form?.current;
    // Con formulario se envía: si algo se pasó de su límite, LimitedField detiene el envío, avisa y lleva el foco.
    if (form) form.requestSubmit();
    else void commit();
  }, [commit]);
  const discard = useCallback(() => latest.current.onDiscard(), []);

  const { dirty, saving, error } = opts;
  const { text, save: saveLabel, saving: savingLabel } = opts.labels ?? {};
  useEffect(() => {
    set((prev) => {
      if (process.env.NODE_ENV !== 'production' && prev && prev.owner !== owner) {
        console.warn('useSaveBar: hay dos barras de guardar en la misma pantalla; se usa la última. Debe haber una por pantalla.');
      }
      const labels = text || saveLabel || savingLabel ? { text, save: saveLabel, saving: savingLabel } : undefined;
      return { dirty, saving, error, onSave: save, onDiscard: discard, owner, labels };
    });
  }, [set, owner, dirty, saving, error, save, discard, text, saveLabel, savingLabel]);
  // Al salir solo se borra la barra propia: la de otra pantalla que ya se registró se queda.
  useEffect(() => () => set((prev) => (prev?.owner === owner ? null : prev)), [set, owner]);

  useUnsavedGuard(dirty, { links: false });
  return { onSubmit, save };
}
