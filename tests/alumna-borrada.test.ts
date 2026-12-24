import { describe, expect, it } from 'vitest';
import { correoDeBorrada, DOMINIO_BORRADA, esCorreoDeBorrada, NOMBRE_BORRADA, nombreDePila } from '@/lib/alumna-borrada';

describe('una alumna borrada', () => {
  it('se reconoce por su correo, sin importar mayúsculas, y no a quien solo se le parece', () => {
    expect(esCorreoDeBorrada(correoDeBorrada())).toBe(true);
    expect(esCorreoDeBorrada(`ABC@${DOMINIO_BORRADA.toUpperCase()}`)).toBe(true);
    expect(esCorreoDeBorrada(`ana@x${DOMINIO_BORRADA}`)).toBe(false);
    expect(esCorreoDeBorrada(`${DOMINIO_BORRADA}@gmail.com`)).toBe(false);
    expect(esCorreoDeBorrada('alumna.borrada@gmail.com')).toBe(false);
  });
  it('cada correo es distinto', () => {
    expect(correoDeBorrada()).not.toBe(correoDeBorrada());
  });
  it('donde va el nombre de pila se dice completa, no «Alumna»; las demás, su primer nombre', () => {
    expect(nombreDePila(NOMBRE_BORRADA)).toBe('Alumna borrada');
    expect(nombreDePila(`${NOMBRE_BORRADA} `)).toBe('Alumna borrada');
    expect(nombreDePila('  Regina Canul')).toBe('Regina');
    expect(nombreDePila('Alumna Pérez')).toBe('Alumna');
    expect(nombreDePila('')).toBe('');
  });
});
