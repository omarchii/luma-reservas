import { gallerySlotOf, isHomeGallery } from '@/lib/gallery/slots';
import type { ChangeTarget } from './diff';

const AREA_PATH = { equipo: '/nosotras#equipo', galeria: '/#galeria', contacto: '/contacto', inicio: '/', clases: '/clases', nosotras: '/nosotras' } as const;

function areaOf(t: ChangeTarget): keyof typeof AREA_PATH {
  if (t.kind === 'gallery') return isHomeGallery(t.slot) ? 'galeria' : (gallerySlotOf(t.slot)?.page ?? 'inicio');
  if (t.kind === 'setting') {
    // El Instagram y el enlace para reservar salen en el encabezado y el pie de todas las páginas, no solo en contacto.
    return t.key === 'redes' || t.key === 'reservas' ? 'inicio' : 'contacto';
  }
  return 'equipo'; // member, visible y order
}

/** Dónde se ve lo que se publicó. Si tocó varias áreas (o ninguna), el inicio. */
export function pagePath(targets: readonly ChangeTarget[]): string {
  const areas = new Set(targets.map(areaOf));
  return areas.size === 1 ? AREA_PATH[[...areas][0]] : '/';
}
