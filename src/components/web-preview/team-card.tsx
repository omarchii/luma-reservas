/* eslint-disable @next/next/no-img-element */
// Copia de web/src/components/nosotras/ConoceAlEquipo.astro @ 88aec53 (una tarjeta del carrusel).
// Si el .astro cambia (git -C ../web log -1 --format=%h -- src/components/nosotras/ConoceAlEquipo.astro), revisar esto.
// Mismas clases que el .astro, con estos cambios: md: → web-md: (ver WebScope), vw → var(--web-vw),
// rounded-3xl → rounded-[24px], el nombre va en <p> (no <h3>) para no meterse en los títulos del panel,
// y sin el zoom ni el aparecer de la bio al pasar el ratón.
import type { CSSProperties } from 'react';
import { FlashLayer, flashIf, WEB_DESKTOP, WEB_PHONE, WebScope } from './web-scope';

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
  /** Texto del pie. Sin él sale el aviso de "así se verá"; null = sin pie. */
  caption?: string | null;
  /** Descripción de la foto para lectores de pantalla. Sin ella, la de la web. */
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
  /** Campos que cambiaron: destellan. */
  changed?: readonly TeamCardField[];
};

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
  photoAlt,
  size = 'desktop',
  viewport,
  showBio = true,
  index = 0,
  changed,
}: Props) {
  const trimmedBio = bio.trim();
  const shownName = name.trim() || 'Su nombre';
  const vp = viewport ?? (size === 'phone' ? WEB_PHONE : WEB_DESKTOP);
  // Computadora sin ventana dada: 300 px fijos (lo que mide en una pantalla de unos 1366 px).
  const fixed: CSSProperties | undefined = viewport === undefined && size === 'desktop' ? { width: 300 } : undefined;
  return (
    <figure className="flex flex-col gap-4">
      {/* El fondo de la sección (bg-luma-luz); el margen es del panel. */}
      <WebScope viewport={vp} className="w-fit max-w-full rounded-[24px] bg-luma-luz p-[16px]">
        <div
          className="group max-w-full flex-shrink-0 w-[calc(var(--web-vw)*80)] web-sm:w-[calc(var(--web-vw)*45)] web-md:w-[calc(var(--web-vw)*30)] web-lg:w-[calc(var(--web-vw)*22)] snap-center"
          style={fixed}
        >
          <div className="instructor-card relative aspect-[3/4] rounded-[24px] overflow-hidden mb-3">
            {photoUrl ? (
              <img
                src={photoUrl}
                alt={photoAlt ?? `${shownName} — ${role.trim()} en LÜMA Pilates`}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className={`w-full h-full ${CARD_COLORS[index % CARD_COLORS.length]}`} />
            )}
            <FlashLayer on={!!flashIf(changed, 'photo')} />
            {showBio && trimmedBio && (
              <div className="instructor-overlay absolute inset-0 flex items-end p-4 web-md:p-6 rounded-[inherit] bg-[linear-gradient(to_top,rgba(44,44,44,0.9)_0%,rgba(44,44,44,0.7)_50%,transparent_100%)]">
                <p className={`text-white/90 text-xs web-md:text-sm leading-relaxed line-clamp-5 ${flashIf(changed, 'bio') ?? ''}`}>
                  {trimmedBio}
                </p>
              </div>
            )}
          </div>
          <p className={`font-heading text-xl web-md:text-2xl text-luma-charcoal mb-0.5 ${flashIf(changed, 'name') ?? ''}`}>{shownName}</p>
          <p className={`text-luma-tierra-deep font-medium text-sm mb-0.5 ${flashIf(changed, 'role') ?? ''}`}>{role.trim()}</p>
          <p className={`text-charcoal-70 text-xs uppercase tracking-wider ${flashIf(changed, 'certification') ?? ''}`}>{certification.trim()}</p>
        </div>
      </WebScope>
      {caption !== null && (
        <figcaption className="text-base text-muted-foreground">
          {caption ?? 'Así se verá en tu página. Allá la bio aparece sobre la foto al tocarla o al pasar el ratón.'}
        </figcaption>
      )}
    </figure>
  );
}
