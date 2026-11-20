/* eslint-disable @next/next/no-img-element -- las fotos ya salen recortadas y comprimidas del almacén, como en el resto del panel */
import { cn } from '@/lib/utils';

/**
 * Degradado oscuro solo abajo: el borde de arriba de la foto queda limpio, sin velo. El color es siempre
 * el mismo (rgb 30 22 16) y el de los textos también: la palabra destacada va en --em-photo (#b2665a),
 * regla fija de la marca que nunca se cambia. Lo único que se ajusta es la fuerza del degradado.
 *
 * - normal: desde el 42 % de alto ya va a 0.68, así el texto chico (antetítulo, children, marfil al 92 %)
 *   tiene al menos 4.5:1 aunque la foto sea blanca. Sirve para las fotos del estudio, que son de tono medio.
 * - strong: para fotos claras, donde la palabra destacada (tierra sobre un fondo poco oscuro) no llega
 *   a 3:1; oscurece más y antes (0.94 a la mitad).
 * - low: para portadas altas (la foto de Entrar), donde el texto ocupa solo el último tercio: la mitad de
 *   arriba queda sin velo y el degradado llega a 0.84 al pie, donde va el texto chico.
 */
const SCRIMS = {
  normal: 'linear-gradient(180deg, rgba(30, 22, 16, 0) 8%, rgba(30, 22, 16, 0.68) 42%, rgba(30, 22, 16, 0.9) 100%)',
  low: 'linear-gradient(180deg, rgba(30, 22, 16, 0) 50%, rgba(30, 22, 16, 0.36) 72%, rgba(30, 22, 16, 0.84) 100%)',
  strong: 'linear-gradient(180deg, rgba(30, 22, 16, 0) 0%, rgba(30, 22, 16, 0.8) 30%, rgba(30, 22, 16, 0.94) 55%, rgba(30, 22, 16, 0.96) 100%)',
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
      {/* Capas en orden normal (sin z-index negativo): así los revisores de contraste ven que el texto va sobre la foto. */}
      <img src={src} alt={alt} fetchPriority="high" decoding="async" className="absolute inset-0 size-full object-cover object-[50%_30%]" />
      <div aria-hidden className="absolute inset-0" style={{ background: SCRIMS[scrim] }} />
      <div className="relative flex w-full flex-col items-start gap-3 px-5 py-6 lg:px-10 lg:py-9">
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
