'use client';

import { ArrowRight, Check, Send, Undo2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useTransition } from 'react';
import { toast } from 'sonner';
import { FormError } from '@/components/form-error';
import { Seal } from '@/components/kit/seal';
import { Button, buttonVariants } from '@/components/ui/button';
import { WebTeamCard } from '@/components/web-preview/team-card';
import { NETWORK_ERROR } from '@/lib/messages';
import { undoApprovalAction } from '../../actions';
import { EYEBROW } from './review-parts';

type Card = { name: string; role: string; certification: string; bio: string; photoUrl: string | null };

type Props =
  | { status: 'aprobada'; id: string; card: Card; pending: number; undoBlocker: string | null }
  | { status: 'rechazada'; name: string; rejectReason: string | null };

const TITLE = 'text-[clamp(30px,6.4vw,38px)] lg:text-[44px]';
const LEAD = 'mx-auto max-w-[56ch] text-[17px] text-muted-foreground';

/** Cómo se ve una solicitud ya respondida: "Aprobado" (con Deshacer) o "Mensaje mandado". También al volver a abrirla. */
export function Answered(props: Props) {
  const router = useRouter();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [, startRefresh] = useTransition();

  // Recién respondida, la pantalla cambia sola: el foco va al título para que se lea lo que pasó.
  useEffect(() => titleRef.current?.focus({ preventScroll: true }), []);

  async function undo(id: string) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const r = await undoApprovalAction(id);
      if (r.ok) {
        toast('Deshiciste la aprobación. La solicitud sigue por revisar.');
        // La página vuelve a la revisión; el botón se queda ocupado hasta entonces.
        startRefresh(() => router.refresh());
        return;
      }
      setError(r.message);
    } catch {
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
          <figure className="w-full max-w-[520px] rounded-[var(--r-l)] bg-sunk p-5 text-left">
            <figcaption className={`${EYEBROW} mb-1.5`}>Le escribiste</figcaption>
            <blockquote className="whitespace-pre-line">{props.rejectReason}</blockquote>
          </figure>
        )}
        <div className="flex w-full max-w-[420px] flex-col gap-2.5 lg:max-w-none lg:flex-row lg:justify-center">{back}</div>
      </section>
    );
  }

  const { id, card, pending, undoBlocker } = props;
  return (
    <section className="mx-auto flex w-full max-w-[640px] flex-col items-center gap-4 py-6 text-center lg:py-10">
      <Seal tone="ok" className="luma-check">
        <Check />
      </Seal>
      <h1 ref={titleRef} tabIndex={-1} className={TITLE}>
        Aprobado. <em className="hl">Gracias.</em>
      </h1>
      <p className={LEAD}>El perfil nuevo de {card.name} se sumó a tus cambios sin publicar. Ella ya recibió el aviso.</p>
      <WebTeamCard {...card} caption={null} showBio={false} photoAlt={`Foto de ${card.name}`} />
      <div className="flex w-full max-w-[420px] flex-col gap-2.5 lg:max-w-none lg:flex-row lg:justify-center">
        <Link href="/panel/publicar" className={buttonVariants({ size: 'lg' })}>
          {pending === 0 ? 'Ver Publicar' : `Revisar y publicar ${pending === 1 ? '1 cambio' : `${pending} cambios`}`}
          <ArrowRight aria-hidden />
        </Link>
        {back}
      </div>
      {undoBlocker ? (
        <p className="max-w-[56ch] text-base text-muted-foreground">{undoBlocker}</p>
      ) : (
        <Button variant="link" onClick={() => undo(id)} loading={busy}>
          <Undo2 aria-hidden />
          {busy ? 'Deshaciendo…' : 'Deshacer la aprobación'}
        </Button>
      )}
      <FormError id="undo-error" message={error} />
    </section>
  );
}
