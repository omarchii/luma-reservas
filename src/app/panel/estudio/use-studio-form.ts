'use client';

import { useRef, useState } from 'react';
import { dismissUndo, showUndo } from '@/components/kit/undo-toast';
import { jsonSame } from '@/lib/hooks/use-versioned-form';
import { NETWORK_ERROR, SAVE_FAILED } from '@/lib/messages';
import { SETTING_KEYS, type SettingKey, type SettingValue } from '@/lib/settings/schemas';
import { getSettingAction, saveStudioAction } from './actions';
import { EMPTY, MAX_HOUR_ROWS, changedPreviewFields, fieldId, fromInitial, groupIssues, groupOf, removedHoursMessage, withDefaults, type Initial, type Values } from './studio-form-utils';

export { MAX_HOUR_ROWS, fieldId, type Initial, type Values };

type HourRow = Values['horario']['renglones'][number];

/** El campo pasado de su límite ya lo avisa su anillo ("Te pasaste por N"): no se repite el aviso al salir de él. */
const overLimit = (id: string) => typeof document !== 'undefined' && !!document.getElementById(id)?.hasAttribute('data-over-limit');

let rowSeq = 0;
const newRowId = () => `h${++rowSeq}`;

/** Lo que la vista previa destella: el campo de la web que cambió (ver FlashProps de web-preview). */
type Flash = { changed: string[]; key: number };
const FLASH_FIELD: Partial<Record<SettingKey, (field: string) => string>> = {
  contacto: (f) => f,
  direccion: (f) => f,
  horario: () => 'renglones',
};

const plural = (n: number) => (n === 1 ? 'Corrige 1 dato para guardar' : `Corrige ${n} datos para guardar`);
const STALE_UNDO = 'Ya no se puede deshacer: los datos cambiaron después.';

/**
 * Un solo formulario para todos los datos del estudio: lo guardado (con la versión de cada grupo), lo que se
 * escribe, los errores por campo, el aviso de cambio ajeno y el destello de la vista previa.
 * Al guardar se mandan solo los grupos que cambiaron, juntos: o se guardan todos o ninguno.
 */
