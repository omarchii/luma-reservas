import { describe, expect, it } from 'vitest';
import { GERENCIA_PUBLICA, SALE_AL_PUBLICAR, listoPublicar } from '@/components/publish/listo-publicar';

describe('listoPublicar', () => {
  it('a quien publica le dice que sale al publicar y le ofrece Publicar', () => {
    expect(listoPublicar('Listo.', true)).toEqual({
      mensaje: `Listo. ${SALE_AL_PUBLICAR}`,
      accion: { label: 'Publicar', href: '/panel/publicar' },
    });
    expect(SALE_AL_PUBLICAR).toBe('Sale en tu página cuando publiques.');
  });
  it('a quien no publica no le ofrece el botón y le dice quién lo publica', () => {
    expect(listoPublicar('Listo. Cambiaste la foto de «Cierre».', false)).toEqual({
      mensaje: `Listo. Cambiaste la foto de «Cierre». ${GERENCIA_PUBLICA}`,
      accion: null,
    });
  });
  it('no deja espacios dobles', () => {
    expect(listoPublicar('  Listo.  ', true).mensaje).toBe(`Listo. ${SALE_AL_PUBLICAR}`);
  });
  it('pone el punto si el texto no lo trae', () => {
    expect(listoPublicar('Listo', true).mensaje).toBe(`Listo. ${SALE_AL_PUBLICAR}`);
    expect(listoPublicar('Listo. Cambiaste la foto de «Cierre»', false).mensaje).toBe(`Listo. Cambiaste la foto de «Cierre». ${GERENCIA_PUBLICA}`);
  });
  it('no pone otro punto si ya cierra con signo', () => {
    expect(listoPublicar('¡Listo!', true).mensaje).toBe(`¡Listo! ${SALE_AL_PUBLICAR}`);
    expect(listoPublicar('Listo…', true).mensaje).toBe(`Listo… ${SALE_AL_PUBLICAR}`);
  });
  it('sin texto queda solo la frase, sin espacio al empezar', () => {
    expect(listoPublicar('', true).mensaje).toBe(SALE_AL_PUBLICAR);
    expect(listoPublicar('   ', false).mensaje).toBe(GERENCIA_PUBLICA);
  });
});
