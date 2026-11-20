'use client';
/* eslint-disable @next/next/no-img-element */

import { Check, CircleAlert, ExternalLink, RotateCcw } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { EmptyState } from '@/components/kit/empty-state';
import { Button, buttonVariants } from '@/components/ui/button';
import { FAIL_HINT, PUBLISH_DONE, whenByText } from '@/lib/publish/messages';
import type { PublishView } from '@/lib/publish/view-types';
import { cn } from '@/lib/utils';
import { HistoryList } from './history-list';

export const WEB_URL = process.env.NEXT_PUBLIC_WEB_URL || 'https://lumapilates.mx';
/** La foto del estudio que acompaña el resumen y el "¡Listo!" (los arcos iluminados). */
const STUDIO_PHOTO = '/entrar/estudio-800.webp';

/** La palabra destacada del "¡Listo!": el título sale de PUBLISH_DONE, el mismo texto del aviso. */
const DONE_HL = 'tu página';

function DoneTitle() {
  const at = PUBLISH_DONE.lastIndexOf(DONE_HL);
  if (at < 0) return <>{PUBLISH_DONE}</>;
  return (
    <>
      {PUBLISH_DONE.slice(0, at)}
      <em className="hl">{DONE_HL}</em>
      {PUBLISH_DONE.slice(at + DONE_HL.length)}
    </>
  );
}

