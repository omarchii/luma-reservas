import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { irACompra, queHacer, salirDeCompra, sinRedEsNull } from '@/components/alumna/compra/ir-a-compra';
import { claveDeEleccion, nuevoUuid, siguienteVentaId, useVentaId } from '@/components/alumna/compra/use-venta-id';
import type { ActionResult } from '@/lib/action-result';
import type { CompraEmpezada, MotivoNoEmpieza } from '@/lib/compra/empezar';
import type { OpcionCompra } from '@/lib/compra/opciones';
import { GENERIC_ERROR, SESSION_CLOSED } from '@/lib/messages';

/*
 * T1: la ida a la compra. A `/compra/*` se entra y se sale siempre con carga completa (spec 3b §3 y §11.4; R2): la CSP
 * abierta a la pasarela solo vive en esa página. `queHacer` lleva cada respuesta de «Continuar» a lo que hace la pantalla.
 */

const SALE = '7b0c9a3e-5a8f-4c1e-9d2b-3f4a5b6c7d8e';
const bien = (data: CompraEmpezada): ActionResult<CompraEmpezada> => ({ ok: true, data });
const no = (motivo: MotivoNoEmpieza, saleId?: string) => bien({ ok: false, motivo, ...(saleId ? { saleId } : {}) });
const NUEVO: OpcionCompra = { typeId: 'a1b2c3d4-0000-4000-8000-000000000001', name: '12 clases', classes: 12, validityDays: 30, priceCents: 220_000, sirveParaClase: true, empiezaEnFila: false };

describe('irACompra y salirDeCompra: carga completa', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('van con location.assign, nunca con el router', () => {
    const assign = vi.fn();
    vi.stubGlobal('window', { location: { assign } });
    irACompra(SALE);
    salirDeCompra('/comprar?clase=x');
    expect(assign.mock.calls).toEqual([[`/compra/${SALE}`], ['/comprar?clase=x']]);
  });
  it('el id va escapado en la dirección', () => {
    const assign = vi.fn();
    vi.stubGlobal('window', { location: { assign } });
    irACompra('a/b?c');
    expect(assign).toHaveBeenCalledWith('/compra/a%2Fb%3Fc');
  });
});

describe('queHacer', () => {
  it('empezó: va a la compra, también con el pago sin abrir (la página enseña «No se abrió el pago»)', () => {
    expect(queHacer(bien({ ok: true, saleId: SALE, abierta: true }))).toEqual({ ir: SALE });
    expect(queHacer(bien({ ok: true, saleId: SALE, abierta: false }))).toEqual({ ir: SALE });
  });
  it('ya pagada y confirmando: a su compra; sin compra, recarga', () => {
    expect(queHacer(no('ya_pagada', SALE))).toEqual({ ir: SALE });
    expect(queHacer(no('confirmando', SALE))).toEqual({ ir: SALE });
    expect(queHacer(no('ya_pagada'))).toEqual({ recargar: true });
    expect(queHacer(no('confirmando'))).toEqual({ recargar: true });
  });
  it('lugar tomado: regresa al salón', () => expect(queHacer(no('lugar_tomado'))).toEqual({ salon: true }));
  it('clase llena o cerrada: la hoja', () => {
    expect(queHacer(no('clase_llena'))).toEqual({ hoja: 'clase_llena' });
    expect(queHacer(no('clase_cerrada'))).toEqual({ hoja: 'clase_cerrada' });
  });
  it('cambió el precio: el nuevo, sin hoja', () => {
    expect(queHacer(bien({ ok: false, motivo: 'paquete_cambio', nuevo: NUEVO }))).toEqual({ precioNuevo: NUEVO });
  });
  it('ya no se vende, cobro apagado, muestra y algo cambió: recarga', () => {
    for (const m of ['no_se_vende', 'cobros_apagados', 'muestra_en_estudio', 'algo_cambio'] as const) expect(queHacer(no(m))).toEqual({ recargar: true });
  });
  it('muchas compras: su error (la pantalla pinta el de muchos intentos con «Escribir al estudio»)', () => {
    expect(queHacer(no('muchas_compras'))).toEqual({ error: 'muchas_compras' });
  });
  it('sin red (la acción no respondió): red', () => expect(queHacer(null)).toEqual({ error: 'red' }));
  it('cualquier otro error: genérico, con el mensaje que trajo la acción', () => {
    expect(queHacer({ ok: false, message: GENERIC_ERROR })).toEqual({ error: 'generico', mensaje: GENERIC_ERROR });
    expect(queHacer({ ok: false, message: SESSION_CLOSED })).toEqual({ error: 'generico', mensaje: SESSION_CLOSED });
  });
});

