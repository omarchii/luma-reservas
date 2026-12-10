import { gallerySlotOf, placeName, sideShape } from '@/lib/gallery/slots';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { normalizeRows } from '@/lib/settings/hours';
import { SETTING_FIELD_LABELS, SETTING_KEYS, type SettingKey } from '@/lib/settings/schemas';
import { TEAM_FIELD_LABELS, TEAM_ROLES, roleOfKind } from '@/lib/team/schemas';
import type { SiteMember, SitePhoto, SiteSnapshot } from './site';

export const MEMBER_FIELDS = ['name', 'role', 'certification', 'bio', 'kind', 'photo'] as const;
export type MemberField = (typeof MEMBER_FIELDS)[number];

/** Qué cosa cambió, para poder regresarla. */
export type ChangeTarget =
  | { kind: 'setting'; key: SettingKey; field: string }
  | { kind: 'member'; id: string; field: MemberField }
  | { kind: 'visible'; id: string }
  | { kind: 'order' }
  | { kind: 'gallery'; slot: number; field: 'photo' | 'alt' };

/**
 * Dónde anotan los servicios un cambio de ese renglón en `audit_log`: la entidad, su id (ninguno para el orden)
 * y el campo, con los mismos nombres de "Vas a publicar". Lo usan "quién y cuándo" y Regresar o Deshacer.
 */
export function auditKeyOf(t: ChangeTarget): { entity: string; entityId?: string; field: string } {
  if (t.kind === 'setting') return { entity: 'estudio', entityId: t.key, field: t.field };
  if (t.kind === 'gallery') return { entity: 'galeria', entityId: String(t.slot), field: t.field };
  if (t.kind === 'order') return { entity: 'equipo', field: 'order' };
  if (t.kind === 'visible') return { entity: 'equipo', entityId: t.id, field: 'visible' };
  return { entity: 'equipo', entityId: t.id, field: t.field };
}

/** Un lado del "antes y ahora". `P` es la foto: claves en el servidor, direcciones en la pantalla. */
export type ChangeSide<P = SitePhoto> =
  | { type: 'text'; text: string }
  | { type: 'photo'; photo: P | null; shape: 'retrato' | 'cuadrada' | 'horizontal'; aspect?: number; square?: boolean }
  | { type: 'list'; items: string[] }
  | { type: 'none' };

export type SiteChange = {
  id: string;
  target: ChangeTarget;
  /** "Cambió el teléfono del estudio". */
  summary: string;
  /** Lo que dice el aviso al regresarlo: "El teléfono quedó como está en tu página." */
  doneMessage: string;
  revertLabel: string;
  before: ChangeSide;
  after: ChangeSide;
  /** Permiso para regresarlo. */
  permission: PermissionKey;
  revertible: boolean;
  /** Huella del "ahora": al regresar, si ya no coincide, alguien más lo cambió. */
  fingerprint: string;
};

export const REVERT_LABEL = 'Regresar a como está en la página';
export const REMOVE_LABEL = 'Quitar de la página';

const EMPTY = 'Sin dato';
/** JSON con las claves ordenadas: jsonb de Postgres reordena las claves, y la comparación no debe depender de eso. */
function stableJson(v: unknown): string {
  if (Array.isArray(v)) return '[' + v.map((x) => stableJson(x === undefined ? null : x)).join(',') + ']';
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>;
    return '{' + Object.keys(o).filter((k) => o[k] !== undefined).sort().map((k) => JSON.stringify(k) + ':' + stableJson(o[k])).join(',') + '}';
  }
  return JSON.stringify(v) ?? 'null';
}
export const sameJson = (a: unknown, b: unknown) => stableJson(a) === stableJson(b);
const photoId = (p: SitePhoto | null | undefined) => p?.id ?? null;
const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function changeId(t: ChangeTarget): string {
  switch (t.kind) {
    case 'setting':
      return `estudio:${t.key}.${t.field}`;
    case 'member':
      return `equipo:${t.id}:${t.field}`;
    case 'visible':
      return `equipo:${t.id}:visible`;
    case 'order':
      return 'equipo:orden';
    case 'gallery':
      return `galeria:${t.slot}:${t.field}`;
  }
}

