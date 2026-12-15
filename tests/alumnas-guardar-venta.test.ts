import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PaqueteParaVender } from '@/lib/equipo/para-vender';
import { PAQUETE_CAMBIO, PAGOS_NO_SUMAN, PRECIO_CAMBIO, VENTA_REPETIDA, paqueteSchema } from '@/lib/equipo/ventas';
import { MUESTRA_YA_USADA, muestraOtraCuenta } from '@/lib/booking/muestra';
import { GENERIC_ERROR } from '@/lib/messages';
import { guardarVenta, ventaIdAlAbrir } from '@/lib/panel/alumnas/guardar-venta';
import { PAGO_VACIO, elegirCortesia, elegirReparto, escribirMonto, tocarForma } from '@/lib/panel/alumnas/pago';

/** Con «Diferentes formas de pago» prendido (crítica 1, 2026-12-15): solo así tocar otra forma la suma. */
const REPARTO = elegirReparto(PAGO_VACIO, true);
import { guardarPendiente, pendienteDe, soltarPendiente } from '@/lib/panel/alumnas/pendientes';
import { ventaParaMandar } from '@/lib/panel/alumnas/venta';

/*
 * Las reglas del dinero de la hoja que vende desde la ficha (plan de Alumnas, tarea 4, «Las reglas del dinero en esta hoja»),
 * sin navegador: lo que se manda (2), el `ventaId` de la apertura y la venta pendiente (1), y qué hace la hoja con cada
 * respuesta (3, 4 y 6). La hoja (`hoja-vender.tsx`) solo pinta lo que dicen estas dos funciones; su prueba de navegador
 * (`tests/e2e/alumnas-vender.spec.ts`) corre al juntar la ficha (tarea 7).
 */

const LLAVE = 'vender:ana';
afterEach(() => soltarPendiente(LLAVE));
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const DOCE: PaqueteParaVender = { key: '12', name: '12 clases', classes: 12, validityDays: 30, priceCents: 210000, isTrial: false, recommended: true, yaLaTomo: false, conOtraCuenta: null };
const ANA = '00000000-0000-4000-8000-000000000001';

describe('lo que se manda (regla 2): solo un pago que cuadra, con el precio que se enseñó y lo que se vio', () => {
  it('sin forma, o repartido sin cuadrar: nada (el botón va apagado)', () => {
    expect(ventaParaMandar(ANA, DOCE, 'v1', PAGO_VACIO)).toBeNull();
    const dos = tocarForma(tocarForma(REPARTO, 'efectivo'), 'tarjeta');
    expect(ventaParaMandar(ANA, DOCE, 'v1', dos)).toBeNull();
    const conDe = escribirMonto(escribirMonto(dos, 'efectivo', '1000'), 'tarjeta', '1000'); // faltan $100
    expect(ventaParaMandar(ANA, DOCE, 'v1', conDe)).toBeNull();
  });
  it('con una forma: todo en esa forma, `precioVisto` el que se enseñó, `vio` y el `ventaId` de la hoja; el servidor lo acepta', () => {
    const v = ventaParaMandar(ANA, DOCE, 'a1b2c3d4-0000-4000-8000-000000000009', tocarForma(PAGO_VACIO, 'efectivo'));
    expect(v).toEqual({
      studentId: ANA,
      ventaId: 'a1b2c3d4-0000-4000-8000-000000000009',
      typeKey: '12',
      vio: { clases: 12, vigenciaDias: 30 },
      pago: { cortesia: false, precioVisto: 210000, pagos: [{ method: 'efectivo', amountCents: 210000 }] },
    });
    const { studentId, ...paquete } = v!;
    expect(studentId).toBe(ANA);
    expect(paqueteSchema.safeParse(paquete).success).toBe(true); // `venderSchema` (actions.ts) = { studentId } + `paqueteSchema`
  });
  it('repartido que cuadra: cada forma con lo suyo, en el orden en que se tocaron', () => {
    const dos = escribirMonto(tocarForma(tocarForma(REPARTO, 'tarjeta'), 'efectivo'), 'tarjeta', '1000');
    expect(ventaParaMandar(ANA, DOCE, 'v1', dos)?.pago).toEqual({
      cortesia: false,
      precioVisto: 210000,
      pagos: [{ method: 'tarjeta', amountCents: 100000 }, { method: 'efectivo', amountCents: 110000 }],
    });
  });
  it('el precio nuevo (se volvió a leer): se manda el que ahora se enseña, y los montos escritos que ya no cuadran no salen', () => {
    const subido = { ...DOCE, priceCents: 220000 };
    expect(ventaParaMandar(ANA, subido, 'v1', tocarForma(PAGO_VACIO, 'efectivo'))?.pago).toMatchObject({ precioVisto: 220000 });
    // Dos formas con la última puesta sola: vuelve a cuadrar con el precio nuevo.
    const sola = escribirMonto(tocarForma(tocarForma(REPARTO, 'efectivo'), 'tarjeta'), 'efectivo', '1000');
    expect(ventaParaMandar(ANA, subido, 'v1', sola)?.pago).toEqual({ cortesia: false, precioVisto: 220000, pagos: [{ method: 'efectivo', amountCents: 100000 }, { method: 'tarjeta', amountCents: 120000 }] });
    // Las dos escritas a mano para el precio de antes: ya no cuadran, nada sale.
    const aMano = escribirMonto(sola, 'tarjeta', '1100');
    expect(ventaParaMandar(ANA, DOCE, 'v1', aMano)).not.toBeNull();
    expect(ventaParaMandar(ANA, subido, 'v1', aMano)).toBeNull();
  });
  it('cortesía: sin montos', () => {
    expect(ventaParaMandar(ANA, DOCE, 'v1', elegirCortesia(PAGO_VACIO, true))?.pago).toEqual({ cortesia: true });
  });
});

