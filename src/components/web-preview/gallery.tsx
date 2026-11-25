/* eslint-disable @next/next/no-img-element */
// Copia de web/src/components/Gallery.astro (sección "Nuestro Espacio" de Inicio), con los marcos de la entrega original.
// Si cambia (git -C ../web log -1 --format=%h -- src/components/Gallery.astro), revisar esto.
// Mismas clases que el .astro, con md:/lg: → web-md:/web-lg: (ver WebScope), rounded-2xl/3xl →
// rounded-[16px]/[24px], el título en <p className="font-heading"> (no <h2>, para no meterse en los títulos
// del panel), sin id="galeria", una sola foto en vez de srcset y sin la entrada animada (reveal).
import { focusPosition, type Focus } from '@/lib/photos/frame';
import { cn } from '@/lib/utils';
import { type FlashProps, FlashLayer, flashIf, WEB_DESKTOP, WebScope } from './web-scope';

export type WebGallerySlot = { slot: number; alt: string; photoUrl: string | null; focus?: Focus | null };

type Props = {
  slots: readonly WebGallerySlot[];
  viewport?: number;
  className?: string;
  /** changed: espacios que cambiaron, por número ("1", "2", "3"): su foto destella. */
} & FlashProps;

// Las mismas reglas de caja que la web (ver Gallery.astro).
const CHICA = 'h-[200px] web-md:h-[260px]';

export function WebGallery({ slots, viewport = WEB_DESKTOP, changed, flashKey, className }: Props) {
  // Solo los espacios con foto: uno sin foto no deja una caja vacía.
  const conFoto = slots
    .filter((s): s is WebGallerySlot & { photoUrl: string } => !!s.photoUrl)
    .sort((a, b) => a.slot - b.slot);
  const conVertical = conFoto.some((s) => s.slot === 1);
  function caja(slot: number) {
    if (conFoto.length === 1) return 'col-span-2 aspect-[3/2]';
    if (conFoto.length === 2) return conVertical ? 'aspect-[3/4]' : CHICA;
    return slot === 1 ? 'row-span-2' : CHICA;
  }

  return (
    <WebScope viewport={viewport} className={className}>
      <section className="py-16 web-md:py-24 bg-luma-ivory overflow-hidden">
        <div className="container-luma">
          {/* Header */}
          <div className="flex flex-col web-md:flex-row web-md:items-end web-md:justify-between gap-6 mb-12 web-md:mb-16 text-center web-md:text-left">
            <div>
              <p className="section-label mb-4">Nuestro Espacio</p>
              <p className="font-heading text-3xl web-md:text-4xl web-lg:text-5xl font-light text-luma-charcoal leading-[1.1]">
                Un lugar diseñado
                <br className="hidden web-md:block" /> para tu bienestar
              </p>
            </div>
            <p className="text-charcoal-70 max-w-sm">
              Cada detalle de nuestro estudio está pensado para crear un ambiente de calma, enfoque y transformación.
            </p>
          </div>

          {conFoto.length > 0 && (
            <div className="grid grid-cols-2 gap-3 web-md:gap-4">
              {conFoto.map((s) => (
                <div key={s.slot} data-slot={s.slot} className={cn('relative rounded-[16px] web-md:rounded-[24px] overflow-hidden', caja(s.slot))}>
                  <img alt={s.alt} src={s.photoUrl} style={{ objectPosition: focusPosition(s.focus) }} className="absolute inset-0 w-full h-full object-cover" />
                  <FlashLayer on={!!flashIf(changed, String(s.slot))} flashKey={flashKey} />
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </WebScope>
  );
}