/**
 * Cómo se ve un dato del estudio: texto, horario renglón por renglón, Sí o No, o el número.
 * Cualquier otra cosa no se muestra como JSON: sale "Sin dato" y se anota en el registro.
 */
// Un aviso por clave y campo en la vida del proceso: la vista se arma en cada consulta y no debe llenar el registro.
const warnedSides = new Set<string>();

function settingSide(key: SettingKey, value: unknown, field = ''): ChangeSide {
  if (key === 'horario' && Array.isArray(value)) {
    return { type: 'list', items: (value as { dias: string; horas: string }[]).map((r) => `${r.dias}: ${r.horas}`) };
  }
  if (typeof value === 'string') return { type: 'text', text: value === '' ? EMPTY : value };
  if (typeof value === 'boolean') return { type: 'text', text: value ? 'Sí' : 'No' };
  if (typeof value === 'number') return { type: 'text', text: String(value) };
  const id = `${key}.${field}`;
  if (value != null && !warnedSides.has(id)) {
    warnedSides.add(id);
    console.warn(`[publicar] el dato "${id}" no es texto ni horario; se muestra como "${EMPTY}"`, value);
  }
  return { type: 'text', text: EMPTY };
}
/** Solo para las pruebas. */
export const settingSideForTest = settingSide;

function memberSide(m: SiteMember, f: MemberField): ChangeSide {
  if (f === 'photo') return { type: 'photo', photo: m.photo, shape: 'retrato' };
  if (f === 'kind') return { type: 'text', text: TEAM_ROLES[m.kind] };
  return { type: 'text', text: m[f] === '' ? EMPTY : m[f] };
}

type Extra = { revertLabel?: string; revertible?: boolean; fingerprint?: string };

function make(target: ChangeTarget, summary: string, doneMessage: string, before: ChangeSide, after: ChangeSide, permission: PermissionKey, extra: Extra = {}): SiteChange {
  return {
    id: changeId(target),
    target,
    summary,
    doneMessage,
    revertLabel: extra.revertLabel ?? REVERT_LABEL,
    before,
    after,
    permission,
    revertible: extra.revertible ?? true,
    fingerprint: extra.fingerprint ?? JSON.stringify(after),
  };
}

/**
 * Lo que cambió entre la copia publicada y lo guardado hoy, en el orden de las pantallas:
 * estudio, equipo (campos, quién aparece por primera vez, orden) y galería.
 */
