import { eq } from 'drizzle-orm';
import type { DbOrTx } from '@/db';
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

/** Qué campos cambiaron: sus claves (para la bitácora) y sus nombres (para el resumen). */
function changedLabels<K extends SettingKey>(key: K, before: SettingValue<K> | null, after: SettingValue<K>): { keys: string[]; labels: string[] } {
  const labels = SETTING_FIELD_LABELS[key] as Record<string, string>;
  const keys = Object.keys(labels).filter((f) => JSON.stringify(before?.[f as keyof typeof before]) !== JSON.stringify(after[f as keyof typeof after]));
  return { keys, labels: keys.map((f) => labels[f]) };
}

type SettingRow = typeof setting.$inferSelect;

/**
 * Escribe la fila del ajuste. Si no había fila al leer (`current` null) intenta crearla; si otra persona
 * la creó en ese momento, sin `force` es un conflicto y con `force` se vuelve a leer y se actualiza.
 * Devuelve la versión nueva y qué campos cambiaron (vacío si no cambió nada).
 */
export async function writeSettingRow<K extends SettingKey>(
  tx: DbOrTx,
  key: K,
  value: SettingValue<K>,
  actorId: string,
  current: SettingRow | null,
  force: boolean,
): Promise<{ version: number; labels: string[]; keys: string[] }> {
  if (!current) {
    const [inserted] = await tx.insert(setting).values({ key, value, version: 1, updatedBy: actorId }).onConflictDoNothing({ target: setting.key }).returning();
    if (inserted) return { version: 1, ...changedLabels(key, null, value) };
    if (!force) throw new ConflictError();
    [current] = await tx.select().from(setting).where(eq(setting.key, key)).for('update');
    if (!current) throw new ConflictError();
  }
  const changed = changedLabels(key, toRecord(key, current).value, value);
  if (changed.keys.length === 0) return { version: current.version, ...changed };
  const version = current.version + 1;
  await tx.update(setting).set({ value, version, updatedBy: actorId, updatedAt: new Date() }).where(eq(setting.key, key));
  return { version, ...changed };
}

export async function saveSetting(
  db: DbOrTx,
  actor: Actor,
  key: string,
  raw: unknown,
  /** `audit: false`: quien llama escribe su propia entrada (Regresar y Deshacer). */
  opts: { expectedVersion: number | null; force?: boolean; audit?: false },
): Promise<{ value: unknown; version: number }> {
  assertCan(actor, 'estudio.editar');
  if (!isSettingKey(key)) throw new UserFacingError('Revisa los datos.');
  const value = parseInput(SETTING_SCHEMAS[key], raw);

  return db.transaction(async (tx) => {
    const [current] = await tx.select().from(setting).where(eq(setting.key, key)).for('update');
    // Si lo enviado es igual a lo guardado no hay nada que hacer, aunque la pestaña tenga una versión vieja.
    if (current && changedLabels(key, toRecord(key, current).value, value).keys.length === 0) return { value, version: current.version };
    if (!opts.force && (current?.version ?? null) !== opts.expectedVersion) throw new ConflictError();

    const { version, labels, keys } = await writeSettingRow(tx, key, value, actor.id, current ?? null, !!opts.force);
    if (labels.length > 0 && opts.audit !== false) {
      await logAudit(tx, { actorId: actor.id, action: 'estudio.guardar', entity: 'estudio', entityId: key, fields: keys, summary: `Cambió ${joinEs(labels)} del estudio` });
    }
    return { value, version };
  });
}

export type SettingEntry = { key: string; value: unknown; expectedVersion: number | null };

/** Un Guardar por pantalla: todo o nada, con la versión esperada de cada grupo. Los errores de campo llevan el grupo delante ("horario-renglones.0.horas"). */
export async function saveSettings(db: DbOrTx, actor: Actor, entries: SettingEntry[], opts: { force?: boolean } = {}) {
  assertCan(actor, 'estudio.editar');
  const parsed = entries.map((e) => {
    if (!isSettingKey(e.key)) throw new UserFacingError('Revisa los datos.');
    try {
      return { key: e.key, value: parseInput(SETTING_SCHEMAS[e.key], e.value), expectedVersion: e.expectedVersion };
    } catch (err) {
      if (err instanceof UserFacingError && err.field) throw new UserFacingError(err.message, `${e.key}-${err.field}`);
      throw err;
    }
  });
  return db.transaction(async (tx) => {
    const current = new Map<SettingKey, SettingRow | undefined>();
    for (const e of parsed) {
      const [row] = await tx.select().from(setting).where(eq(setting.key, e.key)).for('update');
      current.set(e.key, row);
    }
    const clash = parsed.filter((e) => {
      const c = current.get(e.key);
      const same = c && changedLabels(e.key, toRecord(e.key, c).value, e.value as never).keys.length === 0;
      return !same && !opts.force && (c?.version ?? null) !== e.expectedVersion;
    });
    if (clash.length) throw Object.assign(new ConflictError(), { keys: clash.map((e) => e.key) });
    const out: { key: SettingKey; value: unknown; version: number }[] = [];
    const allLabels: string[] = [];
    const allKeys: string[] = [];
    for (const e of parsed) {
      const { version, labels, keys } = await writeSettingRow(tx, e.key, e.value as never, actor.id, current.get(e.key) ?? null, !!opts.force);
      out.push({ key: e.key, value: e.value, version });
      allLabels.push(...labels);
      allKeys.push(...keys);
    }
    if (allLabels.length) await logAudit(tx, { actorId: actor.id, action: 'estudio.guardar', entity: 'estudio', entityId: parsed.map((e) => e.key).join(','), fields: allKeys, summary: `Cambió ${joinEs(allLabels)} del estudio` });
    return out;
  });
}

/** Grupos guardados que ya no pasan su esquema (por ejemplo, tras cambiar una regla). Con alguno así no se publica. */
export async function invalidSettingKeys(db: DbOrTx): Promise<SettingKey[]> {
  const rows = await db.select().from(setting);
  return rows.filter((r) => isSettingKey(r.key) && !SETTING_SCHEMAS[r.key].safeParse(r.value).success).map((r) => r.key as SettingKey);
}
