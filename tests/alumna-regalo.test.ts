import { describe, expect, it } from 'vitest';
import { textoRegalo, type Regalo } from '@/lib/alumna/regalo-texto';

const ocho: Regalo = { saleId: 'a', clases: 8, vence: '2027-01-14' };
const una: Regalo = { saleId: 'b', clases: 1, vence: '2026-12-30' };

describe('Te regalamos clases (G1, DIBUJO-l §6)', () => {
  it('un paquete de 8: el número, «clases», cuándo vencen y en plural', () => {
    expect(textoRegalo([ocho])).toEqual({
      n: 8, unidad: 'clases', titulo: 'Te regalamos clases.', nombre: 'Te regalamos 8 clases', lead: 'Ya están en tu cuenta.', vence: 'Vencen el 14 de enero', filas: null,
    });
  });

  it('una sola clase: en singular', () => {
    expect(textoRegalo([{ ...una, vence: '2027-01-14' }])).toMatchObject({ n: 1, unidad: 'clase', titulo: 'Te regalamos una clase.', nombre: 'Te regalamos una clase', lead: 'Ya está en tu cuenta.', vence: 'Vence el 14 de enero', filas: null });
  });

  it('dos regalos: suma las clases y enseña cuándo vence cada uno', () => {
    expect(textoRegalo([ocho, una])).toEqual({
      n: 9, unidad: 'clases', titulo: 'Te regalamos clases.', nombre: 'Te regalamos 9 clases', lead: 'Ya están en tu cuenta.', vence: null,
      filas: [
        { id: 'a', que: '8 clases', vence: 'Vencen el 14 de enero' },
        { id: 'b', que: '1 clase', vence: 'Vence el 30 de diciembre' },
      ],
    });
  });
});
