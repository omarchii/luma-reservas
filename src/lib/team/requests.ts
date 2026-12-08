import { and, asc, count, desc, eq, inArray, isNotNull, isNull, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { Db, DbOrTx } from '@/db';
import { auditLog, notification, photo, profileChangeRequest, teamMember, user } from '@/db/schema';
import { personPhotoId } from '@/lib/accounts/photo';
import { logAudit, reviewerName, shownName } from '@/lib/audit';
import { sendEmail } from '@/lib/email';
import { appBaseUrl, emailAssetsBase } from '@/lib/email/assets';
import type { EmailMessage } from '@/lib/email/drivers';
import { loadEmailFooter } from '@/lib/email/footer';
import { requestEmail } from '@/lib/email/templates';
import { limitedText } from '@/lib/content/schemas';
import { ConflictError, UserFacingError, isUniqueViolation } from '@/lib/errors';
import { approverIds, closeNotifications, notifyUsers } from '@/lib/notifications/service';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { assertCan, getUserPermissions, type Actor } from '@/lib/permissions/service';
import { assertPhotoExists, photoViews, type PhotoView } from '@/lib/photos/service';
import { lastDone, running } from '@/lib/publish/service';
import type { SiteSnapshot } from '@/lib/publish/site';
import type { PhotoStorage } from '@/lib/photos/storage';
import { joinEs } from '@/lib/text';
import { isUuid, parseInput } from '@/lib/validation';
import { bioField, certificationField, photoIdField } from './schemas';
import { getTeamMember, type TeamMemberView } from './service';
import { withdrawOpenRequestForMember } from './withdraw';

export type RequestStatus = 'en_revision' | 'aprobada' | 'rechazada' | 'retirada';
export type RequestView = {
  id: string;
  status: RequestStatus;
  bio: string | null;
  certification: string | null;
  photoId: string | null;
  photo: PhotoView | null;
  rejectReason: string | null;
  requestedBy: string | null;
  reviewedBy: string | null;
  createdAt: Date;
  updatedAt: Date;
  reviewedAt: Date | null;
};
export type LastRequestView = RequestView & { reviewer: { name: string; photo: PhotoView | null } | null };

const proposalInput = z.object({ bio: bioField, certification: certificationField, photoId: photoIdField });
const adjustmentsInput = z.object({ bio: bioField.optional(), certification: certificationField.optional() });

const NOT_LINKED = 'Tu cuenta todavía no está ligada a tu ficha del equipo. Pídele a gerencia que la ligue.';
const NOT_FOUND = 'No encontramos esa solicitud.';
const reviewHref = (id: string) => `/panel/equipo/solicitudes/${id}`;
const CORRECTED = 'La coach corrigió su solicitud hace un momento. Revísala de nuevo.';
const MEMBER_CHANGED = 'El perfil de la coach cambió hace un momento. Revísalo de nuevo.';
const PHOTO_GONE = 'Esa foto ya no está. Súbela de nuevo.';
const NOT_OWNER = 'Esta solicitud ya no corresponde a la cuenta de la coach.';
const UNDO_CHANGED = 'Ya no se puede deshacer: el perfil cambió después de aprobarlo.';
const UNDO_PUBLISHED = 'Ya no se puede deshacer: el cambio ya se publicó.';
const UNDO_NEW_REQUEST = 'Ya no se puede deshacer: la coach mandó otra propuesta.';
const UNDO_NOTHING = 'Esta aprobación no cambió nada, así que no hay nada que deshacer.';
const UNDO_TOO_OLD = 'Esta aprobación es de antes de que se pudiera deshacer, así que no se puede deshacer.';
const UNDO_PHOTO_GONE = 'Ya no se puede deshacer: la foto que tenía antes ya no está.';
const UNDO_NOT_OWNER = 'Ya no se puede deshacer: la ficha ya no es de la cuenta de la coach.';
const UNDO_CANNOT_PROPOSE = 'Ya no se puede deshacer: esta persona ya no puede proponer cambios.';
const UNDONE_MESSAGE = 'Se deshizo la aprobación de tu cambio. Tu solicitud sigue por revisar.';
/** refId del aviso con la respuesta a la coach. Distinto del de las dueñas (el id de la solicitud), para que no se cierren juntos. */
const answerRef = (id: string) => `respuesta:${id}`;

/**
 * Lo que vio quien revisa, de getRequestForReview: `request.updatedAt` (ISO) y `member.version`.
 * Viene del navegador, por eso se revisa con zod; si falta o no sirve, cuenta como "alguien cambió esto".
 */
const reviewOpts = z.object({ seenUpdatedAt: z.string(), seenMemberVersion: z.number().int() });
export type ReviewOpts = z.infer<typeof reviewOpts>;

type Row = typeof profileChangeRequest.$inferSelect;

/** Frases de lo que cambia una solicitud: ["la presentación", "la foto"] (la bio se llama "Tu presentación" en Mi perfil). */
export function requestChanges(r: Pick<Row, 'bio' | 'certification' | 'photoId'>): string[] {
  return [r.bio !== null && 'la presentación', r.certification !== null && 'la certificación', r.photoId !== null && 'la foto'].filter((v): v is string => !!v);
}

function toView(r: Row, photos: Map<string, PhotoView>): RequestView {
  return {
    id: r.id,
    status: r.status as RequestStatus,
    bio: r.bio,
    certification: r.certification,
    photoId: r.photoId,
    photo: r.photoId ? (photos.get(r.photoId) ?? null) : null,
    rejectReason: r.rejectReason,
    requestedBy: r.requestedBy,
    reviewedBy: r.reviewedBy,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
    reviewedAt: r.reviewedAt,
  };
}

/** Ficha de la cuenta. Con `lock`, la bloquea (FOR UPDATE) hasta que termine la transacción. */
async function linkedMember(db: DbOrTx, actor: Actor, lock = false) {
  const q = db.select().from(teamMember).where(eq(teamMember.userId, actor.id));
  const [m] = lock ? await q.for('update') : await q;
  return m ?? null;
}

/** ¿La ficha tiene una solicitud en revisión? Para avisar antes de cambiar la ficha de una cuenta. */
export async function hasOpenRequest(db: DbOrTx, teamMemberId: string): Promise<boolean> {
  const [r] = await db
    .select({ id: profileChangeRequest.id })
    .from(profileChangeRequest)
    .where(and(eq(profileChangeRequest.teamMemberId, teamMemberId), eq(profileChangeRequest.status, 'en_revision')))
    .limit(1);
  return !!r;
}

/**
 * Lo que ve la coach en "Mi perfil": su ficha, la solicitud abierta y la última respuesta (aprobada o rechazada),
 * si no retiró otra solicitud después. null = su cuenta no está ligada a ninguna ficha.
 */
export async function getMyProfile(db: DbOrTx, storage: Pick<PhotoStorage, 'url'>, actor: Actor): Promise<{ member: TeamMemberView; open: RequestView | null; last: LastRequestView | null } | null> {
  assertCan(actor, 'perfil.proponer');
  const m = await linkedMember(db, actor);
  if (!m) return null;
  const member = (await getTeamMember(db, storage, m.id))!;
  // Solo las suyas: si la ficha se ligó antes a otra cuenta, lo que pidió esa persona no se le muestra.
  const rows = await db
    .select()
    .from(profileChangeRequest)
    .where(and(eq(profileChangeRequest.teamMemberId, m.id), eq(profileChangeRequest.requestedBy, actor.id)))
    .orderBy(desc(profileChangeRequest.updatedAt))
    .limit(5);
  const photos = await photoViews(db, storage, rows.map((r) => r.photoId));
  const open = rows.find((r) => r.status === 'en_revision');
  // La última respuesta solo cuenta si no hubo otra solicitud cerrada después (por ejemplo, una que retiró).
  const closed = rows.find((r) => r.status !== 'en_revision');
  const last = closed && (closed.status === 'aprobada' || closed.status === 'rechazada') ? closed : undefined;
  let reviewer: LastRequestView['reviewer'] = null;
  if (last?.reviewedBy) {
    // Si respondió Soporte, no sale su nombre ni su foto: el aviso dice lo de siempre, sin persona.
    const [u] = await db.select({ name: shownName }).from(user).where(eq(user.id, last.reviewedBy));
    if (u?.name) {
      // La foto que se ve de esa persona: la de su cuenta o, si no, la de su ficha del equipo.
      const [f] = await db.select({ photoId: personPhotoId(last.reviewedBy) }).from(user).where(eq(user.id, last.reviewedBy));
      const rp = await photoViews(db, storage, [f?.photoId ?? null]);
      reviewer = { name: u.name, photo: f?.photoId ? (rp.get(f.photoId) ?? null) : null };
    }
  }
  return { member, open: open ? toView(open, photos) : null, last: last ? { ...toView(last, photos), reviewer } : null };
}

/** La coach solo puede proponer una foto que ella misma subió. */
async function assertOwnPhoto(tx: DbOrTx, actor: Actor, id: string | null) {
  if (!id) return;
  const [row] = await tx.select({ createdBy: photo.createdBy }).from(photo).where(eq(photo.id, id));
  if (!row || row.createdBy !== actor.id) throw new UserFacingError(PHOTO_GONE, 'photoId');
  await assertPhotoExists(tx, id, 'equipo');
}

/**
 * Cómo sale el correo a quienes revisan. `defer` recibe los envíos para que sigan después de responder: la acción
 * pasa `after()` de next/server, que hace que el proceso los espere antes de apagarse en un deploy; las pruebas
 * pasan uno que los junta para esperarlos. Sin `defer`, los envíos corren sueltos.
 */
export type RequestEmailDeps = { send: (msg: EmailMessage) => Promise<void>; defer?: (p: Promise<unknown>) => void };
const defaultEmailDeps: RequestEmailDeps = { send: sendEmail };

type Recipient = { id: string; name: string; email: string };

/** Un correo por persona. Si uno no sale, se anota en el registro del servidor y los demás siguen. */
async function emailApprovers(db: Db, deps: RequestEmailDeps, recipients: Recipient[], req: { id: string; coach: string; changes: string[] }) {
  if (recipients.length === 0) return;
  const footer = await loadEmailFooter(db);
  const assetsBase = emailAssetsBase();
  const url = `${appBaseUrl()}${reviewHref(req.id)}`;
  await Promise.allSettled(
    recipients.map(async (r) => {
      try {
        await deps.send({ to: r.email, ...requestEmail({ name: r.name, coach: req.coach, changes: req.changes, url, footer, assetsBase }) });
      } catch (err) {
        console.error(`[correo] no salió el aviso de solicitud ${req.id} a ${r.id}`, err);
      }
    }),
  );
}

export async function submitProfileChange(db: Db, actor: Actor, raw: unknown, deps: RequestEmailDeps = defaultEmailDeps) {
  assertCan(actor, 'perfil.proponer');
  const input = parseInput(proposalInput, raw);

  const result = await db
    .transaction(async (tx) => {
      // Orden de bloqueo: ficha y después solicitud. Así no choca con quien liga la ficha a otra cuenta.
      const m = await linkedMember(tx, actor, true);
      if (!m) throw new UserFacingError(NOT_LINKED);
      // null = no lo cambia. La foto en null significa "dejo la que tengo".
      const proposal = {
        bio: input.bio !== m.bio ? input.bio : null,
        certification: input.certification !== m.certification ? input.certification : null,
        photoId: input.photoId && input.photoId !== m.photoId ? input.photoId : null,
      };
      const changes = requestChanges(proposal);
      if (changes.length === 0) throw new UserFacingError('No cambiaste nada todavía. Cambia tu bio, tu certificación o tu foto.');
      await assertOwnPhoto(tx, actor, proposal.photoId);
      const approvers = await approverIds(tx, actor.id);

      const [open] = await tx
        .select()
        .from(profileChangeRequest)
        .where(and(eq(profileChangeRequest.teamMemberId, m.id), eq(profileChangeRequest.status, 'en_revision')))
        .for('update');
      if (open) {
        // La misma propuesta otra vez (doble clic, o mandó sin cambiar nada): no se toca ni se vuelve a avisar.
        if (open.bio === proposal.bio && open.certification === proposal.certification && open.photoId === proposal.photoId) {
          return { id: open.id, replaced: true, email: null };
        }
        await tx.update(profileChangeRequest).set({ ...proposal, updatedAt: new Date() }).where(eq(profileChangeRequest.id, open.id));
        await closeNotifications(tx, open.id);
        await notifyUsers(tx, approvers, { message: `${m.name} corrigió su solicitud: ahora pide cambiar ${joinEs(changes)}`, href: reviewHref(open.id), refId: open.id, actorId: actor.id });
        await logAudit(tx, { actorId: actor.id, action: 'perfil.corregir', entity: 'solicitud', entityId: open.id, summary: `${m.name} corrigió su solicitud de cambio` });
        // Corregir no manda correo: el aviso del panel basta.
        return { id: open.id, replaced: true, email: null };
      }
      const [row] = await tx
        .insert(profileChangeRequest)
        .values({ teamMemberId: m.id, requestedBy: actor.id, status: 'en_revision', ...proposal })
        .returning({ id: profileChangeRequest.id });
      await notifyUsers(tx, approvers, { message: `${m.name} pidió cambiar ${joinEs(changes)}`, href: reviewHref(row.id), refId: row.id, actorId: actor.id });
      await logAudit(tx, { actorId: actor.id, action: 'perfil.solicitar', entity: 'solicitud', entityId: row.id, summary: `${m.name} pidió cambiar ${joinEs(changes)}` });
      // Solo en una propuesta nueva: quienes revisan (ya sin la autora y solo activas) con el correo encendido.
      // Quien aún no acepta su invitación (correo sin verificar) no recibe correos: todavía no entra al panel.
      const recipients = approvers.length
        ? await tx
            .select({ id: user.id, name: user.name, email: user.email })
            .from(user)
            .where(and(inArray(user.id, approvers), eq(user.emailOnRequests, true), eq(user.emailVerified, true)))
        : [];
      return { id: row.id, replaced: false, email: { recipients, coach: m.name, changes } };
    })
    .catch((err) => {
      // Dos envíos al mismo tiempo chocan con el índice de "una abierta por ficha".
      if (isUniqueViolation(err)) throw new UserFacingError('Ya estábamos guardando tu solicitud. Recarga la página para verla.');
      throw err;
    });

  // Ya guardada: los correos salen sin hacer esperar a la coach, y un fallo no tumba la propuesta.
  if (result.email) {
    const sending = emailApprovers(db, deps, result.email.recipients, { id: result.id, ...result.email }).catch((err: unknown) =>
      console.error(`[correo] no salió el aviso de solicitud ${result.id}`, err),
    );
    deps.defer?.(sending);
  }
  return { id: result.id, replaced: result.replaced };
}

export async function withdrawProfileChange(db: Db, actor: Actor) {
  assertCan(actor, 'perfil.proponer');
  await db.transaction(async (tx) => {
    const m = await linkedMember(tx, actor, true);
    if (!m) throw new UserFacingError(NOT_LINKED);
    await withdrawOpenRequestForMember(tx, actor.id, m, 'coach');
  });
}

/** `createdAt`: cuándo se pidió (el orden de «Te esperan» en el Inicio); `updatedAt`, la última edición. */
export type PendingRequest = { id: string; teamMemberId: string; name: string; changes: string[]; createdAt: Date; updatedAt: Date };

export async function listPendingRequests(db: DbOrTx, actor: Actor): Promise<PendingRequest[]> {
  assertCan(actor, 'perfil.aprobar');
  const rows = await db
    .select({ r: profileChangeRequest, name: teamMember.name })
    .from(profileChangeRequest)
    .innerJoin(teamMember, eq(teamMember.id, profileChangeRequest.teamMemberId))
    .where(eq(profileChangeRequest.status, 'en_revision'))
    .orderBy(asc(profileChangeRequest.createdAt));
  return rows.map(({ r, name }) => ({ id: r.id, teamMemberId: r.teamMemberId, name, changes: requestChanges(r), createdAt: r.createdAt, updatedAt: r.updatedAt }));
}

export async function countPendingRequests(db: DbOrTx, actor: Actor): Promise<number> {
  assertCan(actor, 'perfil.aprobar');
  const [row] = await db.select({ n: count() }).from(profileChangeRequest).where(eq(profileChangeRequest.status, 'en_revision'));
  return row?.n ?? 0;
}

/** Solicitud + ficha actual ("antes"). La pantalla manda de vuelta `request.updatedAt` y `member.version` al resolverla. */
export async function getRequestForReview(db: DbOrTx, storage: Pick<PhotoStorage, 'url'>, actor: Actor, id: string) {
  assertCan(actor, 'perfil.aprobar');
  // Un id que no es uuid haría fallar la consulta en Postgres: se trata como "no existe".
  if (!isUuid(id)) return null;
  const [r] = await db.select().from(profileChangeRequest).where(eq(profileChangeRequest.id, id));
  if (!r) return null;
  const member = await getTeamMember(db, storage, r.teamMemberId);
  if (!member) return null;
  const approved = r.status === 'aprobada';
  const undoBlocker = approved ? await approvalUndoBlocker(db, r, member) : null;
  // Qué pasó con lo aprobado, para que "Aprobado" diga algo cierto: nada que cambiar, ya publicado o por publicar.
  const outcome: ApprovalOutcome | null = !approved
    ? null
    : !r.before
      ? await outcomeWithoutBefore(db, r, member)
      : (await approvalPublished(db, member, r.before))
        ? 'publicado'
        : 'sin_publicar';
  return { request: toView(r, await photoViews(db, storage, [r.photoId])), member, changes: requestChanges(r), undoBlocker, outcome };
}

/** `desconocido`: una aprobación de antes de 0010 (sin `before`) de la que el registro no dice si cambió algo. */
export type ApprovalOutcome = 'sin_cambios' | 'publicado' | 'sin_publicar' | 'desconocido';

type UndoMember = { id: string; version: number; bio: string; certification: string; photoId: string | null; userId: string | null };
type Profile = { bio: string; certification: string; photoId: string | null };
const sameProfile = (a: Profile, b: Profile) => a.bio === b.bio && a.certification === b.certification && a.photoId === b.photoId;

/**
 * ¿La copia publicada (la última lista o la que se está publicando) ya trae la ficha como está hoy, y no como
 * estaba antes de aprobar? Se comparan contenidos, no horas: así no importa qué reloj marcó cada cosa.
 */
async function approvalPublished(db: DbOrTx, m: UndoMember, before: Profile): Promise<boolean> {
  for (const pub of [await lastDone(db), await running(db)]) {
    const s = pub?.snapshot as Partial<SiteSnapshot> | undefined;
    const p = Array.isArray(s?.equipo) ? s.equipo.find((x) => x?.id === m.id) : undefined;
    if (!p) continue;
    const shown = { bio: p.bio, certification: p.certification, photoId: p.photo?.id ?? null };
    if (sameProfile(shown, m) && !sameProfile(shown, before)) return true;
  }
  return false;
}

/** Margen entre la hora de la aprobación y la de su entrada en el registro (antes de 0010 venían de relojes distintos). */
const AUDIT_MATCH_MS = 2 * 60_000;

/**
 * Una aprobación sin `before`: o no cambió nada, o es de antes de 0010 (cuando `before` no existía). Lo dice el
 * registro: "sin cambios" se anota con la solicitud; un cambio, con la ficha, por quien aprobó y a la misma hora.
 */
async function approvalWithoutBefore(db: DbOrTx, r: Row): Promise<'sin_cambios' | 'cambio' | 'desconocido'> {
  const rows = await db
    .select({ entity: auditLog.entity, actorId: auditLog.actorId, createdAt: auditLog.createdAt })
    .from(auditLog)
    .where(
      and(
        eq(auditLog.action, 'perfil.aprobar'),
        or(and(eq(auditLog.entity, 'solicitud'), eq(auditLog.entityId, r.id)), and(eq(auditLog.entity, 'equipo'), eq(auditLog.entityId, r.teamMemberId))),
      ),
    );
  if (rows.some((a) => a.entity === 'solicitud')) return 'sin_cambios';
  const at = r.reviewedAt?.getTime();
  const changed = at !== undefined && rows.some((a) => a.entity === 'equipo' && a.actorId === r.reviewedBy && Math.abs(a.createdAt.getTime() - at) <= AUDIT_MATCH_MS);
  return changed ? 'cambio' : 'desconocido';
}

/** El resultado de una aprobación sin `before`. Si cambió, no se sabe cómo estaba: se mira si la página ya la trae como hoy. */
async function outcomeWithoutBefore(db: DbOrTx, r: Row, m: UndoMember): Promise<ApprovalOutcome> {
  const kind = await approvalWithoutBefore(db, r);
  if (kind !== 'cambio') return kind;
  return (await publishedAsToday(db, m)) ? 'publicado' : 'sin_publicar';
}

async function publishedAsToday(db: DbOrTx, m: UndoMember): Promise<boolean> {
  const p = (await lastDone(db))?.snapshot as Partial<SiteSnapshot> | undefined;
  const shown = Array.isArray(p?.equipo) ? p.equipo.find((x) => x?.id === m.id) : undefined;
  return !!shown && sameProfile({ bio: shown.bio, certification: shown.certification, photoId: shown.photo?.id ?? null }, m);
}

/**
 * Por qué ya no se puede deshacer una aprobación; null si sí se puede. Solo se deshace si la aprobación cambió
 * la ficha, nadie la tocó después (misma versión), la ficha sigue siendo de la coach, la foto de antes existe,
 * el cambio no se publicó y la coach no mandó otra propuesta.
 */
export async function approvalUndoBlocker(db: DbOrTx, r: Row, m: UndoMember): Promise<string | null> {
  if (r.status !== 'aprobada') return UNDO_NOTHING;
  if (!r.before) return (await approvalWithoutBefore(db, r)) === 'sin_cambios' ? UNDO_NOTHING : UNDO_TOO_OLD;
  const b = r.before;
  if (m.version !== b.version) return UNDO_CHANGED;
  if (!r.requestedBy || m.userId !== r.requestedBy) return UNDO_NOT_OWNER;
  const [coach] = await db.select({ active: user.active }).from(user).where(eq(user.id, r.requestedBy));
  if (!coach?.active || !(await getUserPermissions(db, r.requestedBy)).has('perfil.proponer')) return UNDO_CANNOT_PROPOSE;
  // La foto de antes pudo borrarse: sin ella no se puede devolver la ficha.
  if (b.photoId && (await db.select({ id: photo.id }).from(photo).where(eq(photo.id, b.photoId))).length === 0) return UNDO_PHOTO_GONE;
  if (await approvalPublished(db, m, b)) return UNDO_PUBLISHED;
  if (await hasOpenRequest(db, r.teamMemberId)) return UNDO_NEW_REQUEST;
  return null;
}

/**
 * Bloquea la ficha y la solicitud hasta que termine la transacción: así una solicitud no se aprueba y se
 * rechaza a la vez, y una aprobación no pisa (ni cuenta mal la versión de) lo que guarda al mismo tiempo
 * quien edita la ficha en Equipo.
 *
 * Orden de bloqueo en todo el código: primero la ficha (team_member) y después la solicitud
 * (profile_change_request). Cualquier función nueva que bloquee las dos debe seguirlo para no interbloquearse.
 */
async function openForReview(tx: DbOrTx, actor: Actor, id: string, rawOpts: unknown, mode: 'aprobar' | 'rechazar') {
  // La ficha de una solicitud no cambia, así que se puede leer sin bloquear para saber cuál bloquear primero.
  const [peek] = await tx.select({ teamMemberId: profileChangeRequest.teamMemberId }).from(profileChangeRequest).where(eq(profileChangeRequest.id, id));
  if (!peek) throw new UserFacingError(NOT_FOUND);
  const [m] = await tx.select().from(teamMember).where(eq(teamMember.id, peek.teamMemberId)).for('update');
  if (!m) throw new UserFacingError(NOT_FOUND);
  const [r] = await tx.select().from(profileChangeRequest).where(eq(profileChangeRequest.id, id)).for('update');
  if (!r || r.teamMemberId !== m.id) throw new UserFacingError(NOT_FOUND);
  // Como conflicto: la pantalla ofrece "Ver la versión nueva", que muestra cómo quedó.
  if (r.status !== 'en_revision') throw new ConflictError('Esta solicitud ya se revisó o la coach la retiró.');
  if (r.requestedBy === actor.id) throw new UserFacingError('No puedes aprobar tu propia solicitud. Pídeselo a otra persona de gerencia.');
  // La ficha se ligó a otra cuenta (o a ninguna) después de que la coach la pidió: no se aprueba,
  // pero sí se puede rechazar, para que una dueña limpie una solicitud que se quedó atorada.
  // También como conflicto: al recargar, la pantalla ya no ofrece Aprobar.
  if (mode === 'aprobar' && (!r.requestedBy || m.userId !== r.requestedBy)) throw new ConflictError(NOT_OWNER);
  const opts = reviewOpts.safeParse(rawOpts);
  if (!opts.success) throw new ConflictError();
  // La coach la corrigió después de que quien revisa la abrió: no se resuelve algo que no se vio.
  const seen = new Date(opts.data.seenUpdatedAt);
  if (Number.isNaN(seen.getTime()) || seen.getTime() !== r.updatedAt.getTime()) throw new ConflictError(CORRECTED);
  // Alguien editó la ficha en Equipo después de que se abrió la solicitud: el "antes" que se vio ya no es el de ahora.
  if (m.version !== opts.data.seenMemberVersion) throw new ConflictError(MEMBER_CHANGED);
  return { r, m };
}

/** Cierra los avisos de las dueñas y le avisa a la coach la respuesta. */
async function answerCoach(tx: DbOrTx, r: Row, message: string, actorId: string) {
  await closeNotifications(tx, r.id);
  // Con su propio refId: así se puede borrar si se deshace la aprobación, sin cerrarse con los de las dueñas.
  if (r.requestedBy) await notifyUsers(tx, [r.requestedBy], { message, href: '/panel/mi-perfil', refId: answerRef(r.id), actorId });
}

export async function approveProfileChange(db: Db, actor: Actor, id: string, rawAdjustments: unknown, opts: ReviewOpts) {
  assertCan(actor, 'perfil.aprobar');
  const adj = parseInput(adjustmentsInput, rawAdjustments ?? {});
  if (!isUuid(id)) throw new UserFacingError(NOT_FOUND);
  await db.transaction(async (tx) => {
    const { r, m } = await openForReview(tx, actor, id, opts, 'aprobar');
    const coachPerms = r.requestedBy ? await getUserPermissions(tx, r.requestedBy) : new Set<PermissionKey>();
    if (!coachPerms.has('perfil.proponer')) throw new UserFacingError('Esta persona ya no puede proponer cambios. Pídele un ajuste para cerrar la solicitud.');
    // Si se borró la foto (y era lo único que pedía), la solicitud se quedó sin cambios.
    if (requestChanges(r).length === 0) throw new UserFacingError('La foto que mandó la coach ya no existe. Pídele que la suba de nuevo.');
    // Solo se ajustan los campos que la coach pidió cambiar.
    const bio = r.bio !== null ? (adj.bio ?? r.bio) : null;
    const certification = r.certification !== null ? (adj.certification ?? r.certification) : null;
    if (r.photoId) await assertPhotoExists(tx, r.photoId, 'equipo');

    // Solo se escribe en la ficha lo que de verdad cambia; si nada cambia, la versión no sube.
    const changed = {
      ...(bio !== null && bio !== m.bio && { bio }),
      ...(certification !== null && certification !== m.certification && { certification }),
      ...(r.photoId !== null && r.photoId !== m.photoId && { photoId: r.photoId }),
    };
    const anyChange = Object.keys(changed).length > 0;
    if (anyChange) {
      await tx
        .update(teamMember)
        .set({ ...changed, version: m.version + 1, updatedAt: new Date() })
        .where(eq(teamMember.id, m.id));
    }
    await tx
      .update(profileChangeRequest)
      .set({
        status: 'aprobada',
        bio,
        certification,
        reviewedBy: actor.id,
        // El reloj de la base, como las demás marcas (src/lib/db-time.ts).
        reviewedAt: sql`now()`,
        updatedAt: new Date(),
        // Cómo estaba la ficha y la versión que quedó: para poder deshacer la aprobación.
        before: anyChange
          ? { bio: m.bio, certification: m.certification, photoId: m.photoId, version: m.version + 1, proposal: { bio: r.bio, certification: r.certification } }
          : null,
      })
      .where(eq(profileChangeRequest.id, r.id));
    const what = joinEs(requestChanges(r));
    await answerCoach(
      tx,
      r,
      anyChange ? `Aprobaron tu cambio de ${what}. Se verá en la página cuando se publique.` : 'Revisaron tu propuesta; tu perfil ya estaba así.',
      actor.id,
    );
    if (anyChange) {
      // Entidad "equipo": cuenta como un cambio de la página sin publicar (1C).
      const done = joinEs(requestChanges({ bio: changed.bio ?? null, certification: changed.certification ?? null, photoId: changed.photoId ?? null }));
      await logAudit(tx, {
        actorId: actor.id,
        action: 'perfil.aprobar',
        entity: 'equipo',
        entityId: m.id,
        fields: Object.keys(changed).map((k) => (k === 'photoId' ? 'photo' : k)),
        summary: `Aprobó el cambio de ${done} de ${m.name}`,
      });
    } else {
      // Entidad "solicitud": no hay nada nuevo que publicar.
      await logAudit(tx, {
        actorId: actor.id,
        action: 'perfil.aprobar',
        entity: 'solicitud',
        entityId: r.id,
        summary: `Aprobó la solicitud de ${m.name}, pero su perfil ya decía eso: no cambió nada`,
      });
    }
  });
}

/** Devuelve la ficha a como estaba antes de aprobar y la solicitud a "por revisar". */
export async function undoApproval(db: Db, actor: Actor, id: string) {
  assertCan(actor, 'perfil.aprobar');
  if (!isUuid(id)) throw new UserFacingError(NOT_FOUND);
  await db.transaction(async (tx) => {
    const [peek] = await tx.select({ teamMemberId: profileChangeRequest.teamMemberId }).from(profileChangeRequest).where(eq(profileChangeRequest.id, id));
    if (!peek) throw new UserFacingError(NOT_FOUND);
    // Orden de bloqueo: ficha y después solicitud.
    const [m] = await tx.select().from(teamMember).where(eq(teamMember.id, peek.teamMemberId)).for('update');
    const [r] = await tx.select().from(profileChangeRequest).where(eq(profileChangeRequest.id, id)).for('update');
    if (!m || !r || r.teamMemberId !== m.id) throw new UserFacingError(NOT_FOUND);
    // Si alguien publica justo mientras se deshace, la página puede llevarse el cambio aprobado (la copia se arma
    // fuera de este bloqueo). No se rompe nada: la ficha queda como antes y la siguiente publicación lo corrige.
    const blocker = await approvalUndoBlocker(tx, r, m);
    if (blocker) throw new UserFacingError(blocker);
    const b = r.before!;
    // Para el registro, solo lo que de verdad regresa.
    const fields = [b.bio !== m.bio && 'bio', b.certification !== m.certification && 'certification', b.photoId !== m.photoId && 'photo'].filter(
      (f): f is string => !!f,
    );
    await tx
      .update(teamMember)
      .set({ bio: b.bio, certification: b.certification, photoId: b.photoId, version: m.version + 1, updatedAt: new Date() })
      .where(eq(teamMember.id, m.id));
    await tx
      .update(profileChangeRequest)
      // La solicitud vuelve con lo que mandó la coach, no con los ajustes de la dueña.
      .set({ status: 'en_revision', bio: b.proposal.bio, certification: b.proposal.certification, reviewedBy: null, reviewedAt: null, before: null, updatedAt: new Date() })
      .where(eq(profileChangeRequest.id, r.id));
    // El aviso de "aprobaron tu cambio": si la coach no lo leyó, se borra; si ya lo leyó, dice que se deshizo.
    await tx.delete(notification).where(and(eq(notification.refId, answerRef(r.id)), isNull(notification.readAt)));
    await tx.update(notification).set({ message: UNDONE_MESSAGE }).where(and(eq(notification.refId, answerRef(r.id)), isNotNull(notification.readAt)));
    // A quienes aprueban se les vuelve a avisar, menos a quien deshizo.
    const approvers = (await approverIds(tx, r.requestedBy ?? undefined)).filter((u) => u !== actor.id);
    await notifyUsers(tx, approvers, { message: `${m.name} pidió cambiar ${joinEs(requestChanges(r))}`, href: reviewHref(r.id), refId: r.id, actorId: r.requestedBy });
    // Entidad "equipo": la ficha cambia, así que cuenta para lo que hay por publicar.
    await logAudit(tx, {
      actorId: actor.id,
      action: 'perfil.deshacer_aprobacion',
      entity: 'equipo',
      entityId: m.id,
      fields,
      summary: `Deshizo la aprobación del cambio de ${m.name}`,
    });
  });
}

export async function rejectProfileChange(db: Db, actor: Actor, id: string, rawReason: unknown, opts: ReviewOpts) {
  assertCan(actor, 'perfil.aprobar');
  const { rejectReason: reason } = parseInput(z.object({ rejectReason: limitedText('rejectReason', { label: 'El mensaje' }) }), { rejectReason: rawReason ?? '' });
  if (!reason) throw new UserFacingError('Escríbele qué ajustar.', 'rejectReason');
  if (!isUuid(id)) throw new UserFacingError(NOT_FOUND);
  await db.transaction(async (tx) => {
    const { r, m } = await openForReview(tx, actor, id, opts, 'rechazar');
    await tx
      .update(profileChangeRequest)
      .set({ status: 'rechazada', rejectReason: reason, reviewedBy: actor.id, reviewedAt: sql`now()`, updatedAt: new Date() })
      .where(eq(profileChangeRequest.id, r.id));
    const changes = requestChanges(r);
    const what = changes.length ? `tu cambio de ${joinEs(changes)}` : 'tu cambio';
    await answerCoach(tx, r, `${await reviewerName(tx, actor)} te pidió un ajuste a ${what}. Entra para leerlo.`, actor.id);
    await logAudit(tx, { actorId: actor.id, action: 'perfil.rechazar', entity: 'solicitud', entityId: r.id, summary: `Le pidió un ajuste a ${m.name}` });
  });
}
