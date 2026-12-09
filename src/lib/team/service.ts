import { and, asc, eq, gte, isNull, max, sql } from 'drizzle-orm';
import type { Db, DbOrTx } from '@/db';
import { teamMember } from '@/db/schema';
import { logAudit } from '@/lib/audit';
import { ConflictError, ListChangedError, UserFacingError } from '@/lib/errors';
import { assertCan, type Actor } from '@/lib/permissions/service';
import { assertPhotoExists, photoViews, type PhotoView } from '@/lib/photos/service';
import type { PhotoStorage } from '@/lib/photos/storage';
import { joinEs } from '@/lib/text';
import { isUuid, parseInput } from '@/lib/validation';
import { revisarQueNoDeClases } from './lo-que-da';
import { TEAM_FIELD_LABELS, teamInput, type TeamKind } from './schemas';
import { withdrawOpenRequestForMember } from './withdraw';

export type TeamMemberView = {
  id: string;
  name: string;
  role: string;
  certification: string;
  bio: string;
  kind: TeamKind;
  photoId: string | null;
  photo: PhotoView | null;
  sortOrder: number;
  visible: boolean;
  userId: string | null;
  version: number;
};

export const TEAM_NOT_FOUND = 'No encontramos a esa persona del equipo.';
// Lo usa la pantalla Equipo, que al recibirlo trae la lista nueva sola, y Regresar el orden (lo vuelve un choque).
export const LIST_CHANGED = 'La lista cambió porque alguien más la editó. Ya ves la versión nueva; acomódala otra vez.';

function toView(row: typeof teamMember.$inferSelect, photos: Map<string, PhotoView>): TeamMemberView {
  return {
    id: row.id,
    name: row.name,
    role: row.role,
    certification: row.certification,
    bio: row.bio,
    kind: row.kind as TeamKind,
    photoId: row.photoId,
    photo: row.photoId ? (photos.get(row.photoId) ?? null) : null,
    sortOrder: row.sortOrder,
    visible: row.visible,
    userId: row.userId,
    version: row.version,
  };
}

/** Las fichas que siguen en el equipo: las quitadas ("Quitar del equipo") no salen en ninguna pantalla. */
const inTeam = isNull(teamMember.removedAt);

export async function listTeam(db: DbOrTx, storage: Pick<PhotoStorage, 'url'>): Promise<TeamMemberView[]> {
  const rows = await db.select().from(teamMember).where(inTeam).orderBy(asc(teamMember.sortOrder), asc(teamMember.name));
  const photos = await photoViews(db, storage, rows.map((r) => r.photoId));
  return rows.map((r) => toView(r, photos));
}

/** Lo que el buscador de Ctrl K encuentra del equipo: nombre y rol, sin las fichas quitadas. */
export async function listSearchTeam(db: DbOrTx) {
  return db.select({ id: teamMember.id, name: teamMember.name, role: teamMember.role }).from(teamMember).where(inTeam).orderBy(asc(teamMember.sortOrder), asc(teamMember.name));
}

/** Una ficha quitada da null, como si no existiera. */
export async function getTeamMember(db: DbOrTx, storage: Pick<PhotoStorage, 'url'>, id: string): Promise<TeamMemberView | null> {
  // Un id que no es uuid haría fallar la consulta en Postgres: se trata como "no existe".
  if (!isUuid(id)) return null;
  const [row] = await db.select().from(teamMember).where(and(eq(teamMember.id, id), inTeam));
  if (!row) return null;
  return toView(row, await photoViews(db, storage, [row.photoId]));
}

