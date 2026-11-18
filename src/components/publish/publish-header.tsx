'use client';

import { Lock, Send } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { countText, VIEW_AS_NO_PUBLISH, whenByText } from '@/lib/publish/messages';
import { PublishDrawer } from './publish-drawer';
import { usePublish } from './publish-provider';
import { Spinner } from './spinner';

/** Arriba del contenido en computadora: cómo está tu página y el botón Publicar. */
export function PublishHeader() {
  const { view, reviewOpen, openReview, closeReview } = usePublish();
  const pathname = usePathname();
  // En /panel/publicar la revisión ya está en la pantalla: el panel lateral no se abre encima.
  const onReview = pathname === '/panel/publicar';
  // Quien no publica no consulta cada pocos segundos: no se le dice "publicando" (quedaría desactualizado).
  const running = view.canPublish && view.running;
  const status = running
    ? 'publicando tus cambios…'
    : view.lastFailed
      ? view.canPublish && view.count > 0
        ? 'no se pudo publicar la última vez; tus cambios siguen guardados'
        : 'la última vez no se pudo publicar'
      : view.lastDone
        ? `publicada ${whenByText(view.lastDone.when, view.lastDone.by)}`
        : 'todavía no se ha publicado';
  return (
    <header className="flex min-h-16 flex-wrap items-center gap-4 border-b border-border bg-card px-10 py-3">
      <p className="flex min-w-0 flex-1 items-center gap-3 text-base text-muted-foreground">
        {running ? <Spinner className="size-5 border-2" /> : <span aria-hidden className="size-2.5 shrink-0 rounded-full bg-primary" />}
        <span>
          <strong className="font-medium text-foreground">Tu página</strong> · {status}
        </span>
      </p>
      {view.canPublish ? (
        <>
          <span className="rounded-full bg-muted px-4 py-1.5 text-base font-medium">{view.count === 0 ? 'Todo publicado' : countText(view.count)}</span>
          {!onReview && (
            <Button
              size="lg"
              aria-haspopup="dialog"
              onClick={openReview}
              disabled={view.readOnly}
              aria-describedby={view.readOnly ? 'publicar-ver-como' : undefined}
              className={view.count > 0 && !view.running && !view.readOnly ? 'rounded-full bg-foreground text-background hover:bg-foreground/90' : 'rounded-full'}
              variant={view.count > 0 && !view.running && !view.readOnly ? 'default' : 'outline'}
            >
              <Send className="size-5" aria-hidden />
              {view.running ? 'Publicando…' : 'Publicar'}
            </Button>
          )}
          {view.readOnly && (
            <p id="publicar-ver-como" className="basis-full text-right text-base text-muted-foreground">
              {VIEW_AS_NO_PUBLISH}
            </p>
          )}
          <PublishDrawer open={reviewOpen && !onReview && !view.readOnly} onOpenChange={(o) => (o ? openReview() : closeReview())} />
        </>
      ) : view.count > 0 ? (
        <p className="flex items-center gap-2 text-base text-muted-foreground">
          <Lock className="size-4" aria-hidden />
          {countText(view.count)} · Una dueña los publica
        </p>
      ) : null}
    </header>
  );
}
