import { eq } from 'drizzle-orm';
import type { Db, DbOrTx } from '@/db';
import { setting } from '@/db/schema';
import { logAudit } from '@/lib/audit';
import { ConflictError, UserFacingError } from '@/lib/errors';
import { assertCan, type Actor } from '@/lib/permissions/service';
import { joinEs } from '@/lib/text';
import { parseInput } from '@/lib/validation';
import { SETTING_FIELD_LABELS, SETTING_KEYS, SETTING_SCHEMAS, isSettingKey, type SettingKey, type SettingValue } from './schemas';

export type SettingRecord<K extends SettingKey> = { value: SettingValue<K>; version: number; updatedAt: Date };
export type AllSettings = { [K in SettingKey]: SettingRecord<K> | null };

function toRecord<K extends SettingKey>(key: K, row: typeof setting.$inferSelect): SettingRecord<K> {
  const parsed = SETTING_SCHEMAS[key].safeParse(row.value);
  if (!parsed.success) console.error(`El ajuste "${key}" guardado no pasa su esquema actual`, parsed.error.issues);
  const value = (parsed.success ? parsed.data : row.value) as SettingValue<K>;
  return { value, version: row.version, updatedAt: row.updatedAt };
}

export async function getSetting<K extends SettingKey>(db: DbOrTx, key: K): Promise<SettingRecord<K> | null> {
  const [row] = await db.select().from(setting).where(eq(setting.key, key));
  return row ? toRecord(key, row) : null;
}

/** Lectura sin permisos: la usan las páginas (que revisan antes) y el endpoint público de 1C. */
export async function readAllSettings(db: DbOrTx): Promise<AllSettings> {
  const rows = await db.select().from(setting);
  const out = Object.fromEntries(SETTING_KEYS.map((k) => [k, null])) as Record<SettingKey, SettingRecord<SettingKey> | null>;
  for (const row of rows) if (isSettingKey(row.key)) out[row.key] = toRecord(row.key, row);
  return out as AllSettings;
}

function changedLabels<K extends SettingKey>(key: K, before: SettingValue<K> | null, after: SettingValue<K>): string[] {
  const labels = SETTING_FIELD_LABELS[key] as Record<string, string>;
  return Object.keys(labels).filter((f) => JSON.stringify(before?.[f as keyof typeof before]) !== JSON.stringify(after[f as keyof typeof after])).map((f) => labels[f]);
}

export async function saveSetting(
  db: Db,
  actor: Actor,
  key: string,
  raw: unknown,
  opts: { expectedVersion: number | null; force?: boolean },
): Promise<{ value: unknown; version: number }> {
  assertCan(actor, 'estudio.editar');
  if (!isSettingKey(key)) throw new UserFacingError('Revisa los datos.');
  const value = parseInput(SETTING_SCHEMAS[key], raw);

  return db.transaction(async (tx) => {
    const [current] = await tx.select().from(setting).where(eq(setting.key, key)).for('update');
    if (!opts.force && (current?.version ?? null) !== opts.expectedVersion) throw new ConflictError();

    const before = current ? toRecord(key, current).value : null;
    const labels = changedLabels(key, before, value);
    if (current && labels.length === 0) return { value, version: current.version };

    const version = (current?.version ?? 0) + 1;
    if (current) {
      await tx.update(setting).set({ value, version, updatedBy: actor.id, updatedAt: new Date() }).where(eq(setting.key, key));
    } else {
      await tx.insert(setting).values({ key, value, version, updatedBy: actor.id });
    }
    await logAudit(tx, { actorId: actor.id, action: 'estudio.guardar', entity: 'estudio', entityId: key, summary: `Cambió ${joinEs(labels)} del estudio` });
    return { value, version };
  });
}
