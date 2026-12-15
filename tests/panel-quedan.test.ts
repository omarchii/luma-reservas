import { describe, expect, it } from 'vitest';
import { deLaBusqueda, loQueSeSabe, porPedir, seLlamanIgual, textoFilaSinClases, textoNoSirve, textoQuedan, textoUsa, type Buscado } from '@/lib/panel/quedan';

const con = (quedan: number) => ({ tipo: 'clases', paquete: '12 clases', quedan }) as const;

describe('cuántas clases le quedan, en palabras', () => {
  it('bajo su nombre: su paquete y lo que le queda', () => {
    expect(textoQuedan(con(9))).toBe('12 clases · le quedan 9');
    expect(textoQuedan({ ...con(1), paquete: 'Clase muestra' })).toBe('Clase muestra · le queda 1');
    expect(textoQuedan({ tipo: 'ilimitado' })).toBe('Ilimitado');
    expect(textoQuedan({ tipo: 'sin-clases', otroDia: false, ventaNoSirve: false, motivo: null })).toBe('Sin clases');
    expect(textoQuedan({ tipo: 'sin-clases', otroDia: true, ventaNoSirve: false, motivo: null })).toBe('Sin clases para este día');
  });
  it('junto al botón: cuántas le quedarán; con Ilimitado o sin clases no se dice', () => {
    expect(textoUsa(con(9))).toBe('Usa 1 clase de su paquete; le quedarán 8.');
    expect(textoUsa(con(2))).toBe('Usa 1 clase de su paquete; le quedará 1.');
    expect(textoUsa(con(1))).toBe('Usa la última clase de este paquete.');
    expect(textoUsa({ tipo: 'ilimitado' })).toBeNull();
    expect(textoUsa({ tipo: 'sin-clases', otroDia: true, ventaNoSirve: false, motivo: null })).toBeNull();
  });
  it('las que se llaman igual, sin contar acentos ni mayúsculas', () => {
    const a = (id: string, name: string, lastName: string) => ({ id, name, lastName });
    expect([...seLlamanIgual([a('1', 'Ana', 'Pérez'), a('2', 'ana', 'Perez '), a('3', 'Ana', 'Ruiz')])]).toEqual(['1', '2']);
  });
});

describe('cuándo se vuelve a pedir lo que le queda', () => {
  const quien = { id: 's1', name: 'Ivonne', lastName: 'Cruz', quedan: con(8) };
  const en = (buscado: Buscado, fecha = '2026-12-11', paso = 'lugar') => loQueSeSabe({ quien, buscado, fecha, paso, cambiar: false });

  it('recién buscada, lo trae la búsqueda y no se pide; para otro día, sí', () => {
    const b = deLaBusqueda('2026-12-11');
    expect(en(b)).toEqual({ trae: con(8), clave: null });
    expect(en(b, '2026-12-12').trae).toBeUndefined();
    expect(en(b, '2026-12-12').clave).not.toBeNull();
  });
  it('tras un intento que no salió (la respuesta se cortó, o ya no le quedan), lo de antes no vale el mismo día', () => {
    const trasElCorte = porPedir(deLaBusqueda('2026-12-11'));
    expect(en(trasElCorte).trae).toBeUndefined();
    expect(en(trasElCorte).clave).not.toBeNull();
  });
  it('cada intento fallido y cada regreso a la lista es otra clave: se lee de nuevo', () => {
    const uno = porPedir(deLaBusqueda(null));
    const dos = porPedir(uno);
    expect(new Set([en(deLaBusqueda(null)).clave, en(uno).clave, en(dos).clave]).size).toBe(3);
  });
  it('al cambiarla de clase, sin alumna o en otro paso, no se pide', () => {
    const b = deLaBusqueda(null);
    expect(loQueSeSabe({ quien, buscado: b, fecha: 'x', paso: 'lugar', cambiar: true })).toEqual({ trae: undefined, clave: null });
    expect(loQueSeSabe({ quien: null, buscado: b, fecha: 'x', paso: 'lugar', cambiar: false }).clave).toBeNull();
    expect(en(b, 'x', 'buscar').clave).toBeNull();
  });
  it('en el tropiezo sin clases sí se pide: dice si la venta le serviría (caso 11 del dinero)', () => {
    expect(en(porPedir(deLaBusqueda('2026-12-11')), '2026-12-11', 'sin-clases').clave).not.toBeNull();
  });
});

describe('por qué no entra, sin la venta (caso 11 del dinero, opción A, aprobado el 2026-12-12)', () => {
  it('los tres textos del dibujo (`Q11`)', () => {
    expect(textoNoSirve({ tipo: 'ilimitado', porDia: 1 })).toBe('Su Ilimitado es de una clase por día, y este día ya tiene la suya.');
    expect(textoNoSirve({ tipo: 'pausa' })).toBe('Su paquete está en pausa; ella puede quitarla desde su app.');
    expect(textoNoSirve({ tipo: 'empieza', desde: '2027-01-04' })).toBe('Su paquete empieza el lunes 4 de enero.');
  });
  it('con más de una clase por día, dice cuántas', () => {
    expect(textoNoSirve({ tipo: 'ilimitado', porDia: 2 })).toBe('Su Ilimitado es de 2 clases por día, y este día ya tiene las suyas.');
  });
  it('el renglón bajo su nombre dice el motivo; sin motivo, el de siempre (crítica 1, 2026-12-15)', () => {
    const sin = { tipo: 'sin-clases', otroDia: true, ventaNoSirve: true } as const;
    expect(textoFilaSinClases({ ...sin, motivo: { tipo: 'pausa' } })).toBe('Su paquete está en pausa; ella puede quitarla desde su app.');
    expect(textoFilaSinClases({ ...sin, motivo: null })).toBe('Sin clases para este día');
    expect(textoFilaSinClases(con(9))).toBe('12 clases · le quedan 9');
  });
});
