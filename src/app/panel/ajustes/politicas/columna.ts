/**
 * En tableta (600 a 1023), Políticas va en la columna de siempre, de 560, al centro: el título, los grupos y «Solo Gerencia
 * las cambia.» (`.p13-tab.p16b`, p16b.css:7; `p16cob-tab`: el título empieza en x = 104 a 768; como «Por revisar»). Fuera
 * del archivo de la vista (`'use client'`) para que la página y su carga, del servidor, lean el texto.
 */
export const COLUMNA_TABLETA = 'min-[600px]:max-lg:mx-auto min-[600px]:max-lg:w-full min-[600px]:max-lg:max-w-[35rem]';
