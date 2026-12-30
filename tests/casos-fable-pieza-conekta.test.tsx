import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const servidor = vi.hoisted(() => ({ pedir: (() => Promise.resolve(null)) as (...a: unknown[]) => Promise<unknown> }));
vi.mock('react', async (o) => ({ ...(await o<typeof import('react')>()), ...(await import('./helpers/ganchos')).ganchos }));
vi.mock('@/app/alumna/_acciones/compra', () => ({ revisarCompraAccion: (...a: unknown[]) => servidor.pedir(...a), reintentarCobroAccion: vi.fn(), empezarCompraAccion: vi.fn() }));
vi.mock('@/app/alumna/_acciones/compra-prueba', () => ({ pagoDePruebaAccion: vi.fn() }));
vi.mock('next/navigation', () => ({ usePathname: () => '/compra/x', useRouter: () => ({}) }));
vi.mock('@/components/alumna/regresar-gesto', () => ({ useSalidaDelGesto: () => undefined }));

import type { PagoProps } from '@/components/alumna/compra/pago';
import type { EnvioPieza } from '@/components/alumna/compra/pieza-cobro';
import type { CompraParaAlumna } from '@/lib/compra/leer';
import { componenteFalso } from './helpers/componente-conekta-falso';

/*
 * Casos de Fable para romper la pieza real de Conekta YA JUNTA con Pago (07cf2671): la página `Pago` de verdad, con su motor, y
 * `PiezaConekta` de verdad colgada de lo que Pago le pasa (los ganchos en chico no pintan hijos: aquí se monta y se quita la
 * pieza cuando el árbol de Pago la trae o la deja de traer, como haría React). Conekta es el componente falso y el servidor,
 * `revisarCompraAccion` de mentira: contesta lo que diga `srv.dice`, o a mano con `consulta.contesta(...)`.
 *
 * Reglas: ningún aviso del formulario cuenta como pago; con duda, `enviado` o `sin_red`, nunca `fallo`; «Pagar» no vuelve
 * mientras no se sepa cómo quedó un pago que pudo salir; nunca dos cobros. «Se sabe» = una respuesta buena del servidor, con su
 * turno, de una consulta que salió DESPUÉS del último aviso de pago.
 */

type Estado = CompraParaAlumna['vista']['estado'];
type Consulta = { vuelve: boolean; escribiendo: boolean; contesta: (e?: Estado, sinTurno?: boolean) => void };
const T0 = Date.parse('2026-12-09T15:51:13.000Z');
const DIRECCION = 'https://luma.test/compra/x';
const DATOS = { checkoutRequestId: '235c92c6-a174-45f7-9daa-6a1718c2d521', llavePublica: 'key_publica_de_mentira', locale: 'es' };
const POR_PAGAR: Estado = 'por_pagar_sin_lugar';
const PAGADA = 'pagada_sin_clase' as Estado;

const compraDe = (estado: Estado) =>
  ({
    saleId: '11111111-1111-4111-8111-111111111111',
    vista: { estado, motivoRechazo: null, porQuePerdio: null, lugarHasta: null, revisandoLugar: false, claseDespues: null, devolverCents: null, devueltoCents: null, enRevision: false },
    paquete: { name: '12 clases', classes: 12, validityDays: 30 },
    totalCents: 210_000, empiezaEnFila: false, clase: null, lugar: null,
    pantalla: { tipo: 'embebido', datos: DATOS },
    pagoId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', ofertaHasta: null, ofertaReformer: null, reformerCambio: null,
    vence: new Date(T0 + 50 * 60_000),
    eleccion: { typeId: '33333333-3333-4333-8333-333333333333', precioVistoCents: 210_000, reformerId: null, reformerNumber: null, claseVista: null },
    coach: null,
  }) as unknown as CompraParaAlumna;

type Abre = { estado?: Estado; volvio?: PagoProps['volvio']; direccion?: string; enLinea?: boolean; caida?: boolean; aMano?: boolean; llega?: boolean; lista?: boolean };
const cierres: (() => void)[] = [];
let ganchos: typeof import('./helpers/ganchos') | null = null;

