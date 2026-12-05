import { createLucideIcon } from 'lucide-react';

/** El trazo de `IC.copo` de `fuente\mas-2d.js` (2d, segunda vuelta): seis brazos con ramitas. */
export const COPO_D =
  'M12 2v20M9 4.5l3 3 3-3M9 19.5l3-3 3 3M20.66 7 3.34 17M17 5.65l-1.1 4.1 4.1 1.1M4 13.15l4.1 1.1-1.1 4.1M3.34 7l17.32 10M7 5.65l1.1 4.1-4.1 1.1M20 13.15l-4.1 1.1 1.1 4.1';

/**
 * El copo de la pausa (H16): reemplaza al del 2c (tres trazos sin ramitas, que «parecía una estrella») en toda la app.
 * Va donde se habla de la pausa: el boleto de Paquetes, «Bueno saber», los movimientos y la tarjeta del menú. Es un
 * ícono de lucide hecho con su propia función, así que se usa igual (`className`, `strokeWidth`, `aria-hidden`) y cabe
 * donde se pide un `LucideIcon`.
 */
export const Copo = createLucideIcon('copo', [['path', { d: COPO_D, key: 'copo' }]]);
