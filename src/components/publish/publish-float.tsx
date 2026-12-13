'use client';

import { CircleAlert, RotateCcw, X } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { usePublish } from './publish-provider';
import { Aro } from './spinner';

// Sobre lo que va abajo en el celular (--bottom-h, globals.css), con 0.75rem de aire. Debajo de la barra (z-30).
const PLACE = 'fixed inset-x-3 bottom-[calc(var(--bottom-h)+0.75rem)] z-20 rounded-2xl p-4 shadow-lg lg:hidden';

/**
 * Qué tarjeta flotante se ve en el teléfono, si alguna. El armazón lo usa para dejar espacio abajo
 * y que la tarjeta no tape el final de la pantalla.
 */
export function useFloatCard(): 'running' | 'fail' | null {
  const pathname = usePathname();
  const { view, outcome } = usePublish();
  // En la página de publicar el estado ya se ve completo. Quien no publica no sigue la publicación.
  if (pathname === '/panel/publicar' || !view.canPublish) return null;
  if (view.running) return 'running';
  if (outcome?.type === 'fail') return 'fail';
  return null;
}

/** En el teléfono, sobre la barra de abajo: "Publicando…" mientras dura, o el error con Reintentar. */
export function PublishFloat() {
  const { view, clearOutcome, publish, busy } = usePublish();
  const card = useFloatCard();
  return (
    <>
      {/* Siempre en la página (solo en el teléfono), para que el lector de pantalla anuncie cuando empieza. */}
      <p aria-live="polite" className="sr-only lg:hidden">
        {card === 'running' ? 'Publicando tu página…' : ''}
      </p>
      {card === 'running' && (
        <div className={`${PLACE} flex flex-wrap items-center gap-3 border border-border bg-card`}>
          <Aro className="size-6" />
          <div className="min-w-0 flex-1 leading-tight">
            <p className="font-medium">Publicando tu página…</p>
            <p className="text-base text-muted-foreground">Toma un par de minutos. Sigue trabajando.</p>
          </div>
          <div aria-hidden className="h-2 basis-full overflow-hidden rounded-full bg-secondary">
            <div className="luma-progress h-full w-2/5 rounded-full bg-foreground" />
          </div>
        </div>
      )}
      {card === 'fail' && (
        <div role="alert" className={`${PLACE} flex flex-wrap items-center gap-3 border border-destructive/30 bg-[color-mix(in_oklab,var(--destructive)_10%,var(--background))]`}>
          <CircleAlert className="size-6 shrink-0 text-destructive" aria-hidden />
          <div className="min-w-0 flex-1 leading-tight">
            <p className="font-medium">No se pudo publicar</p>
            {view.count > 0 && <p className="text-base">Tus cambios siguen aquí.</p>}
          </div>
          <button type="button" onClick={clearOutcome} aria-label="Ocultar este aviso" className="flex size-12 items-center justify-center rounded-full hover:bg-destructive/10">
            <X className="size-5" aria-hidden />
          </button>
          <Button size="lg" className="basis-full rounded-full bg-destructive text-white hover:bg-destructive/90" disabled={busy} onClick={() => void publish()}>
            <RotateCcw className="size-5" aria-hidden />
            Reintentar
          </Button>
        </div>
      )}
    </>
  );
}