async function abre(x: Abre = {}) {
  // El script de Conekta se carga una vez por página: todo nuevo en cada caso.
  vi.resetModules();
  const c = componenteFalso({ enLinea: x.enLinea });
  // Lo que las librerías de la página leen del navegador al cargarse.
  Object.assign(c.red, { userAgent: 'node', platform: '', maxTouchPoints: 0 });
  const oyentes = new Map<string, Set<() => void>>();
  const recarga = vi.fn();
  Object.assign(window, {
    addEventListener: (n: string, f: () => void) => void (oyentes.get(n) ?? oyentes.set(n, new Set()).get(n)!).add(f),
    removeEventListener: (n: string, f: () => void) => void oyentes.get(n)?.delete(f),
    location: { href: x.direccion ?? DIRECCION, pathname: '/compra/x', reload: recarga, replace: vi.fn(), assign: vi.fn() },
    // La marca `?volvio=` de verdad: lo que el motor escribe se queda en la dirección.
    history: { replaceState: (_a: unknown, _b: string, u: string) => void (window.location.href = new URL(u, window.location.href).href) },
  });
  Object.assign(document, { visibilityState: 'visible', addEventListener: vi.fn(), removeEventListener: vi.fn() });

  const inicial = compraDe(x.estado ?? POR_PAGAR);
  const srv = { dice: inicial.vista.estado, sinTurno: false, aMano: x.aMano ?? false, caida: x.caida ?? false, consultas: [] as Consulta[] };
  // El sondeo nunca trae la pieza (`pantalla: null`).
  const respuesta = (e: Estado, sinTurno: boolean) => ({ ok: true as const, data: { ...inicial, vista: { ...inicial.vista, estado: e }, pantalla: null, ...(sinTurno && { sinTurno: true as const }) } });
  servidor.pedir = (_id, vuelve, escribiendo) => {
    let contesta: Consulta['contesta'] = () => undefined;
    const p = srv.caida
      ? Promise.reject(new Error('sin red'))
      : srv.aMano
        ? new Promise((r) => (contesta = (e = srv.dice, st = false) => r(respuesta(e, st))))
        : Promise.resolve(respuesta(srv.dice, srv.sinTurno));
    srv.consultas.push({ vuelve: vuelve === true, escribiendo: escribiendo === true, contesta });
    return p;
  };

  // El `react` de mentira se arma una vez y se queda con los ganchos de entonces: los mismos para todos los casos.
  ganchos ??= await import('./helpers/ganchos');
  const { montar, buscar } = ganchos;
  const { Pago, CabezaPago } = await import('@/components/alumna/compra/pago');
  const { PiezaCobro, PiezaConekta } = await import('@/components/alumna/compra/pieza-cobro');
  const { POR_CONFIRMAR } = await import('@/components/alumna/compra/conekta-componente');

  const props: PagoProps = {
    compra: inicial, ahora: new Date(T0).toISOString(), volvio: x.volvio ?? null, clase: null, escribirUrl: null, pedir: null, transferir: { whatsapp: null, telefono: null } as PagoProps['transferir'],
    eleccion: { typeId: '33333333-3333-4333-8333-333333333333', vio: { priceCents: 210_000, classes: 12, validityDays: 30 } },
    regresarHref: '/comprar', cerrarHref: '/', piezaDePrueba: false, motivos: [],
  };
  const caja: { pago: { arbol: unknown; quitar(): void } | null; pieza: { quitar(): void } | null; cerrada: boolean } = { pago: null, pieza: null, cerrada: false };
  const arbol = () => caja.pago?.arbol ?? null;
  // Lo que haría React tras cada pintada de Pago: monta la pieza si el árbol la trae, la quita si ya no.
  const acomoda = () => {
    if (caja.cerrada) return;
    const e = buscar(arbol(), (y) => y.type === PiezaCobro);
    if (e && !caja.pieza) caja.pieza = montar(() => PiezaConekta({ datos: e.props.conekta as typeof DATOS, quieta: false, alPagarSola: e.props.alPagarSola as () => void, mango: e.props.ref as never }));
    else if (!e && caja.pieza) {
      caja.pieza.quitar();
      caja.pieza = null;
    }
  };
  caja.pago = montar(() => {
    queueMicrotask(acomoda);
    return Pago(props);
  });
  const cierra = () => {
    if (caja.cerrada) return;
    caja.cerrada = true;
    caja.pieza?.quitar();
    caja.pago?.quitar();
  };
  cierres.push(cierra);

  const paso = async (ms = 0) => {
    await vi.advanceTimersByTimeAsync(ms);
    for (let i = 0; i < 6; i++) await vi.advanceTimersByTimeAsync(0);
  };
  const boton = () => buscar(arbol(), (e) => 'data-boton-pago' in e.props);
  const t = {
    c, srv, recarga, paso, cierra, POR_CONFIRMAR,
    /** El botón de abajo se puede tocar (ni apagado ni ocupado). */
    activo: () => {
      const b = boton();
      return !!b && !b.props.apagado && !b.props.loading;
    },
    letrero: () => {
      const h = boton()?.props.children;
      return Array.isArray(h) ? String(h[1]) : '';
    },
    /** Toca el botón tal como está pintado ahora; false si estaba apagado u ocupado. */
    toca: () => {
      const b = boton();
      if (!b || b.props.apagado || b.props.loading) return false;
      (b.props.onClick as () => void)();
      return true;
    },
    pantalla: () => buscar(arbol(), (e) => 'data-pago' in e.props)?.props['data-pago'],
    hayPieza: () => buscar(arbol(), (e) => e.type === PiezaCobro) !== null,
    sinInternet: () => buscar(arbol(), (e) => (e.props.m as { fuerte?: string } | undefined)?.fuerte === 'Sin internet.') !== null,
    /** Mientras paga, «Regresar» y la ✕ escondidas. */
    sinSalida: () => buscar(arbol(), (e) => e.type === CabezaPago)?.props.pagando,
    marca: () => new URL(window.location.href).searchParams.get('volvio'),
    red: (hay: boolean) => {
      c.red.onLine = hay;
      oyentes.get(hay ? 'online' : 'offline')?.forEach((f) => f());
    },
    ultima: () => srv.consultas.at(-1)!,
    conErrorDeFormulario: (e: EnvioPieza) => void ((POR_CONFIRMAR as { trasErrorDeFormulario: EnvioPieza }).trasErrorDeFormulario = e),
  };
  await paso();
  if (x.llega !== false) {
    await c.llega();
    if (x.lista !== false) {
      c.avisa('onGetInfoSuccess', { initLoadTime: 900 });
      c.lista();
    }
    await paso();
  }
  return t;
}

