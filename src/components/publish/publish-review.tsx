'use client';

import { Check, CircleAlert, ExternalLink, RotateCcw, Send } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef } from 'react';
import { Button, buttonVariants } from '@/components/ui/button';
import { PUBLISH_DONE, publishButtonText, reviewTitle } from '@/lib/publish/messages';
import type { PublishView } from '@/lib/publish/view-types';
import { cn } from '@/lib/utils';
import { ChangeList } from './change-list';
import { usePublish } from './publish-provider';
import { Spinner } from './spinner';

const WEB_URL = process.env.NEXT_PUBLIC_WEB_URL || 'https://lumapilates.mx';

/** El título de la revisión según el momento: "Vas a publicar 3 cambios" o "Publicar". */
export function useReviewTitle() {
  const { view, outcome } = usePublish();
  if (outcome?.type === 'ok' || view.running || view.count === 0) return 'Publicar';
  return reviewTitle(view.count);
}

export function ReviewTitle({ className }: { className?: string }) {
  return <h1 className={className}>{useReviewTitle()}</h1>;
}

function Done({ items, when, onBack }: { items: string[]; when: string; onBack: () => void }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  return (
    <div className="flex flex-col items-center gap-4 text-center">
      <span className="luma-check flex size-24 items-center justify-center rounded-full bg-success">
        <svg viewBox="0 0 24 24" className="size-12 fill-none stroke-white" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M20 6 9 17l-5-5" />
        </svg>
      </span>
      <h2 ref={heading} tabIndex={-1} className="font-heading text-3xl outline-none">
        {PUBLISH_DONE}
      </h2>
      <p className="max-w-md text-muted-foreground">Se publicó {when}. Puede tardar un minuto en verse; si no ves el cambio, vuelve a cargar tu página.</p>
      {items.length > 0 && (
        <ul className="w-full rounded-2xl border border-border bg-card px-5 py-2 text-left">
          {items.map((item, i) => (
            <li key={i} className="flex min-h-11 items-center gap-3 border-b border-muted last:border-0">
              <Check className="size-5 shrink-0 text-success" aria-hidden />
              {item}
            </li>
          ))}
        </ul>
      )}
      <div className="flex w-full flex-col gap-3">
        <a href={WEB_URL} target="_blank" rel="noopener" className={cn(buttonVariants({ size: 'lg' }), 'min-h-13 rounded-full bg-foreground text-background hover:bg-foreground/90')}>
          Ver mi página
          <ExternalLink className="size-5" aria-hidden />
        </a>
        <Link href="/panel" onClick={onBack} className={cn(buttonVariants({ variant: 'outline', size: 'lg' }), 'min-h-13 rounded-full')}>
          Volver al inicio
        </Link>
      </div>
    </div>
  );
}

function Failed({ busy, onRetry }: { busy: boolean; onRetry: () => void }) {
  return (
    <div role="alert" className="flex flex-col gap-3 rounded-2xl border border-destructive/30 bg-destructive/10 p-6">
      <div className="flex items-center gap-3">
        <CircleAlert className="size-6 shrink-0 text-destructive" aria-hidden />
        <h2 className="font-heading text-2xl">No se pudo publicar</h2>
      </div>
      <p>Tus cambios siguen guardados; no se perdió nada. Tu página sigue como estaba.</p>
      <p className="text-base text-muted-foreground">Revisa que tengas internet y vuelve a intentar. Si vuelve a pasar, avísale a quien te ayuda con el sistema.</p>
      <Button size="lg" className="w-fit rounded-full bg-destructive text-white hover:bg-destructive/90" disabled={busy} onClick={onRetry}>
        <RotateCcw className="size-5" aria-hidden />
        Reintentar
      </Button>
    </div>
  );
}

function UpToDate({ view }: { view: PublishView }) {
  const last = view.lastDone ? `Última publicación: ${view.lastDone.when}${view.lastDone.by ? `, por ${view.lastDone.by}` : ''}. ` : '';
  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl border border-border bg-card p-8 text-center">
      <span className="flex size-16 items-center justify-center rounded-full bg-secondary">
        <Check className="size-8" aria-hidden />
      </span>
      <p className="font-heading text-2xl">Tu página está al día</p>
      <p className="text-muted-foreground">{last}Cuando guardes un cambio, aparecerá aquí.</p>
    </div>
  );
}

/** "Vas a publicar": la usan la página /panel/publicar (teléfono) y el panel lateral (computadora). */
export function PublishReview() {
  const { view, busy, outcome, clearOutcome, publish, revert, registerReview } = usePublish();
  useEffect(() => registerReview(), [registerReview]);

  if (outcome?.type === 'ok') return <Done items={outcome.items} when={outcome.when} onBack={clearOutcome} />;
  if (view.running) {
    return (
      <div role="status" className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-6">
        <div className="flex items-center gap-4">
          <Spinner />
          <p className="font-heading text-2xl">Publicando tu página…</p>
        </div>
        <p className="text-muted-foreground">Toma un par de minutos. Puedes seguir trabajando; aquí te avisamos cuando esté lista.</p>
        <div aria-hidden className="h-2 overflow-hidden rounded-full bg-secondary">
          <div className="luma-progress h-full w-2/5 rounded-full bg-foreground" />
        </div>
      </div>
    );
  }
  const missing = view.missingAlt.length;
  return (
    <div className="flex flex-col gap-6">
      {outcome?.type === 'fail' && <Failed busy={busy} onRetry={() => void publish()} />}
      {view.count === 0 ? (
        <UpToDate view={view} />
      ) : (
        <>
          <p className="text-muted-foreground">Así está hoy en tu página y así se verá cuando publiques.</p>
          {missing > 0 && (
            <div role="alert" className="flex flex-col gap-2 rounded-2xl bg-secondary p-5">
              <p>
                <strong className="font-medium">Antes de publicar:</strong> falta describir {missing === 1 ? '1 foto' : `${missing} fotos`} de la galería, para que todas las personas sepan qué muestra.
              </p>
              <Link href="/panel/galeria" className="min-h-12 w-fit content-center font-medium text-primary underline underline-offset-4">
                Describir la foto
              </Link>
            </div>
          )}
          <ChangeList changes={view.changes} busy={busy} onRevert={(c) => void revert(c)} />
          <div className="flex flex-col gap-2">
            <Button size="lg" className="min-h-14 rounded-full text-lg" disabled={busy || missing > 0} onClick={() => void publish()}>
              <Send className="size-5" aria-hidden />
              {busy ? 'Publicando…' : publishButtonText(view.count)}
            </Button>
            <p className="text-center text-base text-muted-foreground">Toma un par de minutos. Puedes seguir trabajando mientras tanto.</p>
          </div>
        </>
      )}
    </div>
  );
}
