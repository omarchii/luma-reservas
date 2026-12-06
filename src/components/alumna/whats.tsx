import { createLucideIcon } from 'lucide-react';

/** El trazo de `IC.whats` de `fuente\mas-2b.js`: el globo de WhatsApp con su auricular. */
export const WHATS_D = 'M4 20l1.3-4.2A8 8 0 1 1 8.4 19zM9.3 8.6c-.5 3 2.9 6.3 5.9 5.9';

/**
 * El ícono de WhatsApp del dibujo (Escríbenos y su renglón de Tu cuenta). Lucide no lo trae; como `Copo`, es un ícono
 * de lucide hecho con su propia función: se usa igual (`className`, `strokeWidth`) y cabe donde se pide un `LucideIcon`.
 */
export const Whats = createLucideIcon('whats', [['path', { d: WHATS_D, key: 'whats' }]]);