export async function createTeamMember(db: Db, actor: Actor, raw: unknown) {
  assertCan(actor, 'equipo.editar');
  const input = parseInput(teamInput, raw);
  return db.transaction(async (tx) => {
    // Dos altas al mismo tiempo leerían el mismo máximo: el candado las pone en fila.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('luma:equipo.orden'))`);
    await assertPhotoExists(tx, input.photoId, 'equipo');
    const [{ last }] = await tx.select({ last: max(teamMember.sortOrder) }).from(teamMember);
    const [row] = await tx
      .insert(teamMember)
      .values({ ...input, sortOrder: (last ?? 0) + 1 })
      .returning({ id: teamMember.id });
    await logAudit(tx, { actorId: actor.id, action: 'equipo.crear', entity: 'equipo', entityId: row.id, summary: `Agregó a ${input.name} al equipo` });
    return { id: row.id };
  });
}

type TeamField = keyof typeof TEAM_FIELD_LABELS;

/** "Cambió la presentación de Gaby" o, si cambió el nombre, "Cambió el nombre de Gaby a Gabriela y también la presentación". */
function editSummary(before: string, after: string, changed: TeamField[]) {
  // "Qué es en LÜMA" cambia `kind` y `role` a la vez: se anota una sola vez.
  const others = changed.filter((k) => k !== 'name' && !(k === 'role' && changed.includes('kind'))).map((k) => TEAM_FIELD_LABELS[k]);
  if (!changed.includes('name')) return `Cambió ${joinEs(others)} de ${before}`;
  const rename = `Cambió el nombre de ${before} a ${after}`;
  return others.length ? `${rename} y también ${joinEs(others)}` : rename;
}

/** Con `audit: false` no se anota en la bitácora: lo hace quien llama (Regresar y Deshacer, con su propia entrada). */
type AuditOpt = { audit?: false };

export async function updateTeamMember(
  db: DbOrTx,
  actor: Actor,
  id: string,
  raw: unknown,
  opts: { expectedVersion: number; force?: boolean; now?: Date } & AuditOpt,
) {
  assertCan(actor, 'equipo.editar');
  const input = parseInput(teamInput, raw);
  if (!isUuid(id)) throw new UserFacingError(TEAM_NOT_FOUND);
  const now = opts.now ?? new Date();
  return db.transaction(async (tx) => {
    // Si deja de ser instructora, el candado del horario antes de la ficha, como al quitarla (caso 8 de Fable de la 2b).
    if (input.kind !== 'instructora') await tx.execute(sql`select pg_advisory_xact_lock(hashtext('luma:horario'))`);
    const [current] = await tx.select().from(teamMember).where(eq(teamMember.id, id)).for('update');
    // Una ficha quitada ya no se edita.
    if (!current || current.removedAt) throw new UserFacingError(TEAM_NOT_FOUND);

    // Si lo enviado es igual a lo guardado no hay nada que hacer, aunque la pestaña tenga una versión vieja.
    const changed = (Object.keys(TEAM_FIELD_LABELS) as TeamField[]).filter((k) => input[k] !== current[k]);
    if (changed.length === 0) return { version: current.version, value: input };
    if (!opts.force && current.version !== opts.expectedVersion) throw new ConflictError();
    if (input.photoId !== current.photoId) await assertPhotoExists(tx, input.photoId, 'equipo');
    // Dejar de ser instructora es dejar de dar clases: se revisa igual que al quitarla, con el mismo error.
    if (current.kind === 'instructora' && input.kind !== 'instructora') await revisarQueNoDeClases(tx, id, now);

    const version = current.version + 1;
    await tx.update(teamMember).set({ ...input, version, updatedAt: new Date() }).where(eq(teamMember.id, id));
    if (opts.audit !== false) await logAudit(tx, {
      actorId: actor.id,
      action: 'equipo.editar',
      entity: 'equipo',
      entityId: id,
      fields: changed.map((k) => (k === 'photoId' ? 'photo' : k)),
      summary: editSummary(current.name, input.name, changed),
    });
    // Lo guardado ya limpio (sin espacios de más, la foto en minúsculas), para que la pantalla muestre eso.
    return { version, value: input };
  });
}

