'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import type { ActionResult } from '@/lib/action-result';
import { NETWORK_ERROR, SAVE_FAILED } from '@/lib/messages';
import { siRedirige } from '@/lib/panel/sin-sesion';

export type Saved<T> = { value: T; version: number | null };

/**
 * Lo que devuelve `save` al guardar bien: lo guardado ya limpio y, si hace falta, otro aviso.
 * `leaving`: la pantalla se va (por ejemplo, al agregar a alguien se pasa a su ficha). A propósito, el
 * formulario se queda ocupado para siempre (no se vuelve a habilitar), para no mandar lo mismo dos veces.
 * Con `leaving`, el `value` devuelto debe ser igual a lo enviado: así no quedan cambios sin guardar y el
 * aviso al salir no detiene el paso a la otra pantalla.
 */
export type SaveDone<T> = Saved<T> & {
  /** El aviso al guardar. Sin poner: el de siempre («Listo, ya quedó.»). `null`: sin aviso; quien guarda pone el suyo (el «Listo» con «Publicar»). */
  message?: string | null;
  leaving?: boolean;
};

export type VersionedFormOptions<T> = {
  initial: Saved<T>;
  /** Sin permiso de editar no se guarda nada. Por omisión, sí puede. */
  canEdit?: boolean;
  /** Guarda `value` esperando `version` (o a la fuerza). Devuelve lo guardado ya limpio. */
  save: (value: T, version: number | null, force: boolean) => Promise<ActionResult<SaveDone<T>>>;
  /** Trae lo último guardado (para "Ver lo nuevo"). null = no hay nada guardado todavía. */
  load: () => Promise<ActionResult<Saved<T> | null>>;
  /**
   * id del campo al que va el foco cuando el servidor señala un error en `field`.
   * null = no es un campo de este formulario: el error se muestra como error general.
   */
  fieldId: (field: string) => string | null;
  same?: (a: T, b: T) => boolean;
  /** Revisión antes de mandar. Si devuelve un error, no se manda nada y el foco va a ese campo. */
  validate?: (value: T) => { field: string; message: string } | null;
  /** id al que vuelve el foco cuando se cierra el aviso de cambio ajeno ("Ver lo nuevo" o "Guardar lo mío"). */
  resolvedFocusId?: string;
  /** Si se puede guardar aunque no haya cambios (por ejemplo, al agregar algo nuevo). */
  canSaveUnchanged?: boolean;
};

export const DEFAULT_SAVED_MESSAGE = 'Listo, ya quedó.';

/** El aviso que sale al guardar bien (ver `SaveDone.message`): `null` es sin aviso. */
export function avisoAlGuardar(message: string | null | undefined): string | null {
  return message === null ? null : (message ?? DEFAULT_SAVED_MESSAGE);
}

export const jsonSame = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Al volver del servidor. Si lo escrito no cambió desde el envío, se muestra lo que devolvió el servidor
 * (ya viene limpio, por ejemplo el WhatsApp con el 52). Si siguió escribiendo mientras se guardaba, se
 * conserva lo nuevo y queda como cambio sin guardar.
 */
export function nextAfterSave<T>(latest: T, sent: T, server: T, same: (a: T, b: T) => boolean = jsonSame): { value: T; keptTyping: boolean } {
  return same(latest, sent) ? { value: server, keptTyping: false } : { value: latest, keptTyping: true };
}

