/* eslint-disable @next/next/no-img-element -- la foto y el logo ya salen recortados y comprimidos en public/entrar */
import { Globe } from 'lucide-react';
import { PhotoHero } from '@/components/kit/photo-hero';

const WEB_URL = process.env.NEXT_PUBLIC_WEB_URL || 'https://lumapilates.mx';
const PHOTO = '/entrar/estudio.webp';
/** La misma foto a 800 px, para la franja del celular. */
const PHOTO_PHONE = '/entrar/estudio-800.webp';
const PHOTO_ALT = 'Dos alumnas en clase de reformer frente a los espejos de arco del estudio LÜMA';

/**
 * Armazón de Entrar, Olvidé mi contraseña y Elegir contraseña (diseño 01-entrar).
 * Computadora: la foto del estudio en un marco redondeado a la izquierda (con la frase de la web) y el
 * formulario a la derecha. Celular: la foto es una franja arriba y el formulario sube encima como hoja.
 * El formulario va primero en el código (el lector de pantalla y el Tab llegan antes a él); la foto se
 * acomoda arriba o a la izquierda con `order-first`.
 */
export function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-background lg:grid lg:h-dvh lg:grid-cols-[minmax(0,1fr)_clamp(460px,37vw,580px)] lg:p-3.5">
      <main className="relative z-[1] -mt-7 flex flex-1 justify-center rounded-t-[var(--r-xl)] bg-background px-5 pt-6.5 pb-10 lg:m-0 lg:items-center lg:overflow-y-auto lg:rounded-none lg:p-8">
        <div className="rise w-full max-w-[400px]" style={{ '--i': 1 } as React.CSSProperties}>
          <img
            src="/entrar/logo-luma.svg"
            alt="LÜMA · Pilates, Coffee, Nutrition"
            width={685}
            height={298}
            className="mb-5 -ml-0.5 h-auto w-[118px] lg:mb-10 lg:w-[164px]"
          />
          {children}
        </div>
      </main>

      {/* Celular: franja de foto, decorativa (la misma foto lleva su descripción en computadora). */}
      <div aria-hidden className="relative order-first h-[clamp(140px,24vh,196px)] overflow-hidden bg-rose lg:hidden">
        <img
          src={PHOTO_PHONE}
          srcSet={`${PHOTO_PHONE} 800w, ${PHOTO} 1600w`}
          sizes="100vw"
          alt=""
          fetchPriority="high"
          decoding="async"
          className="settle size-full object-cover object-[50%_16%]"
        />
      </div>

      {/* Computadora: la foto en su marco, con la frase de la web y el enlace a la página. */}
      <div className="relative order-first hidden min-h-0 lg:block">
        <PhotoHero
          src={PHOTO}
          alt={PHOTO_ALT}
          title="Un espacio para sentir, para mover, para"
          highlight="nutrir."
          scrim="low"
          id="auth-foto"
          className="h-full min-h-0! lg:min-h-0! [&>div:last-child]:px-11 [&>div:last-child]:pb-10"
        >
          <p className="flex items-center gap-3 text-sm leading-none font-medium tracking-[.18em] uppercase before:h-px before:w-8 before:bg-current before:opacity-70 before:content-['']">
            Pilates Reformer · Cancún
          </p>
        </PhotoHero>
        <a
          href={WEB_URL}
          target="_blank"
          rel="noopener"
          className="absolute top-5.5 left-5.5 inline-flex min-h-11 items-center gap-2 rounded-full bg-[rgba(255,253,248,.18)] px-4 font-medium text-[#fffdf8] no-underline shadow-[inset_0_0_0_1px_rgba(255,253,248,.4)] backdrop-blur-md transition-colors duration-[var(--t-fast)] outline-none hover:bg-[rgba(255,253,248,.3)] focus-visible:ring-2 focus-visible:ring-[#fffdf8]"
        >
          <Globe aria-hidden className="size-4" />
          {WEB_URL.replace(/^https?:\/\//, '')}
          <span className="sr-only"> (se abre en otra pestaña)</span>
        </a>
      </div>
    </div>
  );
}

/** Título de las pantallas de entrar: antetítulo opcional, título con una palabra destacada y una línea que explica. */
export function AuthHeading({
  eyebrow,
  title,
  highlight,
  titleEnd,
  lead,
  id,
  focusable,
}: {
  eyebrow?: React.ReactNode;
  title: string;
  highlight?: string;
  titleEnd?: string;
  lead?: React.ReactNode;
  id?: string;
  /** El foco llega aquí al cambiar de vista (por ejemplo, al mandar el enlace). */
  focusable?: boolean;
}) {
  return (
    <>
      {eyebrow && <p className="mb-2.5 text-sm leading-[1.2] font-medium tracking-[.16em] text-muted-foreground uppercase">{eyebrow}</p>}
      <h1 id={id} tabIndex={focusable ? -1 : undefined} className="text-4xl outline-none lg:text-[46px]">
        {title}
        {highlight && (
          <>
            {' '}
            <em className="hl">{highlight}</em>
          </>
        )}
        {titleEnd}
      </h1>
      {lead && <p className="mt-2.5 max-w-[56ch] text-[17px] text-muted-foreground">{lead}</p>}
    </>
  );
}
