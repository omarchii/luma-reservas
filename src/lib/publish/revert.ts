import { eq } from 'drizzle-orm';
import { z } from 'zod';
import type { Db, DbOrTx } from '@/db';
import { teamMember } from '@/db/schema';
import { logAudit } from '@/lib/audit';
import { ConflictError, ListChangedError, UserFacingError } from '@/lib/errors';
import { listGallery, saveGallerySlot } from '@/lib/gallery/service';
import { assertCan, type Actor } from '@/lib/permissions/service';
import type { PhotoStorage } from '@/lib/photos/storage';
import { GALLERY_SLOTS } from '@/lib/gallery/slots';
import { SETTING_FIELD_LABELS, isSettingKey, type SettingKey } from '@/lib/settings/schemas';
import { TEAM_FIELD_LABELS } from '@/lib/team/schemas';
import { getSetting, saveSetting } from '@/lib/settings/service';
import { TEAM_NOT_FOUND, getTeamMember, listTeam, reorderTeam, restoreTeamMember, setTeamMemberVisible, updateTeamMember } from '@/lib/team/service';
import { isUuid } from '@/lib/validation';
import { MEMBER_FIELDS, auditKeyOf, sameJson, type ChangeTarget } from './diff';
import { CHANGE_GONE, NOT_REVERTIBLE, WAIT_PUBLISHING } from './messages';
import { pendingChanges, running } from './service';

type Json = z.core.util.JSONType;

/**
 * Poner una cosa en un valor. Regresar y Deshacer son lo mismo con valores distintos.
 * `expect` es lo que debe estar guardado justo antes de escribir: si otra persona ya lo cambió, no se toca nada.
 * Para la pantalla es opaco: lo recibe al regresar y lo devuelve tal cual al pulsar Deshacer.
 */
const setSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('setting'), key: z.string(), field: z.string(), value: z.json(), expect: z.json() }),
  z.object({
    kind: z.literal('member'),
    id: z.string(),
    field: z.enum(MEMBER_FIELDS),
    value: z.string().nullable(),
    expect: z.string().nullable(),
  }),
  z.object({ kind: z.literal('visible'), id: z.string(), value: z.boolean(), expect: z.boolean() }),
  z.object({ kind: z.literal('order'), ids: z.array(z.string()), expect: z.array(z.string()) }),
  z.object({ kind: z.literal('gallery'), slot: z.number().int(), field: z.enum(['photo', 'alt']), value: z.string(), expect: z.string() }),
]);
export type UndoPayload = z.infer<typeof setSchema>;

type Storage = Pick<PhotoStorage, 'url'>;

/** Las que están en la copia publicada vuelven a su orden, en los lugares que ocupan; las demás no se mueven. */
export function orderLike(currentIds: string[], publishedIds: string[]): string[] {
  const kept = publishedIds.filter((id) => currentIds.includes(id));
  const set = new Set(kept);
  let i = 0;
  return currentIds.map((id) => (set.has(id) ? kept[i++] : id));
}

function assertExpected(actual: unknown, expected: unknown) {
  if (!sameJson(actual, expected)) throw new ConflictError(CHANGE_GONE);
}

/**
 * Pone el valor con los servicios de siempre (permisos, versiones, bitácora) y devuelve cómo deshacerlo.
 * Cualquier choque (lo guardado ya no es `expect`, otra versión, la lista cambió) sale como CHANGE_GONE.
 */
async function setValue(db: DbOrTx, actor: Actor, storage: Storage, p: UndoPayload): Promise<Written> {
  try {
    return await writeValue(db, actor, storage, p);
  } catch (e) {
    if (e instanceof ConflictError || e instanceof ListChangedError) throw new ConflictError(CHANGE_GONE);
    throw e;
  }
}

/**
 * `expect` se compara con la misma lectura de la que sale la versión que se manda al guardar: si alguien guarda
 * después de esa lectura, el servicio ve otra versión y no escribe. `visible` y el orden no llevan versión:
 * se comparan con la lectura justo anterior.
 */
type Written = { undo: UndoPayload; what: string };