export function diffSite(published: SiteSnapshot, current: SiteSnapshot): SiteChange[] {
  const out: SiteChange[] = [];

  for (const key of SETTING_KEYS) {
    const labels = SETTING_FIELD_LABELS[key] as Record<string, string>;
    const a = (published.estudio?.[key] ?? {}) as Record<string, unknown>;
    const b = (current.estudio?.[key] ?? {}) as Record<string, unknown>;
    for (const field of Object.keys(labels)) {
      if (sameJson(a[field], b[field])) continue;
      out.push(
        make(
          { kind: 'setting', key, field },
          `Cambió ${labels[field]} del estudio`,
          `${capitalize(labels[field])} quedó como está en tu página.`,
          settingSide(key, a[field], field),
          settingSide(key, b[field], field),
          'estudio.editar',
          // El horario de antes, escrito a mano, se arma de nuevo al guardarlo: regresarlo daría lo mismo que ya está.
          { revertible: !(key === 'horario' && sameJson(normalizeRows(a[field]), b[field])) },
        ),
      );
    }
  }

  const before = new Map(published.equipo.map((m) => [m.id, m]));
  const now = new Map(current.equipo.map((m) => [m.id, m]));
  for (const m of current.equipo) {
    const old = before.get(m.id);
    if (!old) {
      out.push(
        make({ kind: 'visible', id: m.id }, `${m.name} sale en tu página`, `${m.name} ya no saldrá en tu página.`, { type: 'none' }, memberSide(m, 'photo'), 'equipo.editar', {
          revertLabel: REMOVE_LABEL,
          // La huella cubre toda la ficha: si alguien cambia su presentación mientras tanto, quitarla ya no es lo que se vio.
          fingerprint: stableJson(m),
        }),
      );
      continue;
    }
    for (const f of MEMBER_FIELDS) {
      const changed = f === 'photo' ? photoId(old.photo) !== photoId(m.photo) : old[f] !== m[f];
      if (!changed) continue;
      // "Qué es en LÜMA" cambia el grupo y el rol a la vez: es un solo cambio, y regresar el grupo regresa los dos.
      if (f === 'role' && old.kind !== m.kind) continue;
      // El rol sale del grupo: uno de antes que no va con su grupo no se puede poner desde aquí.
      const extra = f === 'role' && old.role !== roleOfKind(old.kind) ? { revertible: false } : {};
      const label = f === 'photo' ? 'la foto' : TEAM_FIELD_LABELS[f];
      out.push(
        make(
          { kind: 'member', id: m.id, field: f },
          `Cambió ${label} de ${old.name}`,
          `${capitalize(label)} de ${old.name} quedó como está en tu página.`,
          memberSide(old, f),
          memberSide(m, f),
          'equipo.editar',
          extra,
        ),
      );
    }
  }
  // Quien está en lo publicado y hoy está escondida o quitada no es un cambio pendiente: la web la deja de enseñar al
  // momento (`enLaPagina`) y esconderla pide reconstruirla (decidido por el usuario el 2026-12-08). Volver a enseñarla
  // tampoco: regresa con su ficha publicada. Solo espera a «Publicar» quien nunca salió (arriba) y su ficha.
  const keptBefore = published.equipo.filter((m) => now.has(m.id));
  const keptNow = current.equipo.filter((m) => before.has(m.id));
  if (!sameJson(keptBefore.map((m) => m.id), keptNow.map((m) => m.id))) {
    out.push(
      make(
        { kind: 'order' },
        'Cambió el orden del equipo',
        'El orden del equipo quedó como está en tu página.',
        { type: 'list', items: keptBefore.map((m) => m.name) },
        { type: 'list', items: keptNow.map((m) => before.get(m.id)!.name) },
        'equipo.editar',
        // Con ids: dos fichas con el mismo nombre intercambiadas también cambian la huella.
        { fingerprint: JSON.stringify(keptNow.map((m) => m.id)) },
      ),
    );
  }

  for (const g of current.galeria) {
    const old = published.galeria.find((x) => x.slot === g.slot);
    // Un lugar que la copia publicada no conocía y sigue sin foto: en la página está la de la web.
    if (!old && !g.photo) continue;
    const def = gallerySlotOf(g.slot);
    const frame = { shape: sideShape(def?.aspect ?? 1), ...(def && { aspect: def.aspect, square: def.square }) } as const;
    const name = placeName(g.slot);
    if (photoId(old?.photo) !== photoId(g.photo)) {
      out.push(
        make(
          { kind: 'gallery', slot: g.slot, field: 'photo' },
          `Cambió la foto ${name}`,
          `La foto ${name} quedó como está en tu página.`,
          { type: 'photo', photo: old?.photo ?? null, ...frame },
          { type: 'photo', photo: g.photo, ...frame },
          'galeria.editar',
          // Un espacio no se puede dejar sin foto: si no había foto publicada, no hay a dónde regresar.
          { revertible: !!old?.photo },
        ),
      );
    }
    if ((old?.alt ?? '') !== g.alt) {
      out.push(
        make(
          { kind: 'gallery', slot: g.slot, field: 'alt' },
          `Cambió la descripción de la foto ${name}`,
          `La descripción de la foto ${name} quedó como está en tu página.`,
          { type: 'text', text: old?.alt || 'Sin descripción' },
          { type: 'text', text: g.alt || 'Sin descripción' },
          'galeria.editar',
        ),
      );
    }
  }
  return out;
}

/** Espacios de la galería con foto y sin descripción. No detienen la publicación: salen como fotos decorativas (alt=""). */
export function missingAltSlots(site: SiteSnapshot): number[] {
  return site.galeria.filter((g) => g.photo && g.alt.trim() === '').map((g) => g.slot);
}
