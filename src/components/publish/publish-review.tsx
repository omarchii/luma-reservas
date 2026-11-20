'use client';
/* eslint-disable @next/next/no-img-element */

import { Check, CircleAlert, Clock, ExternalLink, RotateCcw, Send, Undo2 } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { EmptyState } from '@/components/kit/empty-state';
import { Notice } from '@/components/kit/notice';
import { PageHead } from '@/components/kit/page-head';
import { Button, buttonVariants } from '@/components/ui/button';
import { FAIL_HINT, invalidSettingsMessage, LAST_PUBLISH_FAILED, publishButtonText, reviewTitle, VIEW_AS_NO_PUBLISH, whenByText } from '@/lib/publish/messages';
import { joinEs } from '@/lib/text';
import type { ChangeView, PublishView } from '@/lib/publish/view-types';
import { cn } from '@/lib/utils';
import { ChangeList } from './change-list';
import { HistoryList } from './history-list';
import { usePublish } from './publish-provider';

const WEB_URL = process.env.NEXT_PUBLIC_WEB_URL || 'https://lumapilates.mx';
/** La foto del estudio que acompaña el resumen y el "¡Listo!" (los arcos iluminados). */
const STUDIO_PHOTO = '/entrar/estudio-800.webp';

const changesText = (n: number) => (n === 1 ? '1 cambio' : `${n} cambios`);

/** El título de la revisión según el momento: "Vas a publicar 3 cambios" o "Publicar". */
export function useReviewTitle() {
  const { view, outcome } = usePublish();
  if (outcome?.type === 'ok' || view.running || view.count === 0) return 'Publicar';
  return reviewTitle(view.count);
}

/**
 * El encabezado de /panel/publicar (teléfono): "Vas a publicar 3 cambios" con la palabra destacada.
 * En "¡Listo!" y "al día" el mensaje grande ya lo dice todo: el título queda para el lector de pantalla.
 */
export function PublishPageHead() {
  const { view, outcome } = usePublish();
  if (outcome?.type === 'ok' || (view.count === 0 && !view.running)) return <h1 className="sr-only">Publicar</h1>;
  if (view.running) return <PageHead eyebrow="Publicar" title="Publicando" highlight="tus cambios" description="Tus cambios ya van en camino a tu página." />;
  return <PageHead eyebrow="Publicar" title="Vas a publicar" highlight={changesText(view.count)} description="Revísalos con calma. Lo que no quieras que salga, regrésalo." />;
}