/** Escribe sin anotar en la bitácora (la entrada la pone quien llama) y dice qué cambió, para esa entrada. */
async function writeValue(db: DbOrTx, actor: Actor, storage: Storage, p: UndoPayload): Promise<Written> {
  // El permiso va antes de comparar: a quien no puede editar esa parte no se le dice si alguien la cambió.
  assertCan(actor, p.kind === 'setting' ? 'estudio.editar' : p.kind === 'gallery' ? 'galeria.editar' : 'equipo.editar');
  switch (p.kind) {
    case 'setting': {
      if (!isSettingKey(p.key) || !Object.hasOwn(SETTING_FIELD_LABELS[p.key], p.field)) throw new UserFacingError('Revisa los datos.');
      const rec = await getSetting(db, p.key);
      if (!rec) throw new ConflictError(CHANGE_GONE);
      const before = rec.value as Record<string, Json>;
      assertExpected(before[p.field], p.expect);
      await saveSetting(db, actor, p.key, { ...before, [p.field]: p.value }, { expectedVersion: rec.version, audit: false });
      const labels = SETTING_FIELD_LABELS[p.key] as Record<string, string>;
      return { undo: { ...p, value: before[p.field], expect: p.value }, what: `${labels[p.field]} del estudio` };
    }
    case 'member': {
      const m = await getTeamMember(db, storage, p.id);
      if (!m) throw new ConflictError(CHANGE_GONE);
      const input: Record<string, string | null> = { name: m.name, role: m.role, certification: m.certification, bio: m.bio, kind: m.kind, photoId: m.photoId };
      const key = p.field === 'photo' ? 'photoId' : p.field;
      const prev = input[key];
      assertExpected(prev, p.expect);
      await updateTeamMember(db, actor, p.id, { ...input, [key]: p.value }, { expectedVersion: m.version, audit: false });
      return { undo: { ...p, value: prev, expect: p.value }, what: `${TEAM_FIELD_LABELS[key as keyof typeof TEAM_FIELD_LABELS]} de ${m.name}` };
    }
    case 'visible': {
      // Se lee directo de la tabla: una ficha quitada del equipo (getTeamMember da null) también se puede regresar.
      const [m] = isUuid(p.id)
        ? await db.select({ name: teamMember.name, visible: teamMember.visible, version: teamMember.version, removedAt: teamMember.removedAt }).from(teamMember).where(eq(teamMember.id, p.id))
        : [];
      if (!m) throw new ConflictError(CHANGE_GONE);
      const shown = m.visible && !m.removedAt;
      assertExpected(shown, p.expect);
      // Si alguien la quita entre esta lectura y la escritura, setTeamMemberVisible da "No encontramos": es un choque.
      const gone = (e: unknown) => {
        throw e instanceof UserFacingError && !(e instanceof ConflictError) && e.message === TEAM_NOT_FOUND ? new ConflictError(CHANGE_GONE) : e;
      };
      if (!m.removedAt) await setTeamMemberVisible(db, actor, p.id, p.value, { expectedVersion: m.version, audit: false }).catch(gone);
      else if (p.value) {
        // Regresar una ficha quitada la devuelve al equipo y a la página. Su Deshacer solo la oculta: no la vuelve a quitar.
        const { version } = await restoreTeamMember(db, actor, p.id, { audit: false });
        await setTeamMemberVisible(db, actor, p.id, true, { expectedVersion: version, audit: false }).catch(gone);
      }
      return { undo: { ...p, value: shown, expect: p.value }, what: `si ${m.name} sale en la página` };
    }
    case 'order': {
      // reorderTeam además revisa que sea el mismo equipo (si no, LIST_CHANGED, que aquí es un choque).
      const ids = (await listTeam(db, storage)).map((m) => m.id);
      assertExpected(ids, p.expect);
      await reorderTeam(db, actor, p.ids, { expect: p.expect, audit: false });
      return { undo: { kind: 'order', ids, expect: p.ids }, what: 'el orden del equipo' };
    }
    case 'gallery': {
      const view = (await listGallery(db, storage)).find((s) => s.slot === p.slot);
      if (!view) throw new UserFacingError('Revisa los datos.');
      const now = p.field === 'photo' ? (view.photoId ?? '') : view.alt;
      assertExpected(now, p.expect);
      const photoId = p.field === 'photo' ? p.value : view.photoId;
      if (!photoId) throw new UserFacingError(NOT_REVERTIBLE);
      await saveGallerySlot(db, actor, p.slot, { photoId, alt: p.field === 'alt' ? p.value : view.alt }, { expectedVersion: view.version, audit: false });
      const label = GALLERY_SLOTS.find((s) => s.slot === p.slot)?.label.toLowerCase() ?? String(p.slot);
      return { undo: { ...p, value: now, expect: p.value }, what: `${p.field === 'photo' ? 'la foto' : 'la descripción'} de la galería (${label})` };
    }
  }
}

/** La entrada de la bitácora de un cambio: su entidad y solo su campo, para que "quién y cuándo" no tome otros del mismo grupo. */
function auditOf(t: ChangeTarget): { entity: string; entityId?: string; fields: string[] } {
  const { entity, entityId, field } = auditKeyOf(t);
  return { entity, entityId, fields: [field] };
}

/** A qué renglón corresponde lo que puso Deshacer (la clave ya la revisó writeValue). */
function targetOf(p: UndoPayload): ChangeTarget {
  switch (p.kind) {
    case 'setting':
      return { kind: 'setting', key: p.key as SettingKey, field: p.field };
    case 'member':
      return { kind: 'member', id: p.id, field: p.field };
    case 'visible':
      return { kind: 'visible', id: p.id };
    case 'order':
      return { kind: 'order' };
    case 'gallery':
      return { kind: 'gallery', slot: p.slot, field: p.field };
    default: {
      const never: never = p;
      throw new Error(`Deshacer: tipo desconocido ${JSON.stringify(never)}`);
    }
  }
}

