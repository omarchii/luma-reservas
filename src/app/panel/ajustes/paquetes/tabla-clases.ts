/**
 * La tabla de Paquetes (b3-tab, p3-linea.css:151-159), compartida por la lista (`paquetes-vista.tsx`) y su cargando
 * (`loading.tsx`): así los títulos y los renglones miden lo mismo y nada brinca cuando llegan los paquetes.
 */
export const TITULOS = ['Paquete', 'Clases', 'Vigencia', 'Cada clase', 'Precio'] as const;
/** Encabezados 12/600 en mayúsculas, sin partir (p14-e.css:6). */
export const TITULO = 'px-2 pt-1.5 pb-2.5 text-left text-xs font-semibold tracking-[.12em] whitespace-nowrap text-muted-ink uppercase';
/** Celdas 12 8 con la línea arriba, 15, sin partir. */
export const CELDA = 'border-t border-line px-2 py-3 text-left text-[0.9375rem] whitespace-nowrap';