/** Con `expectedVersion`, si otra persona cambió a esa persona desde que se leyó, es un choque. Ocultar o mostrar sube la versión. */
export async function setTeamMemberVisible(db: DbOrTx, actor: Actor, id: string, visible: boolean, opts: { expectedVersion?: number } & AuditOpt = {}) {
  assertCan(actor, 'equipo.editar');
  if (!isUuid(id)) throw new UserFacingError(TEAM_NOT_FOUND);
  return db.transaction(async (tx): Promise<{ version: number }> => {
    const [current] = await tx.select().from(teamMember).where(eq(teamMember.id, id)).for('update');
    if (!current || current.removedAt) throw new UserFacingError(TEAM_NOT_FOUND);
    // La versión se revisa antes: con una versión vieja es un choque aunque ya esté como se pide.
    if (opts.expectedVersion !== undefined && current.version !== opts.expectedVersion) throw new ConflictError();
    if (current.visible === visible) return { version: current.version };
    const version = current.version + 1;
    await tx.update(teamMember).set({ visible, version, updatedAt: new Date() }).where(eq(teamMember.id, id));
    if (opts.audit === false) return { version };
    await logAudit(tx, {
      actorId: actor.id,
      action: visible ? 'equipo.mostrar' : 'equipo.ocultar',
      entity: 'equipo',
      entityId: id,
      fields: ['visible'],
      summary: visible ? `Volvió a mostrar a ${current.name} en la página` : `Ocultó a ${current.name} de la página`,
    });
    return { version };
  });
}

/**
 * `orderedIds` debe traer a todo el equipo, en el orden nuevo (viene del navegador, por eso se revisa).
 * Con `expect`, el orden guardado (por lugar y luego nombre) debe ser ese; si no, la lista cambió.
 */
export async function reorderTeam(db: DbOrTx, actor: Actor, orderedIds: unknown, opts: { expect?: string[] } & AuditOpt = {}) {
  assertCan(actor, 'equipo.editar');
  if (!Array.isArray(orderedIds) || !orderedIds.every((i) => typeof i === 'string')) throw new ListChangedError(LIST_CHANGED);
  const wanted = orderedIds as string[];
  await db.transaction(async (tx) => {
    // Se bloquean en orden de id, igual que en linkTeamMember, para no interbloquearse.
    const rows = await tx.select({ id: teamMember.id, sortOrder: teamMember.sortOrder }).from(teamMember).where(inTeam).orderBy(asc(teamMember.id)).for('update');
    const ids = new Set(rows.map((r) => r.id));
    if (wanted.length !== ids.size || new Set(wanted).size !== ids.size || !wanted.every((i) => ids.has(i))) {
      throw new ListChangedError(LIST_CHANGED);
    }
    if (opts.expect) {
      // El mismo orden que listTeam, sobre las filas ya bloqueadas: nadie lo mueve entre esta revisión y la escritura.
      // Se lee con SQL para que los nombres se ordenen con la misma intercalación que listTeam.
      const now = (await tx.select({ id: teamMember.id }).from(teamMember).where(inTeam).orderBy(asc(teamMember.sortOrder), asc(teamMember.name))).map((r) => r.id);
      if (now.length !== opts.expect.length || now.some((id, i) => id !== opts.expect![i])) throw new ListChangedError(LIST_CHANGED);
    }
    const before = new Map(rows.map((r) => [r.id, r.sortOrder]));
    const moved = wanted.map((id, i) => ({ id, sortOrder: i + 1 })).filter((r) => before.get(r.id) !== r.sortOrder);
    // Mismo orden que ya estaba: no se anota nada en la bitácora.
    if (moved.length === 0) return;
    const at = new Date();
    for (const r of moved) {
      await tx.update(teamMember).set({ sortOrder: r.sortOrder, updatedAt: at }).where(eq(teamMember.id, r.id));
    }
    if (opts.audit === false) return;
    await logAudit(tx, { actorId: actor.id, action: 'equipo.ordenar', entity: 'equipo', fields: ['order'], summary: 'Cambió el orden del equipo' });
  });
}

