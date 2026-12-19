import { describe, expect, it } from 'vitest';
import { escribirCsv, leerCsv } from '@/lib/acuity/csv';

describe('leerCsv', () => {
  it('lee comillas, comas y saltos dentro de comillas, y quita el BOM', () => {
    const txt = '\uFEFFcorreo,nombre\r\n"ana@ejemplo.mx","Ana, la de ""Cancún""\nsegunda"\r\nbea@ejemplo.mx,Bea\n';
    expect(leerCsv(txt)).toEqual({
      encabezado: ['correo', 'nombre'],
      filas: [
        { fila: 2, valores: { correo: 'ana@ejemplo.mx', nombre: 'Ana, la de "Cancún"\nsegunda' } },
        { fila: 3, valores: { correo: 'bea@ejemplo.mx', nombre: 'Bea' } },
      ],
    });
  });
  it('rechaza una fila con más o menos columnas que el encabezado', () => {
    expect(() => leerCsv('a,b\n1\n')).toThrow('renglón 2: trae 1 columnas y el encabezado 2');
  });
  it('rechaza unas comillas sin cerrar', () => {
    expect(() => leerCsv('a,b\n"1,2\n')).toThrow('comillas sin cerrar');
  });
  it('escribirCsv y leerCsv son inversos', () => {
    const filas = [{ a: 'x,y', b: 'con "comillas"' }, { a: '', b: 'línea\nnueva' }];
    const txt = escribirCsv(['a', 'b'], filas);
    expect(leerCsv(txt).filas.map((f) => f.valores)).toEqual(filas);
  });
});
