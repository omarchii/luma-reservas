import { describe, expect, it } from 'vitest';
import { avisoMostrar, avisoQuitar } from '@/app/panel/equipo/avisos';

/*
 * Los avisos de la ficha al esconder, volver a enseñar o quitar (revisión de coach-web, M-1 y M-3). Si sale en lo
 * publicado, la web cambia al momento (decidido por el usuario el 2026-12-08); si no, espera a «Publicar».
 */
describe('avisos de esconder, mostrar y quitar', () => {
  it('en lo publicado: la web cambia en unos minutos', () => {
    expect(avisoMostrar('Ana', false, true)).toBe('Ocultaste a Ana. Deja de salir en tu página en unos minutos.');
    expect(avisoMostrar('Ana', true, true)).toBe('Ana vuelve a salir en tu página en unos minutos.');
    expect(avisoQuitar('Ana', true)).toBe('Quitaste a Ana del equipo. Deja de salir en tu página en unos minutos.');
  });

  it('fuera de lo publicado: esconder no cambia la web y mostrarla espera a «Publicar»', () => {
    expect(avisoMostrar('Ana', false, false)).toBe('Ocultaste a Ana.');
    expect(avisoMostrar('Ana', true, false)).toBe('Ana saldrá en tu página cuando publiques.');
    expect(avisoQuitar('Ana', false)).toBe('Quitaste a Ana del equipo.');
  });
});
