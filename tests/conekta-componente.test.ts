import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { componenteFalso } from './helpers/componente-conekta-falso';

/*
 * La pieza real de Conekta sin Conekta (spec 3b §4 y §17, caso 3): qué se le pide, cuándo se puede pagar y qué se entiende de
 * cada aviso suyo. Regla: ningún aviso cuenta como pago, y con duda es `enviado` o `sin_red`, nunca `fallo`.
 */
const DATOS = { checkoutRequestId: '235c92c6-a174-45f7-9daa-6a1718c2d521', llavePublica: 'key_publica_de_mentira', locale: 'es' };
let quitar: (() => void) | null = null;

async function abre(x: { enLinea?: boolean; llega?: boolean; lista?: boolean } = {}) {
  // El script se carga una vez por página: módulo nuevo en cada prueba.
  vi.resetModules();
  const { crearPiezaConekta, POR_CONFIRMAR } = await import('@/components/alumna/compra/conekta-componente');
  const c = componenteFalso(x);
  const estados: { visible: boolean; lista: boolean; fallo: boolean }[] = [];
  const sola = vi.fn();
  const pieza = crearPiezaConekta({ datos: DATOS, alCambiar: (e) => estados.push(e), alPagarSola: sola });
  quitar = pieza.montar();
  if (x.llega !== false) await c.llega();
  if (x.lista !== false && x.llega !== false) c.lista();
  return { c, pieza, sola, POR_CONFIRMAR, estado: () => estados.at(-1) ?? { visible: false, lista: false, fallo: false } };
}
/** Cómo va una promesa, sin esperarla. */
async function queDijo<T>(p: Promise<T>) {
  let r: T | 'sigue' = 'sigue';
  void p.then((v) => (r = v));
  await vi.advanceTimersByTimeAsync(0);
  return r;
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  quitar?.();
  quitar = null;
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Los datos que da el conductor', () => {
  it('solo con el checkout, la llave pública y el idioma; los del simulado u otros, null', async () => {
    const { datosConekta } = await import('@/components/alumna/compra/conekta-componente');
    expect(datosConekta(DATOS)).toEqual(DATOS);
    for (const d of [{ ref: 'sim_1' }, {}, null, { ...DATOS, llavePublica: '' }, { ...DATOS, checkoutRequestId: 3 }]) expect(datosConekta(d)).toBeNull();
  });
});

describe('Cómo se monta', () => {
  it('su script oficial, una vez, con crossorigin; y la pieza con nuestro botón y nuestros colores', async () => {
    const { c, POR_CONFIRMAR } = await abre({ lista: false });
    expect(c.guiones.map((g) => [g.src, g.crossOrigin])).toEqual([['https://pay.conekta.com/v1.0/js/conekta-checkout.min.js', 'anonymous']]);
    expect(c.montajes).toHaveLength(1);
    expect(c.montajes[0].config).toEqual({ checkoutRequestId: DATOS.checkoutRequestId, publicKey: DATOS.llavePublica, locale: 'es', targetIFrame: POR_CONFIRMAR.destino('luma-pieza-conekta'), useExternalSubmit: true });
    expect(c.montajes[0].options).toEqual({ autoResize: true, backgroundMode: 'lightMode', inputType: 'minimalMode', colorPrimary: '#2c2c2c', colorText: '#2c2c2c', colorLabel: '#606161' });
  });
  it('quitada antes de que llegue el script (o el doble montaje de React): no monta dos', async () => {
    const { c, pieza } = await abre({ llega: false });
    quitar!();
    quitar = pieza.montar();
    await c.llega();
    expect(c.guiones).toHaveLength(1);
    expect(c.montajes).toHaveLength(1);
  });
  it('se ve cuando avisa que cargó; se puede pagar solo cuando da su función', async () => {
    const { c, estado } = await abre({ lista: false });
    expect(estado()).toEqual({ visible: false, lista: false, fallo: false });
    c.avisa('onGetInfoSuccess', { initLoadTime: 900 });
    expect(estado()).toEqual({ visible: true, lista: false, fallo: false });
    c.lista();
    expect(estado()).toEqual({ visible: true, lista: true, fallo: false });
  });
  it('si no cargó el script, lo pide otra vez; tras varias, al volver la red', async () => {
    const { c } = await abre({ llega: false });
    for (let i = 0; i < 3; i++) {
      await c.falla();
      expect(c.guiones).toHaveLength(i + 1);
      await vi.advanceTimersByTimeAsync(5_000);
      expect(c.guiones).toHaveLength(i + 2);
    }
    await c.falla();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(c.guiones).toHaveLength(4);
    expect(c.quitados).toHaveLength(4);
    await c.vuelveLaRed();
    expect(c.guiones).toHaveLength(5);
    await c.llega();
    expect(c.montajes).toHaveLength(1);
  });
  it('si la pieza truena al montarse, no se pudo abrir y no se monta otra encima', async () => {
    const queja = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { c, estado, pieza } = await abre({ llega: false });
    c.Integration.mockImplementation(() => {
      throw new Error('x');
    });
    await c.llega();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(c.Integration).toHaveBeenCalledTimes(1);
    expect(estado()).toEqual({ visible: false, lista: false, fallo: true });
    expect(await queDijo(pieza.enviar())).toBe('fallo');
    // Nunca la llave ni el checkout en el registro.
    expect(JSON.stringify(queja.mock.calls)).not.toMatch(/key_|235c92c6/);
  });
});

