import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CrumbName } from '@/components/shell/breadcrumbs';
import { NoAccess } from '@/components/shell/no-access';
import { db } from '@/db';
import { formatWhen } from '@/lib/dates';
import { getPhotoStorage } from '@/lib/photos/storage';
import { can, requireMember } from '@/lib/session';
import { getRequestForReview } from '@/lib/team/requests';
import { requestTitle } from '@/lib/text';
import { RequestReview } from './request-review';

const CLOSED: Record<string, string> = {
  aprobada: 'Esta solicitud ya se aprobó.',
  rechazada: 'Esta solicitud ya se rechazó.',
  retirada: 'La coach retiró esta solicitud.',
};

export default async function SolicitudPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const member = await requireMember(); // cada página verifica; el layout no basta
  if (!can(member, 'perfil.aprobar')) return <NoAccess />;
  const data = await getRequestForReview(db, getPhotoStorage(), member, id); // un id que no es uuid da null
  if (!data) notFound();
  const { request: r, member: m, changes } = data;
  const seen = { seenUpdatedAt: r.updatedAt.toISOString(), seenMemberVersion: m.version };

  // Por qué no se puede aprobar (sí se puede rechazar, para limpiar la solicitud).
  const cannotApprove =
    changes.length === 0
      ? 'La foto que mandó la coach ya no existe. Puedes rechazar la solicitud y pedirle que la suba de nuevo.'
      : !r.requestedBy || m.userId !== r.requestedBy
        ? 'Esta solicitud ya no corresponde a la cuenta de la coach, así que no se puede aprobar. Puedes rechazarla.'
        : null;

  // La fecha que importa según cómo está: cuándo la mandó (o corrigió), cuándo se revisó o cuándo se retiró.
  const when =
    r.status === 'en_revision'
      ? `Enviada ${formatWhen(r.updatedAt)}.`
      : r.status === 'retirada'
        ? `Retirada ${formatWhen(r.updatedAt)}.`
        : `Revisada ${formatWhen(r.reviewedAt ?? r.updatedAt)}.`;

  return (
    <div className="mx-auto max-w-4xl">
      <CrumbName name={`Solicitud de ${m.name}`} />
      <Link href="/panel/equipo" className="mb-4 inline-flex min-h-12 items-center text-primary hover:underline">
        ← Equipo
      </Link>
      <h1 className="font-heading text-4xl">{requestTitle(m.name, changes)}</h1>
      <p className="mb-8 text-muted-foreground">{when}</p>
      {r.status === 'en_revision' ? (
        <RequestReview
          // Al cargar la versión nueva (la coach la corrigió o cambió la ficha) se empieza de cero con lo nuevo.
          key={`${seen.seenUpdatedAt}-${seen.seenMemberVersion}`}
          id={r.id}
          name={m.name}
          seen={seen}
          before={{ bio: m.bio, certification: m.certification, photoUrl: m.photo?.small ?? null }}
          after={{ bio: r.bio, certification: r.certification, photoUrl: r.photo?.small ?? null }}
          isOwn={r.requestedBy === member.id}
          cannotApprove={cannotApprove}
        />
      ) : (
        <p className="rounded-2xl bg-secondary p-5">{CLOSED[r.status]}</p>
      )}
    </div>
  );
}
