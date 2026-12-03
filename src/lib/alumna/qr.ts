import QRCode from 'qrcode';

/** Margen claro de 4 módulos alrededor (lo que pide la norma ISO para que las cámaras lo lean). */
const QUIET = 4;

/**
 * El código QR de una dirección, como SVG listo para pintarse en el servidor (sin JavaScript en el navegador).
 * Es puro y siempre da lo mismo para la misma dirección. No lleva colores: usa `currentColor`, y la tarjeta que
 * lo pone decide el tono (carbón sobre la tarjeta clara, nunca negro puro sobre blanco puro).
 * Los módulos oscuros seguidos en un renglón se dibujan como un solo trazo, para que el SVG pese menos.
 * `label` es el nombre que oye el lector de pantalla.
 */
export function qrSvg(url: string, label: string): string {
  const { modules } = QRCode.create(url, { errorCorrectionLevel: 'M' });
  const size = modules.size;
  let d = '';
  for (let y = 0; y < size; y++) {
    let x = 0;
    while (x < size) {
      if (!modules.get(y, x)) {
        x++;
        continue;
      }
      const inicio = x;
      while (x < size && modules.get(y, x)) x++;
      const largo = x - inicio;
      d += `M${inicio + QUIET} ${y + QUIET}h${largo}v1h-${largo}z`;
    }
  }
  const lado = size + QUIET * 2;
  const nombre = label.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${lado} ${lado}" role="img" aria-label="${nombre}" shape-rendering="crispEdges" fill="currentColor"><path d="${d}"/></svg>`;
}
