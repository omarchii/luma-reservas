import QRCode from 'qrcode';

/**
 * El código QR de una dirección, como SVG listo para pintarse en el servidor (sin JavaScript en el navegador).
 * Es puro y siempre da lo mismo para la misma dirección. No lleva colores: usa `currentColor`, y la tarjeta que
 * lo pone decide el tono (carbón sobre la tarjeta clara, nunca negro puro sobre blanco puro).
 */
export function qrSvg(url: string): string {
  const { modules } = QRCode.create(url, { errorCorrectionLevel: 'M' });
  const size = modules.size;
  /** Margen blanco de 2 módulos alrededor, para que las cámaras lo lean. */
  const quiet = 2;
  let d = '';
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (modules.get(y, x)) d += `M${x + quiet} ${y + quiet}h1v1h-1z`;
    }
  }
  const lado = size + quiet * 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${lado} ${lado}" role="img" aria-label="Código QR para abrir LÜMA en tu celular" shape-rendering="crispEdges" fill="currentColor"><path d="${d}"/></svg>`;
}
