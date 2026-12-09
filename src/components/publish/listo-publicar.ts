/** El «Listo» de lo que sale en la página (spec del panel, parte 1, §5; dibujo `tPub`, p5-linea.js:69). */
export const SALE_AL_PUBLICAR = 'Sale en tu página cuando publiques.';
/** Quien guarda sin poder publicar: el texto que ya usa el panel (savedWaitText). */
export const GERENCIA_PUBLICA = 'Gerencia lo revisa y lo publica en tu página.';

export type ListoPublicar = { mensaje: string; accion: { label: 'Publicar'; href: '/panel/publicar' } | null };

/** `texto`: lo que pasó («Listo.», «Listo. Cambiaste la foto de «Cierre».»). Sin permiso de publicar no hay botón (spec §3). */
export function listoPublicar(texto: string, puedePublicar: boolean): ListoPublicar {
  const t = texto.trim();
  return puedePublicar
    ? { mensaje: `${t} ${SALE_AL_PUBLICAR}`, accion: { label: 'Publicar', href: '/panel/publicar' } }
    : { mensaje: `${t} ${GERENCIA_PUBLICA}`, accion: null };
}
