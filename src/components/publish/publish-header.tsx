'use client';

import { Lock, Send } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { countText } from '@/lib/publish/messages';
import { PublishDrawer } from './publish-drawer';
import { usePublish } from './publish-provider';
import { Spinner } from './spinner';

/** Arriba del contenido en computadora: cómo está tu página y el botón Publicar. */
export function PublishHeader() {
  const { view } = usePublish();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  // Un enlace dentro del panel ("Volver al inicio", "Describir la foto") lleva a otra pantalla: el panel se cierra.
  const [openedAt, setOpenedAt] = useState(pathname);
  if (pathname !== openedAt) {
    setOpenedAt(pathname);
    if (open) setOpen(false);
  }
  // En /panel/publicar la revisión ya está en la pantalla: el panel lateral no se abre encima.
  const onReview = pathname === '/panel/publicar';
  const status = view.running
    ? 'publicando tus cambios…'
    : view.lastFailed
      ? view.canPublish
        ? 'no se pudo publicar la última vez; tus cambios siguen guardados'
        : 'la última vez no se pudo publicar'
      : view.lastDone
        ? `publicada ${view.lastDone.when}${view.lastDone.by ? `, por ${view.lastDone.by}` : ''}`
        : 'todavía no se ha publicado';
  return (
    <header className="flex min-h-16 flex-wrap items-center gap-4 border-b border-border bg-card px-10 py-3">
      <p className="flex min-w-0 flex-1 items-center gap-3 text-base text-muted-foreground">
        {view.running ? <Spinner className="size-5 border-2" /> : <span aria-hidden className="size-2.5 shrink-0 rounded-full bg-primary" />}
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
              onClick={() => setOpen(true)}
              className={view.count > 0 && !view.running ? 'rounded-full bg-foreground text-background hover:bg-foreground/90' : 'rounded-full'}
              variant={view.count > 0 && !view.running ? 'default' : 'outline'}
            >
              <Send className="size-5" aria-hidden />
              {view.running ? 'Publicando…' : 'Publicar'}
            </Button>
          )}
          <PublishDrawer open={open && !onReview} onOpenChange={setOpen} />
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