describe('sinRedEsNull: una acción que no respondió da null', () => {
  it('rechazada → null; respondida → lo que trajo', async () => {
    await expect(sinRedEsNull(Promise.reject(new TypeError('Failed to fetch')))).resolves.toBeNull();
    const r = bien({ ok: true, saleId: SALE, abierta: true });
    await expect(sinRedEsNull(Promise.resolve(r))).resolves.toBe(r);
  });
});

describe('siguienteVentaId (R5): el mismo mientras la elección sea la misma', () => {
  let n = 0;
  const nuevo = () => `id-${++n}`;
  it('se conserva con la misma elección (el doble toque) y se renueva al cambiarla', () => {
    n = 0;
    const a = siguienteVentaId(null, { typeId: 't1', classId: 'c1', reformerId: 'r3' }, nuevo);
    expect(a.id).toBe('id-1');
    expect(siguienteVentaId(a, { typeId: 't1', classId: 'c1', reformerId: 'r3' }, nuevo)).toBe(a);
    const b = siguienteVentaId(a, { typeId: 't2', classId: 'c1', reformerId: 'r3' }, nuevo);
    expect(b.id).toBe('id-2');
    expect(siguienteVentaId(b, { typeId: 't2', classId: 'c1', reformerId: 'r4' }, nuevo).id).toBe('id-3');
    expect(siguienteVentaId(b, { typeId: 't2', classId: 'c2', reformerId: 'r3' }, nuevo).id).toBe('id-4');
    expect(siguienteVentaId(b, { typeId: 't2' }, nuevo).id).toBe('id-5');
  });
  it('sin clase o sin reformer cuentan como su propia elección', () => {
    expect(claveDeEleccion({ typeId: 't1' })).not.toBe(claveDeEleccion({ typeId: 't1', classId: 'c1' }));
    expect(claveDeEleccion({ typeId: 't1', classId: 'c1' })).not.toBe(claveDeEleccion({ typeId: 't1', classId: 'c1', reformerId: 'r1' }));
    expect(claveDeEleccion({ typeId: 't1', classId: undefined })).toBe(claveDeEleccion({ typeId: 't1' }));
  });
  it('por omisión, un UUID', () => {
    expect(siguienteVentaId(null, { typeId: 't1' }).id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });
});

const UUID4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe('nuevoUuid: sin randomUUID (http por la IP de la red local), con getRandomValues', () => {
  it('arma un UUID v4 con los bytes del azar', () => {
    const getRandomValues = <T extends Uint8Array>(a: T) => {
      a.fill(0xff);
      return a;
    };
    expect(nuevoUuid({ getRandomValues })).toBe('ffffffff-ffff-4fff-bfff-ffffffffffff');
    const ceros = nuevoUuid({ getRandomValues: <T extends Uint8Array>(a: T) => a });
    expect(ceros).toBe('00000000-0000-4000-8000-000000000000');
    expect(ceros).toMatch(UUID4);
  });
  it('con randomUUID, ese', () => {
    expect(nuevoUuid({ randomUUID: () => 'de-crypto', getRandomValues: <T extends Uint8Array>(a: T) => a })).toBe('de-crypto');
  });
});

describe('useVentaId: el id nace en el toque, no al pintar', () => {
  it('no va en el HTML; dos toques dan el mismo', () => {
    let tomar: (() => string) | null = null;
    function Prueba() {
      tomar = useVentaId({ typeId: 't1', classId: 'c1', reformerId: 'r3' });
      return <p>listo</p>;
    }
    const h = renderToStaticMarkup(<Prueba />);
    expect(h).toBe('<p>listo</p>');
    const a = tomar!();
    expect(a).toMatch(UUID4);
    expect(tomar!()).toBe(a);
  });
});
