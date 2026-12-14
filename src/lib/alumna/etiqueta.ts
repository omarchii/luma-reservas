/**
 * Las palabras antes de los dos puntos, que la página pone en negritas (spec, sección 5, 2026-12-04): al inicio de un
 * párrafo o de un punto, de 2 a 42 letras y sin punto antes. Es la regla de `neg()` del dibujo (mas-2f.js). Lo guardado
 * no lleva negritas: así el panel edita texto llano.
 */
const ETIQUETA = /^([^:.]{2,42}):\s(.+)$/;

export function etiquetaDe(texto: string): { etiqueta: string; resto: string } | null {
  const m = ETIQUETA.exec(texto);
  return m ? { etiqueta: `${m[1]}:`, resto: m[2] } : null;
}