export function useStudioForm(initial: Initial, canEdit: boolean) {
  const [saved, setSavedState] = useState(() => fromInitial(initial));
  const [values, setValuesState] = useState(saved.values);
  // Lo último escrito, para no mandar algo viejo y para saber al volver del servidor si siguió escribiendo.
  const latest = useRef(values);
  // Sube cada vez que cambia lo guardado (guardar, Ver lo nuevo, Descartar): un Deshacer de antes ya no aplica.
  const generation = useRef(0);
  const [rowIds, setRowIds] = useState(() => values.horario.renglones.map(newRowId));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  // Ya intentó guardar con datos por corregir: la barra y el resumen de arriba lo dicen.
  const [attempted, setAttempted] = useState(false);
  // Los grupos que alguien más cambió. `n` vuelve a montar el aviso en cada choque (toma el foco y se anuncia).
  const [conflict, setConflict] = useState<{ keys: SettingKey[]; n: number } | null>(null);
  const [saving, setSaving] = useState(false);
  const [flash, setFlash] = useState<Flash>({ changed: [], key: 0 });
  const inFlight = useRef(false);
  const dirtyKeys = SETTING_KEYS.filter((k) => !jsonSame(values[k], saved.values[k]));
  const dirty = canEdit && dirtyKeys.length > 0;
  const errorCount = Object.keys(errors).length;

  // El aviso "Descartaste tus cambios.": se quita al guardar o al escribir algo nuevo, para que su Deshacer no lo borre.
  const discardUndo = useRef<string | null>(null);
  function dropDiscardUndo() {
    if (discardUndo.current) dismissUndo(discardUndo.current);
    discardUndo.current = null;
  }

  function setSaved(next: typeof saved) {
    dropDiscardUndo();
    generation.current += 1;
    setSavedState(next);
  }

  function setValues(next: Values, ids?: string[] | ((prev: string[]) => string[])) {
    latest.current = next;
    setValuesState(next);
    // Las claves de cada horario (solo en pantalla) siguen a los renglones; si llegan otros de fuera, se ajustan.
    setRowIds((prev) => (typeof ids === 'function' ? ids(prev) : ids) ?? (prev.length === next.horario.renglones.length ? prev : next.horario.renglones.map((_, i) => prev[i] ?? newRowId())));
  }

  function bumpFlash(changed: string[]) {
    if (changed.length) setFlash((f) => ({ changed, key: f.key + 1 }));
  }

  /** Deshacer que solo vale mientras lo guardado no cambie. */
  function undoable(message: string, undo: () => { ok: true; data: undefined } | { ok: false; message: string }, done?: string) {
    const gen = generation.current;
    return showUndo(message, async () => (generation.current === gen ? undo() : { ok: false, message: STALE_UNDO }), done);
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
    dropDiscardUndo();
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

  function setRows(rows: HourRow[], ids: (prev: string[]) => string[]) {
    dropDiscardUndo();
    setValues({ ...latest.current, horario: { renglones: rows } }, ids);
    // Al quitar o devolver un horario cambian las posiciones: se borran sus errores para no señalar el campo equivocado.
    setErrors((e) => Object.fromEntries(Object.entries(e).filter(([id]) => groupOf(id) !== 'horario')));
    bumpFlash(['renglones']);
  }

  function addRow() {
    if (!canEdit) return;
    const rows = latest.current.horario.renglones;
    if (rows.length >= MAX_HOUR_ROWS) return;
    setRows([...rows, { dias: '', horas: '' }], (prev) => [...prev, newRowId()]);
  }

  /** Quita el horario al momento; Deshacer lo devuelve a su lugar (todo es local hasta guardar). */
  function removeRow(i: number) {
    if (!canEdit) return;
    const rows = latest.current.horario.renglones;
    const row = rows[i];
    const id = rowIds[i];
    if (!row || rows.length <= 1) return;
    setRows(
      rows.filter((_, j) => j !== i),
      (prev) => prev.filter((_, j) => j !== i),
    );
    undoable(removedHoursMessage(row.dias), () => {
      const now = latest.current.horario.renglones;
      if (now.length >= MAX_HOUR_ROWS) return { ok: false, message: `Puedes tener hasta ${MAX_HOUR_ROWS} horarios. Quita uno para devolver este.` };
      const at = Math.min(i, now.length);
      setRows([...now.slice(0, at), row, ...now.slice(at)], (prev) => [...prev.slice(0, at), id, ...prev.slice(at)]);
      return { ok: true, data: undefined };
    });
  }

  function resetMessages() {
    setErrors({});
    setFormError(null);
    setAttempted(false);
    setConflict(null);
  }

  /** Descarta lo escrito; Deshacer lo regresa. */
  function discard() {
    const kept = latest.current;
    const keptIds = rowIds;
    // Lo de antes (incluido un Deshacer de quitar un horario) ya no aplica.
    generation.current += 1;
    dropDiscardUndo();
    setValues(saved.values);
    resetMessages();
    bumpFlash(changedPreviewFields(kept, saved.values));
    discardUndo.current = undoable('Descartaste tus cambios.', () => {
      discardUndo.current = null;
      bumpFlash(changedPreviewFields(latest.current, kept));
      setValues(kept, keptIds);
      return { ok: true, data: undefined };
    }, 'Listo, volvieron tus cambios.');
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
    } catch {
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
    } catch {
      setFormError(NETWORK_ERROR);
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }

  // Lo que dice la barra cuando no se pudo guardar.
  const barError = attempted && errorCount > 0 ? plural(errorCount) : formError;

  return {
    values,
    rowIds,
    errors,
    errorCount: attempted ? errorCount : 0,
    barError,
    conflict,
    saving,
    dirty,
    flash,
    set,
    blur,
    addRow,
    removeRow,
    discard,
    save,
    loadLatest,
  };
}