beforeEach(() => void vi.useFakeTimers({ now: T0 }));
afterEach(() => {
  for (const f of cierres.splice(0)) f();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Pago y la pieza juntos: lo de siempre', () => {
  it('la marca va a la dirección antes de llamar a su función, y «se procesó correctamente» no es un pago', async () => {
    const t = await abre();
    expect(t.activo()).toBe(true);
    let marcaAlCobrar: string | null = null;
    t.c.submit.mockImplementation(() => void (marcaAlCobrar = t.marca()));
    t.srv.aMano = true;
    expect(t.toca()).toBe(true);
    await t.paso();
    expect(t.c.submit.mock.calls).toEqual([[]]);
    expect(marcaAlCobrar).toBe(String(T0));
    expect(t.letrero()).toBe('Pagando…');
    t.c.avisa('onFinalizePayment', { id: 'ord_1', status: 'paid', charge: { status: 'paid', paidAt: 1 } });
    await t.paso();
    // Nada se da por pagado: ni recarga ni otro estado; se le pregunta al servidor como «vuelve de pagar».
    expect(t.recarga).not.toHaveBeenCalled();
    expect(t.pantalla()).toBe(POR_PAGAR);
    expect(t.activo()).toBe(false);
    expect(t.ultima()).toMatchObject({ vuelve: true, escribiendo: false });
    t.ultima().contesta(PAGADA);
    await t.paso();
    expect(t.recarga).toHaveBeenCalledTimes(1);
    expect(t.activo()).toBe(false);
  });
  it('dos toques seguidos, antes de que la página se vuelva a pintar: un solo cobro', async () => {
    const t = await abre();
    expect(t.toca()).toBe(true);
    t.toca();
    t.toca();
    await t.paso();
    expect(t.c.submit).toHaveBeenCalledTimes(1);
  });
  it('a los 30 s vuelven las salidas, pero «Pagar» sigue ocupado', async () => {
    const t = await abre();
    t.toca();
    await t.paso();
    expect(t.sinSalida()).toBe(true);
    await t.paso(30_000);
    expect(t.sinSalida()).toBe(false);
    expect(t.activo()).toBe(false);
    expect(t.c.submit).toHaveBeenCalledTimes(1);
  });
  it('toca justo cuando la pieza retira su función: no sale nada (`fallo`), se pregunta igual y «Pagar» espera la función nueva', async () => {
    const t = await abre();
    t.srv.aMano = true;
    t.c.avisa('onUpdateSubmitTrigger', null);
    // La página todavía no se pinta: el botón se ve activo.
    expect(t.toca()).toBe(true);
    await t.paso();
    expect(t.c.submit).not.toHaveBeenCalled();
    expect(t.marca()).toBeNull();
    expect(t.activo()).toBe(false);
    t.ultima().contesta();
    await t.paso();
    expect(t.activo()).toBe(false);
    t.c.lista();
    await t.paso();
    expect(t.activo()).toBe(true);
  });
});

