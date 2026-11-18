'use client';

import { useVersionedForm, type Saved as VersionedSaved } from '@/lib/hooks/use-versioned-form';
import type { SettingKey, SettingValue } from '@/lib/settings/schemas';
import { getSettingAction, saveSettingAction } from './actions';

export type Saved<K extends SettingKey> = VersionedSaved<SettingValue<K>>;

/** Estado de un grupo de ajustes: lo guardado, lo que se escribe, los errores y el aviso de cambios ajenos. */
export function useSettingForm<K extends SettingKey>(key: K, initial: Saved<K>, canEdit: boolean) {
  return useVersionedForm<SettingValue<K>>({
    initial,
    canEdit,
    save: async (v, version, force) => {
      const r = await saveSettingAction(key, v, version, force);
      return r.ok ? { ok: true, data: { value: r.data.value as SettingValue<K>, version: r.data.version } } : r;
    },
    load: async () => {
      const r = await getSettingAction(key);
      return r.ok ? { ok: true, data: r.data ? { value: r.data.value as SettingValue<K>, version: r.data.version } : null } : r;
    },
    fieldId: (f) => `${key}-${f}`,
  });
}
