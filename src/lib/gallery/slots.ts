// Sin dependencias del servidor: lo usan también la comparación de "Vas a publicar" y el recortador.

export const GALLERY_PAGES = [
  { key: 'inicio', label: 'Inicio', path: '/' },
  { key: 'clases', label: 'Clases', path: '/clases' },
  { key: 'nosotras', label: 'Nosotras', path: '/nosotras' },
  { key: 'contacto', label: 'Contacto', path: '/contacto' },
] as const;
export type GalleryPage = (typeof GALLERY_PAGES)[number]['key'];

/**
 * Los 13 lugares con foto de la página. El número no cambia (es la fila guardada): 1 a 3 son los de siempre.
 * `aspect` es la forma en computadora y `mobile` la del celular (null = la misma en los dos).
 * `minWidth`: lo mínimo del recorte de computadora, para que no se vea borrosa. `wide`: ocupa todo el ancho, así que
 * su versión grande se guarda más grande. Las formas son las de web/src (medidas el 2026-11-24).
 */
export const GALLERY_SLOTS = [
  { slot: 4, page: 'inicio', purpose: 'lugar_4', label: 'Nuestra filosofía', aspect: 12 / 7, mobile: 7 / 5, minWidth: 1200, wide: true },
  { slot: 5, page: 'inicio', purpose: 'lugar_5', label: 'Nuestras clases', aspect: 3 / 4, mobile: null, minWidth: 900, wide: false },
  { slot: 1, page: 'inicio', purpose: 'lugar_1', label: 'Galería, la grande', aspect: 1 / 2, mobile: 2 / 5, minWidth: 800, wide: false },
  { slot: 2, page: 'inicio', purpose: 'lugar_2', label: 'Galería, arriba', aspect: 1, mobile: 5 / 6, minWidth: 800, wide: false },
  { slot: 3, page: 'inicio', purpose: 'lugar_3', label: 'Galería, abajo', aspect: 1, mobile: 5 / 6, minWidth: 800, wide: false },
  { slot: 6, page: 'inicio', purpose: 'lugar_6', label: 'Cierre', aspect: 2, mobile: 16 / 9, minWidth: 1600, wide: true },
  { slot: 7, page: 'clases', purpose: 'lugar_7', label: 'Portada', aspect: 16 / 7, mobile: 16 / 10, minWidth: 1600, wide: true },
  { slot: 8, page: 'clases', purpose: 'lugar_8', label: 'Nuestra clase', aspect: 3 / 4, mobile: 16 / 10, minWidth: 900, wide: false },
  { slot: 9, page: 'nosotras', purpose: 'lugar_9', label: 'Portada', aspect: 16 / 7, mobile: 16 / 10, minWidth: 1600, wide: true },
  { slot: 10, page: 'nosotras', purpose: 'lugar_10', label: 'Nuestra historia', aspect: 4 / 3, mobile: null, minWidth: 1200, wide: false },
  { slot: 11, page: 'nosotras', purpose: 'lugar_11', label: 'La foto chica', aspect: 1, mobile: null, minWidth: 800, wide: false },
  { slot: 12, page: 'nosotras', purpose: 'lugar_12', label: 'Cierre', aspect: 2, mobile: 16 / 9, minWidth: 1600, wide: true },
  { slot: 13, page: 'contacto', purpose: 'lugar_13', label: 'El estudio', aspect: 3 / 4, mobile: 4 / 3, minWidth: 900, wide: false },
] as const satisfies readonly { slot: number; page: GalleryPage; purpose: `lugar_${number}`; label: string; aspect: number; mobile: number | null; minWidth: number; wide: boolean }[];

export type GallerySlotDef = (typeof GALLERY_SLOTS)[number];
export type PlacePurpose = GallerySlotDef['purpose'];

export const gallerySlotOf = (slot: number): GallerySlotDef | undefined => GALLERY_SLOTS.find((s) => s.slot === slot);
export const placeOfPurpose = (purpose: string): GallerySlotDef | undefined => GALLERY_SLOTS.find((s) => s.purpose === purpose);

/** Las fotos de antes de tener 13 lugares siguen valiendo en el suyo (Regresar puede traer una). */
export const LEGACY_PURPOSE: Partial<Record<number, 'galeria_vertical' | 'galeria_cuadrada'>> = { 1: 'galeria_vertical', 2: 'galeria_cuadrada', 3: 'galeria_cuadrada' };

/** Los 3 que la web lee en `galeria` (Gallery.astro); los demás van en `fotos`. */
export const isHomeGallery = (slot: number) => slot <= 3;

/** "«Portada» de Clases". */
export function placeName(slot: number): string {
  const s = gallerySlotOf(slot);
  return s ? `«${s.label}» de ${GALLERY_PAGES.find((p) => p.key === s.page)!.label}` : `la galería, lugar ${slot}`;
}

/** Cómo se dibuja su foto en "Vas a publicar". */
export const sideShape = (aspect: number) => (aspect > 1.2 ? 'horizontal' : aspect < 0.9 ? 'retrato' : 'cuadrada');
