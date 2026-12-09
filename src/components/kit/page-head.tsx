import { cn } from '@/lib/utils';

/** Antetítulo del kit (.eyebrow): letra chica, espaciada y en mayúsculas. PageHead le agrega la raya. */
export const EYEBROW_CLASS = 'text-sm leading-[1.2] font-medium tracking-[.16em] text-muted-foreground uppercase';

/** El antetítulo con su raya, como lo pinta PageHead; también para las cabezas armadas a mano (la solicitud). */
export function Eyebrow({ children, className }: { children: React.ReactNode; className?: string }) {
  return <p className={cn("flex items-center gap-2.5 before:h-px before:w-7 before:bg-current before:opacity-60 before:content-['']", EYEBROW_CLASS, className)}>{children}</p>;
}

/**
 * Encabezado de pantalla (kit .ph): antetítulo con raya, título en serif con una sola palabra destacada,
 * una línea que explica y, a la derecha en computadora, los botones.
 *
 * El título se arma como `{title} {highlight}{titleEnd}`:
 *   title="Datos del" highlight="estudio"                    → Datos del <em>estudio</em>
 *   title="Tu página está" highlight="al día" titleEnd="."   → Tu página está <em>al día</em>.
 * La palabra destacada va en tierra y sin itálica (em.hl). Sin `highlight`, el título va completo en `title`.
 */
export function PageHead({
  eyebrow,
  title,
  highlight,
  titleEnd,
  description,
  actions,
  id,
  className,
  eyebrowPhoneOnly,
  descriptionDesktopOnly,
}: {
  eyebrow?: React.ReactNode;
  title: string;
  highlight?: string;
  titleEnd?: string;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  /** Id del h1, para mandar el foco ahí después de una acción. */
  id?: string;
  className?: string;
  /** En computadora las migas del armazón dicen dónde estás (D-55): el antetítulo solo va en celular, como `Ajustes` arriba del título en el dibujo, p3-linea.js:42. */
  eyebrowPhoneOnly?: boolean;
  /** La descripción solo en computadora: en celular se quita primero (D-54), sin dejar su margen. */
  descriptionDesktopOnly?: boolean;
}) {
  return (
    <header className={cn('flex flex-col gap-2.5 lg:flex-row lg:items-end lg:justify-between lg:gap-6', className)}>
      <div className="min-w-0">
        {eyebrow && (
          <Eyebrow className={cn(eyebrowPhoneOnly && 'lg:hidden')}>{eyebrow}</Eyebrow>
        )}
        <h1 id={id} tabIndex={id ? -1 : undefined} className={cn('text-[clamp(32px,6.4vw,38px)] outline-none lg:text-[44px]', eyebrow ? 'mt-2.5' : undefined, eyebrowPhoneOnly && 'lg:mt-0')}>
          {title}
          {highlight && (
            <>
              {' '}
              <em className="hl">{highlight}</em>
            </>
          )}
          {titleEnd}
        </h1>
        {description && <div className={cn('mt-2 max-w-[56ch] text-[17px] text-muted-foreground', descriptionDesktopOnly && 'max-lg:hidden')}>{description}</div>}
      </div>
      {actions && <div className="mt-1.5 flex max-w-full flex-wrap gap-2.5 lg:mt-0 lg:flex-none [&>*]:max-w-full [&>button]:h-auto [&>button]:min-h-12 [&>button]:whitespace-normal md:[&>button]:min-h-11">{actions}</div>}
    </header>
  );
}
