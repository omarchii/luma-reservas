import { cn } from '@/lib/utils';

/** Antetítulo y etiqueta de la línea (.d-et, libre-d.css:4): 12 / 600 / .2em, en mayúsculas y sin raya. */
export const EYEBROW_CLASS = 'font-sans text-xs leading-normal font-semibold tracking-[.2em] text-muted-ink uppercase';

/** El antetítulo, como lo pinta PageHead; también para las cabezas armadas a mano (la solicitud). */
export function Eyebrow({ children, className }: { children: React.ReactNode; className?: string }) {
  return <p className={cn(EYEBROW_CLASS, className)}>{children}</p>;
}

/**
 * El título (libre-d.css:32-33,56-58): 27 en celular (30 en una parte de la barra), 40 en computadora y 32 dentro de
 * `ConLado` con su columna a la vista (él pone --titulo-pc). Para las cabezas armadas a mano, la misma clase.
 */
export const TITULO_PAGINA = 'text-[1.6875rem] leading-[1.1] tracking-[-.025em] lg:text-[length:var(--titulo-pc,2.5rem)]';

/**
 * Encabezado de pantalla (dibujo .d-sal y .d-tit): antetítulo, título en serif con una sola palabra destacada,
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
  parte,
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
  /** Una parte de la barra (Inicio), no una hija: en celular el título va a 30. Cuenta, Avisos y Mi perfil van a 27 (`d-sal2`). */
  parte?: boolean;
}) {
  return (
    <header className={cn('flex flex-col gap-2.5 lg:flex-row lg:items-end lg:justify-between lg:gap-6', className)}>
      <div className="min-w-0">
        {eyebrow && (
          <Eyebrow className={cn(eyebrowPhoneOnly && 'lg:hidden')}>{eyebrow}</Eyebrow>
        )}
        <h1 id={id} tabIndex={id ? -1 : undefined} className={cn(TITULO_PAGINA, 'outline-none', parte && 'max-lg:text-[1.875rem]', eyebrow ? 'mt-1' : undefined, eyebrowPhoneOnly && 'lg:mt-0')}>
          {title}
          {highlight && (
            <>
              {' '}
              <em className="hl">{highlight}</em>
            </>
          )}
          {titleEnd}
        </h1>
        {description && <div className={cn('mt-2 max-w-[37.5rem] text-base leading-[1.45] text-muted-ink', descriptionDesktopOnly && 'max-lg:hidden')}>{description}</div>}
      </div>
      {actions && <div className="mt-1.5 flex max-w-full flex-wrap gap-2.5 lg:mt-0 lg:flex-none [&>*]:max-w-full [&>button]:h-auto [&>button]:min-h-12 [&>button]:whitespace-normal md:[&>button]:min-h-11">{actions}</div>}
    </header>
  );
}
