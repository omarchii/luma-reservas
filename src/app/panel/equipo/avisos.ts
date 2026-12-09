/*
 * Los avisos de la ficha al esconder, volver a enseñar o quitar a alguien. Si sale en lo publicado, la web cambia al
 * momento (decidido por el usuario el 2026-12-08); si no, esconderla no cambia la web y mostrarla espera a «Publicar».
 */

/** `mostrar`: lo que quedó guardado. `publicada`: sale en la última publicación. */
export function avisoMostrar(nombre: string, mostrar: boolean, publicada: boolean): string {
  if (mostrar) return publicada ? `${nombre} vuelve a salir en tu página en unos minutos.` : `${nombre} saldrá en tu página cuando publiques.`;
  return publicada ? `Ocultaste a ${nombre}. Deja de salir en tu página en unos minutos.` : `Ocultaste a ${nombre}.`;
}

/** `salia`: hoy sale en la página (está en lo publicado y no estaba escondida). */
export function avisoQuitar(nombre: string, salia: boolean): string {
  return salia ? `Quitaste a ${nombre} del equipo. Deja de salir en tu página en unos minutos.` : `Quitaste a ${nombre} del equipo.`;
}
