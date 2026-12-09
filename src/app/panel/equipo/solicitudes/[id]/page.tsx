import { notFound } from 'next/navigation';
import { Avatar } from '@/components/kit/avatar';
import { Notice } from '@/components/kit/notice';
import { EYEBROW_CLASS } from '@/components/kit/page-head';
import { CrumbName } from '@/components/shell/breadcrumbs';
import { NoAccess } from '@/components/shell/no-access';
import { db } from '@/db';
import { formatWhen } from '@/lib/dates';
import { getPhotoStorage } from '@/lib/photos/storage';
import { can, requireMember } from '@/lib/session';
import { getRequestForReview } from '@/lib/team/requests';
import { requestTitle } from '@/lib/text';
import { cn } from '@/lib/utils';
import { Answered } from './answered';
import { REVIEW_TITLE_ID } from './answer-focus';
import { RequestReview } from './request-review';

const WITHDRAWN = 'La coach retiró esta solicitud.';
const TITLE = 'mt-2.5 text-[clamp(30px,6.4vw,38px)] outline-none lg:mt-0 lg:text-[44px]';

export default async function SolicitudPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const member = await requireMember(); // cada página verifica; el layout no basta
  if (!can(member, 'perfil.aprobar')) return <NoAccess />;
  const data = await getRequestForReview(db, getPhotoStorage(), member, id); // un id que no es uuid da null
  if (!data) notFound();
  const { request: r, member: m, changes, undoBlocker, outcome } = data;
  const canPublish = can(member, 'web.publicar');

  // Ya respondida: la pantalla de "Aprobado" o "Mensaje mandado", también al volver a abrirla.
  if (r.status === 'aprobada' || r.status === 'rechazada') {
    return (
      <div className="mx-auto flex max-w-6xl flex-col gap-6 lg:gap-8">
        <CrumbName name={`Solicitud de ${m.name}`} />
        {r.status === 'aprobada' ? (
          <Answered
            status="aprobada"
            id={r.id}
            card={{ name: m.name, role: m.role, certification: m.certification, bio: m.bio, photoUrl: m.photo?.small ?? null }}
            outcome={outcome ?? 'sin_publicar'}
            // Solo quien publica ve el botón de Publicar.
            canPublish={canPublish}
            undoBlocker={undoBlocker}
          />
        ) : (
          <Answered status="rechazada" id={r.id} name={m.name} rejectReason={r.rejectReason} />
        )}
      </div>
    );
  }
  const seen = { seenUpdatedAt: r.updatedAt.toISOString(), seenMemberVersion: m.version };

  // Por qué no se puede aprobar (sí se puede pedir un ajuste, para limpiar la solicitud).
  const cannotApprove =
    changes.length === 0
      ? 'La foto que mandó la coach ya no existe. Pídele un ajuste para que la suba de nuevo.'
      : !r.requestedBy || m.userId !== r.requestedBy
        ? 'Esta solicitud ya no corresponde a la cuenta de la coach, así que no se puede aprobar. Pídele un ajuste para cerrarla.'
        : null;

  // La fecha que importa según cómo está: cuándo la mandó (o corrigió) o cuándo se retiró.
  const when = r.status === 'en_revision' ? formatWhen(r.updatedAt) : `retirada ${formatWhen(r.updatedAt)}`;
  const n = changes.length;

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6 lg:gap-8">
      <CrumbName name={`Solicitud de ${m.name}`} />
      <header className="flex items-center gap-4">
        <Avatar name={m.name} src={m.photo?.small} className="size-16 text-2xl" />
        <div className="min-w-0">
          {/* En celular el antetítulo de las hijas es «Ajustes» (decisión 10, p3-linea.js:42); en computadora lo dicen las migas. */}
          <p className={cn("flex items-center gap-2.5 before:h-px before:w-7 before:bg-current before:opacity-60 before:content-['']", EYEBROW_CLASS, 'lg:hidden')}>Ajustes</p>
          {r.status === 'en_revision' && n > 0 ? (
            <h1 id={REVIEW_TITLE_ID} tabIndex={-1} className={TITLE}>
              {m.name} propone <em className="hl">{n === 1 ? '1 cambio' : `${n} cambios`}</em>
            </h1>
          ) : (
            <h1 id={REVIEW_TITLE_ID} tabIndex={-1} className={TITLE}>
              {requestTitle(m.name, changes)}
            </h1>
          )}
          <p className="mt-1 text-[0.875rem] leading-normal text-muted-ink">Solicitud · {when}</p>
        </div>
      </header>
      {r.status === 'en_revision' ? (
        <RequestReview
          // Al cargar la versión nueva (la coach la corrigió o cambió la ficha) se empieza de cero con lo nuevo.
          key={`${seen.seenUpdatedAt}-${seen.seenMemberVersion}`}
          id={r.id}
          name={m.name}
          role={m.role}
          seen={seen}
          before={{ bio: m.bio, certification: m.certification, photoUrl: m.photo?.small ?? null }}
          after={{ bio: r.bio, certification: r.certification, photoUrl: r.photo?.small ?? null }}
          isOwn={r.requestedBy === member.id}
          cannotApprove={cannotApprove}
        />
      ) : (
        // Sin caja de color (veto del 2026-11-26): ícono y letra.
        <Notice tone="info" className="max-w-2xl text-base">
          {WITHDRAWN}
        </Notice>
      )}
    </div>
  );
}
