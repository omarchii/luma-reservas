'use client';

import { Check, CircleAlert, Clock, ExternalLink, Info, Send, Undo2 } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useRef } from 'react';
import { Notice } from '@/components/kit/notice';
import { PageHead } from '@/components/kit/page-head';
import { Button, buttonVariants } from '@/components/ui/button';
import { invalidSettingsMessage, LAST_PUBLISH_FAILED, publishButtonText, reviewTitle, VIEW_AS_NO_PUBLISH } from '@/lib/publish/messages';
import type { ChangeView } from '@/lib/publish/view-types';
import { SITE_URL } from '@/lib/site-url';
import { joinEs } from '@/lib/text';
import { cn } from '@/lib/utils';
import { ChangeList } from './change-list';
import { usePublish } from './publish-provider';
import { Done, Failed, Publishing, SummaryCard, UpToDate } from './publish-states';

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

/** "Vas a publicar": la usan la página /panel/publicar (teléfono) y el panel lateral (computadora). */
function useStickyHeight() {
  const stop = useRef<(() => void) | null>(null);
  useEffect(() => () => stop.current?.(), []);
  return useCallback((el: HTMLDivElement | null) => {
    stop.current?.();
    stop.current = null;
    if (!el) return;
    const root = document.documentElement;
    const apply = () => {
      if (el.offsetHeight === 0) root.style.removeProperty('--sticky-h');
      else root.style.setProperty('--sticky-h', `${el.offsetHeight + 12}px`);
    };
    apply();
    const ro = new ResizeObserver(apply);
    ro.observe(el);
    stop.current = () => {
      ro.disconnect();
      root.style.removeProperty('--sticky-h');
    };
  }, []);
}

export function PublishReview() {
  const { view, busy, outcome, clearOutcome, publish, revert, registerReview } = usePublish();
  useEffect(() => registerReview(), [registerReview]);

  // Después de regresar un cambio, el foco pasa a la tarjeta siguiente (o a la anterior, o al resumen).
  const box = useRef<HTMLDivElement>(null);
  const intro = useRef<HTMLHeadingElement>(null);
  const upToDate = useRef<HTMLHeadingElement>(null);
  const pendingFocus = useRef<{ gone: string; next: string | null } | null>(null);
  // La última falla que ya se anunció: si la tarjeta de error se vuelve a montar, no se roba el foco.
  const seenFailure = useRef<object | null>(null);
  const claimFailure = useCallback((f: object) => {
    if (seenFailure.current === f) return false;
    seenFailure.current = f;
    return true;
  }, []);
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
  // Una foto sin descripción no detiene la publicación (sale como decorativa); un dato del estudio que no sirve, sí.
  const blocked = invalid.length > 0;
  const failure = outcome?.type === 'fail' ? outcome : null;
  const failed = !!failure;
  const disabled = busy || blocked || view.readOnly;
  const names = [...new Set(view.changes.flatMap((c) => (c.who ? [c.who] : [])))];

  // Va en dos lugares (al costado en ancho, pegado abajo en angosto) y solo uno se ve: cada uno con su nota.
  // Los avisos (sonner) van arriba del botón pegado: su alto queda en --sticky-h mientras se ve en angosto.
  const stickyBar = useStickyHeight();
  const publishBlock = (where: string, className: string, ref?: React.Ref<HTMLDivElement>) => (
    <div ref={ref} className={cn('flex flex-col gap-2', className)}>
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
  if (outcome?.type === 'ok') content = <Done items={outcome.items} when={outcome.when} path={outcome.path} onBack={clearOutcome} />;
  else if (view.count === 0 && !view.running) {
    content = (
      <div className="flex flex-col gap-6">
        {failure && <Failed view={view} failure={failure} claim={claimFailure} disabled={busy || view.readOnly} onRetry={() => void publish()} />}
        <UpToDate view={view} ref={upToDate} />
      </div>
    );
  } else {
    const running = view.running;
    content = (
      <div className="flex flex-col gap-5 @3xl:gap-6">
        {/* La falla va arriba de todo (diseño: .alert.err antes del resumen y la lista). */}
        {failure && <Failed view={view} failure={failure} claim={claimFailure} disabled={disabled} onRetry={() => void publish()} />}
        <div className="flex flex-col gap-5 @3xl:grid @3xl:grid-cols-[minmax(0,1fr)_340px] @3xl:items-start @3xl:gap-6">
          {/* En angosto el resumen va primero (diseño: .aside con order -1); en ancho, a la derecha. */}
          <aside className="flex flex-col gap-4 @3xl:sticky @3xl:top-6 @3xl:order-2">
            {running ? (
              <Publishing startedAt={running.startedAt} />
            ) : (
              <SummaryCard>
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
                <a href={SITE_URL} target="_blank" rel="noopener" className={cn(buttonVariants({ variant: 'link' }), 'gap-1.5 self-center')}>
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
                <Notice tone="info" icon={Info}>
                  <p>
                    {missing === 1 ? '1 foto de la galería no tiene descripción y saldrá como decorativa.' : `${missing} fotos de la galería no tienen descripción y saldrán como decorativas.`} Puedes publicar así.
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
            {!failed && !running && publishBlock('abajo', 'sticky bottom-[calc(var(--bottom-h)+0.75rem)] z-10 rounded-xl bg-background/90 p-2 backdrop-blur-sm @3xl:hidden', stickyBar)}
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
