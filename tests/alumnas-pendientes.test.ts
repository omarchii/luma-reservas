import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { empiezaIntento, guardarPendiente, pendienteDe, respondioIntento, soltarPendiente } from '@/lib/panel/alumnas/pendientes';

// Las llaves de las cuatro hojas que venden: 4, 9, 13 y 14.
const LLAVES = ['vender:ana', 'vender:bea', 'alta', 'llego:c1', 'vender-y-reservar:ana:c1'];
afterEach(() => LLAVES.forEach(soltarPendiente));

describe('la venta pendiente (revisión aparte, B1: la red cae, la hoja se cierra y se vuelve a abrir)', () => {
  it('sin nada guardado, null', () => {
    for (const l of LLAVES) expect(pendienteDe(l), l).toBeNull();
  });
  it('lo guardado vuelve igual, por llave: cada hoja y cada alumna aparte', () => {
    guardarPendiente('vender:ana', { ventaId: 'v1' });
    guardarPendiente('alta', { ventaId: 'v2', altaId: 'a2' });
    expect(pendienteDe('vender:ana')).toEqual({ ventaId: 'v1' });
    expect(pendienteDe('alta')).toEqual({ ventaId: 'v2', altaId: 'a2' });
    expect(pendienteDe('vender:bea')).toBeNull();
    expect(pendienteDe('vender-y-reservar:ana:c1')).toBeNull();
  });
  it('guardar otra vez la misma llave la cambia; soltarla la borra, y soltar una que no está no truena', () => {
    guardarPendiente('llego:c1', { ventaId: 'v1' });
    guardarPendiente('llego:c1', { ventaId: 'v3' });
    expect(pendienteDe('llego:c1')).toEqual({ ventaId: 'v3' });
    soltarPendiente('llego:c1');
    expect(pendienteDe('llego:c1')).toBeNull();
    expect(() => soltarPendiente('llego:c1')).not.toThrow();
  });
  it('guarda y devuelve copias: cambiar lo que se dio o lo que se leyó no cambia lo guardado', () => {
    const dada = { ventaId: 'v1' };
    guardarPendiente('vender:ana', dada);
    dada.ventaId = 'otra';
    pendienteDe('vender:ana')!.ventaId = 'otra';
    expect(pendienteDe('vender:ana')).toEqual({ ventaId: 'v1' });
  });
  it('los intentos: pendiente antes de mandar; con respuesta se suelta si quedó o si no queda otro dudoso con ese id', () => {
    empiezaIntento('vender:ana', { ventaId: 'v1' });
    expect(pendienteDe('vender:ana')).toEqual({ ventaId: 'v1' });
    empiezaIntento('vender:ana', { ventaId: 'v1' }); // otra apertura, el mismo id
    respondioIntento('vender:ana', 'v1', false); // uno no quedó; el otro sigue dudoso
    expect(pendienteDe('vender:ana')).toEqual({ ventaId: 'v1' });
    respondioIntento('vender:ana', 'v1', false);
    expect(pendienteDe('vender:ana')).toBeNull();
    empiezaIntento('vender:ana', { ventaId: 'v1' });
    empiezaIntento('vender:ana', { ventaId: 'v1' });
    respondioIntento('vender:ana', 'v1', true); // quedó: se suelta aunque haya otro dudoso
    expect(pendienteDe('vender:ana')).toBeNull();
    // Una respuesta de otro id no toca la pendiente.
    empiezaIntento('vender:ana', { ventaId: 'v2' });
    respondioIntento('vender:ana', 'v1', true);
    expect(pendienteDe('vender:ana')).toEqual({ ventaId: 'v2' });
    // Otro id empieza su cuenta de cero.
    soltarPendiente('vender:ana');
    empiezaIntento('vender:ana', { ventaId: 'v3' });
    empiezaIntento('vender:ana', { ventaId: 'v4' });
    respondioIntento('vender:ana', 'v4', false);
    expect(pendienteDe('vender:ana')).toBeNull();
  });
  it('no importa nada: llega al navegador (marco, «Lo que llega al navegador»)', () => {
    const texto = readFileSync(new URL('../src/lib/panel/alumnas/pendientes.ts', import.meta.url), 'utf8');
    expect(texto).not.toMatch(/^\s*import\b/m);
    expect(texto).not.toMatch(/\bfrom\s+['"]/);
    expect(texto).not.toMatch(/\bimport\(|\brequire\(/);
  });
});
