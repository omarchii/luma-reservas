/* eslint-disable @next/next/no-img-element */
// Copia de web/src/components/nosotras/ConoceAlEquipo.astro @ 88aec53 (una tarjeta del carrusel).
// Si el .astro cambia (git -C ../web log -1 --format=%h -- src/components/nosotras/ConoceAlEquipo.astro), revisar esto.
// Mismas clases que el .astro, con estos cambios: md: → web-md: (ver WebScope), vw → var(--web-vw),
// rounded-3xl → rounded-[24px], el nombre va en <p> (no <h3>) para no meterse en los títulos del panel,
// y sin el zoom ni el aparecer de la bio al pasar el ratón.
import type { CSSProperties } from 'react';
import { cn } from '@/lib/utils';
import { type FlashProps, FlashLayer, flashIf, flashKeyOf, WEB_DESKTOP, WEB_PHONE, WebScope } from './web-scope';

/** Campos que pueden destellar en `changed`. */
export type TeamCardField = 'name' | 'role' | 'certification' | 'bio' | 'photo';

// cardColor() de web/src/data/estudio.ts: el fondo de la tarjeta sin foto se alterna por posición.
const CARD_COLORS = ['bg-luma-sand', 'bg-luma-brisa', 'bg-luma-arcilla'] as const;

type Props = {
  name: string;
  role: string;
  certification: string;
  bio: string;
  photoUrl: string | null;
  /** Texto del pie. Sin él sale el aviso de "así se verá"; null = sin pie. Si la bio se ve, se le agrega la nota de la bio. */
  caption?: string | null;
  /** Descripción de la foto para lectores de pantalla. Sin ella, vacía: la vista previa ya es un grupo con nombre. */
  photoAlt?: string;
  /** Computadora (300 px de ancho) o teléfono (el ancho de la web en una pantalla de 390 px). */
  size?: 'desktop' | 'phone';
  /**
   * Ancho de la ventana simulada. Si se da, la tarjeta mide lo que en la web (80vw / 45vw / 30vw / 22vw)
   * en vez de los 300 px fijos de computadora. Para comparar con la web a un ancho exacto.
   */
  viewport?: number;
  /** false = la bio no se ve (como en la web en computadora hasta pasar el ratón). */
  showBio?: boolean;
  /** Lugar en el carrusel: decide el color de fondo cuando no hay foto. */
  index?: number;
  /** Tarjeta chica (como mucho 260 px de ancho), para confirmaciones donde la tarjeta no es lo principal. */
  small?: boolean;
  /**
   * En la tarjeta blanca del panel y a todo el ancho de su columna (b5h-card y b5h-cf, p5-linea.css:352-354: relleno 16,
   * radio 24, sombra; foto con radio 16 y 10 abajo). Para la ficha; sin esto, sobre el fondo de la sección de la web.
   */
  enTarjeta?: boolean;
} & FlashProps<TeamCardField>;

const BIO_NOTE = 'Allá la presentación aparece sobre la foto al tocarla o al pasar el ratón.';

/**
 * La tarjeta del equipo tal como se ve en lumapilates.mx (página Nosotras). En la web la bio aparece al
 * pasar el ratón o tocar la foto; aquí queda siempre a la vista y el pie lo explica.
 */
export function WebTeamCard({
  name,
  role,
  certification,
  bio,
  photoUrl,
  caption,
  photoAlt = '',
  size = 'desktop',
  viewport,
  showBio = true,
  index = 0,
  small = false,
  enTarjeta = false,
  changed,
  flashKey,
}: Props) {
  const trimmedBio = bio.trim();
  const shownName = name.trim() || 'Su nombre';
  const vp = viewport ?? (size === 'phone' ? WEB_PHONE : WEB_DESKTOP);
  // Computadora sin ventana dada: 300 px fijos (lo que mide en una pantalla de unos 1366 px).
  // La nota de la bio va siempre que la bio se muestre; con un pie propio se agrega al final.
  const shownCaption =
    caption === undefined ? `Así se verá en tu página. ${BIO_NOTE}` : caption !== null && showBio && !caption.includes(BIO_NOTE) ? `${caption} ${BIO_NOTE}` : caption;
  const fk = (field: TeamCardField) => flashKeyOf(changed, field, flashKey);
  const fixed: CSSProperties | undefined = viewport === undefined && size === 'desktop' ? { width: 300 } : undefined;
  return (
    // Nunca más ancha que donde va: los 300 son su tope.
    <figure className="flex max-w-full min-w-0 flex-col gap-4">
      {/* El fondo de la sección (bg-luma-luz); el margen es del panel. */}
      <WebScope viewport={vp} className={cn('rounded-[24px] p-[16px]', enTarjeta ? 'w-full bg-surface shadow-card' : cn('bg-luma-luz', small ? 'w-[min(70vw,260px)]' : 'w-fit max-w-full'))}>
        <div
          className="group max-w-full flex-shrink-0 w-[calc(var(--web-vw)*80)] web-sm:w-[calc(var(--web-vw)*45)] web-md:w-[calc(var(--web-vw)*30)] web-lg:w-[calc(var(--web-vw)*22)] snap-center"
          style={small || enTarjeta ? { width: '100%' } : fixed}
        >
          <div className={cn('instructor-card relative aspect-[3/4] overflow-hidden', enTarjeta ? 'mb-[10px] rounded-[16px]' : 'mb-3 rounded-[24px]')}>
            {photoUrl ? (
              <img
                src={photoUrl}
                alt={photoAlt}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className={`w-full h-full ${CARD_COLORS[index % CARD_COLORS.length]}`} />
            )}
            <FlashLayer on={!!flashIf(changed, 'photo')} flashKey={flashKey} />
            {showBio && trimmedBio && (
              <div className="instructor-overlay absolute inset-0 flex items-end p-4 web-md:p-6 rounded-[inherit] bg-[linear-gradient(to_top,rgba(44,44,44,0.9)_0%,rgba(44,44,44,0.7)_50%,transparent_100%)]">
                <p key={fk('bio')} className={cn('text-white/90 text-xs web-md:text-sm leading-relaxed line-clamp-5', flashIf(changed, 'bio'))}>
                  {trimmedBio}
                </p>
              </div>
            )}
          </div>
          <p key={fk('name')} className={cn('font-heading text-xl web-md:text-2xl text-luma-charcoal mb-0.5', flashIf(changed, 'name'))}>{shownName}</p>
          <p key={fk('role')} className={cn('text-luma-tierra-deep font-medium text-sm mb-0.5', flashIf(changed, 'role'))}>{role.trim()}</p>
          <p key={fk('certification')} className={cn('text-charcoal-70 text-xs uppercase tracking-wider', flashIf(changed, 'certification'))}>{certification.trim()}</p>
        </div>
      </WebScope>
      {shownCaption !== null && <figcaption className="text-base text-muted-foreground">{shownCaption}</figcaption>}
    </figure>
  );
}
