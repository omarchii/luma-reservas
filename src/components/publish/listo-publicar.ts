/** El «Listo» de lo que sale en la página (spec del panel, parte 1, §5; dibujo `tPub`, p5-linea.js:69). */
export const SALE_AL_PUBLICAR = 'Sale en tu página cuando publiques.';
/** Quien guarda sin poder publicar: el texto que ya usaba el panel para lo guardado que espera a Gerencia. */
export const GERENCIA_PUBLICA = 'Gerencia lo revisa y lo publica en tu página.';

export type ListoPublicar = { mensaje: string; accion: { label: 'Publicar'; href: '/panel/publicar' } | null };

/** La frase de lo que pasó, cerrada con punto si no trae (también tras comillas: «… «Cierre»» → «… «Cierre».»). */
function cerrada(texto: string) {
  const t = texto.trim();
  if (!t) return '';
  return /[.!?…]["»”')]*$/.test(t) ? t : `${t}.`;
}

/** `texto`: lo que pasó («Listo.», «Listo. Cambiaste la foto de «Cierre».»). Sin permiso de publicar no hay botón (spec §3). */
export function listoPublicar(texto: string, puedePublicar: boolean): ListoPublicar {
  const t = cerrada(texto);
  const con = (frase: string) => (t ? `${t} ${frase}` : frase);
  return puedePublicar
    ? { mensaje: con(SALE_AL_PUBLICAR), accion: { label: 'Publicar', href: '/panel/publicar' } }
    : { mensaje: con(GERENCIA_PUBLICA), accion: null };
}
