import { z } from 'zod';
import type { Db } from '@/db';
import { logAudit } from '@/lib/audit';
import { ConflictError, UserFacingError } from '@/lib/errors';
import { listGallery, saveGallerySlot } from '@/lib/gallery/service';
import { assertCan, type Actor } from '@/lib/permissions/service';
import type { PhotoStorage } from '@/lib/photos/storage';
import { SETTING_FIELD_LABELS, isSettingKey } from '@/lib/settings/schemas';
import { getSetting, saveSetting } from '@/lib/settings/service';
import { getTeamMember, listTeam, reorderTeam, setTeamMemberVisible, updateTeamMember } from '@/lib/team/service';
import type { ChangeTarget } from './diff';
import { CHANGE_GONE, NOT_REVERTIBLE } from './messages';
import { pendingChanges } from './service';

/** Poner una cosa en un valor. Regresar y Deshacer son lo mismo con valores distintos. */
const setSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('setting'), key: z.string(), field: z.string(), value: z.unknown() }),
  z.object({ kind: z.literal('member'), id: z.string(), field: z.enum(['name', 'role', 'certification', 'bio', 'kind', 'photo']), value: z.string().nullable() }),
  z.object({ kind: z.literal('visible'), id: z.string(), value: z.boolean() }),
  z.object({ kind: z.literal('order'), ids: z.array(z.string()) }),
  z.object({ kind: z.literal('gallery'), slot: z.number().int(), field: z.enum(['photo', 'alt']), value: z.string() }),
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

/** Pone el valor con los servicios de siempre (permisos, versiones, bitácora) y devuelve lo que había antes. */
async function setValue(db: Db, actor: Actor, storage: Storage, p: UndoPayload): Promise<UndoPayload> {
  switch (p.kind) {
    case 'setting': {
      if (!isSettingKey(p.key) || !Object.hasOwn(SETTING_FIELD_LABELS[p.key], p.field)) throw new UserFacingError('Revisa los datos.');
      const rec = await getSetting(db, p.key);
      if (!rec) throw new ConflictError(CHANGE_GONE);
      const before = rec.value as Record<string, unknown>;
      await saveSetting(db, actor, p.key, { ...before, [p.field]: p.value }, { expectedVersion: rec.version });
      return { ...p, value: before[p.field] };
    }
    case 'member': {
      const m = await getTeamMember(db, storage, p.id);
      if (!m) throw new ConflictError(CHANGE_GONE);
      const input: Record<string, string | null> = { name: m.name, role: m.role, certification: m.certification, bio: m.bio, kind: m.kind, photoId: m.photoId };
      const key = p.field === 'photo' ? 'photoId' : p.field;
      const prev = input[key];
      await updateTeamMember(db, actor, p.id, { ...input, [key]: p.value }, { expectedVersion: m.version });
      return { ...p, value: prev };
    }
    case 'visible': {
      const m = await getTeamMember(db, storage, p.id);
      if (!m) throw new ConflictError(CHANGE_GONE);
      await setTeamMemberVisible(db, actor, p.id, p.value);
      return { ...p, value: m.visible };
    }
    case 'order': {
      const ids = (await listTeam(db, storage)).map((m) => m.id);
      await reorderTeam(db, actor, p.ids);
      return { kind: 'order', ids };
    }
    case 'gallery': {
      const view = (await listGallery(db, storage)).find((s) => s.slot === p.slot);
      if (!view) throw new UserFacingError('Revisa los datos.');
      const photoId = p.field === 'photo' ? p.value : view.photoId;
      if (!photoId) throw new UserFacingError(NOT_REVERTIBLE);
      await saveGallerySlot(db, actor, p.slot, { photoId, alt: p.field === 'alt' ? p.value : view.alt }, { expectedVersion: view.version });
      return { ...p, value: p.field === 'photo' ? (view.photoId ?? '') : view.alt };
    }
  }
}

function entityOf(t: ChangeTarget): { entity: string; entityId?: string } {
  if (t.kind === 'setting') return { entity: 'estudio', entityId: t.key };
  if (t.kind === 'gallery') return { entity: 'galeria', entityId: String(t.slot) };
  if (t.kind === 'order') return { entity: 'equipo' };
  return { entity: 'equipo', entityId: t.id };
}

/**
 * Regresa un renglón de "Vas a publicar" a como está en la copia publicada. `fingerprint` es la huella
 * del "ahora" que vio la pantalla: si ya no coincide, otra persona lo cambió y no se toca nada.
 */
export async function revertChange(db: Db, actor: Actor, storage: Storage, changeId: string, fingerprint: string): Promise<{ undo: UndoPayload; message: string }> {
  assertCan(actor, 'web.publicar');
  const { done, published, changes } = await pendingChanges(db);
  const change = changes.find((c) => c.id === changeId);
  if (!done || !change || change.fingerprint !== fingerprint) throw new ConflictError(CHANGE_GONE);
  assertCan(actor, change.permission);
  if (!change.revertible) throw new UserFacingError(NOT_REVERTIBLE);

  const t = change.target;
  let set: UndoPayload;
  switch (t.kind) {
    case 'setting':
      set = { kind: 'setting', key: t.key, field: t.field, value: (published.estudio[t.key] as Record<string, unknown>)[t.field] };
      break;
    case 'member': {
      const pm = published.equipo.find((m) => m.id === t.id);
      if (!pm) throw new ConflictError(CHANGE_GONE);
      set = { kind: 'member', id: t.id, field: t.field, value: t.field === 'photo' ? (pm.photo?.id ?? null) : pm[t.field] };
      break;
    }
    case 'visible':
      set = { kind: 'visible', id: t.id, value: published.equipo.some((m) => m.id === t.id) };
      break;
    case 'order': {
      const ids = (await listTeam(db, storage)).map((m) => m.id);
      set = { kind: 'order', ids: orderLike(ids, published.equipo.map((m) => m.id)) };
      break;
    }
    case 'gallery': {
      const ps = published.galeria.find((g) => g.slot === t.slot);
      set = { kind: 'gallery', slot: t.slot, field: t.field, value: t.field === 'photo' ? (ps?.photo?.id ?? '') : (ps?.alt ?? '') };
      break;
    }
  }
  const undo = await setValue(db, actor, storage, set);
  await logAudit(db, {
    actorId: actor.id,
    action: 'publicar.regresar',
    ...entityOf(t),
    summary: `Regresó a como está en la página: ${change.summary.charAt(0).toLowerCase()}${change.summary.slice(1)}`,
  });
  return { undo, message: change.doneMessage };
}

/** Deshacer: vuelve a poner lo que había antes de regresar. `raw` viene del navegador y se revisa. */
export async function applyUndo(db: Db, actor: Actor, storage: Storage, raw: unknown) {
  assertCan(actor, 'web.publicar');
  // Los mensajes de zod de esta forma no son para la pantalla: cualquier cosa rara es "Revisa los datos."
  const parsed = setSchema.safeParse(raw);
  if (!parsed.success) throw new UserFacingError('Revisa los datos.');
  await setValue(db, actor, storage, parsed.data);
}
