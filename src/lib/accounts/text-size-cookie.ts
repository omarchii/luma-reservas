// Sin dependencias: lo importan el layout raíz (servidor) y TextSizeAttr (cliente).

/** Cookie con el tamaño de letra de quien usa este navegador. Solo es preferencia de pantalla, no de sesión. */
export const LETRA_COOKIE = 'luma_letra';

/**
 * Lo corre el layout raíz antes de pintar (next/script beforeInteractive): lee la cookie y, solo dentro del
 * panel, pone data-letra para que la letra no salte al cargar. Acepta únicamente los valores de la lista
 * cerrada. Un <script> dentro del layout del panel ya no sirve: React 19 avisa que no lo ejecuta en el cliente.
 */
export const LETRA_SCRIPT = `(function(){try{var m=document.cookie.match(/(?:^|; )${LETRA_COOKIE}=([^;]*)/);var v=m&&m[1];if(location.pathname.indexOf('/panel')===0&&(v==='grande'||v==='mas-grande'))document.documentElement.dataset.letra=v;}catch(e){}})();`;
