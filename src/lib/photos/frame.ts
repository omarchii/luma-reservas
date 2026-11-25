// Cuentas de recortes, sin sharp ni nada de servidor: las usan el recortador (navegador) y el proceso de fotos.

export type Crop = { x: number; y: number; width: number; height: number };
export type Size = { width: number; height: number };

/** Lo mínimo de ancho que se deja a la versión del celular al sacarla sola (si la foto da para tanto). */
export const MIN_MOBILE_WIDTH = 480;

/** El recorte más grande posible al centro, con la forma pedida. */
export function centerCrop(width: number, height: number, aspect: number): Crop {
  if (width / height > aspect) {
    const w = Math.round(height * aspect);
    return { x: Math.round((width - w) / 2), y: 0, width: w, height };
  }
  const h = Math.round(width / aspect);
  return { x: 0, y: Math.round((height - h) / 2), width, height: h };
}

/**
 * El recorte del celular que sale solo del de la computadora: mismo centro y mismo acercamiento, con la forma del
 * celular y sin salirse de la foto. Con la foto entera y al centro da lo mismo que recorta la página por su cuenta.
 */
export function mobileCropFor(crop: Crop, source: Size, aspect: number, mobileAspect: number): Crop {
  const cover = centerCrop(source.width, source.height, aspect);
  const mobileCover = centerCrop(source.width, source.height, mobileAspect);
  const zoom = Math.max(1, cover.width / crop.width);
  const width = Math.round(Math.max(mobileCover.width / zoom, Math.min(MIN_MOBILE_WIDTH, mobileCover.width)));
  const height = Math.min(source.height, Math.round(width / mobileAspect));
  const place = (center: number, size: number, total: number) => Math.min(total - size, Math.max(0, Math.round(center - size / 2)));
  return { x: place(crop.x + crop.width / 2, width, source.width), y: place(crop.y + crop.height / 2, height, source.height), width, height };
}