function Done({ items, when, onBack }: { items: string[]; when: string; onBack: () => void }) {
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
        ¡Listo! Ya está en <em className="hl">tu página</em>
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

function Failed({ view, disabled, onRetry }: { view: PublishView; disabled: boolean; onRetry: () => void }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);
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

function UpToDate({ view, ref }: { view: PublishView; ref: React.Ref<HTMLHeadingElement> }) {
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
/** Cuándo pasa a cada paso (ms desde que empezó a verse). No sabemos cuánto falta: el último se queda hasta que termine. */
const STEP_AT = [0, 1200, 2600];

/** Los pasos de "Publicando…": el que va con su rueda, los anteriores con palomita. */
function PublishSteps() {
  const [now, setNow] = useState(0);
  useEffect(() => {
    const timers = STEP_AT.slice(1).map((at, i) => setTimeout(() => setNow(i + 1), at));
    return () => timers.forEach(clearTimeout);
  }, []);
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

/** La tarjeta del costado (diseño .sum): foto del estudio arriba y, abajo, el resumen o los pasos de publicar. */
function SummaryCard({ children, running = false, wide }: { children: React.ReactNode; running?: boolean; wide?: boolean }) {
  return (
    <section className={cn('overflow-hidden rounded-lg bg-surface shadow-[var(--shadow),0_0_0_1px_var(--line)]', wide && '@3xl:sticky @3xl:top-6')}>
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

function Publishing() {
  return (
    <SummaryCard running wide>
      <h2 className="text-2xl">Publicando tu página…</h2>
      <PublishSteps />
      <div aria-hidden className="h-1.5 overflow-hidden rounded-full bg-tint">
        <div className="luma-progress h-full w-2/5 rounded-full bg-primary" />
      </div>
      <p className="text-base text-muted-foreground">Puedes seguir en otra cosa. Te avisamos cuando termine.</p>
    </SummaryCard>
  );
}

/** "Vas a publicar": la usan la página /panel/publicar (teléfono) y el panel lateral (computadora). */
export function PublishReview() {
  const { view, busy, outcome, clearOutcome, publish, revert, registerReview } = usePublish();
  useEffect(() => registerReview(), [registerReview]);

  // Después de regresar un cambio, el foco pasa a la tarjeta siguiente (o a la anterior, o al resumen).
  const box = useRef<HTMLDivElement>(null);
  const intro = useRef<HTMLHeadingElement>(null);
  const upToDate = useRef<HTMLHeadingElement>(null);
  const pendingFocus = useRef<{ gone: string; next: string | null } | null>(null);
  useEffect(() => {
    const p = pendingFocus.current;
    if (!p) return;
    pendingFocus.current = null;
    // Sigue la tarjeta (no se pudo regresar): el foco se queda donde está.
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
  const blocked = missing > 0 || invalid.length > 0;
  const failed = outcome?.type === 'fail';
  const disabled = busy || blocked || view.readOnly;
  const names = [...new Set(view.changes.flatMap((c) => (c.who ? [c.who] : [])))];

  // Va en dos lugares (al costado en ancho, pegado abajo en angosto) y solo uno se ve: cada uno con su nota.
  const publishBlock = (where: string, className: string) => (
    <div className={cn('flex flex-col gap-2', className)}>
      <Button size="lg" className="w-full" disabled={disabled} aria-describedby={view.readOnly ? `ver-como-${where}` : undefined} onClick={() => void publish()}>
        <Send aria-hidden />
        {busy ? 'Publicando…' : publishButtonText(view.count)}
      </Button>
      {view.readOnly && (
        <p id={`ver-como-${where}`} className="text-center text-base text-muted-foreground">
          {VIEW_AS_NO_PUBLISH}
        </p>
      )}
    </div>
  );

  let content: React.ReactNode;
  if (outcome?.type === 'ok') content = <Done items={outcome.items} when={outcome.when} onBack={clearOutcome} />;
  else if (view.count === 0 && !view.running) {
    content = (
      <div className="flex flex-col gap-6">
        {failed && <Failed view={view} disabled={busy || view.readOnly} onRetry={() => void publish()} />}
        <UpToDate view={view} ref={upToDate} />
      </div>
    );
  } else {
    const running = !!view.running;
    content = (
      <div className="flex flex-col gap-5 @3xl:gap-6">
        {/* La falla va arriba de todo (diseño: .alert.err antes del resumen y la lista). */}
        {failed && <Failed view={view} disabled={disabled} onRetry={() => void publish()} />}
        <div className="flex flex-col gap-5 @3xl:grid @3xl:grid-cols-[minmax(0,1fr)_340px] @3xl:items-start @3xl:gap-6">
          {/* En angosto el resumen va primero (diseño: .aside con order -1); en ancho, a la derecha. */}
          <aside className="flex flex-col gap-4 @3xl:order-2">
            {running ? (
              <Publishing />
            ) : (
              <SummaryCard wide>
                <h2 ref={intro} tabIndex={-1} className="text-2xl outline-none">
                  Listo para <em className="hl">salir</em>
                </h2>
                <ul className="flex flex-col gap-2.5 text-muted-foreground">
                  <li className="flex items-start gap-2.5">
                    <Check className="mt-1 size-4 shrink-0 text-ink" aria-hidden />
                    <span>
                      <b className="font-medium text-ink">{changesText(view.count)}</b>
                      {names.length > 0 && ` de ${joinEs(names)}`}
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <Clock className="mt-1 size-4 shrink-0 text-ink" aria-hidden />
                    <span>Tu página se actualiza en 1 o 2 minutos</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <Undo2 className="mt-1 size-4 shrink-0 text-ink" aria-hidden />
                    <span>Si te arrepientes, lo vuelves a cambiar y publicas otra vez</span>
                  </li>
                </ul>
                {!failed && publishBlock('costado', 'hidden @3xl:flex')}
                <a href={WEB_URL} target="_blank" rel="noopener" className={cn(buttonVariants({ variant: 'link' }), 'gap-1.5 self-center')}>
                  Ver mi página como está hoy
                  <span className="sr-only">(se abre en otra pestaña)</span>
                  <ExternalLink className="size-4" aria-hidden />
                </a>
              </SummaryCard>
            )}
          </aside>
          <div className="flex min-w-0 flex-col gap-4 @3xl:order-1">
            {!failed && !running && view.lastFailed && (
              <div role="status">
                <Notice tone="info" icon={CircleAlert}>
                  {LAST_PUBLISH_FAILED}
                </Notice>
              </div>
            )}
            {!running && missing > 0 && (
              <div role="status">
                <Notice tone="warn" icon={CircleAlert}>
                  <p>
                    <strong className="font-medium">Antes de publicar:</strong> falta describir {missing === 1 ? '1 foto' : `${missing} fotos`} de la galería, para que todas las personas sepan qué muestra.
                  </p>
                  <Link href="/panel/galeria" className={cn(buttonVariants({ variant: 'link' }), 'w-fit')}>
                    Describir la foto
                  </Link>
                </Notice>
              </div>
            )}
            {!running && invalid.length > 0 && (
              <div role="status">
                <Notice tone="warn" icon={CircleAlert}>
                  <p>{invalidSettingsMessage(invalid)}</p>
                  <Link href="/panel/estudio" className={cn(buttonVariants({ variant: 'link' }), 'w-fit')}>
                    Revisar Datos del estudio
                  </Link>
                </Notice>
              </div>
            )}
            <ChangeList changes={view.changes} busy={busy || view.readOnly} canRevert={!running} onRevert={onRevert} />
            {/* En angosto (teléfono y panel lateral) el botón se queda pegado abajo (diseño .actbar). */}
            {!failed && !running && publishBlock('abajo', 'sticky bottom-[calc(var(--bottom-h)+0.75rem)] z-10 rounded-xl bg-background/90 p-2 backdrop-blur-sm @3xl:hidden')}
          </div>
        </div>
      </div>
    );
  }
  return (
    <div ref={box} className="@container">
      {/* Siempre en la página, para que el lector de pantalla anuncie cuando empieza a publicarse. */}
      <p aria-live="polite" className="sr-only">
        {view.running && outcome?.type !== 'ok' ? 'Publicando tu página…' : ''}
      </p>
      {content}
    </div>
  );
}
