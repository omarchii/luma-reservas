'use client';

import { Check } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { pillText, VIEW_AS_NO_PUBLISH } from '@/lib/publish/messages';
import { cn } from '@/lib/utils';
import { PublishDrawer } from './publish-drawer';
import { usePublish } from './publish-provider';

const PUBLISH_HREF = '/panel/publicar';

// P3 `.pub`: pastilla blanca con borde fino; con cambios, la luz late (glow) y "Publicar" va en carbón
// (--primary), en tierra al pasar el puntero (--primary-hover).
const PILL =
  'relative inline-flex min-h-11 shrink-0 items-center gap-2 overflow-hidden rounded-full bg-surface font-medium whitespace-nowrap shadow-line-ring';
// Solo para la que se toca (botón o enlace), no para la que solo informa en /panel/publicar.
const ACTION =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink motion-safe:transition-transform motion-safe:duration-(--t-press) motion-safe:active:scale-[.97] aria-disabled:opacity-60 aria-disabled:motion-safe:active:scale-100';

/**
 * Arriba a la derecha: "3 cambios sin publicar [Publicar]" (con la luz), "Publicando…" mientras dura o
 * "Todo publicado". En computadora abre el panel lateral de Publicar; en el celular lleva a /panel/publicar.
 * Solo para quien publica: las demás personas no ven nada (P3: la coach no tiene pastilla).
 */
export function PublishPill({ variant }: { variant: 'desktop' | 'phone' }) {
  const { view, reviewOpen, openReview, closeReview } = usePublish();
  const pathname = usePathname();
  if (!view.canPublish) return null;
  const pill = pillText({ count: view.count, running: !!view.running });
  const body = <PillBody pill={pill} count={view.count} compact={variant === 'phone'} action />;
  // `group`: el botón Publicar de adentro se pinta al pasar el puntero, salvo en "Ver como".
  const className = cn(PILL, ACTION, !view.readOnly && 'group', pill.state === 'changes' ? 'pr-1.5 pl-3.5' : 'px-3.5', pill.state === 'done' && 'bg-transparent text-ok shadow-none');

  if (variant === 'phone') {
    const here = pathname === PUBLISH_HREF;
    return (
      <Link href={PUBLISH_HREF} aria-current={here ? 'page' : undefined} aria-label={pill.label} className={cn(className, here && pill.state !== 'done' && 'bg-tint')}>
        {body}
      </Link>
    );
  }

  // En /panel/publicar la revisión ya está en la pantalla: la pastilla solo dice cómo va, sin abrir nada encima.
  if (pathname === PUBLISH_HREF) {
    return (
      <span className={cn(PILL, 'px-3.5', pill.state === 'done' && 'bg-transparent text-ok shadow-none')}>
        <PillBody pill={pill} count={view.count} compact={false} action={false} />
      </span>
    );
  }
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={pill.label}
        // En "Ver como" se puede enfocar y leer por qué no se publica, pero tocarla no hace nada.
        onClick={view.readOnly ? undefined : openReview}
        aria-disabled={view.readOnly || undefined}
        aria-describedby={view.readOnly ? 'publicar-ver-como' : undefined}
        className={className}
      >
        {body}
      </button>
      {view.readOnly && (
        <span id="publicar-ver-como" className="sr-only">
          {VIEW_AS_NO_PUBLISH}
        </span>
      )}
      <PublishDrawer open={reviewOpen && !view.readOnly} onOpenChange={(o) => (o ? openReview() : closeReview())} />
    </>
  );
}

/**
 * El panel lateral de Publicar en computadora, sin la pastilla (respuesta 4 de las dudas de la 3d): lo abren el Inicio
 * y las solicitudes con `openReview`. En «Ver como» no se abre. Quien no publica no lo tiene.
 */
export function PublishReview() {
  const { view, reviewOpen, openReview, closeReview } = usePublish();
  if (!view.canPublish) return null;
  return <PublishDrawer open={reviewOpen && !view.readOnly} onOpenChange={(o) => (o ? openReview() : closeReview())} />;
}

function PillBody({ pill, count, compact, action }: { pill: ReturnType<typeof pillText>; count: number; compact: boolean; action: boolean }) {
  if (pill.state === 'running') {
    return (
      <>
        <span>{pill.text}</span>
        {/* El barrido de luma-progress, pegado abajo de la pastilla. Con movimiento reducido se queda quieto. */}
        <span aria-hidden className="absolute inset-x-3 bottom-1 h-0.5 overflow-hidden rounded-full bg-secondary">
          <span className="luma-progress block h-full w-2/5 rounded-full bg-foreground" />
        </span>
      </>
    );
  }
  if (pill.state === 'done') {
    return (
      <>
        <Check className="size-5" aria-hidden />
        <span>{pill.text}</span>
      </>
    );
  }
  return (
    <>
      <span aria-hidden className="glow size-[9px] shrink-0 rounded-full bg-[var(--hi)]" />
      {/* En el celular solo el número; en computadora la frase completa. El nombre completo va en aria-label. */}
      <span className="tabular-nums">{compact ? count : pill.text}</span>
      {action && (
        <>
          <span className="inline-flex min-h-[2.125rem] items-center rounded-full bg-primary px-3.5 text-primary-foreground motion-safe:transition-colors motion-safe:duration-(--t-base) group-hover:bg-[var(--primary-hover)]">
            Publicar
          </span>
        </>
      )}
    </>
  );
}
