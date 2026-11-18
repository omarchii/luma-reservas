'use client';

import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { NETWORK_ERROR, SAVE_FAILED } from '@/lib/messages';
import type { SettingKey, SettingValue } from '@/lib/settings/schemas';
import { getSettingAction, saveSettingAction } from './actions';

export type Saved<K extends SettingKey> = { value: SettingValue<K>; version: number | null };

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Estado de un grupo de ajustes: lo guardado, lo que se escribe, los errores y el aviso de cambios ajenos. */
export function useSettingForm<K extends SettingKey>(key: K, initial: Saved<K>, canEdit: boolean) {
  const [saved, setSaved] = useState(initial);
  const [value, setValue] = useState(initial.value);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  // 0 = sin aviso. Cada choque nuevo suma uno: el aviso se vuelve a montar, toma el foco y se anuncia.
  const [conflict, setConflict] = useState(0);
  const [saving, setSaving] = useState(false);
  // El foco va al campo con error después de que el error ya se ve en pantalla.
  const [focusRequest, setFocusRequest] = useState<{ id: string } | null>(null);
  const inFlight = useRef(false);
  // Lo último escrito, para saber al volver del servidor si la persona siguió escribiendo.
  const latest = useRef(initial.value);
  const dirty = !same(value, saved.value);

  useEffect(() => {
    if (focusRequest) document.getElementById(focusRequest.id)?.focus();
  }, [focusRequest]);

  function setLocal(next: SettingValue<K>) {
    latest.current = next;
    setValue(next);
  }

  /** `clear`: el campo cuyo error ya no aplica, o `true` para borrar todos (al quitar un renglón cambian las posiciones). */
  function update(next: SettingValue<K>, clear?: string | true) {
    setLocal(next);
    if (clear === true) setErrors({});
    else if (clear)
      setErrors((e) => {
        if (!(clear in e)) return e;
        const n = { ...e };
        delete n[clear];
        return n;
      });
  }

  function accept(next: Saved<K>) {
    setSaved(next);
    setLocal(next.value);
    setConflict(0);
    setErrors({});
    setFormError(null);
  }

  async function save(force = false) {
    if (!canEdit || inFlight.current || (!dirty && !force)) return;
    inFlight.current = true;
    setSaving(true);
    setFormError(null);
    const sent = value;
    try {
      const r = await saveSettingAction(key, sent, saved.version, force);
      if (r.ok) {
        const server = { value: r.data.value as SettingValue<K>, version: r.data.version };
        if (same(latest.current, sent)) {
          // Lo que devuelve el servidor ya viene limpio (por ejemplo el WhatsApp con el 52): se muestra eso.
          accept(server);
        } else {
          // Siguió escribiendo mientras se guardaba: se conserva lo nuevo y queda como cambio sin guardar.
          setSaved(server);
          setConflict(0);
          setErrors({});
        }
        toast.success('Guardado');
      } else if (r.code === 'conflict') {
        setConflict((n) => n + 1);
      } else if (r.field) {
        setConflict(0);
        setErrors({ [r.field]: r.message });
        setFocusRequest({ id: `${key}-${r.field}` });
      } else {
        setFormError(r.message);
      }
    } catch {
      setFormError(`${SAVE_FAILED} ${NETWORK_ERROR}`);
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }

  async function loadLatest() {
    if (inFlight.current) return;
    inFlight.current = true;
    setSaving(true);
    try {
      const r = await getSettingAction(key);
      if (r.ok) accept(r.data ? { value: r.data.value as SettingValue<K>, version: r.data.version } : saved);
      else toast.error(r.message);
    } catch {
      toast.error(NETWORK_ERROR);
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }

  return { value, update, errors, formError, conflict, saving, dirty, save, loadLatest };
}
