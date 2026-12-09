import { normalizeRows, type HourRow } from '@/lib/settings/hours';
import { splitAddress } from '@/lib/settings/address';
import { SETTING_KEYS, SETTING_SCHEMAS, type SettingKey, type SettingValue } from '@/lib/settings/schemas';

// Lo que no depende de React en el formulario de Datos del estudio (ver use-studio-form.ts).

export type Values = { [K in SettingKey]: SettingValue<K> };
export type Versions = { [K in SettingKey]: number | null };
export type Initial = { [K in SettingKey]: { value: unknown; version: number } | null };

export const EMPTY: Values = {
  contacto: { telefono: '', whatsapp: '', correo: '' },
  direccion: { direccion: '', cp: '', ciudad: '', estado: '', enlaceMapa: '' },
  horario: { renglones: [] },
  redes: { instagram: '' },
  reservas: { enlaceReservas: '' },
};

/** Si a lo guardado le falta un campo (dato viejo o dañado), se completa con vacío para que la pantalla no truene. */
export function withDefaults<K extends SettingKey>(key: K, stored: unknown): SettingValue<K> {
  const base = EMPTY[key];
  if (key === 'direccion') stored = splitAddress(stored);
  const v = typeof stored === 'object' && stored !== null && !Array.isArray(stored) ? (stored as Record<string, unknown>) : {};
  const merged = { ...base, ...v } as Record<string, unknown>;
  for (const [f, empty] of Object.entries(base)) {
    if (typeof empty === 'string' && typeof merged[f] !== 'string') merged[f] = empty;
  }
  if (key === 'horario') {
    const rows = Array.isArray(merged.renglones) ? (normalizeRows(merged.renglones) as unknown[]) : [];
    merged.renglones = rows.flatMap((r) => {
      const o = typeof r === 'object' && r !== null ? (r as Partial<HourRow>) : {};
      return typeof o.dias === 'string' && typeof o.horas === 'string' ? [o] : [];
    });
  }
  return merged as SettingValue<K>;
}

export function fromInitial(initial: Initial): { values: Values; versions: Versions } {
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

/** El grupo de un id de campo (`horario-renglones.0.dias` → horario). */
export const groupOf = (id: string) => id.slice(0, id.indexOf('-')) as SettingKey;

/**
 * Lo que el esquema le reprocha al grupo: `fields` = { id del campo: mensaje } (el primero de cada uno) y
 * `general` = un problema del grupo entero, sin campo (va a la barra, no a un campo).
 */
export function groupIssues<K extends SettingKey>(key: K, value: SettingValue<K>): { fields: Record<string, string>; general: string | null } {
  const r = SETTING_SCHEMAS[key].safeParse(value);
  const fields: Record<string, string> = {};
  let general: string | null = null;
  if (r.success) return { fields, general };
  for (const issue of r.error.issues) {
    if (!issue.path.length) {
      general ??= issue.message;
      continue;
    }
    const id = fieldId(key, issue.path.map(String).join('.'));
    if (!(id in fields)) fields[id] = issue.message;
  }
  return { fields, general };
}

/** Los campos de la vista previa (ver WebContactField y WebPieField) que difieren entre `a` y `b`, para destellar solo esos. */
export function changedPreviewFields(a: Values, b: Values): string[] {
  const out: string[] = [];
  for (const f of ['telefono', 'whatsapp', 'correo'] as const) if (a.contacto[f] !== b.contacto[f]) out.push(f);
  for (const f of ['direccion', 'cp', 'ciudad', 'estado', 'enlaceMapa'] as const) if (a.direccion[f] !== b.direccion[f]) out.push(f);
  if (JSON.stringify(a.horario.renglones) !== JSON.stringify(b.horario.renglones)) out.push('renglones');
  if (a.redes.instagram !== b.redes.instagram) out.push('instagram');
  return out;
}

/** Cerrar una hoja de Estudio sin guardar: sus grupos vuelven a lo guardado; lo demás se queda como está. */
export function withSavedGroups(values: Values, saved: Values, keys: readonly SettingKey[]): Values {
  const next = { ...values };
  for (const k of keys) (next as Record<SettingKey, unknown>)[k] = saved[k];
  return next;
}
