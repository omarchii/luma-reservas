import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import CargandoPoliticas from '@/app/panel/ajustes/politicas/loading';
import { COLUMNA_TABLETA } from '@/app/panel/ajustes/politicas/columna';

/*
 * Políticas en tableta (600 a 1023): el título va en la columna de 560 al centro, como los grupos (`p16cob-tab`: «AJUSTES /
 * Políticas» empieza en x = 104 a 768). En computadora no cambia: la columna solo vale de 600 a 1023.
 */
describe('Políticas: el título en la columna de tableta', () => {
  it('la columna: 560 al centro, solo de 600 a 1023', () => {
    expect(COLUMNA_TABLETA).toBe('min-[600px]:max-lg:mx-auto min-[600px]:max-lg:w-full min-[600px]:max-lg:max-w-[35rem]');
  });
  it('«Cargando»: el título lleva la columna', () => {
    const h = renderToStaticMarkup(<CargandoPoliticas />);
    const cabeza = h.match(/<header class="([^"]*)"/)?.[1] ?? '';
    for (const c of COLUMNA_TABLETA.split(' ')) expect(cabeza).toContain(c);
  });
});
