import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('react', async (o) => ({ ...(await o<typeof import('react')>()), ...(await import('./helpers/ganchos')).ganchos }));
const { revisa, reintenta } = vi.hoisted(() => ({ revisa: vi.fn(), reintenta: vi.fn() }));
vi.mock('@/app/alumna/_acciones/compra', () => ({ revisarCompraAccion: revisa, reintentarCobroAccion: reintenta, empezarCompraAccion: vi.fn() }));
vi.mock('@/app/alumna/_acciones/compra-prueba', () => ({ pagoDePruebaAccion: vi.fn() }));
vi.mock('next/navigation', () => ({ usePathname: () => '/compra/x', useRouter: () => ({}) }));
vi.mock('@/components/alumna/regresar-gesto', () => ({ useSalidaDelGesto: () => undefined }));

import { Pago, type PagoProps } from '@/components/alumna/compra/pago';
import { PiezaCobro, PiezaConekta, type PiezaCobroRef } from '@/components/alumna/compra/pieza-cobro';
import { HojaTransferir, Transferir } from '@/components/alumna/compra/transferir';
import type { CompraParaAlumna } from '@/lib/compra/leer';
import { componenteFalso } from './helpers/componente-conekta-falso';
import { buscar, montar } from './helpers/ganchos';

/* La pieza real dentro de Pago: el esqueleto aprobado (DIBUJO-o, «La pieza cargando») y el botón apagado mientras no se puede pagar. */

const T0 = Date.parse('2026-12-09T15:51:13.000Z');
const DATOS = { checkoutRequestId: '235c92c6-a174-45f7-9daa-6a1718c2d521', llavePublica: 'key_publica_de_mentira', locale: 'es' };
const props = (datos: Record<string, unknown>, x: Partial<PagoProps> = {}): PagoProps => ({
  compra: {
    saleId: '11111111-1111-4111-8111-111111111111',
    vista: { estado: 'por_pagar_sin_lugar', motivoRechazo: null, porQuePerdio: null, lugarHasta: null, revisandoLugar: false, claseDespues: null, devolverCents: null, devueltoCents: null, enRevision: false },
    paquete: { name: '12 clases', classes: 12, validityDays: 30 },
    totalCents: 210_000, empiezaEnFila: false, clase: null, lugar: null,
    pantalla: { tipo: 'embebido', datos },
    pagoId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', ofertaHasta: null, ofertaReformer: null, reformerCambio: null,
    vence: new Date(T0 + 50 * 60_000),
    eleccion: { typeId: '33333333-3333-4333-8333-333333333333', precioVistoCents: 210_000, reformerId: null, reformerNumber: null, claseVista: null },
    coach: null,
  } as CompraParaAlumna,
  ahora: new Date(T0).toISOString(), volvio: null, clase: null, escribirUrl: null, pedir: null, transferir: { whatsapp: null, telefono: null },
  eleccion: { typeId: '33333333-3333-4333-8333-333333333333', vio: { priceCents: 210_000, classes: 12, validityDays: 30 } },
  regresarHref: '/comprar', cerrarHref: '/', piezaDePrueba: false, motivos: [],
  ...x,
});

