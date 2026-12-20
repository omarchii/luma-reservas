/**
 * `.gl-rueda` de la primera crítica de la alumna (mas-3e-l.css, 74, 75, 79 y 80): con el teclado arriba (`data-teclado`
 * de la hoja, que pone `ASheet teclado`), lo de en medio rueda por dentro y el título y el botón se quedan quietos
 * (`flex: 0 1 auto; min-height: 0; overflow-y: auto`, sin barra). 14 px entre piezas (8 a 360), 4 px de más a los lados y
 * arriba para que el aro del foco no se corte (`margin: -4px -4px 0; padding: 4px 4px 8px`), 8 abajo (4 a 360); a 360, 4 entre
 * el rótulo y su campo (`.tel.a360 .ln.gl-kb .campo{gap:4px}`). Dentro, nada toma el margen de la cabeza fija de la hoja
 * (`--a-cabeza`, que es para cuando rueda la hoja entera): el campo lo pone a la vista `useCampoALaVista`. Va directo en la
 * hoja (es su hijo). Sin teclado no cambia nada. Van escritas enteras para que Tailwind las encuentre.
 */
export const RUEDA_TECLADO =
  'group-data-[teclado]/hoja:-mx-1 group-data-[teclado]/hoja:-mt-1 group-data-[teclado]/hoja:min-h-0 group-data-[teclado]/hoja:shrink group-data-[teclado]/hoja:overflow-y-auto group-data-[teclado]/hoja:overscroll-contain group-data-[teclado]/hoja:px-1 group-data-[teclado]/hoja:pt-1 group-data-[teclado]/hoja:pb-2 group-data-[teclado]/hoja:gap-3.5 group-data-[teclado]/hoja:[scrollbar-width:none] group-data-[teclado]/hoja:[&>*]:shrink-0 group-data-[teclado]/hoja:[&_*]:scroll-mt-0! max-[380px]:group-data-[teclado]/hoja:gap-2 max-[380px]:group-data-[teclado]/hoja:pb-1 max-[380px]:group-data-[teclado]/hoja:[&_[data-campo]]:gap-1';

/** Lo que no rueda (el pie con el botón): no se achica (`.ln.gl-kb .hoja>.btn{flex:none}`). */
export const FIJO_TECLADO = 'group-data-[teclado]/hoja:shrink-0';

/**
 * Para la hoja que se arma aquí (`HojaDato`): 12 px entre piezas con el teclado, 8 a 360 (`.gl-kb .hoja{gap:12px}`,
 * `.tel.a360 .ln.gl-kb .hoja{gap:8px}`). Con `--a-hueco` y no con `gap-*`, como pide `ASheet`: así la cabeza fija lo sigue.
 */
export const HOJA_TECLADO = 'data-teclado:[--a-hueco:12px] max-[380px]:data-teclado:[--a-hueco:8px]';