describe('Avisos dobles, tardíos y fuera de orden', () => {
  it('dos avisos del mismo cobro en el mismo instante: una sola vuelta, y «Pagar» hasta que conteste el servidor', async () => {
    const t = await abre();
    t.srv.aMano = true;
    t.toca();
    await t.paso();
    t.c.avisa('onChargeFailed', { code: 'card_declined', message: 'x' });
    t.c.avisa('onErrorPayment', 'x');
    await t.paso();
    expect(t.srv.consultas).toHaveLength(1);
    expect(t.activo()).toBe(false);
    t.ultima().contesta(POR_PAGAR, true);
    await t.paso();
    // Sin turno: es lo guardado, no dice cómo quedó.
    expect(t.activo()).toBe(false);
    await t.paso(5_000);
    t.ultima().contesta(POR_PAGAR);
    await t.paso();
    expect(t.activo()).toBe(true);
    expect(t.c.submit).toHaveBeenCalledTimes(1);
  });
  it('un aviso de pago que llega con la consulta ya en el aire; esa respuesta es de antes y no debe devolver «Pagar»', async () => {
    const t = await abre();
    t.srv.aMano = true;
    t.toca();
    await t.paso();
    // Primero un error que no dice si cobró…
    t.c.avisa('onErrorPayment', 'x');
    await t.paso();
    expect(t.srv.consultas).toHaveLength(1);
    const deAntes = t.ultima();
    // …y, con esa consulta en camino, «se procesó correctamente».
    t.c.avisa('onFinalizePayment', { id: 'ord_1', status: 'paid' });
    await t.paso();
    deAntes.contesta(POR_PAGAR);
    await t.paso();
    // La consulta salió antes del segundo aviso: no sabe de él (como ya se cuida en «revisando», con `solos`).
    expect(t.activo()).toBe(false);
    expect(t.srv.consultas.length).toBeGreaterThan(1);
  });
  it('el tope de 5 minutos vence sin aviso; el servidor dice que no hay cobro y «Pagar» vuelve; el aviso tardío lo apaga otra vez', async () => {
    const t = await abre();
    t.toca();
    for (let i = 0; i < 19; i++) {
      await t.paso(15_000);
      expect(t.activo()).toBe(false);
      expect(t.hayPieza()).toBe(true);
    }
    await t.paso(15_000);
    expect(t.c.submit).toHaveBeenCalledTimes(1);
    expect(t.activo()).toBe(true);
    t.srv.aMano = true;
    t.c.avisa('onFinalizePayment', { id: 'ord_1', status: 'paid' });
    await t.paso();
    expect(t.activo()).toBe(false);
    expect(t.letrero()).toBe('Pagando…');
    expect(t.marca()).not.toBeNull();
    expect(t.ultima().vuelve).toBe(true);
    t.ultima().contesta(PAGADA);
    await t.paso();
    expect(t.recarga).toHaveBeenCalledTimes(1);
  });
  it('el aviso tardío del primer intento cierra el segundo: manda el servidor, y el aviso verdadero vuelve a apagar «Pagar»', async () => {
    const t = await abre();
    t.toca();
    await t.paso(t.POR_CONFIRMAR.topeRespuestaMs);
    expect(t.toca()).toBe(true);
    await t.paso();
    expect(t.c.submit).toHaveBeenCalledTimes(2);
    // El aviso del primero llega ahora: la pieza no sabe de cuál es.
    t.c.avisa('onChargeFailed', { message: 'x' });
    await t.paso();
    expect(t.ultima().vuelve).toBe(true);
    t.srv.aMano = true;
    t.c.avisa('onFinalizePayment', { id: 'ord_1', status: 'paid' });
    await t.paso();
    expect(t.activo()).toBe(false);
    expect(t.recarga).not.toHaveBeenCalled();
    t.ultima().contesta(PAGADA);
    await t.paso();
    expect(t.recarga).toHaveBeenCalledTimes(1);
  });
  it('el aviso llega a la vez que la respuesta de un sondeo que salió antes de tocar «Pagar»: esa respuesta no cuenta', async () => {
    const t = await abre();
    t.srv.aMano = true;
    await t.paso(15_000);
    expect(t.srv.consultas).toHaveLength(1);
    const sondeo = t.ultima();
    expect(sondeo).toMatchObject({ vuelve: false, escribiendo: true });
    t.toca();
    await t.paso();
    t.c.avisa('onChargeFailed', { message: 'x' });
    sondeo.contesta(POR_PAGAR);
    await t.paso();
    expect(t.activo()).toBe(false);
    expect(t.srv.consultas).toHaveLength(2);
    expect(t.ultima().vuelve).toBe(true);
    t.ultima().contesta(POR_PAGAR);
    await t.paso();
    expect(t.activo()).toBe(true);
  });
  it('la función de cobrar cambia a medio envío, y luego la retira: se cobra una vez, y el siguiente toque usa la última', async () => {
    const t = await abre();
    const [segunda, tercera] = [vi.fn(), vi.fn()];
    t.toca();
    await t.paso();
    t.c.avisa('onUpdateSubmitTrigger', segunda);
    t.c.avisa('onUpdateSubmitTrigger', null);
    await t.paso();
    expect(t.letrero()).toBe('Pagando…');
    expect(t.toca()).toBe(false);
    t.c.avisa('onChargeFailed', { message: 'x' });
    await t.paso();
    // El servidor ya dijo que no hay cobro, pero la pieza no ha dado función: apagado.
    expect(t.activo()).toBe(false);
    t.c.avisa('onUpdateSubmitTrigger', tercera);
    await t.paso();
    expect(t.toca()).toBe(true);
    await t.paso();
    expect([t.c.submit.mock.calls.length, segunda.mock.calls.length, tercera.mock.calls.length]).toEqual([1, 0, 1]);
  });
});

