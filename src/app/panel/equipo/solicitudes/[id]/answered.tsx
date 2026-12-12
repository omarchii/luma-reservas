'use client';

import { ArrowRight, Check, Send, Undo2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useTransition } from 'react';
import { toast } from 'sonner';
import { FormError } from '@/components/form-error';
import { TITULO_PAGINA } from '@/components/kit/page-head';
import { Seal } from '@/components/kit/seal';
import { usePublish } from '@/components/publish/publish-provider';
import { Button, buttonVariants } from '@/components/ui/button';
import { WebTeamCard } from '@/components/web-preview/team-card';
import { NETWORK_ERROR } from '@/lib/messages';
import type { ApprovalOutcome } from '@/lib/team/requests';
import { cn } from '@/lib/utils';
import { undoApprovalAction } from '../../actions';
import { focusNext, takeFocus } from './answer-focus';
import { EYEBROW } from './review-parts';
import { siRedirige } from '@/lib/panel/sin-sesion';

type Card = { name: string; role: string; certification: string; bio: string; photoUrl: string | null };

type Props =
  // canPublish: quien ve puede publicar (ve el botón de Publicar).
  | { status: 'aprobada'; id: string; card: Card; outcome: ApprovalOutcome; canPublish: boolean; undoBlocker: string | null }
  | { status: 'rechazada'; id: string; name: string; rejectReason: string | null };

const TITLE = `${TITULO_PAGINA} outline-none`;
const LEAD = 'mx-auto max-w-[56ch] text-base leading-[1.45] text-muted-ink';

/** Cómo se ve una solicitud ya respondida: "Aprobado" (con Deshacer) o "Mensaje mandado". También al volver a abrirla. */
export function Answered(props: Props) {
  const router = useRouter();
  const { view, openReview } = usePublish();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [, startRefresh] = useTransition();
  const answerId = props.id;

  // Recién respondida, la pantalla cambia sola: el foco va al título para que se lea lo que pasó.
  // Al abrirla desde la lista o al recargar, no.
  useEffect(() => {
    if (takeFocus('respuesta', answerId)) titleRef.current?.focus({ preventScroll: true });
  }, [answerId]);

  async function undo(id: string) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const r = await undoApprovalAction(id);
      if (r.ok) {
        toast('Deshiciste la aprobación. La solicitud sigue por revisar.');
        // La página vuelve a la revisión, con el foco en su título; el botón se queda ocupado hasta entonces.
        focusNext({ target: 'revision', id });
        startRefresh(() => router.refresh());
        return;
      }
      setError(r.message);
      // Algo cambió mientras tanto: al recargar, en lugar del botón sale por qué ya no se puede.
      startRefresh(() => router.refresh());
    } catch (e) {
      await siRedirige(e);
      setError(NETWORK_ERROR);
    }
    setBusy(false);
  }

  const back = (
    <Link href="/panel/equipo" className={buttonVariants({ variant: props.status === 'aprobada' ? 'outline' : 'default', size: 'lg' })}>
      Volver al equipo
    </Link>
  );

  if (props.status === 'rechazada') {
    return (
      <section className="mx-auto flex w-full max-w-[640px] flex-col items-center gap-4 py-6 text-center lg:py-10">
        <Seal tone="accent">
          <Send />
        </Seal>
        <h1 ref={titleRef} tabIndex={-1} className={TITLE}>
          Mensaje <em className="hl">mandado.</em>
        </h1>
        <p className={LEAD}>{props.name} recibió tu mensaje y puede ajustar su propuesta. Su perfil en tu página se queda como estaba.</p>
        {props.rejectReason && (
          <figure className="w-full max-w-[520px] rounded-card bg-surface p-5 text-left shadow-card lg:p-6">
            <figcaption className={`${EYEBROW} mb-1.5`}>Le escribiste</figcaption>
            <blockquote className="whitespace-pre-line">{props.rejectReason}</blockquote>
          </figure>
        )}
        <div className="flex w-full max-w-[420px] flex-col gap-2.5 lg:max-w-none lg:flex-row lg:justify-center">{back}</div>
      </section>
    );
  }

  const { id, card, outcome, canPublish, undoBlocker } = props;
  // El mismo número que la pastilla y el panel: sin lo que hizo Soporte (eso no se revisa).
  const pending = canPublish ? view.count : null;
  const lead = {
    sin_publicar: `El perfil nuevo de ${card.name} se sumó a tus cambios sin publicar. Ella ya recibió el aviso.`,
    publicado: `El perfil nuevo de ${card.name} ya está en tu página. Ella ya recibió el aviso.`,
    sin_cambios: `El perfil de ${card.name} ya decía eso, así que no cambió nada. Ella ya recibió el aviso.`,
    desconocido: 'Ella ya recibió el aviso.',
  }[outcome];
  const label = pending === 0 ? 'Ver Publicar' : `Revisar y publicar ${pending === 1 ? '1 cambio' : `${pending} cambios`}`;
  return (
    <section className="mx-auto flex w-full max-w-[640px] flex-col items-center gap-4 py-6 text-center lg:py-10">
      <Seal tone="ok" className="luma-check">
        <Check />
      </Seal>
      <h1 ref={titleRef} tabIndex={-1} className={TITLE}>
        Aprobado. <em className="hl">Gracias.</em>
      </h1>
      <p className={LEAD}>{lead}</p>
      <WebTeamCard {...card} small caption={null} showBio={false} photoAlt={`Foto de ${card.name}`} />
      <div className="flex w-full max-w-[420px] flex-col gap-2.5 lg:max-w-none lg:flex-row lg:justify-center">
        {pending !== null &&
          (pending === 0 || view.readOnly ? (
            // Sin cambios, o en "Ver como" (ahí no se abre el panel): solo la pantalla de Publicar.
            <Link href="/panel/publicar" className={buttonVariants({ size: 'lg' })}>
              {label}
              <ArrowRight aria-hidden />
            </Link>
          ) : (
            <>
              {/* Computadora: el panel lateral, como desde Inicio. Celular: la pantalla de revisión. */}
              <Button type="button" size="lg" aria-haspopup="dialog" onClick={openReview} className="hidden lg:inline-flex">
                {label}
                <ArrowRight aria-hidden />
              </Button>
              <Link href="/panel/publicar" className={cn(buttonVariants({ size: 'lg' }), 'lg:hidden')}>
                {label}
                <ArrowRight aria-hidden />
              </Link>
            </>
          ))}
        {back}
      </div>
      {undoBlocker ? (
        <p role="status" className="max-w-[56ch] text-[0.875rem] leading-normal text-muted-ink">{undoBlocker}</p>
      ) : (
        <Button variant="link" onClick={() => undo(id)} loading={busy} aria-describedby={error ? 'undo-error' : undefined}>
          <Undo2 aria-hidden />
          {busy ? 'Deshaciendo…' : 'Deshacer la aprobación'}
        </Button>
      )}
      {/* Si al recargar ya sale el motivo en lugar del botón, no se repite. */}
      <FormError id="undo-error" message={undoBlocker ? null : error} />
    </section>
  );
}