describe('el ventaId de la apertura y la venta pendiente (regla 1)', () => {
  it('sin pendiente: uno nuevo en cada apertura', () => {
    const a = ventaIdAlAbrir(LLAVE);
    const b = ventaIdAlAbrir(LLAVE);
    expect(a).toMatch(UUID);
    expect(b).toMatch(UUID);
    expect(a).not.toBe(b);
  });
  it('con la venta pendiente de esa alumna: el mismo; la de otra alumna no cuenta', () => {
    guardarPendiente(LLAVE, { ventaId: 'v-pendiente' });
    expect(ventaIdAlAbrir(LLAVE)).toBe('v-pendiente');
    expect(ventaIdAlAbrir(LLAVE)).toBe('v-pendiente');
    expect(ventaIdAlAbrir('vender:bea')).not.toBe('v-pendiente');
  });
});

describe('qué hace la hoja con cada respuesta (reglas 1, 3, 4 y 6)', () => {
  const ids = { ventaId: 'v1' };
  it('sin respuesta (la red se cayó): la venta queda pendiente con sus ids, y el reintento manda los mismos', async () => {
    const mandar = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));
    expect(await guardarVenta(LLAVE, ids, mandar)).toEqual({ tipo: 'sin-respuesta' });
    expect(pendienteDe(LLAVE)).toEqual({ ventaId: 'v1' });
    // Se cierra y se vuelve a abrir: el mismo id.
    expect(ventaIdAlAbrir(LLAVE)).toBe('v1');
  });
  it('sin respuesta y la hoja se vuelve a abrir pasados 15 minutos (semanas después, la renovación): id nuevo, nunca el de la venta vieja', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      const mandar = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'));
      await guardarVenta(LLAVE, ids, mandar);
      vi.setSystemTime(Date.now() + 14 * 60_000);
      expect(ventaIdAlAbrir(LLAVE)).toBe('v1'); // dentro de la ventana: el reintento no vende dos veces
      vi.setSystemTime(Date.now() + 2 * 60_000);
      const nuevo = ventaIdAlAbrir(LLAVE);
      expect(nuevo).toMatch(UUID);
      expect(nuevo).not.toBe('v1');
      vi.setSystemTime(Date.now() + 21 * 24 * 60 * 60_000);
      expect(ventaIdAlAbrir(LLAVE)).not.toBe('v1');
    } finally {
      vi.useRealTimers();
    }
  });
  it('bien: suelta la pendiente y devuelve la venta', async () => {
    guardarPendiente(LLAVE, ids);
    const venta = { packageId: 'p9' };
    expect(await guardarVenta(LLAVE, ids, async () => ({ ok: true as const, data: venta }))).toEqual({ tipo: 'bien', data: venta });
    expect(pendienteDe(LLAVE)).toBeNull();
  });
  it('`VENTA_REPETIDA`: la primera sí quedó; suelta la pendiente y no enseña el texto del servidor', async () => {
    guardarPendiente(LLAVE, ids);
    expect(await guardarVenta(LLAVE, ids, async () => ({ ok: false as const, message: VENTA_REPETIDA }))).toEqual({ tipo: 'ya-quedo' });
    expect(pendienteDe(LLAVE)).toBeNull();
  });
  it('caso 15 del dinero: con lo guardado (`actual`), lo pasa en `guardada`; lo que no tiene su forma no pasa', async () => {
    const guardada = { cortesia: false, totalCents: 210000, pagos: [{ method: 'efectivo' as const, amountCents: 210000 }], lugar: 4 };
    guardarPendiente(LLAVE, ids);
    expect(await guardarVenta(LLAVE, ids, async () => ({ ok: false as const, message: VENTA_REPETIDA, actual: guardada }))).toEqual({ tipo: 'ya-quedo', guardada });
    expect(pendienteDe(LLAVE)).toBeNull();
    for (const raro of [null, 'x', { mismoPaquete: true }, { ...guardada, pagos: [{ method: 'cheque', amountCents: 1 }] }]) {
      guardarPendiente(LLAVE, ids);
      expect(await guardarVenta(LLAVE, ids, async () => ({ ok: false as const, message: VENTA_REPETIDA, actual: raro }))).toEqual({ tipo: 'ya-quedo' });
    }
  });
  it('el precio o el paquete que cambió, el que ya no se vende y la muestra ya tomada: piden volver a leer, con su error', async () => {
    for (const m of [PRECIO_CAMBIO, PAQUETE_CAMBIO, 'Ese paquete ya no se vende.', 'La clase muestra es una sola vez.', muestraOtraCuenta('Ana López'), MUESTRA_YA_USADA]) {
      guardarPendiente(LLAVE, ids);
      expect(await guardarVenta(LLAVE, ids, async () => ({ ok: false as const, message: m })), m).toEqual({ tipo: 'releer', mensaje: m });
      expect(pendienteDe(LLAVE), m).toBeNull();
    }
  });
  it('los demás errores van dentro de la hoja tal cual, y también sueltan la pendiente', async () => {
    for (const m of [PAGOS_NO_SUMAN, 'Elige cómo paga.', 'No tienes permiso para esto.']) {
      guardarPendiente(LLAVE, ids);
      expect(await guardarVenta(LLAVE, ids, async () => ({ ok: false as const, message: m })), m).toEqual({ tipo: 'error', mensaje: m });
      expect(pendienteDe(LLAVE), m).toBeNull();
    }
  });
  it('mientras va en camino, la venta ya está pendiente: cerrar y volver a abrir antes de la respuesta da el mismo ventaId', async () => {
    let soltar!: (r: { ok: true; data: string }) => void;
    const enCamino = guardarVenta<string>(LLAVE, ids, () => new Promise((r) => (soltar = r)));
    expect(pendienteDe(LLAVE)).toEqual({ ventaId: 'v1' });
    expect(ventaIdAlAbrir(LLAVE)).toBe('v1');
    soltar({ ok: true, data: 'venta' });
    expect(await enCamino).toEqual({ tipo: 'bien', data: 'venta' });
    expect(pendienteDe(LLAVE)).toBeNull();
  });
  it('dos aperturas con el mismo id: la segunda queda bien y la primera vuelve después sin respuesta → no revive la pendiente', async () => {
    let caer!: (e: Error) => void;
    const primera = guardarVenta(LLAVE, ids, () => new Promise<never>((_, no) => (caer = no)));
    const id2 = ventaIdAlAbrir(LLAVE); // se cerró y se volvió a abrir mientras la primera iba en camino
    expect(id2).toBe('v1');
    expect(await guardarVenta(LLAVE, { ventaId: id2 }, async () => ({ ok: true as const, data: 'venta' }))).toEqual({ tipo: 'bien', data: 'venta' });
    expect(pendienteDe(LLAVE)).toBeNull();
    caer(new TypeError('Failed to fetch'));
    expect(await primera).toEqual({ tipo: 'sin-respuesta' });
    // La venta ya quedó (con ese id): la siguiente apertura es otra venta, con otro id.
    expect(pendienteDe(LLAVE)).toBeNull();
    expect(ventaIdAlAbrir(LLAVE)).not.toBe('v1');
  });
  it('la primera que vuelve tarde (sin respuesta o con error) no toca la pendiente de una venta nueva con otro id', async () => {
    let caer!: (e: Error) => void;
    let negar!: (r: { ok: false; message: string }) => void;
    const sinResp = guardarVenta(LLAVE, ids, () => new Promise<never>((_, no) => (caer = no)));
    const conError = guardarVenta(LLAVE, ids, () => new Promise((r) => (negar = r)));
    await guardarVenta(LLAVE, ids, async () => ({ ok: true as const, data: 1 })); // quedó: se suelta
    const nueva = { ventaId: 'v2' };
    const enCamino = guardarVenta(LLAVE, nueva, () => new Promise<never>(() => {}));
    caer(new TypeError('Failed to fetch'));
    negar({ ok: false, message: PAGOS_NO_SUMAN });
    await Promise.all([sinResp, conError]);
    expect(pendienteDe(LLAVE)).toEqual({ ventaId: 'v2' });
    void enCamino;
  });
  it('la segunda se queda sin respuesta y la primera vuelve después con error: la pendiente buena no se pierde', async () => {
    let negar!: (r: { ok: false; message: string }) => void;
    const primera = guardarVenta(LLAVE, ids, () => new Promise((r) => (negar = r)));
    expect(await guardarVenta(LLAVE, ids, () => Promise.reject(new TypeError('Failed to fetch')))).toEqual({ tipo: 'sin-respuesta' });
    negar({ ok: false, message: PRECIO_CAMBIO }); // la primera no vendió, pero la segunda pudo quedar
    expect(await primera).toEqual({ tipo: 'releer', mensaje: PRECIO_CAMBIO });
    expect(pendienteDe(LLAVE)).toEqual({ ventaId: 'v1' });
    // Sigue pendiente hasta que el servidor diga qué pasó con ese id: un intento que queda (o que ya había quedado) la suelta.
    expect(await guardarVenta(LLAVE, ids, async () => ({ ok: false as const, message: PAGOS_NO_SUMAN }))).toEqual({ tipo: 'error', mensaje: PAGOS_NO_SUMAN });
    expect(pendienteDe(LLAVE)).toEqual({ ventaId: 'v1' });
    expect(await guardarVenta(LLAVE, ids, async () => ({ ok: false as const, message: VENTA_REPETIDA }))).toEqual({ tipo: 'ya-quedo' });
    expect(pendienteDe(LLAVE)).toBeNull();
  });
  it('el alta (9) reconoce su propio «ya había quedado» con `esRepetida`', async () => {
    const ALTA_REPETIDA = 'Esta alta ya se guardó con otros datos.';
    expect(await guardarVenta(LLAVE, ids, async () => ({ ok: false as const, message: ALTA_REPETIDA }), { esRepetida: (m) => m === ALTA_REPETIDA })).toEqual({ tipo: 'ya-quedo' });
    expect(pendienteDe(LLAVE)).toBeNull();
  });
  it('`GENERIC_ERROR` (la base se cayó al guardar: la venta pudo quedar) cuenta como sin respuesta: no suelta la pendiente', async () => {
    expect(await guardarVenta(LLAVE, ids, async () => ({ ok: false as const, message: GENERIC_ERROR }))).toEqual({ tipo: 'sin-respuesta', mensaje: GENERIC_ERROR });
    expect(pendienteDe(LLAVE)).toEqual({ ventaId: 'v1' });
    expect(ventaIdAlAbrir(LLAVE)).toBe('v1');
    // Y sigue siendo un intento dudoso: el error de otro intento con ese id no la suelta.
    expect(await guardarVenta(LLAVE, ids, async () => ({ ok: false as const, message: PAGOS_NO_SUMAN }))).toEqual({ tipo: 'error', mensaje: PAGOS_NO_SUMAN });
    expect(pendienteDe(LLAVE)).toEqual({ ventaId: 'v1' });
  });
  it('se llama una vez por intento: no reintenta sola', async () => {
    const mandar = vi.fn().mockRejectedValue(new Error('x'));
    await guardarVenta(LLAVE, ids, mandar);
    expect(mandar).toHaveBeenCalledTimes(1);
  });
  it('lo que llega al navegador: solo módulos puros, y nada a `console`', () => {
    const texto = readFileSync(new URL('../src/lib/panel/alumnas/guardar-venta.ts', import.meta.url), 'utf8');
    const valores = [...texto.matchAll(/^\s*(?:import|export)\s+(?!type\b)(?:[^'";]*?\sfrom\s+)?['"]([^'"]+)['"]/gm)].map((m) => m[1]);
    // `sin-sesion` (5a, F3): la sesión vencida va a Entrar en lugar de contar como «sin respuesta»; también llega al navegador.
    expect(valores).toEqual(['@/lib/messages', '@/lib/panel/alumnas/pendientes', '@/lib/panel/alumnas/venta', '@/lib/panel/sin-sesion']);
    expect(texto).not.toMatch(/console\./);
  });
});
