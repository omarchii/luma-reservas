'use client';

import { useRef, useState } from 'react';
import { jsonSame } from '@/lib/hooks/use-versioned-form';
import { NETWORK_ERROR, SAVE_FAILED } from '@/lib/messages';
import { rowsFromWeek, type Semana } from '@/lib/settings/hours';
import { SETTING_KEYS, type SettingKey, type SettingValue } from '@/lib/settings/schemas';
import { getSettingAction, saveStudioAction } from './actions';
import { EMPTY, changedPreviewFields, fieldId, fromInitial, groupIssues, groupOf, withDefaults, withSavedGroups, type Initial, type Values } from './studio-form-utils';
import { siRedirige } from '@/lib/panel/sin-sesion';

export { fieldId, type Initial, type Values };

/** El campo pasado de su límite ya lo avisa su anillo ("Te pasaste por N"): no se repite el aviso al salir de él. */
const overLimit = (id: string) => typeof document !== 'undefined' && !!document.getElementById(id)?.hasAttribute('data-over-limit');

/** Lo que la vista previa destella: el campo de la web que cambió (ver FlashProps de web-preview). */
type Flash = { changed: string[]; key: number };
const FLASH_FIELD: Partial<Record<SettingKey, (field: string) => string>> = {
  contacto: (f) => f,
  direccion: (f) => f,
  redes: (f) => f,
};

const plural = (n: number) => (n === 1 ? 'Corrige 1 dato para guardar' : `Corrige ${n} datos para guardar`);

/**
 * Un solo formulario para todos los datos del estudio: lo guardado (con la versión de cada grupo), lo que se
 * escribe, los errores por campo, el aviso de cambio ajeno y el destello de la vista previa.
 * Al guardar se mandan solo los grupos que cambiaron, juntos: o se guardan todos o ninguno.
 */
