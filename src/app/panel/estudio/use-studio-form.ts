'use client';

import { useRef, useState } from 'react';
import { showUndo } from '@/components/kit/undo-toast';
import { jsonSame } from '@/lib/hooks/use-versioned-form';
import { NETWORK_ERROR, SAVE_FAILED } from '@/lib/messages';
import { SETTING_KEYS, SETTING_SCHEMAS, type SettingKey, type SettingValue } from '@/lib/settings/schemas';
import { getSettingAction, saveStudioAction } from './actions';

export type Values = { [K in SettingKey]: SettingValue<K> };
type Versions = { [K in SettingKey]: number | null };
export type Initial = { [K in SettingKey]: { value: unknown; version: number } | null };
type HourRow = Values['horario']['renglones'][number];

/** Hasta cuántos horarios acepta el esquema. */
export const MAX_HOUR_ROWS = 7;

const EMPTY: Values = {
  contacto: { telefono: '', whatsapp: '', correo: '' },
  direccion: { direccion: '', enlaceMapa: '' },
  horario: { renglones: [{ dias: '', horas: '' }] },
  redes: { instagram: '' },
  reservas: { enlaceReservas: '' },
};

/** Si a lo guardado le falta un campo (dato viejo o dañado), se completa con vacío para que la pantalla no truene. */
function withDefaults<K extends SettingKey>(key: K, stored: unknown): SettingValue<K> {
  const base = EMPTY[key];
  const v = typeof stored === 'object' && stored !== null && !Array.isArray(stored) ? (stored as Record<string, unknown>) : {};
  const merged = { ...base, ...v } as Record<string, unknown>;
  for (const [f, empty] of Object.entries(base)) {
    if (typeof empty === 'string' && typeof merged[f] !== 'string') merged[f] = empty;
  }
  if (key === 'horario') {
    const rows = Array.isArray(merged.renglones) ? merged.renglones : [];
    const clean = rows.map((r) => {
      const o = typeof r === 'object' && r !== null ? (r as Record<string, unknown>) : {};
      return { dias: typeof o.dias === 'string' ? o.dias : '', horas: typeof o.horas === 'string' ? o.horas : '' };
    });
    merged.renglones = clean.length > 0 ? clean : EMPTY.horario.renglones;
  }
  return merged as SettingValue<K>;
}

function fromInitial(initial: Initial): { values: Values; versions: Versions } {
  const values = {} as Record<SettingKey, unknown>;
  const versions = {} as Versions;
  for (const k of SETTING_KEYS) {
    const s = initial[k];
    values[k] = s ? withDefaults(k, s.value) : EMPTY[k];
    versions[k] = s ? s.version : null;
  }
  return { values: values as Values, versions };
}

/** id del campo en pantalla (y como lo nombra el servidor al marcar un error): `grupo-campo`, p. ej. `horario-renglones.0.horas`. */
export const fieldId = (key: SettingKey, field: string) => `${key}-${field}`;

/** Lo que el esquema le reprocha a cada campo del grupo: { id del campo: mensaje }, el primero de cada uno. */
function groupIssues<K extends SettingKey>(key: K, value: SettingValue<K>): Record<string, string> {
  const r = SETTING_SCHEMAS[key].safeParse(value);
  if (r.success) return {};
  const out: Record<string, string> = {};
  for (const issue of r.error.issues) {
    const id = fieldId(key, issue.path.length ? issue.path.map(String).join('.') : '');
    if (!(id in out)) out[id] = issue.message;
  }
  return out;
}

/** El campo pasado de su límite ya lo avisa su anillo ("Te pasaste por N"): no se repite el aviso al salir de él. */
const overLimit = (id: string) => typeof document !== 'undefined' && !!document.getElementById(id)?.hasAttribute('data-over-limit');

const WEEKDAYS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];

/** "Domingo" → "Quitaste el horario de los domingos."; "Lunes a viernes" → "…de lunes a viernes." */
export function removedHoursMessage(dias: string) {
  const d = dias.trim().toLowerCase();
  if (!d) return 'Quitaste un horario.';
  const single = WEEKDAYS.find((w) => d === w || d === `${w}s`);
  if (single) return `Quitaste el horario de los ${single.endsWith('s') ? single : `${single}s`}.`;
  return `Quitaste el horario de ${d}.`;
}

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

  function setValues(next: Values, ids?: string[] | ((prev: string[]) => string[])) {
    latest.current = next;
    setValuesState(next);
    // Las claves de cada horario (solo en pantalla) siguen a los renglones; si llegan otros de fuera, se ajustan.
    setRowIds((prev) => (typeof ids === 'function' ? ids(prev) : ids) ?? (prev.length === next.horario.renglones.length ? prev : next.horario.renglones.map((_, i) => prev[i] ?? newRowId())));
  }

  function bumpFlash(changed: string[]) {
    setFlash((f) => ({ changed, key: f.key + 1 }));
  }

  /**
   * Revisa un campo con lo que tiene ahora. Bien: su error se va. Mal: se marca, o (con `onlyUpdate`) solo se
   * actualiza el mensaje si ya estaba marcado; así mientras escribe no le salen errores nuevos.
   */
  function recheck<K extends SettingKey>(key: K, field: string, groupValue: SettingValue<K>, onlyUpdate: boolean) {
    const id = fieldId(key, field);
    const msg = overLimit(id) ? undefined : groupIssues(key, groupValue)[id];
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

  function setRows(rows: HourRow[], ids: (prev: string[]) => string[]) {
    setValues({ ...latest.current, horario: { renglones: rows } }, ids);
    // Al quitar o devolver un horario cambian las posiciones: se borran sus errores para no señalar el campo equivocado.
    setErrors((e) => Object.fromEntries(Object.entries(e).filter(([id]) => !id.startsWith('horario-'))));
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
    showUndo(removedHoursMessage(row.dias), async () => {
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
    setValues(saved.values);
    resetMessages();
    bumpFlash(['telefono', 'whatsapp', 'correo', 'direccion', 'enlaceMapa', 'renglones']);
    showUndo('Descartaste tus cambios.', async () => {
      setValues(kept, keptIds);
      return { ok: true, data: undefined };
    });
  }

  /** Guarda los grupos que cambiaron, juntos. true si quedó guardado. `force`: gana lo mío aunque alguien más haya cambiado algo. */
  async function save(force = false): Promise<boolean> {
    if (!canEdit || inFlight.current) return false;
    const sent = latest.current;
    const keys = SETTING_KEYS.filter((k) => !jsonSame(sent[k], saved.values[k]));
    if (keys.length === 0) return true;
    setAttempted(true);
    // Se revisa todo lo que se va a mandar antes: si algo está mal no se manda nada.
    const issues = Object.assign({}, ...keys.map((k) => groupIssues(k, sent[k] as never))) as Record<string, string>;
    if (Object.keys(issues).length) {
      setErrors(issues);
      setFormError(null);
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
        resetMessages();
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
      const now = { ...latest.current } as Record<SettingKey, unknown>;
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
      bumpFlash(['telefono', 'whatsapp', 'correo', 'direccion', 'enlaceMapa', 'renglones']);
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