// Aprobado el 2026-12-25 (ELECCIONES-COMPRA): «No pudimos abrir el pago. No se te cobró nada.». `fallo` lo enciende y dice dinero:
// solo mientras Conekta nunca haya dado su función de pagar ni avisado de un pago.
describe('No se pudo abrir (`fallo`)', () => {
  const callada = () => vi.spyOn(console, 'error').mockImplementation(() => undefined);
  it('el script no cargó: hasta agotar sus reintentos, no antes', async () => {
    const { c, estado, sola } = await abre({ llega: false });
    for (let i = 0; i < 3; i++) {
      await c.falla();
      expect(estado().fallo).toBe(false);
      await vi.advanceTimersByTimeAsync(5_000);
    }
    await c.falla();
    expect(estado()).toEqual({ visible: false, lista: false, fallo: true });
    // Sin formulario a la vista no hay pago del que dudar.
    expect(sola).not.toHaveBeenCalled();
  });
  it('vuelve la red: se quita y empieza de nuevo, con sus reintentos y su espera', async () => {
    const { c, estado } = await abre({ llega: false });
    for (let i = 0; i < 3; i++) {
      await c.falla();
      await vi.advanceTimersByTimeAsync(5_000);
    }
    await c.falla();
    await c.vuelveLaRed();
    expect(estado().fallo).toBe(false);
    await c.falla();
    expect(estado().fallo).toBe(false);
    await vi.advanceTimersByTimeAsync(5_000);
    expect(c.guiones).toHaveLength(6);
    await c.llega();
    c.lista();
    expect(estado()).toEqual({ visible: true, lista: true, fallo: false });
    expect(c.montajes).toHaveLength(1);
  });
  it('el script ni carga ni falla: a su espera', async () => {
    const { estado, POR_CONFIRMAR } = await abre({ llega: false });
    await vi.advanceTimersByTimeAsync(POR_CONFIRMAR.esperaFormularioMs - 1);
    expect(estado().fallo).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(estado().fallo).toBe(true);
  });
  it('el script cargó y el formulario nunca salió: la espera cuenta desde que se montó', async () => {
    const { c, estado, sola, POR_CONFIRMAR } = await abre({ llega: false });
    await vi.advanceTimersByTimeAsync(20_000);
    await c.llega();
    await vi.advanceTimersByTimeAsync(POR_CONFIRMAR.esperaFormularioMs - 1);
    expect(estado().fallo).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(estado().fallo).toBe(true);
    expect(sola).not.toHaveBeenCalled();
  });
  it('avisa un error antes de verse: ya, sin esperar', async () => {
    callada();
    const { c, estado, sola } = await abre({ lista: false });
    c.avisa('onErrorPayment', 'x');
    expect(estado().fallo).toBe(true);
    expect(sola).not.toHaveBeenCalled();
  });
  it('con el formulario a la vista y sin su función: espera más (puede estar escribiendo) y antes le pregunta al servidor', async () => {
    const { c, estado, sola, POR_CONFIRMAR } = await abre({ lista: false });
    c.avisa('onGetInfoSuccess', {});
    await vi.advanceTimersByTimeAsync(POR_CONFIRMAR.esperaFuncionMs - 1);
    expect(estado().fallo).toBe(false);
    sola.mockImplementation(() => expect(estado().fallo).toBe(false));
    await vi.advanceTimersByTimeAsync(1);
    expect(sola).toHaveBeenCalledTimes(1);
    expect(estado().fallo).toBe(true);
  });
  it('un error con el formulario a la vista y sin su función: pudo ser un pago con Enter, se le pregunta al servidor', async () => {
    callada();
    const { c, estado, sola } = await abre({ lista: false });
    c.avisa('onGetInfoSuccess', {});
    c.avisa('onErrorPayment', 'x');
    expect(sola).toHaveBeenCalledTimes(1);
    expect(estado().fallo).toBe(true);
  });
  it.each([
    ['el formulario', 'onGetInfoSuccess', {}],
    ['su función', 'onUpdateSubmitTrigger', () => undefined],
  ] as const)('llega tarde %s: se quita solo', async (_, aviso, dato) => {
    const { c, estado, POR_CONFIRMAR } = await abre({ lista: false });
    await vi.advanceTimersByTimeAsync(POR_CONFIRMAR.esperaFormularioMs);
    expect(estado().fallo).toBe(true);
    c.avisa(aviso, dato);
    expect(estado()).toMatchObject({ visible: true, fallo: false });
  });
  it('ya dio su función: nunca más, ni con la espera, ni si la retira, ni con un error', async () => {
    const { c, estado, POR_CONFIRMAR } = await abre();
    c.avisa('onUpdateSubmitTrigger', null);
    c.avisa('onErrorPayment', 'x');
    await vi.advanceTimersByTimeAsync(POR_CONFIRMAR.esperaFuncionMs * 2);
    expect(estado().fallo).toBe(false);
  });
  it.each(['onFinalizePayment', 'onChargeFailed'] as const)('%s sin haber dado su función: hubo un pago; ni sale ni se queda', async (aviso) => {
    const { c, estado, sola, POR_CONFIRMAR } = await abre({ lista: false });
    await vi.advanceTimersByTimeAsync(POR_CONFIRMAR.esperaFormularioMs);
    expect(estado().fallo).toBe(true);
    c.avisa(aviso, {});
    expect(sola).toHaveBeenCalledTimes(1);
    expect(estado().fallo).toBe(false);
    await vi.advanceTimersByTimeAsync(POR_CONFIRMAR.esperaFuncionMs * 2);
    expect(estado().fallo).toBe(false);
  });
  it('quitada de la página: su espera ya no avisa', async () => {
    const { estado, POR_CONFIRMAR } = await abre({ lista: false });
    quitar!();
    quitar = null;
    await vi.advanceTimersByTimeAsync(POR_CONFIRMAR.esperaFuncionMs * 2);
    expect(estado().fallo).toBe(false);
  });
});