/**
 * "Quitar del equipo": deja de verse en el panel y sale de la página cuando se publique. No se borra.
 * Cierra su solicitud abierta (con aviso a la coach) y suelta su cuenta. No se quita mientras dé un turno del horario de
 * siempre que vale hoy o más adelante, ni mientras tenga clases en pie por dar (caso 8 de Fable de la 2b): primero se
 * cambia quién las da. Esconderla de la web sí se puede.
 */
export async function removeTeamMember(
  db: DbOrTx,
  actor: Actor,
  id: string,
  opts: { expectedVersion: number; now?: Date },
): Promise<{ id: string; name: string }> {
  assertCan(actor, 'equipo.editar');
  if (!isUuid(id)) throw new UserFacingError(TEAM_NOT_FOUND);
  const now = opts.now ?? new Date();
  return db.transaction(async (tx) => {
    // El candado del horario antes que nada (como `guardarHorario` y el reloj; los de aviso van antes de las filas): nadie
    // le da un turno ni crea sus clases mientras se revisa.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('luma:horario'))`);
    // Luego la ficha y después su solicitud. Con la ficha bloqueada, quien le pasa una clase (cambiar la coach, abrir una
    // extra, volver a abrir un día) la lee `for share` y espera: después ya la ve quitada.
    const [current] = await tx.select().from(teamMember).where(eq(teamMember.id, id)).for('update');
    if (!current || current.removedAt) throw new UserFacingError(TEAM_NOT_FOUND);
    if (current.version !== opts.expectedVersion) throw new ConflictError();
    await revisarQueNoDeClases(tx, id, now);
    await withdrawOpenRequestForMember(tx, actor.id, { id, name: current.name }, 'ficha_quitada');
    const at = new Date();
    await tx.update(teamMember).set({ removedAt: at, userId: null, version: current.version + 1, updatedAt: at }).where(eq(teamMember.id, id));
    await logAudit(tx, { actorId: actor.id, action: 'equipo.quitar', entity: 'equipo', entityId: id, fields: ['visible'], summary: `Quitó a ${current.name} del equipo` });
    return { id, name: current.name };
  });
}

/**
 * Deshacer de "Quitar del equipo": la devuelve con su orden de antes, sin volver a ligar la cuenta ni abrir
 * solicitudes. Si ya estaba en el equipo, no hace nada.
 */
export async function restoreTeamMember(db: DbOrTx, actor: Actor, id: string): Promise<{ version: number }> {
  assertCan(actor, 'equipo.editar');
  if (!isUuid(id)) throw new UserFacingError(TEAM_NOT_FOUND);
  return db.transaction(async (tx) => {
    // El mismo candado que agregar: nadie mueve los lugares mientras se le hace espacio.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('luma:equipo.orden'))`);
    const [current] = await tx.select().from(teamMember).where(eq(teamMember.id, id)).for('update');
    if (!current) throw new UserFacingError(TEAM_NOT_FOUND);
    if (!current.removedAt) return { version: current.version };
    // Si mientras estaba quitada se reordenó y otra ocupa su lugar, las de ese lugar en adelante se recorren uno.
    const [taken] = await tx.select({ id: teamMember.id }).from(teamMember).where(and(inTeam, eq(teamMember.sortOrder, current.sortOrder))).limit(1);
    if (taken) {
      await tx
        .update(teamMember)
        .set({ sortOrder: sql`${teamMember.sortOrder} + 1`, updatedAt: new Date() })
        .where(and(inTeam, gte(teamMember.sortOrder, current.sortOrder)));
    }
    const version = current.version + 1;
    await tx.update(teamMember).set({ removedAt: null, version, updatedAt: new Date() }).where(eq(teamMember.id, id));
    await logAudit(tx, { actorId: actor.id, action: 'equipo.devolver', entity: 'equipo', entityId: id, fields: ['visible'], summary: `Devolvió a ${current.name} al equipo` });
    return { version };
  });
}
