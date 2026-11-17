import { count } from 'drizzle-orm';
import type { Db } from '@/db';
import { setting, teamMember } from '@/db/schema';
import { logAudit } from '@/lib/audit';
import { SETTING_KEYS, SETTING_SCHEMAS } from '@/lib/settings/schemas';
import { teamInput } from '@/lib/team/schemas';
import { SEED_SETTINGS, SEED_TEAM } from './seed-data';

/**
 * Pone los datos que hoy muestra la web, solo donde todavía no hay nada.
 * Se puede correr muchas veces: nunca pisa lo que la dueña ya cambió.
 * Todo pasa por los mismos esquemas que el panel, así nunca entra un dato que el panel no aceptaría.
 */
export async function seedContent(db: Db) {
  await db.transaction(async (tx) => {
    for (const key of SETTING_KEYS) {
      const value = SETTING_SCHEMAS[key].parse(SEED_SETTINGS[key]);
      await tx.insert(setting).values({ key, value }).onConflictDoNothing();
    }
    const [{ n }] = await tx.select({ n: count() }).from(teamMember);
    if (n === 0) {
      const rows = SEED_TEAM.map((t, i) => ({ ...teamInput.parse({ name: t.name, role: t.role, certification: t.certification, bio: t.bio, kind: t.kind, photoId: null }), sortOrder: i + 1 }));
      await tx.insert(teamMember).values(rows);
      await logAudit(tx, { actorId: null, action: 'contenido.cargar', entity: 'equipo', summary: 'Se cargó el equipo que mostraba la página' });
    }
  });
}