describe('Mandar el pago', () => {
  it('llama a su función, sin nada, y espera: que contestara la función no dice que pagó', async () => {
    const { c, pieza } = await abre();
    const p = pieza.enviar();
    expect(c.submit.mock.calls).toEqual([[]]);
    expect(await queDijo(p)).toBe('sigue');
  });
  it('dos toques: un solo envío', async () => {
    const { c, pieza } = await abre();
    const [a, b] = [pieza.enviar(), pieza.enviar()];
    expect(c.submit).toHaveBeenCalledTimes(1);
    c.avisa('onFinalizePayment', { id: 'ord_1', status: 'paid' });
    expect([await a, await b]).toEqual(['enviado', 'enviado']);
  });
  it('sin su función todavía: `fallo`, porque de aquí no salió nada', async () => {
    const { c, pieza } = await abre({ lista: false });
    expect(await pieza.enviar()).toBe('fallo');
    expect(c.submit).not.toHaveBeenCalled();
  });
  it('usa siempre la última función que dio; si lo que da no es una función, ya no se puede pagar', async () => {
    const { c, pieza, estado } = await abre();
    const nueva = vi.fn();
    c.avisa('onUpdateSubmitTrigger', nueva);
    void pieza.enviar();
    expect(nueva).toHaveBeenCalledTimes(1);
    expect(c.submit).not.toHaveBeenCalled();
    c.avisa('onUpdateSubmitTrigger', null);
    expect(estado().lista).toBe(false);
  });
  it.each([
    ['onFinalizePayment', { id: 'ord_1', status: 'paid' }],
    ['onFinalizePayment', undefined],
    ['onChargeFailed', { code: 'card_declined', message: 'x' }],
    ['onErrorPayment', 'x'],
    ['onFormError', { campo: 'x' }],
  ] as const)('%s: `enviado`, y lo que pasó lo dice el servidor', async (aviso, dato) => {
    const { c, pieza } = await abre();
    const p = pieza.enviar();
    c.avisa(aviso, dato);
    expect(await p).toBe('enviado');
  });
  it('un error sin señal: `sin_red`', async () => {
    const { c, pieza } = await abre();
    const p = pieza.enviar();
    c.red.onLine = false;
    c.avisa('onErrorPayment', 'x');
    expect(await p).toBe('sin_red');
  });
  it('su función lanza: pudo salir, `enviado`', async () => {
    const { c, pieza } = await abre();
    c.submit.mockImplementation(() => {
      throw new Error('x');
    });
    expect(await pieza.enviar()).toBe('enviado');
  });
  it('su función da una promesa que falla: `enviado`, sin esperar al tope; la de un envío anterior no contesta por el nuevo', async () => {
    const { c, pieza } = await abre();
    c.submit.mockImplementation(() => Promise.reject(new Error('x')));
    expect(await queDijo(pieza.enviar())).toBe('enviado');
    let falla!: (e: Error) => void;
    c.submit.mockImplementation(() => new Promise((_, mal) => (falla = mal)));
    const uno = pieza.enviar();
    c.avisa('onChargeFailed', {});
    await uno;
    c.submit.mockImplementation(() => undefined);
    const dos = pieza.enviar();
    falla(new Error('x'));
    expect(await queDijo(dos)).toBe('sigue');
  });
  it('«se procesó» con una acción siguiente (el banco): sigue esperando, sin quitarle la pieza', async () => {
    const { c, pieza } = await abre();
    const p = pieza.enviar();
    c.avisa('onFinalizePayment', { id: 'ord_1', nextAction: { type: 'x' } });
    expect(await queDijo(p)).toBe('sigue');
    c.avisa('onFinalizePayment', { id: 'ord_1', nextAction: null });
    expect(await p).toBe('enviado');
  });
  it('avisa dentro de su propia función: cuenta', async () => {
    const { c, pieza, sola } = await abre();
    c.submit.mockImplementation(() => c.avisa('onChargeFailed', { message: 'x' }));
    expect(await pieza.enviar()).toBe('enviado');
    expect(sola).not.toHaveBeenCalled();
  });
  it('nunca avisa: al tope, `enviado`; sin señal, `sin_red`', async () => {
    const { pieza, POR_CONFIRMAR, c } = await abre();
    const p = pieza.enviar();
    await vi.advanceTimersByTimeAsync(POR_CONFIRMAR.topeRespuestaMs - 1);
    expect(await queDijo(p)).toBe('sigue');
    await vi.advanceTimersByTimeAsync(1);
    expect(await p).toBe('enviado');
    c.red.onLine = false;
    const q = pieza.enviar();
    await vi.advanceTimersByTimeAsync(POR_CONFIRMAR.topeRespuestaMs);
    expect(await q).toBe('sin_red');
  });
  it('la quitan de la página a medio envío: no se queda colgada, `enviado`', async () => {
    const { pieza } = await abre();
    const p = pieza.enviar();
    quitar!();
    quitar = null;
    expect(await p).toBe('enviado');
  });
});

