'use server';

import { revalidatePath } from 'next/cache';
import { db } from '@/db';
import { bool, str, versionOrNull } from '@/lib/action-input';
import { runAction, runReadAction, type ActionResult } from '@/lib/action-result';
import { UserFacingError } from '@/lib/errors';
import { assertCan } from '@/lib/permissions/service';
import { isSettingKey } from '@/lib/settings/schemas';
import { getSetting, saveSetting, saveSettings } from '@/lib/settings/service';

export async function saveSettingAction(
  key: string,
  value: unknown,
  expectedVersion: number | null,
  force: boolean,
): Promise<ActionResult<{ value: unknown; version: number }>> {
  const r = await runAction((actor) => saveSetting(db, actor, str(key), value, { expectedVersion: versionOrNull(expectedVersion), force: bool(force) }));
  if (r.ok) revalidatePath('/panel', 'layout');
  return r;
}

export async function saveStudioAction(
  entries: { key: string; value: unknown; expectedVersion: number | null }[],
  force: boolean,
): Promise<ActionResult<{ key: string; value: unknown; version: number }[]>> {
  const r = await runAction((actor) =>
    saveSettings(db, actor, Array.isArray(entries) ? entries.map((e) => ({ key: str(e.key), value: e.value, expectedVersion: versionOrNull(e.expectedVersion) })) : [], { force: bool(force) }),
  );
  if (r.ok) revalidatePath('/panel', 'layout');
  return r;
}

export async function getSettingAction(key: string): Promise<ActionResult<{ value: unknown; version: number } | null>> {
  return runReadAction(async (actor) => {
    assertCan(actor, 'estudio.ver');
    const k = str(key);
    if (!isSettingKey(k)) throw new UserFacingError('Revisa los datos.');
    const s = await getSetting(db, k);
    return s ? { value: s.value, version: s.version } : null;
  });
}
