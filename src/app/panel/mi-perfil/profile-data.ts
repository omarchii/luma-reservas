import type { DbOrTx } from '@/db';
import { formatWhen } from '@/lib/dates';
import type { Actor } from '@/lib/permissions/service';
import { getPhotoStorage } from '@/lib/photos/storage';
import { lastDone } from '@/lib/publish/service';
import type { SiteSnapshot } from '@/lib/publish/site';
import { getMyProfile, requestChanges, type RequestView } from '@/lib/team/requests';
import { joinEs } from '@/lib/text';

export type Proposal = { bio: string | null; certification: string | null; photoId: string | null; photoUrl: string | null; changes: string; when: string };
export type ProfileData = {
  member: { visible: boolean; name: string; role: string; bio: string; certification: string; photoUrl: string | null };
  open: Proposal | null;
  last: (Proposal & { status: 'aprobada' | 'rechazada'; reason: string | null }) | null;
  /** Lo que hoy sale en la página para su ficha (de la última publicación buena). null = no sale. */
  publishedCard: { name: string; role: string; bio: string; certification: string; photoUrl: string | null } | null;
  /** Título de la tarjeta guardada cuando no hay nada publicado y la ficha ya es visible. */
  pendingTitle: string;
  /** La última solicitud aprobada llegó después de la última publicación (todavía no sale en la página). */
  approvedUnpublished: boolean;
};

function proposal(r: RequestView, when: Date): Proposal {
  return {
    bio: r.bio,
    certification: r.certification,
    // Si la foto que propuso ya no existe, se trata como "sin foto nueva".
    photoId: r.photo ? r.photoId : null,
    photoUrl: r.photo?.small ?? null,
    changes: joinEs(requestChanges(r)),
    when: formatWhen(when),
  };
}

/** Lo que necesita la pantalla de Mi perfil, ya listo para mandarlo al navegador. null = cuenta sin ficha. */
export async function loadProfileData(db: DbOrTx, actor: Actor): Promise<ProfileData | null> {
  const data = await getMyProfile(db, getPhotoStorage(), actor);
  if (!data) return null;
  const { member, open, last } = data;
  const done = await lastDone(db);
  const storage = getPhotoStorage();
  // Lo que hoy sale en la página para su ficha (de la última publicación buena), para mostrarlo aparte.
  const snap = done?.snapshot as SiteSnapshot | undefined;
  const pub = snap?.equipo.find((m) => m.id === member.id);
  return {
    member: { visible: member.visible, name: member.name, role: member.role, bio: member.bio, certification: member.certification, photoUrl: member.photo?.small ?? null },
    open: open && proposal(open, open.updatedAt),
    publishedCard: pub ? { name: pub.name, role: pub.role, bio: pub.bio, certification: pub.certification, photoUrl: pub.photo ? storage.url(pub.photo.smallKey) : null } : null,
    pendingTitle: !pub && member.visible ? 'Al publicarse saldrás así' : 'Al publicarse',
    approvedUnpublished: !!last && last.status === 'aprobada' && !!done && (last.reviewedAt ?? last.updatedAt) > done.startedAt,
    last: last && { ...proposal(last, last.reviewedAt ?? last.updatedAt), status: last.status as 'aprobada' | 'rechazada', reason: last.rejectReason },
  };
}
