/**
 * Con cambios sin guardar, ¿este clic llevaría a otra pantalla del panel? Entonces el armazón lo detiene
 * y hace parpadear la barra de guardar. Sin dependencias del navegador para poder probarlo.
 *
 * No se detiene: clic con otro botón o con Ctrl/⌘/Shift/Alt (abre otra pestaña), enlaces con target
 * distinto de _self, descargas, otros sitios (ahí avisa `beforeunload`) ni saltos dentro de la misma página.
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
