'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { NETWORK_ERROR, SAVE_FAILED } from '@/lib/messages';
import type { SettingKey, SettingValue } from '@/lib/settings/schemas';
import { getSettingAction, saveSettingAction } from './actions';

export type Saved<K extends SettingKey> = { value: SettingValue<K>; version: number | null };

/** Estado de un grupo de ajustes: lo guardado, lo que se escribe, los errores y el aviso de cambios ajenos. */
export function useSettingForm<K extends SettingKey>(key: K, initial: Saved<K>) {
  const [saved, setSaved] = useState(initial);
  const [value, setValue] = useState(initial.value);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);
  const [saving, setSaving] = useState(false);
  const dirty = JSON.stringify(value) !== JSON.stringify(saved.value);

  /** `clear`: el campo cuyo error ya no aplica, o `true` para borrar todos (al quitar o agregar un renglón cambian las posiciones). */
  function update(next: SettingValue<K>, clear?: string | true) {
    setValue(next);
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
    setValue(next.value);
    setConflict(false);
    setErrors({});
    setFormError(null);
  }

  async function save(force = false) {
    if (saving) return;
    setSaving(true);
    setFormError(null);
    try {
      const r = await saveSettingAction(key, value, saved.version, force);
      if (r.ok) {
        // Lo que devuelve el servidor ya viene limpio (por ejemplo el WhatsApp con el 52): se muestra eso.
        accept({ value: r.data.value as SettingValue<K>, version: r.data.version });
        toast.success('Guardado');
      } else if (r.code === 'conflict') {
        setConflict(true);
      } else if (r.field) {
        setConflict(false);
        setErrors({ [r.field]: r.message });
        document.getElementById(`${key}-${r.field}`)?.focus();
      } else {
        setFormError(r.message);
      }
    } catch {
      setFormError(`${SAVE_FAILED} ${NETWORK_ERROR}`);
    } finally {
      setSaving(false);
    }
  }

  async function loadLatest() {
    if (saving) return;
    setSaving(true);
    try {
      const r = await getSettingAction(key);
      if (r.ok) accept(r.data ? { value: r.data.value as SettingValue<K>, version: r.data.version } : saved);
      else toast.error(r.message);
    } catch {
      toast.error(NETWORK_ERROR);
    } finally {
      setSaving(false);
    }
  }

  return { value, update, errors, formError, conflict, saving, dirty, save, loadLatest };
}
