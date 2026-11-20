'use client';

import { Check, CircleAlert, ExternalLink, RotateCcw, Send } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useRef } from 'react';
import { Button, buttonVariants } from '@/components/ui/button';
import { FAIL_HINT, invalidSettingsMessage, LAST_PUBLISH_FAILED, PUBLISH_DONE, publishButtonText, reviewTitle, VIEW_AS_NO_PUBLISH, whenByText } from '@/lib/publish/messages';
import type { ChangeView, PublishView } from '@/lib/publish/view-types';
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
          <span className="sr-only">(se abre en otra pestaña)</span>
          <ExternalLink className="size-5" aria-hidden />
        </a>
        <Link href="/panel" onClick={onBack} className={cn(buttonVariants({ variant: 'outline', size: 'lg' }), 'min-h-13 rounded-full')}>
          Volver al inicio
        </Link>
      </div>
    </div>
  );
}

function Failed({ view, disabled, onRetry }: { view: PublishView; disabled: boolean; onRetry: () => void }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  return (
    <div role="alert" className="flex flex-col gap-3 rounded-2xl border border-destructive/30 bg-destructive/10 p-6">
      <div className="flex items-center gap-3">
        <CircleAlert className="size-6 shrink-0 text-destructive" aria-hidden />
        <h2 ref={heading} tabIndex={-1} className="font-heading text-2xl outline-none">
          No se pudo publicar
        </h2>
      </div>
      <p>{view.count > 0 ? 'Tus cambios siguen guardados; no se perdió nada. Tu página sigue como estaba.' : 'Tu página sigue como estaba.'}</p>
      {/* Sin la vista nueva todavía, la falla es la del aviso que acaba de responder el servidor. */}
      <p className="text-base text-muted-foreground">{FAIL_HINT[view.lastFailedReason ?? 'aviso']}</p>
      <Button size="lg" className="w-fit rounded-full bg-destructive text-white hover:bg-destructive/90" disabled={disabled} onClick={onRetry}>
        <RotateCcw className="size-5" aria-hidden />
        Reintentar
      </Button>
    </div>
  );
}

function UpToDate({ view, ref }: { view: PublishView; ref: React.Ref<HTMLHeadingElement> }) {
  const last = view.lastDone ? `Última publicación: ${whenByText(view.lastDone.when, view.lastDone.by)}. ` : '';
  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl border border-border bg-card p-8 text-center">
      <span className="flex size-16 items-center justify-center rounded-full bg-secondary">
        <Check className="size-8" aria-hidden />
      </span>
      <h2 ref={ref} tabIndex={-1} className="font-heading text-2xl outline-none">
        Tu página está al día
      </h2>
      <p className="text-muted-foreground">{last}Cuando guardes un cambio, aparecerá aquí.</p>
    </div>
  );
}

function Publishing() {
  return (
    <div className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-6">
      <div className="flex items-center gap-4">
        <Spinner />
        <h2 className="font-heading text-2xl">Publicando tu página…</h2>
      </div>
      <p className="text-muted-foreground">Toma un par de minutos. Puedes seguir trabajando; aquí te avisamos cuando esté lista.</p>
      <div aria-hidden className="h-2 overflow-hidden rounded-full bg-secondary">
        <div className="luma-progress h-full w-2/5 rounded-full bg-foreground" />
      </div>
    </div>
  );
}

