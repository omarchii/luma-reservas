// Cuentas de recortes, sin sharp ni nada de servidor: las usan el recortador (navegador) y el proceso de fotos.

export type Crop = { x: number; y: number; width: number; height: number };
export type Size = { width: number; height: number };

/** El recorte más grande posible al centro, con la forma pedida. */
export function centerCrop(width: number, height: number, aspect: number): Crop {
  if (width / height > aspect) {
    const w = Math.round(height * aspect);
    return { x: Math.round((width - w) / 2), y: 0, width: w, height };
  }
  const h = Math.round(width / aspect);
  return { x: 0, y: Math.round((height - h) / 2), width, height: h };
}

/** Qué parte de la foto manda cuando la página la acomoda en un marco (object-position, en %). */
export type Focus = { x: number; y: number };

/** Para `object-position`; sin dato, al centro (lo de siempre). */
export const focusPosition = (f: Focus | null | undefined) => (f ? `${f.x}% ${f.y}%` : undefined);

const pct = (v: number) => Math.round(v * 10) / 10;

/**
 * De lo que se vio en el marco (`crop`, con la forma `aspect`), lo que se guarda: la foto entera (o, si se acercó, un
 * pedazo con la misma forma de la foto) y qué parte queda a la vista. Cada pantalla llena su marco con eso, así que los
 * marcos pueden medir lo que sea sin volver a recortar. Sin mover ni acercar es la foto entera, al centro.
 */
export function fitFrame(crop: Crop, source: Size, aspect: number): { region: Crop; focus: Focus } {
  const cover = centerCrop(source.width, source.height, aspect);
  const zoom = Math.max(1, cover.width / crop.width, cover.height / crop.height);
  const near1 = zoom < 1.005;
  const width = near1 ? source.width : Math.min(source.width, Math.max(crop.width, Math.round(source.width / zoom)));
  const height = near1 ? source.height : Math.min(source.height, Math.max(crop.height, Math.round(source.height / zoom)));
  const place = (start: number, size: number, region: number, total: number) => Math.min(total - region, Math.max(0, Math.round(start + size / 2 - region / 2)));
  const region = { x: place(crop.x, crop.width, width, source.width), y: place(crop.y, crop.height, height, source.height), width, height };
  // Donde no sobra foto, o está al centro (con 1 px de redondeo), va justo al centro.
  const along = (start: number, size: number, from: number, total: number) => {
    const spare = total - size;
    return spare <= 2 || Math.abs(start - from - spare / 2) <= 1 ? 50 : pct(Math.min(100, Math.max(0, ((start - from) / spare) * 100)));
  };
  return { region, focus: { x: along(crop.x, crop.width, region.x, width), y: along(crop.y, crop.height, region.y, height) } };
}

/** Hasta dónde se puede acercar sin que lo que se ve en el marco baje de `minWidth` (y nunca más de 3 veces). */
export function maxZoomFor(source: Size, aspect: number, minWidth: number): number {
  return Math.max(1, Math.min(3, centerCrop(source.width, source.height, aspect).width / minWidth));
}