/** Estado de un formulario con versión: lo guardado, lo que se escribe, los errores y el aviso de cambios ajenos. */
export function useVersionedForm<T>(opts: VersionedFormOptions<T>) {
  const canEdit = opts.canEdit ?? true;
  const same = opts.same ?? jsonSame;
  const [saved, setSaved] = useState(opts.initial);
  const [value, setValue] = useState(opts.initial.value);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  // 0 = sin aviso. Cada choque nuevo suma uno: el aviso se vuelve a montar, toma el foco y se anuncia.
  const [conflict, setConflict] = useState(0);
  const [saving, setSaving] = useState(false);
  // El foco va al campo con error después de que el error ya se ve en pantalla.
  const [focusRequest, setFocusRequest] = useState<{ id: string } | null>(null);
  const inFlight = useRef(false);
  // Lo último escrito, para saber al volver del servidor si la persona siguió escribiendo.
  const latest = useRef(opts.initial.value);
  const dirty = !same(value, saved.value);

  useEffect(() => {
    if (focusRequest) document.getElementById(focusRequest.id)?.focus();
  }, [focusRequest]);

  function setLocal(next: T) {
    latest.current = next;
    setValue(next);
  }

  /**
   * `next` puede ser una función que recibe lo último escrito (útil cuando el cambio llega tarde, como una foto que termina de subir).
   * `clear`: el campo cuyo error ya no aplica, o `true` para borrar todos (al quitar un renglón cambian las posiciones).
   */
  function update(next: T | ((current: T) => T), clear?: string | true) {
    setLocal(typeof next === 'function' ? (next as (current: T) => T)(latest.current) : next);
    if (clear === true) setErrors({});
    else if (clear)
      setErrors((e) => {
        if (!(clear in e)) return e;
        const n = { ...e };
        delete n[clear];
        return n;
      });
  }

  function accept(next: Saved<T>) {
    setSaved(next);
    setLocal(next.value);
    setConflict(0);
    setErrors({});
    setFormError(null);
  }

  function fieldError(field: string, message: string) {
    const id = opts.fieldId(field);
    if (id === null) {
      setFormError(message);
      return;
    }
    setConflict(0);
    setErrors({ [field]: message });
    setFocusRequest({ id });
  }

  async function save(force = false) {
    // Lo último escrito, no el `value` de este render: así no se manda algo viejo si llegó un cambio antes de volver a pintar.
    const sent = latest.current;
    const changed = !same(sent, saved.value);
    if (!canEdit || inFlight.current || (!changed && !force && !opts.canSaveUnchanged)) return;
    setFormError(null);
    const invalid = opts.validate?.(sent);
    if (invalid) return fieldError(invalid.field, invalid.message);
    inFlight.current = true;
    setSaving(true);
    let leaving = false;
    try {
      const r = await opts.save(sent, saved.version, force);
      if (r.ok) {
        const server: Saved<T> = { value: r.data.value, version: r.data.version };
        if (r.data.leaving) {
          // Ya no hay cambios sin guardar, para que el aviso al salir no detenga el paso a la otra pantalla.
          leaving = true;
          setSaved(server);
        } else if (!nextAfterSave(latest.current, sent, server.value, same).keptTyping) {
          accept(server);
        } else {
          setSaved(server);
          setConflict(0);
          setErrors({});
        }
        if (force && opts.resolvedFocusId) setFocusRequest({ id: opts.resolvedFocusId });
        const aviso = avisoAlGuardar(r.data.message);
        if (aviso !== null) toast.success(aviso);
      } else if (r.code === 'conflict') {
        setConflict((n) => n + 1);
      } else if (r.field) {
        fieldError(r.field, r.message);
      } else {
        setFormError(r.message);
      }
    } catch (e) {
      await siRedirige(e);
      setFormError(`${SAVE_FAILED} ${NETWORK_ERROR}`);
    } finally {
      if (!leaving) {
        inFlight.current = false;
        setSaving(false);
      }
    }
  }

  async function loadLatest() {
    if (inFlight.current) return;
    inFlight.current = true;
    setSaving(true);
    try {
      const r = await opts.load();
      if (r.ok) {
        accept(r.data ?? saved);
        if (opts.resolvedFocusId) setFocusRequest({ id: opts.resolvedFocusId });
      } else toast.error(r.message);
    } catch (e) {
      await siRedirige(e);
      toast.error(NETWORK_ERROR);
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }

  /** Otra acción sobre lo mismo (por ejemplo, ocultar a una persona) subió la versión: se fija sin tocar lo escrito. */
  const setSavedVersion = useCallback((version: number) => setSaved((s) => ({ ...s, version })), []);
  return { value, saved: saved.value, savedVersion: saved.version, update, errors, formError, conflict, saving, dirty, save, loadLatest, setSavedVersion };
}
