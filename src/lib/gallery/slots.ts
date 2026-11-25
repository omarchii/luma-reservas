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
 * `aspect`: la forma de su marco en computadora, la que se ve al acomodarla. Los marcos los pone la página, con su tamaño
 * en cada pantalla (web/src, los de la entrega original); ninguna foto los cambia.
 * `minWidth`: lo mínimo que debe medir lo que se ve en el marco, para que no salga borrosa. `wide`: ocupa todo el ancho,
 * así que su versión grande se guarda más grande. `square`: en la página va con las esquinas rectas.
 */
export const GALLERY_SLOTS = [
  { slot: 4, page: 'inicio', purpose: 'lugar_4', label: 'Nuestra filosofía', aspect: 12 / 7, minWidth: 1200, wide: true, square: true },
  { slot: 5, page: 'inicio', purpose: 'lugar_5', label: 'Nuestras clases', aspect: 3 / 4, minWidth: 900, wide: false, square: false },
  { slot: 1, page: 'inicio', purpose: 'lugar_1', label: 'Galería, la grande', aspect: 544 / 536, minWidth: 800, wide: false, square: false },
  { slot: 2, page: 'inicio', purpose: 'lugar_2', label: 'Galería, arriba', aspect: 544 / 260, minWidth: 800, wide: false, square: false },
  { slot: 3, page: 'inicio', purpose: 'lugar_3', label: 'Galería, abajo', aspect: 544 / 260, minWidth: 800, wide: false, square: false },
  { slot: 6, page: 'inicio', purpose: 'lugar_6', label: 'Cierre', aspect: 2, minWidth: 1600, wide: true, square: true },
  { slot: 7, page: 'clases', purpose: 'lugar_7', label: 'Portada', aspect: 16 / 7, minWidth: 1600, wide: true, square: false },
  { slot: 8, page: 'clases', purpose: 'lugar_8', label: 'Nuestra clase', aspect: 3 / 4, minWidth: 900, wide: false, square: false },
  { slot: 9, page: 'nosotras', purpose: 'lugar_9', label: 'Portada', aspect: 16 / 7, minWidth: 1600, wide: true, square: false },
  { slot: 10, page: 'nosotras', purpose: 'lugar_10', label: 'Nuestra historia', aspect: 4 / 3, minWidth: 1200, wide: false, square: false },
  { slot: 11, page: 'nosotras', purpose: 'lugar_11', label: 'La foto chica', aspect: 1, minWidth: 800, wide: false, square: false },
  { slot: 12, page: 'nosotras', purpose: 'lugar_12', label: 'Cierre', aspect: 2, minWidth: 1600, wide: true, square: true },
  { slot: 13, page: 'contacto', purpose: 'lugar_13', label: 'El estudio', aspect: 3 / 4, minWidth: 900, wide: false, square: false },
] as const satisfies readonly { slot: number; page: GalleryPage; purpose: `lugar_${number}`; label: string; aspect: number; minWidth: number; wide: boolean; square: boolean }[];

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
export const sideShape = (aspect: number): 'horizontal' | 'retrato' | 'cuadrada' => (aspect > 1.2 ? 'horizontal' : aspect < 0.9 ? 'retrato' : 'cuadrada');