describe('La red se va y vuelve', () => {
  it('antes: sin internet al abrir, «Pagar» apagado aunque la pieza ya esté lista; vuelve con una respuesta, no con la señal', async () => {
    const t = await abre({ enLinea: false, caida: true });
    expect(t.sinInternet()).toBe(true);
    expect(t.toca()).toBe(false);
    t.srv.caida = false;
    t.srv.aMano = true;
    t.red(true);
    await t.paso();
    expect(t.activo()).toBe(false);
    t.ultima().contesta();
    await t.paso();
    expect(t.activo()).toBe(true);
    expect(t.c.submit).not.toHaveBeenCalled();
  });
  it('durante y después: nunca recarga a medio envío, el error sin señal es `sin_red` (la marca se queda) y «Pagar» espera la respuesta', async () => {
    const t = await abre();
    t.toca();
    await t.paso();
    t.srv.caida = true;
    t.red(false);
    await t.paso(60_000);
    expect(t.recarga).not.toHaveBeenCalled();
    expect(t.hayPieza()).toBe(true);
    expect(t.sinInternet()).toBe(true);
    t.c.avisa('onErrorPayment', 'Network Error');
    await t.paso(20_000);
    expect(t.marca()).not.toBeNull();
    expect(t.activo()).toBe(false);
    expect(t.letrero()).not.toBe('Pagando…');
    t.srv.caida = false;
    t.srv.aMano = true;
    t.red(true);
    await t.paso();
    // Volvió la señal, pero todavía nadie contestó.
    expect(t.sinInternet()).toBe(true);
    expect(t.activo()).toBe(false);
    t.ultima().contesta(POR_PAGAR);
    await t.paso();
    expect(t.sinInternet()).toBe(false);
    expect(t.activo()).toBe(true);
    expect(t.c.submit).toHaveBeenCalledTimes(1);
  });
  it('el tope de la pieza vence sin señal: `sin_red`, «Sin internet.» y la pieza con lo escrito se queda', async () => {
    const t = await abre();
    t.toca();
    await t.paso(1_000);
    t.srv.caida = true;
    t.red(false);
    await t.paso(t.POR_CONFIRMAR.topeRespuestaMs);
    expect(t.sinInternet()).toBe(true);
    expect(t.hayPieza()).toBe(true);
    expect(t.marca()).not.toBeNull();
    expect(t.activo()).toBe(false);
    expect(t.recarga).not.toHaveBeenCalled();
  });
});