export function Done({ items, when, onBack }: { items: string[]; when: string; onBack: () => void }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
  return (
    <section className="mx-auto flex w-full max-w-[640px] flex-col items-center gap-4 pt-3 pb-6 text-center">
      <div aria-hidden className="relative -mb-[52px] h-[190px] w-[150px] overflow-hidden rounded-[999px_999px_18px_18px] shadow-[0_0_80px_rgb(var(--glow)/.6)] [animation:luma-pop_var(--t-slow)_var(--e-spring)_both]">
        <img src={STUDIO_PHOTO} alt="" className="size-full object-cover" />
      </div>
      <span aria-hidden className="luma-check relative grid size-[72px] place-items-center rounded-full bg-ok-soft text-ok shadow-[0_0_0_6px_var(--surface)]">
        <svg viewBox="0 0 24 24" className="size-[30px] fill-none stroke-current" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
          <path d="M20 6 9 17l-5-5" />
        </svg>
      </span>
      <h2 ref={heading} tabIndex={-1} className="text-[clamp(30px,6vw,40px)] leading-tight outline-none">
        <DoneTitle />
      </h2>
      <p className="max-w-[52ch] text-[17px] text-muted-foreground">Se publicó {when}. Puede tardar un minuto en verse; si no ves el cambio, vuelve a cargar tu página.</p>
      {items.length > 0 && (
        <div className="w-full rounded-lg bg-surface px-5 py-3 text-left shadow-[0_0_0_1px_var(--line)]">
          <p className="pt-1 pb-1 text-sm font-medium tracking-[.16em] text-muted-foreground uppercase">Ya está en vivo</p>
          <ul>
            {items.map((item, i) => (
              <li key={i} className="flex min-h-11 items-center gap-3 border-t border-(--line) py-2 first:border-t-0">
                <Check className="size-5 shrink-0 text-ok" aria-hidden />
                {item}
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="flex w-full max-w-[420px] flex-col gap-2.5 md:max-w-none md:flex-row md:justify-center">
        <a href={WEB_URL} target="_blank" rel="noopener" className={buttonVariants({ size: 'lg' })}>
          Ver mi página
          <span className="sr-only">(se abre en otra pestaña)</span>
          <ExternalLink className="size-5" aria-hidden />
        </a>
        <Link href="/panel" onClick={onBack} className={buttonVariants({ variant: 'outline', size: 'lg' })}>
          Volver al inicio
        </Link>
      </div>
    </section>
  );
}

/**
 * "No se pudo publicar". El foco va al título solo cuando la falla es nueva: `failure` es el resultado que
 * la provocó y `claim` dice si todavía no se anunció (si la tarjeta se vuelve a montar, no roba el foco).
 */
export function Failed({
  view,
  disabled,
  onRetry,
  failure,
  claim,
}: {
  view: PublishView;
  disabled: boolean;
  onRetry: () => void;
  failure: object;
  claim: (failure: object) => boolean;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (claim(failure)) heading.current?.focus();
  }, [failure, claim]);
  return (
    <div role="alert" className="flex gap-3 rounded-md bg-err-soft px-5 py-4 text-err-ink">
      <CircleAlert className="mt-0.5 size-5 shrink-0" aria-hidden />
      <div className="flex min-w-0 flex-col gap-1.5">
        <h2 ref={heading} tabIndex={-1} className="font-sans text-base font-semibold outline-none">
          No se pudo publicar
        </h2>
        <p>{view.count > 0 ? 'Tus cambios siguen guardados; no se perdió nada. Tu página sigue como estaba.' : 'No se perdió nada: tu página sigue como estaba.'}</p>
        {/* Sin la vista nueva todavía, la falla es la del aviso que acaba de responder el servidor. */}
        <p>{FAIL_HINT[view.lastFailedReason ?? 'aviso']}</p>
        <Button size="sm" className="mt-1.5 w-fit" disabled={disabled} onClick={onRetry}>
          <RotateCcw aria-hidden />
          Reintentar
        </Button>
      </div>
    </div>
  );
}

export function UpToDate({ view, ref }: { view: PublishView; ref: React.Ref<HTMLHeadingElement> }) {
  const last = view.lastDone ? `Última publicación: ${whenByText(view.lastDone.when, view.lastDone.by)}. ` : '';
  return (
    <div className="flex flex-col gap-6">
      <EmptyState
        className="rise"
        icon={<Check />}
        title={
          <span ref={ref} tabIndex={-1} className="outline-none">
            Tu página está <em className="hl">al día</em>
          </span>
        }
        action={
          <a href={WEB_URL} target="_blank" rel="noopener" className={buttonVariants({ variant: 'outline' })}>
            Ver mi página
            <span className="sr-only">(se abre en otra pestaña)</span>
            <ExternalLink className="size-4" aria-hidden />
          </a>
        }
      >
        {last}No hay cambios por publicar. Lo que edites aparecerá aquí para que lo revises antes de que salga.
      </EmptyState>
      <HistoryList />
    </div>
  );
}

const STEPS = ['Juntando tus cambios', 'Armando tu página', 'Listo en unos minutos'] as const;
/** Cuándo pasa a cada paso (ms desde que empezó la publicación). No sabemos cuánto falta: el último se queda hasta que termine. */
const STEP_AT = [0, 1200, 2600];

/** El paso que toca a los `elapsed` ms de empezada. */
export function stepAt(elapsed: number) {
  let step = 0;
  STEP_AT.forEach((at, i) => {
    if (elapsed >= at) step = i;
  });
  return step;
}

/**
 * Los pasos de "Publicando…": el que va con su rueda, los anteriores con palomita. Se cuentan desde que
 * empezó la publicación (`startedAt`), así que al volver a la pantalla siguen donde iban.
 */
export function PublishSteps({ startedAt }: { startedAt: string }) {
  const [now, setNow] = useState(() => stepAt(Date.now() - Date.parse(startedAt)));
  useEffect(() => {
    const elapsed = Date.now() - Date.parse(startedAt);
    const timers = STEP_AT.flatMap((at, i) => (at > elapsed ? [setTimeout(() => setNow(i), at - elapsed)] : []));
    return () => timers.forEach(clearTimeout);
  }, [startedAt]);
  return (
    <ol className="flex flex-col gap-3">
      {STEPS.map((label, i) => {
        const done = i < now;
        const current = i === now;
        return (
          <li key={label} className={cn('flex items-center gap-3 transition-colors duration-(--t-base)', done || current ? 'text-ink' : 'text-muted-foreground', current && 'font-medium')}>
            <span
              aria-hidden
              className={cn(
                'grid size-6 shrink-0 place-items-center rounded-full',
                done && 'bg-ok text-white [animation:luma-pop_.5s_var(--e-spring)]',
                current && 'animate-spin border-[2.5px] border-primary border-r-transparent [animation-duration:.7s] motion-reduce:animate-none motion-reduce:border-r-primary',
                !done && !current && 'shadow-[inset_0_0_0_2px_var(--field)]',
              )}
            >
              {done && <Check className="size-3.5" strokeWidth={3} />}
            </span>
            {label}
            {done && <span className="sr-only"> (listo)</span>}
          </li>
        );
      })}
    </ol>
  );
}

/** La tarjeta del resumen (diseño .sum): foto del estudio arriba y, abajo, el resumen o los pasos de publicar. */
export function SummaryCard({ children, running = false }: { children: React.ReactNode; running?: boolean }) {
  return (
    <section className="overflow-hidden rounded-lg bg-surface shadow-[var(--shadow),0_0_0_1px_var(--line)]">
      <div className="relative h-24 overflow-hidden @3xl:h-[170px]">
        <img src={STUDIO_PHOTO} alt="" className="size-full object-cover object-[50%_38%]" />
        {running && (
          <div aria-hidden className="absolute inset-0 overflow-hidden bg-[rgba(30,22,16,.3)]">
            <span className="luma-progress absolute inset-y-0 left-0 w-[36%] bg-[linear-gradient(90deg,transparent,rgba(255,240,210,.5),transparent)]" />
          </div>
        )}
      </div>
      <div className="flex flex-col gap-4 p-5 @3xl:p-6">{children}</div>
    </section>
  );
}

export function Publishing({ startedAt }: { startedAt: string }) {
  return (
    <SummaryCard running>
      <h2 className="text-2xl">Publicando tu página…</h2>
      <PublishSteps startedAt={startedAt} />
      <div aria-hidden className="h-1.5 overflow-hidden rounded-full bg-tint">
        <div className="luma-progress h-full w-2/5 rounded-full bg-primary" />
      </div>
      <p className="text-base text-muted-foreground">Puedes seguir en otra cosa. Te avisamos cuando termine.</p>
    </SummaryCard>
  );
}