let falso: ReturnType<typeof componenteFalso>;
beforeEach(() => {
  vi.useFakeTimers({ now: T0 });
  vi.resetAllMocks();
  falso = componenteFalso();
  Object.assign(window, { location: { href: 'https://luma.test/compra/x', pathname: '/compra/x', reload: vi.fn() }, history: { replaceState: vi.fn() } });
  Object.assign(document, { visibilityState: 'visible', addEventListener: vi.fn(), removeEventListener: vi.fn() });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function pago(datos: Record<string, unknown>, x?: Partial<PagoProps>) {
  const p = montar(() => Pago(props(datos, x)));
  const boton = () => buscar(p.arbol, (e) => 'data-boton-pago' in e.props)!;
  const pieza = () => buscar(p.arbol, (e) => e.type === PiezaCobro)!;
  return {
    p, boton, pieza,
    monta: async (r: PiezaCobroRef) => {
      (pieza().props.ref as (r: unknown) => void)(r);
      for (let i = 0; i < 3; i++) await vi.advanceTimersByTimeAsync(0);
    },
  };
}

describe('El botón «Pagar» con la pieza de Conekta', () => {
  it('apagado desde que abre hasta que se puede pagar', async () => {
    const t = pago(DATOS);
    expect(t.boton().props.apagado).toBe(true);
    await t.monta({ lista: false, enviar: async () => 'fallo' });
    expect(t.boton().props.apagado).toBe(true);
    await t.monta({ lista: true, enviar: async () => 'enviado' });
    expect(t.boton().props.apagado).toBe(false);
    t.p.quitar();
  });
  it('apagado se ve al 38 %, como el dibujo (`.go-apagado`), no al 50 % del resto de la app', () => {
    const t = pago(DATOS);
    expect(String(t.boton().props.className)).toContain('data-apagado:opacity-[.38]');
    t.p.quitar();
  });
  it('con la pieza de prueba, como siempre; y sus datos no llegan a la de Conekta', () => {
    const t = pago(DATOS, { piezaDePrueba: true });
    expect(t.boton().props.apagado).toBe(false);
    expect(t.pieza().props.conekta).toBeNull();
    t.p.quitar();
  });
  it('sin datos de Conekta, el hueco vacío: no carga nada suyo', () => {
    const t = pago({ ref: 'sim_1' });
    expect(t.pieza().props.conekta).toBeNull();
    t.p.quitar();
  });
  it('sin internet y todavía cargando: no dice «Lo que escribiste sigue aquí.»', async () => {
    falso.red.onLine = false;
    const t = pago(DATOS);
    await vi.advanceTimersByTimeAsync(0);
    const aviso = () => buscar(t.p.arbol, (e) => (e.props.m as { fuerte?: string } | undefined)?.fuerte === 'Sin internet.')!.props.m;
    expect(aviso()).toMatchObject({ resto: null });
    await t.monta({ lista: true, enviar: async () => 'enviado' });
    expect(aviso()).toMatchObject({ resto: 'Lo que escribiste sigue aquí.' });
    t.p.quitar();
  });
});

// Aprobado el 2026-12-25 (ELECCIONES-COMPRA, última sección): la pantalla que ya existe para `sin_abrir`, sin nada nuevo.
describe('El formulario no cargó', () => {
  const NO_ABRE: PiezaCobroRef = { lista: false, fallo: true, enviar: async () => 'fallo' };
  const aviso = (t: ReturnType<typeof pago>) => (buscar(t.p.arbol, (e) => !!(e.props.m as { fuerte?: string } | undefined)?.fuerte)?.props.m ?? null) as { fuerte: string; resto: string | null } | null;
  const liga = (t: ReturnType<typeof pago>) => buscar(t.p.arbol, (e) => e.type === Transferir)!.props;
  const dice = (estado: string) => ({ ok: true, data: { ...props(DATOS).compra, vista: { ...props(DATOS).compra.vista, estado }, pantalla: null } });
  const toca = async (t: ReturnType<typeof pago>) => {
    (t.boton().props.onClick as () => void)();
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(0);
  };

  beforeEach(() => void revisa.mockResolvedValue(dice('por_pagar_sin_lugar')));

  it('antes de decir «No se te cobró nada.» le pregunta al servidor, sin decir que está escribiendo; mientras, como cargando', async () => {
    let contesta!: (r: unknown) => void;
    revisa.mockImplementation(() => new Promise((r) => (contesta = r)));
    const t = pago(DATOS);
    await t.monta(NO_ABRE);
    // Con `escribiendo`, un Conekta que no contesta saldría como «por pagar» en vez de «Confirmando».
    expect(revisa.mock.calls.map((c) => c.slice(1))).toEqual([[false, false]]);
    expect(aviso(t)).toBeNull();
    expect(t.boton().props.apagado).toBe(true);
    // Lo guardado, sin turno, puede ser de antes: tampoco, y se vuelve a preguntar pronto.
    contesta({ ok: true, data: { ...dice('por_pagar_sin_lugar').data, sinTurno: true } });
    await vi.advanceTimersByTimeAsync(0);
    expect(aviso(t)).toBeNull();
    await vi.advanceTimersByTimeAsync(5_000);
    expect(revisa).toHaveBeenCalledTimes(2);
    contesta(dice('por_pagar_sin_lugar'));
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(0);
    expect(aviso(t)?.fuerte).toBe('No pudimos abrir el pago.');
    t.p.quitar();
  });
  it('la consulta se cuelga: la página entera, una vez, en lugar de barras para siempre', async () => {
    const guardado = new Map<string, string>();
    vi.stubGlobal('sessionStorage', { getItem: (k: string) => guardado.get(k) ?? null, setItem: (k: string, v: string) => void guardado.set(k, v) });
    revisa.mockImplementation(() => new Promise(() => undefined));
    const t = pago(DATOS);
    await t.monta(NO_ABRE);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(window.location.reload).toHaveBeenCalledTimes(1);
    expect(aviso(t)).toBeNull();
    t.p.quitar();
  });
  it('vuelve de pagar y el servidor repite un rechazo: puede ser el de antes, no dice «No se te cobró nada.»', async () => {
    revisa.mockResolvedValue(dice('no_paso'));
    const t = pago(DATOS, { compra: { ...props(DATOS).compra, vista: dice('no_paso').data.vista } as CompraParaAlumna, volvio: { desde: T0 - 5_000, vigente: true } });
    await t.monta(NO_ABRE);
    expect(revisa).toHaveBeenCalled();
    expect(aviso(t)?.fuerte).not.toBe('No pudimos abrir el pago.');
    t.p.quitar();
  });
  it('una consulta que salió antes de la falla no cuenta', async () => {
    const contestan: ((r: unknown) => void)[] = [];
    revisa.mockImplementation(() => new Promise((r) => void contestan.push(r)));
    const t = pago(DATOS);
    await vi.advanceTimersByTimeAsync(15_000);
    expect(contestan).toHaveLength(1);
    await t.monta(NO_ABRE);
    contestan[0](dice('por_pagar_sin_lugar'));
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(0);
    expect(aviso(t)).toBeNull();
    expect(contestan).toHaveLength(2);
    t.p.quitar();
  });
  it('«Intentar otra vez» y el formulario abre mientras contesta: no se recarga ni pierde lo escrito', async () => {
    const t = pago(DATOS);
    await t.monta(NO_ABRE);
    let contesta!: (r: unknown) => void;
    revisa.mockImplementation(() => new Promise((r) => (contesta = r)));
    await toca(t);
    await t.monta({ lista: true, fallo: false, enviar: async () => 'enviado' });
    contesta(dice('por_pagar_sin_lugar'));
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(0);
    expect(window.location.reload).not.toHaveBeenCalled();
    expect([!!t.boton().props.apagado, t.boton().props.loading]).toEqual([false, false]);
    t.p.quitar();
  });
  it('se ve igual que `sin_abrir`, con la pieza montada y sin verse', async () => {
    const t = pago(DATOS);
    expect(aviso(t)).toBeNull();
    await t.monta(NO_ABRE);
    expect(aviso(t)).toEqual({ fuerte: 'No pudimos abrir el pago.', resto: 'No se te cobró nada.' });
    expect([!!t.boton().props.apagado, t.boton().props.loading]).toEqual([false, false]);
    expect([t.boton().props.children].flat().filter(Boolean)).toEqual(['Intentar otra vez']);
    expect(t.pieza().props.escondida).toBe(true);
    expect(liga(t).sale).toBe(false);
    expect(buscar(t.p.arbol, (e) => 'data-pago' in e.props)!.props['data-pago']).toBe('sin_abrir');
    t.p.quitar();
  });
  it('carga tarde: el aviso se quita solo y «Pagar» se activa', async () => {
    const t = pago(DATOS);
    await t.monta(NO_ABRE);
    await t.monta({ lista: true, fallo: false, enviar: async () => 'enviado' });
    expect(aviso(t)).toBeNull();
    expect(t.pieza().props.escondida).toBe(false);
    expect(t.boton().props.apagado).toBe(false);
    expect(liga(t).sale).toBe(true);
    t.p.quitar();
  });
  it('sin internet manda su propio aviso', async () => {
    falso.red.onLine = false;
    revisa.mockRejectedValue(new Error('red'));
    const t = pago(DATOS);
    await t.monta(NO_ABRE);
    expect(aviso(t)).toEqual({ fuerte: 'Sin internet.', resto: null });
    expect(t.pieza().props.escondida).toBe(false);
    expect(t.boton().props.apagado).toBe(true);
    t.p.quitar();
  });
  it('con un pago por saber no dice «No se te cobró nada.»: lo dice el servidor', async () => {
    let contesta!: (r: unknown) => void;
    revisa.mockImplementation(() => new Promise((r) => (contesta = r)));
    const t = pago(DATOS);
    (t.pieza().props.alPagarSola as () => void)();
    await t.monta(NO_ABRE);
    expect(aviso(t)).toBeNull();
    // Se le pregunta como quien vuelve de pagar.
    expect(revisa.mock.lastCall!.slice(1)).toEqual([true, false]);
    contesta(dice('confirmando'));
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(0);
    expect(buscar(t.p.arbol, (e) => 'data-pago' in e.props)!.props['data-pago']).toBe('confirmando');
    expect(aviso(t)).toBeNull();
    t.p.quitar();
  });
  it('recién vuelta de pagar, con la marca vieja: tampoco, hasta que conteste el servidor', async () => {
    revisa.mockImplementation(() => new Promise(() => undefined));
    const t = pago(DATOS, { volvio: { desde: T0 - 200_000, vigente: false } });
    await t.monta(NO_ABRE);
    expect(aviso(t)).toBeNull();
    t.p.quitar();
  });
  it('«Intentar otra vez» le pregunta al servidor y carga la página de nuevo: otro formulario, nunca dos, y sin abrir otro cobro', async () => {
    revisa.mockResolvedValue(dice('por_pagar_sin_lugar'));
    const t = pago(DATOS);
    await t.monta(NO_ABRE);
    expect(revisa).toHaveBeenCalledTimes(1);
    await toca(t);
    expect(revisa).toHaveBeenCalledTimes(2);
    expect(window.location.reload).toHaveBeenCalledTimes(1);
    expect(reintenta).not.toHaveBeenCalled();
    // Mientras llega la página: las barras, sin decir nada de dinero.
    expect(aviso(t)).toBeNull();
    expect(t.boton().props.apagado || t.boton().props.loading).toBe(true);
    t.p.quitar();
  });
  it('«Intentar otra vez» y la compra ya cambió: se ve lo que dice el servidor, sin recargar', async () => {
    const t = pago(DATOS);
    await t.monta(NO_ABRE);
    revisa.mockResolvedValue(dice('confirmando'));
    await toca(t);
    expect(buscar(t.p.arbol, (e) => 'data-pago' in e.props)!.props['data-pago']).toBe('confirmando');
    expect(window.location.reload).not.toHaveBeenCalled();
    t.p.quitar();
  });
  it('«Intentar otra vez» sin internet: lo dice, y no trae la página de error del navegador', async () => {
    const t = pago(DATOS);
    await t.monta(NO_ABRE);
    revisa.mockRejectedValue(new Error('red'));
    await toca(t);
    expect(window.location.reload).not.toHaveBeenCalled();
    expect(aviso(t)).toEqual({ fuerte: 'Sin internet.', resto: null });
    expect(t.boton().props.loading).toBe(false);
    t.p.quitar();
  });
});

describe('Un pago que no salió de nuestro botón', () => {
  it('esconde «¿Prefieres transferir?», guardando su lugar, hasta que el servidor conteste', async () => {
    let contesta!: (r: unknown) => void;
    revisa.mockImplementation(() => new Promise((r) => (contesta = r)));
    const t = pago(DATOS);
    await t.monta({ lista: true, fallo: false, enviar: async () => 'enviado' });
    const liga = () => buscar(t.p.arbol, (e) => e.type === Transferir)!.props;
    expect(liga()).toMatchObject({ sale: true, escondida: false });
    (t.pieza().props.alPagarSola as () => void)();
    await vi.advanceTimersByTimeAsync(0);
    expect(liga()).toMatchObject({ sale: true, escondida: true });
    contesta({ ok: true, data: { ...props(DATOS).compra, pantalla: null } });
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(0);
    expect(liga()).toMatchObject({ sale: true, escondida: false });
    t.p.quitar();
  });
});

describe('El pago llega con la hoja «¿Prefieres transferir?» abierta', () => {
  it('la hoja se cierra y el foco va al título de Pago, no a la liga que ya no se ve; si la cierra ella, a la liga', async () => {
    const titulo = { getClientRects: () => [1], hasAttribute: () => false, setAttribute: vi.fn() };
    Object.assign(document, { querySelectorAll: () => [titulo] });
    let escondida = false;
    const m = montar(() => Transferir({ datos: { whatsapp: null, telefono: null }, conClase: false, sale: true, escondida }));
    const boton = () => buscar(m.arbol, (e) => 'data-liga-transferir' in e.props)!.props;
    const hoja = () => buscar(m.arbol, (e) => e.type === HojaTransferir)!.props as unknown as { open: boolean; onClose: () => void; regresa: () => unknown };
    const laLiga = {};
    (boton().ref as { current: unknown }).current = laLiga;
    (boton().onClick as () => void)();
    await vi.advanceTimersByTimeAsync(0);
    expect(hoja().open).toBe(true);
    expect(hoja().regresa()).toBe(laLiga);
    escondida = true;
    // Algo la vuelve a pintar con el pago ya en camino.
    hoja().onClose();
    await vi.advanceTimersByTimeAsync(0);
    expect(hoja().open).toBe(false);
    expect(hoja().regresa()).toBe(titulo);
    m.quitar();
  });
});

describe('La pieza', () => {
  it('cargando: las barras, con su nombre para el lector; al llegar, la de Conekta sola', async () => {
    vi.resetModules();
    let mango: PiezaCobroRef | null = null;
    const m = montar(() => PiezaConekta({ datos: DATOS, quieta: false, alPagarSola: () => undefined, mango: (r) => void (mango = r) }));
    const html = () => renderToStaticMarkup(m.arbol as React.ReactElement);
    expect(html()).toContain('aria-busy="true"');
    expect(html()).toContain('aria-label="Cargando el pago"');
    expect(html().match(/data-barra/g)).toHaveLength(9);
    expect(mango!.lista).toBe(false);
    await falso.llega();
    falso.avisa('onGetInfoSuccess', {});
    falso.lista();
    await vi.advanceTimersByTimeAsync(0);
    expect(html()).not.toContain('data-barra');
    expect(html()).not.toContain('aria-busy');
    expect(html()).toContain('aria-label="Pieza de pago"');
    expect(html()).toContain('id="luma-pieza-conekta"');
    expect(mango!.lista).toBe(true);
    m.quitar();
  });
  it('no se pudo abrir: se lo dice a Pago; escondida no ocupa lugar ni se toca, pero sigue montada con su ancho', async () => {
    vi.resetModules();
    let mango: PiezaCobroRef | null = null;
    let escondida = false;
    const m = montar(() => PiezaConekta({ datos: DATOS, quieta: false, escondida, alPagarSola: () => undefined, mango: (r) => void (mango = r) }));
    expect(mango!.fallo).toBe(false);
    escondida = true;
    await vi.advanceTimersByTimeAsync(30_000);
    expect(mango!.fallo).toBe(true);
    const h = renderToStaticMarkup(m.arbol as React.ReactElement);
    expect(h).toContain('id="luma-pieza-conekta"');
    expect(h).toMatch(/^<section[^>]*class="[^"]*\binvisible\b[^"]*\babsolute\b/);
    // Ni `display: none` (no mediría su ancho) ni el esqueleto latiendo debajo.
    expect(h).not.toMatch(/[" ]hidden[" ]/);
    m.quitar();
  });
  it('mientras paga se atenúa, pero se puede tocar: el banco puede pedir su código ahí', async () => {
    const m = montar(() => PiezaConekta({ datos: DATOS, quieta: true, alPagarSola: () => undefined, mango: () => undefined }));
    const h = renderToStaticMarkup(m.arbol as React.ReactElement);
    expect(h).toContain('opacity-45');
    expect(h).not.toContain('pointer-events-none');
    m.quitar();
  });
});