describe('La compra cambia mientras la pieza manda el pago', () => {
  it('la rechazan (`no_paso`): la pieza se quita, cuenta como enviado, y sus avisos de después ya no cuentan', async () => {
    const t = await abre();
    t.toca();
    await t.paso();
    t.srv.aMano = true;
    await t.paso(15_000);
    t.ultima().contesta('no_paso');
    await t.paso();
    expect(t.pantalla()).toBe('no_paso');
    expect(t.hayPieza()).toBe(false);
    // «Intentar otra vez» (abre otro cobro) no se activa hasta la respuesta de una consulta que salió después.
    expect(t.activo()).toBe(false);
    const n = t.srv.consultas.length;
    t.c.avisa('onFinalizePayment', { id: 'ord_1', status: 'paid' });
    t.c.avisa('onUpdateSubmitTrigger', vi.fn());
    await t.paso();
    expect(t.srv.consultas).toHaveLength(n);
    t.ultima().contesta('no_paso');
    await t.paso();
    expect(t.activo()).toBe(true);
    expect(t.c.submit).toHaveBeenCalledTimes(1);
    expect(t.marca()).toBeNull();
  });
  it('se cierra a medio envío; «Empezar otra vez» no debe activarse mientras no se sepa cómo quedó lo que mandó', async () => {
    const t = await abre();
    t.toca();
    await t.paso();
    t.srv.aMano = true;
    await t.paso(15_000);
    t.ultima().contesta('cerrada');
    await t.paso();
    expect(t.pantalla()).toBe('cerrada');
    expect(t.hayPieza()).toBe(false);
    expect(t.c.submit).toHaveBeenCalledTimes(1);
    // La pieza llamó a la función de Conekta y nadie ha dicho cómo quedó: la consulta de después sigue en el aire.
    expect(t.srv.consultas).toHaveLength(2);
    expect(t.letrero()).toBe('Empezar otra vez');
    expect(t.activo()).toBe(false);
  });
  it('«Confirmando» mientras manda no le quita la pieza; al vencer su tope sale «Confirmando» y lo que avise después no cuenta', async () => {
    const t = await abre();
    t.toca();
    await t.paso();
    t.srv.dice = 'confirmando';
    for (let i = 0; i < 19; i++) {
      await t.paso(15_000);
      expect([t.pantalla(), t.hayPieza(), t.letrero()]).toEqual([POR_PAGAR, true, 'Pagando…']);
    }
    await t.paso(15_000);
    expect([t.pantalla(), t.hayPieza()]).toEqual(['confirmando', false]);
    const n = t.srv.consultas.length;
    t.c.avisa('onChargeFailed', { message: 'x' });
    await t.paso();
    expect(t.srv.consultas).toHaveLength(n);
    expect(t.recarga).not.toHaveBeenCalled();
  });
  it('ella sale de la página a medio envío: la marca se queda en esa dirección y ya nadie pregunta ni cobra', async () => {
    const t = await abre();
    t.toca();
    await t.paso(30_000);
    const n = t.srv.consultas.length;
    t.cierra();
    t.c.avisa('onFinalizePayment', { id: 'ord_1', status: 'paid' });
    await t.paso(60_000);
    expect(t.marca()).toBe(String(T0));
    expect(t.srv.consultas).toHaveLength(n);
    expect(t.recarga).not.toHaveBeenCalled();
  });
});

describe('La recarga con la marca `?volvio=`', () => {
  it('marca vieja (más de 2 minutos): la pieza carga y queda lista, pero «Pagar» no se activa hasta que el servidor conteste con su turno', async () => {
    const desde = T0 - 200_000;
    const t = await abre({ volvio: { desde, vigente: false }, direccion: `${DIRECCION}?volvio=${desde}`, aMano: true });
    expect(t.c.montajes).toHaveLength(1);
    expect(t.activo()).toBe(false);
    expect(t.srv.consultas[0]).toMatchObject({ vuelve: false, escribiendo: false });
    expect(t.marca()).toBe(String(desde));
    t.ultima().contesta(POR_PAGAR, true);
    await t.paso();
    expect(t.activo()).toBe(false);
    await t.paso(5_000);
    t.ultima().contesta(POR_PAGAR);
    await t.paso();
    expect(t.activo()).toBe(true);
    expect(t.marca()).toBeNull();
  });
  it('marca vieja y la pieza avisa de un pago mientras se revisa: la respuesta que ya venía no devuelve «Pagar»', async () => {
    const desde = T0 - 200_000;
    const t = await abre({ volvio: { desde, vigente: false }, direccion: `${DIRECCION}?volvio=${desde}`, aMano: true });
    const deAntes = t.ultima();
    t.c.avisa('onFinalizePayment', { id: 'ord_1', status: 'paid' });
    await t.paso();
    deAntes.contesta(POR_PAGAR);
    await t.paso();
    expect(t.activo()).toBe(false);
    expect(t.ultima().vuelve).toBe(true);
    expect(t.c.submit).not.toHaveBeenCalled();
  });
  it('marca vigente y el servidor (que sabe que vuelve) dice «por pagar»: «Pagar» activo en cuanto la pieza da su función, y la marca se va', async () => {
    const desde = T0 - 30_000;
    const t = await abre({ volvio: { desde, vigente: true }, direccion: `${DIRECCION}?volvio=${desde}` });
    // Así está decidido: descansa en que la carga le preguntó a Conekta. Con las llaves: recargar justo tras tocar «Pagar».
    expect(t.activo()).toBe(true);
    expect(t.marca()).toBeNull();
  });
});

