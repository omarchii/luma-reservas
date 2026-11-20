/* eslint-disable @next/next/no-img-element -- las fotos ya salen recortadas y comprimidas del almacén, como en el resto del panel */
import { cn } from '@/lib/utils';

/**
 * Degradado oscuro solo abajo: arriba la foto se ve limpia, sin velo. Siempre el mismo color
 * (rgb 30 22 16). Si una foto clara no deja leer el texto con contraste de 3:1, se usa `scrim="strong"`,
 * que sube la opacidad y empieza un poco antes. Nunca se cambia el color del texto ni el del degradado.
 */
const SCRIMS = {
  normal: 'linear-gradient(180deg, rgba(30, 22, 16, 0) 22%, rgba(30, 22, 16, 0.5) 55%, rgba(30, 22, 16, 0.9) 100%)',
  strong: 'linear-gradient(180deg, rgba(30, 22, 16, 0) 12%, rgba(30, 22, 16, 0.64) 45%, rgba(30, 22, 16, 0.95) 100%)',
} as const;

/**
 * Portada con foto (kit .hero): foto a todo color y, abajo, antetítulo, título en Fraunces (font-photo)
 * con la palabra destacada en itálica tierra clara (--em-photo), y lo que vaya en `children` (texto, botones).
 * El título se arma como `{title} {highlight}{titleEnd}`, igual que en PageHead.
 */
export function PhotoHero({
  src,
  alt,
  eyebrow,
  title,
  highlight,
  titleEnd,
  children,
  scrim = 'normal',
  level = 2,
  id,
  className,
}: {
  src: string;
  alt: string;
  eyebrow?: React.ReactNode;
  title: string;
  highlight?: string;
  titleEnd?: string;
  children?: React.ReactNode;
  scrim?: keyof typeof SCRIMS;
  level?: 1 | 2;
  /** Id del título; la sección queda nombrada por él. */
  id?: string;
  className?: string;
}) {
  const Heading = level === 1 ? 'h1' : 'h2';
  return (
    <section
      aria-labelledby={id}
      className={cn(
        'relative isolate flex min-h-[440px] items-end overflow-hidden rounded-[var(--r-xl)] bg-rose text-[#fffdf8] lg:min-h-[420px] [&_:focus-visible]:outline-[#fffdf8]',
        className,
      )}
    >
      <img src={src} alt={alt} className="absolute inset-0 -z-10 size-full object-cover object-[50%_30%]" />
      <div aria-hidden className="absolute inset-0 -z-10" style={{ background: SCRIMS[scrim] }} />
      <div className="flex w-full flex-col items-start gap-3 px-5 py-6 lg:px-10 lg:py-9">
        {eyebrow && <p className="text-sm leading-[1.2] font-medium tracking-[.16em] uppercase">{eyebrow}</p>}
        <Heading id={id} className="font-photo max-w-[16ch] text-[32px] lg:text-[40px]">
          {title}
          {highlight && (
            <>
              {' '}
              <em className="hl">{highlight}</em>
            </>
          )}
          {titleEnd}
        </Heading>
        {children && <div className="flex max-w-[44ch] flex-col items-start gap-3 text-[rgba(255,253,248,.92)]">{children}</div>}
      </div>
    </section>
  );
}
