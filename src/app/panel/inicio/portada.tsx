'use client';

import { ArrowRight, Check, ExternalLink } from 'lucide-react';
import Link from 'next/link';
import { PhotoHero } from '@/components/kit/photo-hero';
import { Pill } from '@/components/kit/pill';
import { usePublish } from '@/components/publish/publish-provider';
import { buttonVariants } from '@/components/ui/button';
import { countText, LAST_PUBLISH_FAILED, LAST_PUBLISH_FAILED_SHORT, VIEW_AS_NO_PUBLISH, whenByText } from '@/lib/publish/messages';
import { SITE_HOST, SITE_URL } from '@/lib/site-url';
import { cn } from '@/lib/utils';

/** La misma foto del estudio que Entrar (public/entrar): horizontal, de tono medio y siempre la misma. */
const PHOTO = '/entrar/estudio.webp';
const PHOTO_ALT = 'Dos alumnas en clase de reformer frente a los espejos de arco del estudio LÜMA';

// Botones sobre la foto (kit .btn.light y .btn.glass). El halo del cursor no sale si el botón está apagado (aria-disabled).
const LIGHT = cn(
  buttonVariants({ size: 'lg' }),
  'bg-[#fffdf8] text-[#2c2c2c] not-disabled:not-aria-busy:hover:bg-white not-aria-disabled:hover:shadow-[0_0_0_4px_rgba(255,255,255,.28)] focus-visible:ring-[#fffdf8] focus-visible:ring-offset-transparent',
);
const GLASS = cn(
  buttonVariants({ size: 'lg' }),
  'bg-[rgba(255,253,248,.16)] text-[#fffdf8] shadow-[inset_0_0_0_1px_rgba(255,253,248,.5)] backdrop-blur-[10px] not-disabled:not-aria-busy:hover:bg-[rgba(255,253,248,.28)] focus-visible:ring-[#fffdf8] focus-visible:ring-offset-transparent',
);
const ACTS = 'mt-1.5 flex w-full flex-wrap gap-2.5 [&>*]:flex-auto lg:[&>*]:flex-none';
// La pastilla va dentro del antetítulo de la portada (mayúsculas espaciadas): se le quita eso.
const PILL = 'tracking-normal normal-case';

function SeePage() {
  return (
    <a href={SITE_URL} target="_blank" rel="noopener" className={GLASS}>
      Ver mi página
      <ExternalLink className="size-4" aria-hidden />
      <span className="sr-only">(se abre en otra pestaña)</span>
    </a>
  );
}

/**
 * Portada de Inicio para quien publica: la foto del estudio y cómo va la página (cambios esperando, al día
 * o publicándose). En computadora "Revisar y publicar" abre el panel lateral; en el teléfono, la pantalla.
 */
export function Portada({ className }: { className?: string }) {
  const { view, openReview } = usePublish();
  const common = { src: PHOTO, alt: PHOTO_ALT, id: 'portada-t', className: cn('rise', className) } as const;

  if (view.running) {
    return (
      <PhotoHero {...common} title="Tu página se está" highlight="publicando" titleEnd="…">
        <p>Tarda unos minutos. Puedes seguir con lo tuyo; aquí verás cuando termine.</p>
      </PhotoHero>
    );
  }

  if (view.count === 0) {
    const text = view.lastFailed
      ? LAST_PUBLISH_FAILED_SHORT
      : view.lastDone
        ? `Se publicó ${whenByText(view.lastDone.when, view.lastDone.by)}. Todo lo que ves aquí ya está en ${SITE_HOST}.`
        : `Todo lo que ves aquí ya está en ${SITE_HOST}.`;
    return (
      <PhotoHero
        {...common}
        eyebrow={
          <Pill className={cn(PILL, 'bg-[#fffdf8] text-[#2c2c2c]')}>
            <Check className="size-4" aria-hidden />
            Al día
          </Pill>
        }
        title="Tu página está"
        highlight="al día"
        titleEnd="."
      >
        <p>{text}</p>
        <div className={ACTS}>
          <SeePage />
        </div>
      </PhotoHero>
    );
  }

  return (
    <PhotoHero
      {...common}
      eyebrow={
        <Pill className={cn(PILL, 'bg-[var(--hi)] text-[var(--on-hi)]')}>
          <span aria-hidden className="size-2 rounded-full bg-current" />
          {countText(view.count)}
        </Pill>
      }
      title="Tu página tiene cambios"
      highlight="esperando"
      titleEnd="."
    >
      <p>{view.lastFailed ? LAST_PUBLISH_FAILED : `Ya están guardados. Saldrán en ${SITE_HOST} cuando los publiques.`}</p>
      {view.readOnly ? (
        // "Ver como": se ve la portada; el botón va apagado (aria-disabled, sigue al alcance del Tab) y dice por qué.
        <div className="flex flex-col gap-2">
          <button type="button" aria-disabled="true" aria-describedby="inicio-ver-como" className={cn(LIGHT, 'cursor-not-allowed opacity-60 not-disabled:not-aria-busy:hover:bg-[#fffdf8] active:scale-100')}>
            Revisar y publicar
          </button>
          <p id="inicio-ver-como">{VIEW_AS_NO_PUBLISH}</p>
        </div>
      ) : (
        <div className={ACTS}>
          {/* Computadora: abre el panel lateral, como la pastilla de arriba. Teléfono: la pantalla de revisión. */}
          <button type="button" aria-haspopup="dialog" onClick={openReview} className={cn(LIGHT, 'hidden lg:inline-flex')}>
            Revisar y publicar
            <ArrowRight aria-hidden />
          </button>
          <Link href="/panel/publicar" className={cn(LIGHT, 'lg:hidden')}>
            Revisar y publicar
            <ArrowRight aria-hidden />
          </Link>
          <SeePage />
        </div>
      )}
    </PhotoHero>
  );
}