describe('El script de Conekta', () => {
  it('llega cuando la compra ya cambió y la pieza se quitó: no monta nada', async () => {
    const t = await abre({ llega: false });
    t.srv.dice = 'cerrada';
    await t.paso(15_000);
    expect(t.hayPieza()).toBe(false);
    await t.c.llega();
    await t.paso();
    expect(t.c.montajes).toHaveLength(0);
  });
  it('avisa dos veces que cargó: una sola pieza', async () => {
    const t = await abre({ lista: false });
    await t.c.llega();
    await t.paso();
    expect(t.c.guiones).toHaveLength(1);
    expect(t.c.Integration).toHaveBeenCalledTimes(1);
    expect(t.activo()).toBe(false);
    t.c.lista();
    await t.paso();
    expect(t.activo()).toBe(true);
  });
  it('carga vacío (un bloqueador): «Pagar» apagado, se pide otra vez y monta una sola', async () => {
    const t = await abre({ llega: false });
    t.c.guiones[0].onload?.();
    await t.paso();
    expect(t.c.quitados).toHaveLength(1);
    expect(t.activo()).toBe(false);
    await t.paso(5_000);
    expect(t.c.guiones).toHaveLength(2);
    await t.c.llega();
    t.c.lista();
    await t.paso();
    expect(t.c.montajes).toHaveLength(1);
    expect(t.activo()).toBe(true);
  });
  it('llega tarde: «Pagar» apagado, después el aviso con «Intentar otra vez», y al llegar se quita solo, sin mandar nada ni dejar marca', async () => {
    const t = await abre({ llega: false });
    await t.paso(t.POR_CONFIRMAR.esperaFormularioMs - 1);
    expect(t.toca()).toBe(false);
    await t.paso(4 * 60_000);
    expect([t.pantalla(), t.letrero(), t.activo()]).toEqual(['sin_abrir', 'Intentar otra vez', true]);
    expect(t.marca()).toBeNull();
    await t.c.llega();
    await t.paso();
    // Ya cargó, pero su formulario no se ve todavía.
    expect(t.pantalla()).toBe('sin_abrir');
    t.c.lista();
    await t.paso();
    expect([t.pantalla(), t.activo()]).toEqual([POR_PAGAR, true]);
    expect(t.c.montajes).toHaveLength(1);
    expect(t.c.submit).not.toHaveBeenCalled();
  });
});

describe('Un pago que no salió de nuestro botón (Enter dentro del iframe)', () => {
  it('avisa «se procesó»: «Pagar» apagado y marca puesta sin haber llamado a su función; lo que avise con la página entera en camino no cuenta', async () => {
    const t = await abre();
    t.srv.aMano = true;
    t.c.avisa('onFinalizePayment', { id: 'ord_1', status: 'paid' });
    await t.paso();
    expect(t.c.submit).not.toHaveBeenCalled();
    expect([t.activo(), t.letrero(), t.marca()]).toEqual([false, 'Pagando…', String(T0)]);
    expect(t.recarga).not.toHaveBeenCalled();
    t.ultima().contesta(PAGADA);
    await t.paso();
    expect(t.recarga).toHaveBeenCalledTimes(1);
    const n = t.srv.consultas.length;
    t.c.avisa('onChargeFailed', { message: 'x' });
    await t.paso(60_000);
    expect(t.activo()).toBe(false);
    expect(t.srv.consultas).toHaveLength(n);
  });
  it('un error de sus campos mientras escribe: ni marca, ni pregunta como vuelta de pagar, ni se apaga «Pagar»', async () => {
    const t = await abre();
    t.c.avisa('onFormError', { campo: 'number' });
    await t.paso();
    expect([t.activo(), t.marca(), t.srv.consultas.length]).toEqual([true, null, 0]);
  });
  it('NO SE SABE (día de llaves): si Enter manda el pago y el banco verifica dentro de la pieza, el sondeo que diga «Confirmando» se la quita', async () => {
    const t = await abre();
    t.srv.dice = 'confirmando';
    await t.paso(15_000);
    expect(t.srv.consultas[0]).toMatchObject({ vuelve: false, escribiendo: true });
    // Hoy: sin nuestro botón no hay «mandando», así que la pieza no se retiene. Hay que ver si Enter cobra con `useExternalSubmit`.
    expect([t.pantalla(), t.hayPieza()]).toEqual(['confirmando', false]);
  });
  it('NO SE SABE (día de llaves): «se procesó» con `nextAction` (el banco aún pide su código) no termina el envío: la pieza se queda hasta el siguiente aviso', async () => {
    const t = await abre();
    t.toca();
    await t.paso();
    t.srv.dice = 'confirmando';
    t.c.avisa('onFinalizePayment', { id: 'ord_1', status: 'pending_payment', nextAction: { type: 'redirect_to_url' } });
    await t.paso();
    // Falta ver si llega antes o después del código del banco, y si vuelve a avisar.
    expect([t.pantalla(), t.hayPieza()]).toEqual(['por_pagar_sin_lugar', true]);
    t.c.avisa('onFinalizePayment', { id: 'ord_1', status: 'paid', nextAction: null });
    await t.paso();
    expect([t.pantalla(), t.hayPieza()]).toEqual(['confirmando', false]);
    expect(t.recarga).not.toHaveBeenCalled();
  });
});