export function useStudioForm(initial: Initial, canEdit: boolean) {
  const [saved, setSaved] = useState(() => fromInitial(initial));
  const [values, setValuesState] = useState(saved.values);
  // Lo último escrito, para no mandar algo viejo y para saber al volver del servidor si siguió escribiendo.
  const latest = useRef(values);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  // Ya intentó guardar con datos por corregir: el aviso de la hoja lo dice.
  const [attempted, setAttempted] = useState(false);
  // Los grupos que alguien más cambió. `n` vuelve a montar el aviso en cada choque (toma el foco y se anuncia).
  const [conflict, setConflict] = useState<{ keys: SettingKey[]; n: number } | null>(null);
  const [saving, setSaving] = useState(false);
  const [flash, setFlash] = useState<Flash>({ changed: [], key: 0 });
  const inFlight = useRef(false);
  const dirtyKeys = SETTING_KEYS.filter((k) => !jsonSame(values[k], saved.values[k]));
  const dirty = canEdit && dirtyKeys.length > 0;
  const errorCount = Object.keys(errors).length;

  function setValues(next: Values) {
    latest.current = next;
    setValuesState(next);
  }

  function bumpFlash(changed: string[]) {
    if (changed.length) setFlash((f) => ({ changed, key: f.key + 1 }));
  }

  /**
   * Revisa un campo con lo que tiene ahora. Bien: su error se va. Mal: se marca, o (con `onlyUpdate`) solo se
   * actualiza el mensaje si ya estaba marcado; así mientras escribe no le salen errores nuevos.
   */
  function recheck<K extends SettingKey>(key: K, field: string, groupValue: SettingValue<K>, onlyUpdate: boolean) {
    const id = fieldId(key, field);
    const msg = overLimit(id) ? undefined : groupIssues(key, groupValue).fields[id];
    setErrors((e) => {
      if (!msg) {
        if (!(id in e)) return e;
        const n = { ...e };
        delete n[id];
        return n;
      }
      if (e[id] === msg || (onlyUpdate && !(id in e))) return e;
      return { ...e, [id]: msg };
    });
  }

  /** Cambia un campo. Si tenía error, se revisa al momento: en cuanto queda bien, el error se va. */
  function set<K extends SettingKey>(key: K, groupValue: SettingValue<K>, field: string) {
    if (!canEdit) return;
    setValues({ ...latest.current, [key]: groupValue });
    if (errors[fieldId(key, field)]) recheck(key, field, groupValue, true);
    const f = FLASH_FIELD[key]?.(field.split('.')[0]);
    if (f) bumpFlash([f]);
  }

  /** Al salir de un campo que se tocó (o que ya tenía error) se revisa. */
  function blur(key: SettingKey, field: string) {
    if (!canEdit) return;
    const v = latest.current[key];
    if (jsonSame(v, saved.values[key]) && !errors[fieldId(key, field)]) return;
    recheck(key, field, v as never, false);
  }

  function resetMessages() {
    setErrors({});
    setFormError(null);
    setAttempted(false);
    setConflict(null);
  }

  /**
   * Cerrar una hoja sin guardar (la ✕, Esc, el velo o bajándola; D-69, crítica 1, 2026-12-15): sus grupos vuelven a lo guardado, sin aviso
   * (sin «Descartar» ni Deshacer, duda 6). Lo que la vista previa enseñaba de más destella al volver.
   */
  function revert(keys: readonly SettingKey[]) {
    const before = latest.current;
    const next = withSavedGroups(before, saved.values, keys);
    setValues(next);
    bumpFlash(changedPreviewFields(before, next));
    setErrors((e) => Object.fromEntries(Object.entries(e).filter(([id]) => !keys.includes(groupOf(id)))));
    setFormError(null);
    setConflict(null);
    setAttempted(false);
  }

  /** Guarda los grupos que cambiaron, juntos. true si quedó guardado. `force`: gana lo mío aunque alguien más haya cambiado algo. */
  async function save(force = false): Promise<boolean> {
    if (!canEdit || inFlight.current) return false;
    const sent = latest.current;
    const keys = SETTING_KEYS.filter((k) => !jsonSame(sent[k], saved.values[k]));
    if (keys.length === 0) return true;
    setAttempted(true);
    // Se revisa todo lo que se va a mandar antes: si algo está mal no se manda nada.
    const checks = keys.map((k) => groupIssues(k, sent[k] as never));
    const issues = Object.assign({}, ...checks.map((c) => c.fields)) as Record<string, string>;
    const general = checks.find((c) => c.general)?.general ?? null;
    if (Object.keys(issues).length || general) {
      setErrors(issues);
      setFormError(general);
      return false;
    }
    inFlight.current = true;
    setSaving(true);
    setFormError(null);
    try {
      const r = await saveStudioAction(
        keys.map((k) => ({ key: k, value: sent[k], expectedVersion: saved.versions[k] })),
        force,
      );
      if (r.ok) {
        const nextSaved = { values: { ...saved.values }, versions: { ...saved.versions } };
        const now = { ...latest.current };
        for (const e of r.data) {
          const k = e.key as SettingKey;
          const v = withDefaults(k, e.value);
          (nextSaved.values as Record<SettingKey, unknown>)[k] = v;
          nextSaved.versions[k] = e.version;
          // Si no siguió escribiendo en ese grupo, se ve lo que guardó el servidor (ya limpio, como el WhatsApp con el 52).
          if (jsonSame(latest.current[k], sent[k])) (now as Record<SettingKey, unknown>)[k] = v;
        }
        setSaved(nextSaved);
        setValues(now);
        setFormError(null);
        setConflict(null);
        // Lo que escribió mientras se guardaba sigue sin guardar: sus errores se quedan, revisados con lo de ahora.
        const pending = SETTING_KEYS.filter((k) => !jsonSame(now[k], nextSaved.values[k]));
        setErrors((e) => {
          const kept: Record<string, string> = {};
          for (const k of pending) {
            const fresh = groupIssues(k, now[k] as never).fields;
            for (const id of Object.keys(e)) if (groupOf(id) === k && fresh[id]) kept[id] = fresh[id];
          }
          return kept;
        });
        if (pending.length === 0) setAttempted(false);
        return true;
      }
      if (r.code === 'conflict') {
        const clash = (r.conflictKeys ?? []).filter((k): k is SettingKey => (SETTING_KEYS as string[]).includes(k));
        setConflict((c) => ({ keys: clash.length ? clash : keys, n: (c?.n ?? 0) + 1 }));
        setFormError('Elige qué se queda: lo nuevo o lo tuyo.');
        return false;
      }
      if (r.field && typeof document !== 'undefined' && document.getElementById(r.field)) {
        setErrors({ [r.field]: r.message });
        return false;
      }
      setFormError(r.message);
      return false;
    } catch (e) {
      await siRedirige(e);
      setFormError(`${SAVE_FAILED} ${NETWORK_ERROR}`);
      return false;
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }

  /** "Ver lo nuevo": trae lo que guardó la otra persona en los grupos del choque; lo demás que escribiste se queda. */
  async function loadLatest() {
    if (!conflict || inFlight.current) return;
    inFlight.current = true;
    setSaving(true);
    try {
      const got = await Promise.all(conflict.keys.map(async (k) => [k, await getSettingAction(k)] as const));
      const failed = got.find(([, r]) => !r.ok);
      if (failed && !failed[1].ok) {
        setFormError(failed[1].message);
        return;
      }
      const nextSaved = { values: { ...saved.values }, versions: { ...saved.versions } };
      const before = latest.current;
      const now = { ...before } as Record<SettingKey, unknown>;
      for (const [k, r] of got) {
        if (!r.ok) continue;
        const v = r.data ? withDefaults(k, r.data.value) : EMPTY[k];
        (nextSaved.values as Record<SettingKey, unknown>)[k] = v;
        nextSaved.versions[k] = r.data?.version ?? null;
        now[k] = v;
      }
      setSaved(nextSaved);
      setValues(now as Values);
      resetMessages();
      bumpFlash(changedPreviewFields(before, now as Values));
    } catch (e) {
      await siRedirige(e);
      setFormError(NETWORK_ERROR);
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }

  /**
   * El horario se guarda de una vez desde su ventana, aparte de las hojas: lo demás que se esté escribiendo se queda
   * como está. `force`: gana lo mío aunque alguien más lo haya cambiado.
   */
  async function saveHours(week: Semana, force = false): Promise<'ok' | 'conflict' | { message: string }> {
    if (!canEdit || inFlight.current) return { message: SAVE_FAILED };
    inFlight.current = true;
    setSaving(true);
    try {
      const r = await saveStudioAction([{ key: 'horario', value: { renglones: rowsFromWeek(week) }, expectedVersion: saved.versions.horario }], force);
      if (!r.ok) return r.code === 'conflict' ? 'conflict' : { message: r.message };
      applyHours(r.data[0]);
      return 'ok';
    } catch (e) {
      await siRedirige(e);
      return { message: `${SAVE_FAILED} ${NETWORK_ERROR}` };
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }

  /** Trae el horario que guardó la otra persona. */
  async function loadHours(): Promise<Values['horario']['renglones'] | { message: string }> {
    try {
      const r = await getSettingAction('horario');
      if (!r.ok) return { message: r.message };
      return applyHours(r.data ?? { value: EMPTY.horario, version: null });
    } catch (e) {
      await siRedirige(e);
      return { message: NETWORK_ERROR };
    }
  }

  function applyHours(e: { value: unknown; version: number | null }) {
    const horario = withDefaults('horario', e.value);
    setSaved({ values: { ...saved.values, horario }, versions: { ...saved.versions, horario: e.version } });
    setValues({ ...latest.current, horario });
    bumpFlash(['renglones']);
    return horario.renglones;
  }

  // Lo que dice la hoja cuando no se pudo guardar.
  const barError = attempted && errorCount > 0 ? plural(errorCount) : formError;

  return {
    values,
    errors,
    errorCount: attempted ? errorCount : 0,
    barError,
    conflict,
    saving,
    dirty,
    flash,
    set,
    blur,
    revert,
    save,
    loadLatest,
    saveHours,
    loadHours,
  };
}