/**
 * Regresa un renglón de "Vas a publicar" a como está en la copia publicada. `fingerprint` es la huella
 * del "ahora" que vio la pantalla: si ya no coincide, otra persona lo cambió y no se toca nada. Ese mismo
 * "ahora" viaja como `expect` hasta la escritura, para que un guardado en medio tampoco se pise.
 */
export async function revertChange(db: Db, actor: Actor, storage: Storage, changeId: string, fingerprint: string): Promise<{ undo: UndoPayload; message: string }> {
  assertCan(actor, 'web.publicar');
  // Todo en una transacción: si algo falla después de escribir (la bitácora, por ejemplo), no queda nada a medias.
  return db.transaction((tx) => revertIn(tx, actor, storage, changeId, fingerprint));
}

async function revertIn(db: DbOrTx, actor: Actor, storage: Storage, changeId: string, fingerprint: string): Promise<{ undo: UndoPayload; message: string }> {
  if (await running(db)) throw new UserFacingError(WAIT_PUBLISHING);
  const { done, published, current, changes } = await pendingChanges(db);
  const change = changes.find((c) => c.id === changeId);
  if (!done || !change || change.fingerprint !== fingerprint) throw new ConflictError(CHANGE_GONE);
  assertCan(actor, change.permission);
  if (!change.revertible) throw new UserFacingError(NOT_REVERTIBLE);

  const t = change.target;
  let set: UndoPayload;
  switch (t.kind) {
    case 'setting': {
      // Una copia vieja o rara puede no tener ese grupo o ese dato: no se adivina, se cambia desde su pantalla.
      const pv = published.estudio?.[t.key] as Record<string, Json | undefined> | undefined;
      const value = pv && Object.hasOwn(pv, t.field) ? pv[t.field] : undefined;
      if (value === undefined) throw new UserFacingError(NOT_REVERTIBLE);
      const cv = current.estudio[t.key] as Record<string, Json | undefined>;
      set = { kind: 'setting', key: t.key, field: t.field, value, expect: cv[t.field] ?? null };
      break;
    }
    case 'member': {
      const pm = published.equipo.find((m) => m.id === t.id);
      const cm = current.equipo.find((m) => m.id === t.id);
      if (!pm || !cm) throw new ConflictError(CHANGE_GONE);
      const of = (m: typeof pm) => (t.field === 'photo' ? (m.photo?.id ?? null) : m[t.field]);
      set = { kind: 'member', id: t.id, field: t.field, value: of(pm), expect: of(cm) };
      break;
    }
    case 'visible':
      set = { kind: 'visible', id: t.id, value: published.equipo.some((m) => m.id === t.id), expect: current.equipo.some((m) => m.id === t.id) };
      break;
    case 'order': {
      const team = await listTeam(db, storage);
      // La huella cubre solo a las que salen en la página: si su orden ya no es el que vio la pantalla, es un choque.
      assertExpected(team.filter((m) => m.visible).map((m) => m.id), current.equipo.map((m) => m.id));
      const ids = team.map((m) => m.id);
      set = { kind: 'order', ids: orderLike(ids, published.equipo.map((m) => m.id)), expect: ids };
      break;
    }
    case 'gallery': {
      const ps = published.galeria.find((g) => g.slot === t.slot);
      const cs = current.galeria.find((g) => g.slot === t.slot);
      const of = (g: typeof ps) => (t.field === 'photo' ? (g?.photo?.id ?? '') : (g?.alt ?? ''));
      set = { kind: 'gallery', slot: t.slot, field: t.field, value: of(ps), expect: of(cs) };
      break;
    }
  }
  const { undo } = await setValue(db, actor, storage, set);
  await logAudit(db, {
    actorId: actor.id,
    action: 'publicar.regresar',
    ...auditOf(t),
    summary: `Regresó a como está en la página: ${change.summary.charAt(0).toLowerCase()}${change.summary.slice(1)}`,
  });
  return { undo, message: change.doneMessage };
}

/** Deshacer: vuelve a poner lo que había antes de regresar, si nadie lo cambió desde entonces. `raw` viene del navegador y se revisa. */
export async function applyUndo(db: Db, actor: Actor, storage: Storage, raw: unknown) {
  assertCan(actor, 'web.publicar');
  // Los mensajes de zod de esta forma no son para la pantalla: cualquier cosa rara es "Revisa los datos."
  const parsed = setSchema.safeParse(raw);
  if (!parsed.success) throw new UserFacingError('Revisa los datos.');
  const p = parsed.data;
  await db.transaction(async (tx) => {
    if (await running(tx)) throw new UserFacingError(WAIT_PUBLISHING);
    const { what } = await setValue(tx, actor, storage, p);
    await logAudit(tx, { actorId: actor.id, action: 'publicar.deshacer', ...auditOf(targetOf(p)), summary: `Deshizo el regreso: ${what}` });
  });
}