describe('`trasErrorDeFormulario` cambiado a `fallo` el día de las llaves', () => {
  it('sigue pasando por el servidor: «Pagar» no vuelve sin una respuesta con turno que salió después; la pieza y lo escrito se quedan', async () => {
    const t = await abre();
    t.conErrorDeFormulario('fallo');
    t.srv.aMano = true;
    t.toca();
    await t.paso();
    t.c.avisa('onFormError', { campo: 'cvc' });
    await t.paso();
    expect(t.activo()).toBe(false);
    expect(t.ultima()).toMatchObject({ vuelve: false, escribiendo: false });
    t.ultima().contesta(POR_PAGAR, true);
    await t.paso();
    expect(t.activo()).toBe(false);
    await t.paso(5_000);
    t.ultima().contesta(POR_PAGAR);
    await t.paso();
    expect([t.activo(), t.hayPieza(), t.pantalla()]).toEqual([true, true, POR_PAGAR]);
    expect(t.c.Integration).toHaveBeenCalledTimes(1);
  });
  it('OJO: con `fallo`, un error de campo con el cobro ya en camino (edita un campo mientras el banco verifica) quita la marca y da el envío por no salido', async () => {
    const t = await abre();
    t.conErrorDeFormulario('fallo');
    t.toca();
    await t.paso(20_000);
    t.srv.aMano = true;
    // Su función ya se llamó hace 20 s y no ha avisado nada del pago; la pieza se puede tocar mientras tanto.
    t.c.avisa('onFormError', { campo: 'name' });
    await t.paso();
    // Lo que hace hoy el código con `fallo`: solo es seguro si Conekta nunca manda `onFormError` con un cargo en camino.
    expect(t.marca()).toBeNull();
    expect(t.ultima().vuelve).toBe(false);
    // Aun así «Pagar» espera al servidor; si este contesta «sin cobro» porque el cargo va en camino, se activa: segundo `submit` posible.
    expect(t.activo()).toBe(false);
  });
  it('con `enviado` (hoy): el mismo aviso deja la marca y pregunta como vuelta de pagar', async () => {
    const t = await abre();
    t.toca();
    await t.paso(20_000);
    t.srv.aMano = true;
    t.c.avisa('onFormError', { campo: 'name' });
    await t.paso();
    expect(t.marca()).not.toBeNull();
    expect(t.ultima().vuelve).toBe(true);
    expect(t.activo()).toBe(false);
  });
});

describe('REINTENTO_MISMO_COBRO en true: la carga en `no_paso` trae la misma pieza', () => {
  it('«Intentar otra vez» cobra por la pieza; un `no_paso` igual al de antes no devuelve el botón si es sin turno o de una consulta anterior', async () => {
    const t = await abre({ estado: 'no_paso' });
    expect(t.hayPieza()).toBe(true);
    t.srv.aMano = true;
    await t.paso(15_000);
    const sondeo = t.ultima();
    expect(t.toca()).toBe(true);
    await t.paso();
    expect(t.c.submit).toHaveBeenCalledTimes(1);
    t.c.avisa('onChargeFailed', { code: 'card_declined', message: 'x' });
    // El `no_paso` del sondeo es el rechazo anterior, no este.
    sondeo.contesta('no_paso');
    await t.paso();
    expect(t.activo()).toBe(false);
    t.ultima().contesta('no_paso', true);
    await t.paso();
    expect(t.activo()).toBe(false);
    await t.paso(5_000);
    t.ultima().contesta('no_paso');
    await t.paso();
    // Ya con respuesta: la misma pieza, sin montarla otra vez, y el siguiente toque vuelve a cobrar por ella.
    expect([t.activo(), t.hayPieza()]).toEqual([true, true]);
    expect(t.c.Integration).toHaveBeenCalledTimes(1);
    expect(t.toca()).toBe(true);
    await t.paso();
    expect(t.c.submit).toHaveBeenCalledTimes(2);
  });
  it('`no_paso` mientras manda (el mismo estado de la carga): la pieza no se quita ni se da por terminado el envío', async () => {
    const t = await abre({ estado: 'no_paso' });
    t.toca();
    await t.paso(45_000);
    expect([t.hayPieza(), t.letrero(), t.activo()]).toEqual([true, 'Pagando…', false]);
    expect(t.c.submit).toHaveBeenCalledTimes(1);
  });
});
