import { describe, expect, it } from 'vitest';
import { inclinacion } from '@/components/alumna/reservar/inclina';

// Reserva hecha: el boleto se inclina hacia donde va el dedo o el cursor (D-23, punto 6): -1 a 1 en
// cada eje, 0 al centro.
describe('cuánto se inclina el boleto', () => {
  const caja = { left: 20, top: 100, width: 350, height: 300 };

  it('al centro no se inclina', () => {
    expect(inclinacion(195, 250, caja)).toEqual({ tx: 0, ty: 0 });
  });

  it('en las orillas llega a 1 y a -1', () => {
    expect(inclinacion(370, 400, caja)).toEqual({ tx: 1, ty: 1 });
    expect(inclinacion(20, 100, caja)).toEqual({ tx: -1, ty: -1 });
    expect(inclinacion(282.5, 175, caja)).toEqual({ tx: 0.5, ty: -0.5 });
  });

  it('fuera de la caja (el talón ladeado asoma unos píxeles) no pasa de 1', () => {
    expect(inclinacion(380, 412, caja)).toEqual({ tx: 1, ty: 1 });
    expect(inclinacion(0, 90, caja)).toEqual({ tx: -1, ty: -1 });
  });

  it('una caja sin tamaño no se inclina', () => {
    expect(inclinacion(10, 10, { left: 0, top: 0, width: 0, height: 0 })).toEqual({ tx: 0, ty: 0 });
  });
});
