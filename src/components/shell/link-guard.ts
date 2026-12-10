/**
 * Con cambios sin guardar, ¿este clic llevaría a otra pantalla del panel? Entonces `PreguntaAlSalir` lo detiene
 * y pregunta «¿Salir sin guardar?». Sin dependencias del navegador para poder probarlo.
 *
 * No se detiene: clic con otro botón o con Ctrl/⌘/Shift/Alt (abre otra pestaña), enlaces con target
 * distinto de _self, descargas, otros sitios (ahí avisa `beforeunload`) ni saltos dentro de la misma página.
 *
 * Ojo: un enlace a la misma ruta con otra búsqueda (`?pestana=2`) sí cuenta como salir, porque Next vuelve a
 * pedir la página. Las pantallas que preguntan al salir cambian pestañas o filtros con botones y estado, no con enlaces.
 */
export function blocksNavigation(
  click: { button: number; metaKey: boolean; ctrlKey: boolean; shiftKey: boolean; altKey: boolean; defaultPrevented: boolean },
  link: { href: string; target: string | null; download: boolean },
  here: string,
): boolean {
  if (click.defaultPrevented || click.button !== 0 || click.metaKey || click.ctrlKey || click.shiftKey || click.altKey) return false;
  if ((link.target || '_self') !== '_self' || link.download) return false;
  let to: URL;
  let from: URL;
  try {
    from = new URL(here);
    to = new URL(link.href, from);
  } catch {
    return false;
  }
  if (to.origin !== from.origin) return false;
  // Mismo lugar (solo cambia el #): no se sale de la pantalla.
  return to.pathname !== from.pathname || to.search !== from.search;
}

/**
 * ¿Ctrl S / ⌘ S debe guardar? Solo sin otras teclas, fuera de una composición de texto (acentos, IME) y
 * sin un diálogo abierto encima (ahí el atajo sería de la pantalla de abajo, que no se ve).
 */
export function isSaveShortcut(
  key: { key: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean; shiftKey: boolean; isComposing: boolean },
  dialogOpen: boolean,
): boolean {
  if (key.isComposing || dialogOpen) return false;
  return (key.ctrlKey || key.metaKey) && !key.altKey && !key.shiftKey && key.key.toLowerCase() === 's';
}