describe('Lo que avisa sin que tocaran nuestro botón (R29)', () => {
  it.each(['onFinalizePayment', 'onChargeFailed', 'onErrorPayment'] as const)('%s: la página se entera', async (aviso) => {
    const { c, sola } = await abre();
    c.avisa(aviso, 'x');
    expect(sola).toHaveBeenCalledTimes(1);
  });
  it('un error de sus campos mientras escribe no es un pago', async () => {
    const { c, sola } = await abre();
    c.avisa('onFormError', 'x');
    expect(sola).not.toHaveBeenCalled();
  });
  it('un error antes de poder pagar no es un pago; que diga que pagó o que el cargo falló, sí', async () => {
    const queja = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { c, sola } = await abre({ lista: false });
    c.avisa('onErrorPayment', 'texto de Conekta');
    expect(sola).not.toHaveBeenCalled();
    // Queda en el registro que no se pudo abrir, sin lo que dijo.
    expect(queja).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(queja.mock.calls)).not.toContain('texto de Conekta');
    c.avisa('onFinalizePayment', {});
    expect(sola).toHaveBeenCalledTimes(1);
  });
  it('ya quitada de la página: nada', async () => {
    const { c, sola, estado } = await abre();
    const antes = estado();
    quitar!();
    quitar = null;
    c.avisa('onFinalizePayment', {});
    c.avisa('onUpdateSubmitTrigger', null);
    expect(sola).not.toHaveBeenCalled();
    expect(estado()).toEqual(antes);
  });
});