/** "Vas a publicar": la usan la página /panel/publicar (teléfono) y el panel lateral (computadora). */
export function PublishReview() {
  const { view, busy, outcome, clearOutcome, publish, revert, registerReview } = usePublish();
  useEffect(() => registerReview(), [registerReview]);

  // Después de regresar un cambio, el foco pasa al renglón siguiente (o al anterior, o al título de la lista).
  const box = useRef<HTMLDivElement>(null);
  const intro = useRef<HTMLParagraphElement>(null);
  const upToDate = useRef<HTMLHeadingElement>(null);
  const pendingFocus = useRef<{ gone: string; next: string | null } | null>(null);
  useEffect(() => {
    const p = pendingFocus.current;
    if (!p) return;
    pendingFocus.current = null;
    // Sigue el renglón (no se pudo regresar): el foco se queda donde está.
    if (view.changes.some((c) => c.id === p.gone)) return;
    const row = p.next ? box.current?.querySelector<HTMLElement>(`[data-change-id="${CSS.escape(p.next)}"]`) : null;
    (row ?? intro.current ?? upToDate.current)?.focus();
  }, [view.changes]);

  const onRevert = useCallback(
    (c: ChangeView) => {
      const i = view.changes.findIndex((x) => x.id === c.id);
      const next = view.changes[i + 1] ?? view.changes[i - 1] ?? null;
      pendingFocus.current = { gone: c.id, next: next?.id ?? null };
      void revert(c);
    },
    [view.changes, revert],
  );

  const missing = view.missingAlt.length;
  const invalid = view.invalidSettings;
  // Una foto sin descripción no detiene la publicación (sale como decorativa); solo se avisa.
  const blocked = invalid.length > 0;
  const failed = outcome?.type === 'fail';
  let content: React.ReactNode;
  if (outcome?.type === 'ok') content = <Done items={outcome.items} when={outcome.when} onBack={clearOutcome} />;
  else if (view.running) content = <Publishing />;
  else {
    content = (
      <div className="flex flex-col gap-6">
        {failed && <Failed view={view} disabled={busy || blocked || view.readOnly} onRetry={() => void publish()} />}
        {!failed && view.lastFailed && view.count > 0 && (
          <p className="flex items-start gap-3 rounded-2xl bg-secondary p-5">
            <CircleAlert className="mt-1 size-5 shrink-0 text-muted-foreground" aria-hidden />
            {LAST_PUBLISH_FAILED}
          </p>
        )}
        {view.count === 0 ? (
          <UpToDate view={view} ref={upToDate} />
        ) : (
          <>
            <p ref={intro} tabIndex={-1} className="text-muted-foreground outline-none">
              Así está hoy en tu página y así se verá cuando publiques.
            </p>
            {missing > 0 && (
              <div role="status" className="flex flex-col gap-2 rounded-2xl bg-secondary p-5">
                <p>
                  {missing === 1 ? '1 foto de la galería no tiene descripción y saldrá como decorativa.' : `${missing} fotos de la galería no tienen descripción y saldrán como decorativas.`} Puedes publicar así.
                </p>
                <Link href="/panel/galeria" className="min-h-12 w-fit content-center font-medium text-primary underline underline-offset-4">
                  {missing === 1 ? 'Describir la foto' : 'Describir las fotos'}
                </Link>
              </div>
            )}
            {invalid.length > 0 && (
              <div role="status" className="flex flex-col gap-2 rounded-2xl bg-secondary p-5">
                <p>{invalidSettingsMessage(invalid)}</p>
                <Link href="/panel/estudio" className="min-h-12 w-fit content-center font-medium text-primary underline underline-offset-4">
                  Revisar Datos del estudio
                </Link>
              </div>
            )}
            <ChangeList changes={view.changes} busy={busy || view.readOnly} onRevert={onRevert} />
            {!failed && (
              <div className="flex flex-col gap-2">
                <Button
                  size="lg"
                  className="min-h-14 rounded-full text-lg"
                  disabled={busy || blocked || view.readOnly}
                  aria-describedby={view.readOnly ? 'revision-ver-como' : undefined}
                  onClick={() => void publish()}
                >
                  <Send className="size-5" aria-hidden />
                  {busy ? 'Publicando…' : publishButtonText(view.count)}
                </Button>
                {view.readOnly ? (
                  <p id="revision-ver-como" className="text-center text-base text-muted-foreground">
                    {VIEW_AS_NO_PUBLISH}
                  </p>
                ) : (
                  <p className="text-center text-base text-muted-foreground">Toma un par de minutos. Puedes seguir trabajando mientras tanto.</p>
                )}
              </div>
            )}
          </>
        )}
      </div>
    );
  }
  return (
    <div ref={box}>
      {/* Siempre en la página, para que el lector de pantalla anuncie cuando empieza a publicarse. */}
      <p aria-live="polite" className="sr-only">
        {view.running && outcome?.type !== 'ok' ? 'Publicando tu página…' : ''}
      </p>
      {content}
    </div>
  );
}
