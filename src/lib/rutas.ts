/** ¿`pathname` es `base` o una página hija? Con `raiz`, solo la ruta exacta (Inicio del panel, Reservar de la alumna). */
export function bajoRuta(pathname: string, base: string, { raiz = false }: { raiz?: boolean } = {}): boolean {
  if (raiz) return pathname === base;
  return pathname === base || pathname.startsWith(`${base}/`);
}
