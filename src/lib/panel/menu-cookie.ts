// Sin dependencias: lo importan el layout del panel (servidor) y el armazón (cliente).

/** El menú de computadora cerrado a íconos: se guarda por navegador (como `luma_letra`) y el layout lo lee para no saltar al cargar. */
export const MENU_COOKIE = 'luma_menu';

/** Nace abierto: solo «cerrado» lo cierra (un valor viejo o ajeno no cuenta). */
export function menuCerradoDe(valor: string | undefined): boolean {
  return valor === 'cerrado';
}

/** El texto de `document.cookie` para guardar la preferencia: un año, en todo el sitio. */
export function cookieDelMenu(cerrado: boolean): string {
  return `${MENU_COOKIE}=${cerrado ? 'cerrado' : 'abierto'}; path=/; max-age=31536000; samesite=lax`;
}
