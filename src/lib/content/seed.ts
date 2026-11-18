import { count, sql } from 'drizzle-orm';
import type { Db } from '@/db';
import { setting, teamMember } from '@/db/schema';
import { logAudit } from '@/lib/audit';
import { ensureStartupPublication } from '@/lib/publish/startup';
import { SETTING_KEYS, SETTING_LABELS, SETTING_SCHEMAS } from '@/lib/settings/schemas';
import { teamInput } from '@/lib/team/schemas';
import { joinEs } from '@/lib/text';
import { SEED_SETTINGS, SEED_TEAM } from './seed-data';

/**
 * Pone los datos que hoy muestra la web, solo donde todavía no hay nada.
 * Se puede correr muchas veces: nunca pisa lo que la dueña ya cambió.
 * Todo pasa por los mismos esquemas que el panel, así nunca entra un dato que el panel no aceptaría.
 */
export async function seedContent(db: Db) {
  await db.transaction(async (tx) => {
    // Dos db:seed a la vez: el candado los pone en fila desde el inicio (si no, ambos verían el equipo vacío).
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('luma:publicacion.arranque'))`);
    const added: string[] = [];
    for (const key of SETTING_KEYS) {
      const value = SETTING_SCHEMAS[key].parse(SEED_SETTINGS[key]);
      const inserted = await tx.insert(setting).values({ key, value }).onConflictDoNothing().returning({ key: setting.key });
      if (inserted.length > 0) added.push(SETTING_LABELS[key].toLowerCase());
    }
    if (added.length > 0) {
      await logAudit(tx, { actorId: null, action: 'contenido.cargar', entity: 'estudio', summary: `Se cargaron los datos del estudio que mostraba la página (${joinEs(added)})` });
    }
    const [{ n }] = await tx.select({ n: count() }).from(teamMember);
    if (n === 0) {
      const rows = SEED_TEAM.map((t, i) => ({ ...teamInput.parse({ name: t.name, role: t.role, certification: t.certification, bio: t.bio, kind: t.kind, photoId: null }), sortOrder: i + 1 }));
      await tx.insert(teamMember).values(rows);
      await logAudit(tx, { actorId: null, action: 'contenido.cargar', entity: 'equipo', summary: 'Se cargó el equipo que mostraba la página' });
    }
    // Lo sembrado es lo que hoy muestra la web: queda como la publicación de arranque.
    await ensureStartupPublication(tx);
  });
}
