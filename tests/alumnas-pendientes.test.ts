import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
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

/** Un `sessionStorage` de mentira (Vitest corre en Node, sin él). `rota`: como Safari en privado, toda escritura truena. */
class Almacen {
  datos = new Map<string, string>();
  constructor(private rota = false) {}
  get length() { return this.datos.size; }
  key(i: number) { return [...this.datos.keys()][i] ?? null; }
  getItem(k: string) { return this.datos.get(k) ?? null; }
  setItem(k: string, v: string) { if (this.rota) throw new Error('QuotaExceededError'); this.datos.set(k, v); }
  removeItem(k: string) { this.datos.delete(k); }
  clear() { this.datos.clear(); }
}

describe('la venta pendiente aguanta la recarga de la pestaña (sessionStorage; revisión de la tarea 4, H2)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });
  const fresco = async () => import('@/lib/panel/alumnas/pendientes'); // como la página recién cargada

  it('lo guardado antes de mandar sigue ahí después de recargar (el módulo nuevo lo lee del almacén), con su cuenta de intentos', async () => {
    const almacen = new Almacen();
    vi.stubGlobal('sessionStorage', almacen);
    vi.resetModules();
    const antes = await fresco();
    antes.empiezaIntento('vender:ana', { ventaId: 'v1' });
    antes.empiezaIntento('vender:ana', { ventaId: 'v1' });
    vi.resetModules();
    const despues = await fresco();
    expect(despues.pendienteDe('vender:ana')).toEqual({ ventaId: 'v1' });
    despues.respondioIntento('vender:ana', 'v1', false); // queda otro dudoso de antes de recargar
    expect(despues.pendienteDe('vender:ana')).toEqual({ ventaId: 'v1' });
    despues.respondioIntento('vender:ana', 'v1', true);
    expect(despues.pendienteDe('vender:ana')).toBeNull();
    expect(almacen.length).toBe(0); // soltarla también la borra del almacén
  });
  it('en el almacén solo van la llave y los ids (y la cuenta): nada de montos ni formas de pago', async () => {
    const almacen = new Almacen();
    vi.stubGlobal('sessionStorage', almacen);
    vi.resetModules();
    const m = await fresco();
    m.empiezaIntento('alta:nueva:+529981234567', { ventaId: 'v1', altaId: 'a1' });
    expect(almacen.length).toBe(1);
    const k = almacen.key(0)!;
    expect(k).toContain('alta:nueva:+529981234567');
    expect(Object.keys(JSON.parse(almacen.getItem(k)!)).sort()).toEqual(['altaId', 'dudosos', 'ventaId']);
  });
  it('lo que no es una pendiente en el almacén (roto o de otra cosa) no cuenta', async () => {
    const almacen = new Almacen();
    vi.stubGlobal('sessionStorage', almacen);
    vi.resetModules();
    const m = await fresco();
    m.guardarPendiente('vender:ana', { ventaId: 'v1' });
    const k = almacen.key(0)!;
    for (const malo of ['{', '"v1"', '{"ventaId":3,"dudosos":0}', '{"ventaId":"v1","dudosos":-1}']) {
      almacen.datos.set(k, malo);
      expect(m.pendienteDe('vender:ana'), malo).toBeNull();
    }
  });
  it('sin almacén que sirva (truena al escribir o no existe), se queda en la memoria de la página', async () => {
    vi.stubGlobal('sessionStorage', new Almacen(true));
    vi.resetModules();
    const rota = await fresco();
    rota.empiezaIntento('vender:ana', { ventaId: 'v1' });
    expect(rota.pendienteDe('vender:ana')).toEqual({ ventaId: 'v1' });
    rota.respondioIntento('vender:ana', 'v1', false);
    expect(rota.pendienteDe('vender:ana')).toBeNull();
    vi.stubGlobal('sessionStorage', undefined);
    vi.resetModules();
    const sin = await fresco();
    sin.guardarPendiente('vender:ana', { ventaId: 'v2' });
    expect(sin.pendienteDe('vender:ana')).toEqual({ ventaId: 'v2' });
    sin.soltarPendiente('vender:ana');
  });
});
