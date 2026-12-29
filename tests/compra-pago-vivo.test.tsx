import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('react', async (o) => ({ ...(await o<typeof import('react')>()), ...(await import('./helpers/ganchos')).ganchos }));
vi.mock('@/app/alumna/_acciones/compra', () => ({ revisarCompraAccion: vi.fn(), reintentarCobroAccion: vi.fn(), empezarCompraAccion: vi.fn() }));
vi.mock('@/app/alumna/_acciones/compra-prueba', () => ({ pagoDePruebaAccion: vi.fn() }));
vi.mock('next/navigation', () => ({ usePathname: () => '/compra/x', useRouter: () => ({}) }));
const gesto = vi.hoisted(() => ({ salir: null as (() => void) | null }));
vi.mock('@/components/alumna/regresar-gesto', () => ({ useSalidaDelGesto: (f: () => void) => (gesto.salir = f) }));

import { empezarCompraAccion, reintentarCobroAccion, revisarCompraAccion } from '@/app/alumna/_acciones/compra';
import { CabezaPago, Pago, type PagoProps } from '@/components/alumna/compra/pago';
import { PiezaCobro, type EnvioPieza } from '@/components/alumna/compra/pieza-cobro';
import { CONSULTA_TOPE_MS } from '@/components/alumna/compra/tope-accion';
import { Transferir } from '@/components/alumna/compra/transferir';
import type { EstadoCompra, VistaCompra } from '@/lib/compra/estado';
import type { CompraParaAlumna } from '@/lib/compra/leer';
import { buscar, montar } from './helpers/ganchos';

/*
 * Pago con el tiempo corriendo (segunda revisión de T3): qué hace el botón mientras no se sabe cómo quedó el pago. Regla
 * (spec 3b §17, caso 3): «Nunca el formulario otra vez mientras no se sepa». Sin DOM: el componente se llama con los
 * ganchos en chico de `helpers/ganchos` y se mira el botón que devuelve.
 */

const T0 = Date.parse('2026-12-09T15:51:13.000Z');
const PAGO_1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const PAGO_2 = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const compra = (estado: EstadoCompra, x: Partial<CompraParaAlumna> = {}, v: Partial<VistaCompra> = {}): CompraParaAlumna => ({
  saleId: '11111111-1111-4111-8111-111111111111',
  vista: { estado, motivoRechazo: estado === 'no_paso' ? 'fondos' : null, porQuePerdio: null, lugarHasta: null, revisandoLugar: false, claseDespues: null, devolverCents: null, devueltoCents: null, enRevision: false, ...v },
  paquete: { name: '12 clases', classes: 12, validityDays: 30 },
  totalCents: 210_000,
  empiezaEnFila: false,
  clase: null,
  lugar: null,
  pantalla: null,
  pagoId: PAGO_1,
  ofertaHasta: null,
  ofertaReformer: null,
  reformerCambio: null,
  vence: new Date(T0 + 50 * 60_000),
  eleccion: { typeId: '33333333-3333-4333-8333-333333333333', precioVistoCents: 210_000, reformerId: null, reformerNumber: null, claseVista: null },
  coach: null,
  ...x,
});
const EMBEBIDO = { tipo: 'embebido' as const, datos: { ref: 'sim_1' } };
const conPieza = (estado: EstadoCompra = 'por_pagar_sin_lugar', x: Partial<CompraParaAlumna> = {}) => compra(estado, { pantalla: EMBEBIDO, ...x });

const revisa = vi.mocked(revisarCompraAccion);
const bien = (c: CompraParaAlumna | null) => ({ ok: true as const, data: c });
const mal = { ok: false as const, message: 'Algo salió mal. Intenta otra vez.' };
const nunca = () => new Promise<never>(() => undefined);

type Oyente = (e: unknown) => void;
const oyentes = new Map<string, Set<Oyente>>();
const evento = (n: string, e: unknown = {}) => oyentes.get(n)?.forEach((f) => f(e));
const guardado = new Map<string, string>();
const donde = { href: '' };
const recargar = vi.fn();
const reemplazar = vi.fn();
const ir = vi.fn();
const oye = {
  addEventListener: (n: string, f: Oyente) => {
    if (!oyentes.has(n)) oyentes.set(n, new Set());
    oyentes.get(n)!.add(f);
  },
  removeEventListener: (n: string, f: Oyente) => {
    oyentes.get(n)?.delete(f);
  },
};
const alReemplazar = (_estado: unknown, _titulo: string, url: string) => {
  donde.href = new URL(url, donde.href).href;
};
const historia = { state: null, replaceState: vi.fn(alReemplazar) };

beforeEach(() => {
  vi.useFakeTimers({ now: T0 });
  vi.resetAllMocks();
  historia.replaceState = vi.fn(alReemplazar);
  oyentes.clear();
  guardado.clear();
  donde.href = 'https://luma.test/compra/x';
  const location = {
    get href() {
      return donde.href;
    },
    get pathname() {
      return new URL(donde.href).pathname;
    },
    reload: recargar,
    replace: reemplazar,
    assign: ir,
  };
  vi.stubGlobal('window', { ...oye, location, history: historia, setTimeout: (f: () => void, ms: number) => setTimeout(f, ms), clearTimeout: (t: number) => clearTimeout(t) });
  vi.stubGlobal('document', { ...oye, visibilityState: 'visible' });
  vi.stubGlobal('navigator', { onLine: true });
  vi.stubGlobal('sessionStorage', { getItem: (k: string) => guardado.get(k) ?? null, setItem: (k: string, v: string) => void guardado.set(k, v) });
});
let abierta: ReturnType<typeof montar> | null = null;
afterEach(() => {
  abierta?.quitar();
  abierta = null;
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const pasa = (ms: number) => vi.advanceTimersByTimeAsync(ms);
const marca = () => new URL(donde.href).searchParams.get('volvio');

function abre(c: CompraParaAlumna, x: Partial<PagoProps> = {}) {
  const props: PagoProps = {
    compra: c,
    ahora: new Date(T0).toISOString(),
    volvio: null,
    clase: null,
    escribirUrl: null,
    pedir: null,
    transferir: { whatsapp: null, telefono: null },
    eleccion: { typeId: c.eleccion.typeId!, vio: { priceCents: 210_000, classes: 12, validityDays: 30 } },
    regresarHref: '/comprar?paquete=x',
    cerrarHref: '/',
    piezaDePrueba: true,
    motivos: ['fondos'],
    ...x,
  };
  const p = montar(() => Pago(props));
  abierta = p;
  const boton = () => buscar(p.arbol, (e) => 'data-boton-pago' in e.props);
  const pieza = () => buscar(p.arbol, (e) => e.type === PiezaCobro);
  return {
    boton,
    pieza,
    activo: () => {
      const b = boton();
      return !!b && !b.props.loading && !b.props.apagado;
    },
    dice: () => [boton()?.props.children].flat().filter(Boolean).join(''),
    sinInternet: () => !!buscar(p.arbol, (e) => (e.props.m as { fuerte?: string } | undefined)?.fuerte === 'Sin internet.'),
    aviso: () => buscar(p.arbol, (e) => !!(e.props.m as { fuerte?: string } | undefined)?.fuerte)?.props.m,
    /** La liga: se ve; `escondida`, guarda su lugar sin verse; `nada`, no está. */
    transferir: () => {
      const t = buscar(p.arbol, (e) => e.type === Transferir)?.props;
      return !t?.sale ? 'nada' : t.escondida ? 'escondida' : 'se ve';
    },
    salidas: () => !buscar(p.arbol, (e) => e.type === CabezaPago)!.props.pagando,
    toca: () => (boton()!.props.onClick as () => void)(),
    /** Monta la pieza con lo que contesta al mandar el pago. */
    async monta(enviar: () => Promise<EnvioPieza>) {
      (pieza()!.props.ref as (r: unknown) => void)({ enviar });
      await pasa(0);
    },
  };
}

describe('«¿Prefieres transferir?» no ofrece otro camino con un pago en curso (parte w)', () => {
  it('al mandar el pago se esconde guardando su lugar y no regresa mientras no se sepa, tampoco si se va el internet', async () => {
    revisa.mockRejectedValue(new Error('red'));
    const p = abre(conPieza());
    await p.monta(async () => 'enviado');
    expect(p.transferir()).toBe('se ve');
    p.toca();
    expect(p.transferir()).toBe('se ve'); // Todavía no vuelve a pintar.
    await pasa(0);
    expect(p.sinInternet()).toBe(true);
    expect(p.transferir()).toBe('escondida');
    revisa.mockResolvedValue(bien(conPieza('no_paso')));
    await pasa(5_000);
    expect(p.transferir()).toBe('se ve');
  });
  it('con «Pagando…» a la vista guarda su lugar: la tarjeta no se mueve', async () => {
    const p = abre(conPieza());
    await p.monta(() => new Promise<EnvioPieza>(() => undefined));
    p.toca();
    await pasa(0);
    expect(p.dice()).toBe('Pagando…');
    expect(p.transferir()).toBe('escondida');
  });
  it('sin internet y sin un pago mandado, sigue', async () => {
    const p = abre(conPieza());
    evento('offline');
    await pasa(0);
    expect(p.sinInternet()).toBe(true);
    expect(p.transferir()).toBe('se ve');
  });
  it('recién vuelta de pagar, mientras pregunta: no', async () => {
    revisa.mockImplementation(nunca);
    const p = abre(conPieza(), { volvio: { desde: T0 - 121_000, vigente: false } });
    await pasa(0);
    expect(p.transferir()).toBe('escondida');
  });
});

describe('«Pagar» no se vuelve a activar sin saber cómo quedó el pago (hallazgo 1)', () => {
  it('a) pagada: sigue «Pagando…» hasta que llega la página, y la recarga se pide una sola vez', async () => {
    revisa.mockResolvedValue(bien(compra('pagada_sin_clase')));
    const p = abre(conPieza());
    await p.monta(async () => 'enviado');
    p.toca();
    await pasa(0);
    expect(recargar).toHaveBeenCalledTimes(1);
    expect(p.activo()).toBe(false);
    expect(p.dice()).toBe('Pagando…');
    await pasa(60_000);
    expect(p.activo()).toBe(false);
    expect(recargar).toHaveBeenCalledTimes(1);
  });
  it('a) pagada en otro aparato (sin tocar «Pagar» aquí): el botón se apaga mientras llega la página', async () => {
    revisa.mockResolvedValue(bien(compra('pagada_sin_clase')));
    const p = abre(conPieza());
    await pasa(15_000);
    expect(recargar).toHaveBeenCalledTimes(1);
    expect(p.activo()).toBe(false);
  });
  it('b) la acción contesta `ok: false`: el botón sigue apagado y se vuelve a preguntar hasta una respuesta buena', async () => {
    revisa.mockResolvedValue(mal);
    const p = abre(conPieza());
    await p.monta(async () => 'enviado');
    p.toca();
    await pasa(0);
    expect(p.activo()).toBe(false);
    await pasa(5_000);
    expect(revisa).toHaveBeenCalledTimes(2);
    expect(p.activo()).toBe(false);
    revisa.mockResolvedValue(bien(conPieza('no_paso')));
    await pasa(5_000);
    expect(p.dice()).toContain('Intentar otra vez');
    expect(p.activo()).toBe(true);
  });
  it('sin respuesta tras el envío: «Sin internet.» con el botón apagado, y se reintenta', async () => {
    revisa.mockRejectedValue(new Error('red'));
    const p = abre(conPieza());
    await p.monta(async () => 'enviado');
    p.toca();
    await pasa(0);
    expect(p.sinInternet()).toBe(true);
    expect(p.activo()).toBe(false);
    await pasa(20_000);
    expect(revisa.mock.calls.length).toBeGreaterThanOrEqual(4);
    expect(revisa.mock.calls.every(([, vuelve]) => vuelve === true)).toBe(true);
    revisa.mockResolvedValue(bien(compra('confirmando')));
    await pasa(5_000);
    expect(p.sinInternet()).toBe(false);
    expect(p.boton()).toBeNull();
  });
  it('c) vuelve la señal: el botón sigue apagado hasta que el servidor contesta', async () => {
    let contesta!: (v: unknown) => void;
    const p = abre(conPieza());
    await p.monta(async () => 'enviado');
    evento('offline');
    await pasa(0);
    expect(p.activo()).toBe(false);
    revisa.mockImplementation(() => new Promise((r) => (contesta = r as (v: unknown) => void)));
    evento('online');
    await pasa(0);
    expect(revisa).toHaveBeenCalled();
    expect(p.activo()).toBe(false);
    expect(p.sinInternet()).toBe(true);
    contesta(bien(compra('por_pagar_sin_lugar')));
    await pasa(0);
    expect(p.sinInternet()).toBe(false);
    expect(p.activo()).toBe(true);
  });
  it.each([
    ['sin_red', async (): Promise<EnvioPieza> => 'sin_red'],
    ['la pieza lanza', async (): Promise<EnvioPieza> => Promise.reject(new Error('x'))],
  ])('d) %s: pudo salir; se marca como enviado y se pregunta como «vuelve de pagar»', async (_n, enviar) => {
    revisa.mockResolvedValue(bien(compra('confirmando')));
    const p = abre(conPieza());
    await p.monta(enviar);
    p.toca();
    await pasa(0);
    expect(revisa).toHaveBeenCalledWith(expect.any(String), true, false);
    expect(marca()).toMatch(/^\d{13}$/);
    expect(p.boton()).toBeNull();
  });
  it('`fallo` (seguro que no salió): se pregunta sin «vuelve de pagar» y el botón regresa con la respuesta', async () => {
    revisa.mockResolvedValue(bien(compra('por_pagar_sin_lugar')));
    const p = abre(conPieza());
    await p.monta(async () => 'fallo');
    p.toca();
    await pasa(0);
    expect(revisa).toHaveBeenCalledWith(expect.any(String), false, false);
    expect(marca()).toBeNull();
    expect(p.activo()).toBe(true);
  });
  it('una consulta que salió antes de mandar el pago no libera el botón', async () => {
    const espera: ((v: unknown) => void)[] = [];
    revisa.mockImplementation(() => new Promise((r) => espera.push(r as (v: unknown) => void)));
    const p = abre(conPieza());
    await p.monta(async () => 'enviado');
    await pasa(15_000);
    expect(espera).toHaveLength(1);
    p.toca();
    await pasa(0);
    espera[0](bien(compra('por_pagar_sin_lugar')));
    await pasa(0);
    expect(p.activo()).toBe(false);
    expect(espera).toHaveLength(2);
    espera[1](bien(compra('confirmando')));
    await pasa(0);
    expect(p.boton()).toBeNull();
  });
});

describe('La pieza (y lo que escribió) al acabarse el tiempo del lugar (hallazgo 2; caso 16)', () => {
  it.each([
    ['la pieza', EMBEBIDO, 'Pagar $2,100'],
    ['«Ir a pagar»', { tipo: 'redirigir' as const, url: 'https://pasarela.test/x' }, 'Ir a pagar · $2,100'],
  ])('con lugar → sin lugar, el mismo pago: %s sigue', async (_n, pantalla, dice) => {
    revisa.mockResolvedValue(bien(compra('por_pagar_sin_lugar', {}, { porQuePerdio: 'tiempo' })));
    const p = abre(compra('por_pagar_con_lugar', { pantalla, lugar: { reformerNumber: 3, hasta: new Date(T0 + 3_000) } }));
    await pasa(3_500);
    expect(revisa).toHaveBeenCalledTimes(1);
    expect(!!p.pieza()).toBe(pantalla.tipo === 'embebido');
    expect(p.dice()).toBe(dice);
  });
  it('con otro pago, no: esa pieza ya no es la suya', async () => {
    revisa.mockResolvedValue(bien(compra('por_pagar_sin_lugar', { pagoId: PAGO_2 })));
    const p = abre(conPieza('por_pagar_con_lugar', { lugar: { reformerNumber: 3, hasta: new Date(T0 + 3_000) } }));
    await pasa(3_500);
    expect(p.pieza()).toBeNull();
  });
});

describe('La marca de la dirección (hallazgos 3 y 4)', () => {
  it('se escribe al mandar el pago, antes de saber: recargar a media respuesta no trae el formulario', async () => {
    const p = abre(conPieza());
    await p.monta(nunca);
    await pasa(1_000);
    p.toca();
    await pasa(0);
    expect(marca()).toBe(String(T0 + 1_000));
  });
  it('va con la hora del servidor, no con la del aparato', async () => {
    const p = abre(conPieza(), { ahora: new Date(T0 - 3_600_000).toISOString() });
    await p.monta(nunca);
    p.toca();
    await pasa(0);
    expect(marca()).toBe(String(T0 - 3_600_000));
  });
  it('`?volvio=1` se cambia por la hora, después de que Next parchó `history` (el efecto del Router, el padre, corre al final)', async () => {
    donde.href = 'https://luma.test/compra/x?volvio=1&checkout_id=z';
    revisa.mockResolvedValue(bien(compra('confirmando')));
    abre(compra('confirmando'), { volvio: { desde: T0, vigente: true } });
    // Aquí, tras el efecto de `Pago`, el Router cambia `replaceState` por el suyo: solo con ese se entera de la dirección.
    const delRouter = vi.fn(alReemplazar);
    historia.replaceState = delRouter;
    await pasa(0);
    expect(delRouter).toHaveBeenCalledTimes(1);
    expect(delRouter.mock.calls[0][0]).toBeNull();
    expect(marca()).toBe(String(T0));
    expect(new URL(donde.href).searchParams.get('checkout_id')).toBe('z');
  });
  it('los 2 minutos cuentan desde la marca, no desde la recarga', async () => {
    revisa.mockResolvedValue(bien(compra('confirmando')));
    abre(compra('confirmando'), { volvio: { desde: T0 - 110_000, vigente: true } });
    await pasa(2_000);
    expect(revisa).toHaveBeenLastCalledWith(expect.any(String), true, false);
    await pasa(10_000);
    expect(revisa).toHaveBeenLastCalledWith(expect.any(String), false, false);
  });
  it('con la marca ya vencida, el botón espera la primera respuesta (nadie ha preguntado desde que pagó)', async () => {
    donde.href = `https://luma.test/compra/x?volvio=${T0 - 180_000}`;
    let contesta!: (v: unknown) => void;
    revisa.mockImplementation(() => new Promise((r) => (contesta = r as (v: unknown) => void)));
    const p = abre(conPieza(), { volvio: { desde: T0 - 180_000, vigente: false } });
    await pasa(0);
    expect(revisa).toHaveBeenCalledWith(expect.any(String), false, false);
    expect(p.activo()).toBe(false);
    expect(p.dice()).toBe('Pagar $2,100');
    contesta(bien(compra('por_pagar_sin_lugar')));
    await pasa(0);
    expect(p.activo()).toBe(true);
    expect(marca()).toBeNull();
  });
  it('una marca rara se borra', async () => {
    donde.href = 'https://luma.test/compra/x?volvio=si';
    abre(conPieza());
    await pasa(0);
    expect(marca()).toBeNull();
  });
  it('una hora futura: pregunta antes de activar «Pagar», y sin decir que vuelve de pagar', async () => {
    donde.href = 'https://luma.test/compra/x?volvio=9999999999999';
    let contesta!: (v: unknown) => void;
    revisa.mockImplementation(() => new Promise((r) => (contesta = r as (v: unknown) => void)));
    const p = abre(conPieza(), { volvio: { desde: T0, vigente: false } });
    await pasa(0);
    expect(revisa).toHaveBeenCalledWith(expect.any(String), false, false);
    expect(p.activo()).toBe(false);
    // Sin respuesta todavía, recargar vuelve a encontrar la misma marca: no pasa a «vigente».
    expect(marca()).toBe('9999999999999');
    contesta(bien(compra('por_pagar_sin_lugar')));
    await pasa(0);
    expect(p.activo()).toBe(true);
    expect(marca()).toBeNull();
  });
  it('regresa y el servidor ya sabe cómo quedó (no pasó): la marca se quita', async () => {
    donde.href = 'https://luma.test/compra/x?volvio=1';
    abre(conPieza('no_paso'), { volvio: { desde: T0, vigente: true } });
    await pasa(0);
    expect(marca()).toBeNull();
  });
  it('paga, «Confirmando», y no pasó: la marca se va con esa respuesta, no antes', async () => {
    revisa.mockResolvedValue(bien(compra('confirmando')));
    const p = abre(conPieza());
    await p.monta(async () => 'enviado');
    p.toca();
    await pasa(4_000);
    expect(marca()).toBe(String(T0));
    revisa.mockResolvedValue(bien(compra('no_paso')));
    await pasa(2_000);
    expect(p.activo()).toBe(true);
    expect(marca()).toBeNull();
  });
  it('«Intentar otra vez» sigue sin la marca', async () => {
    donde.href = `https://luma.test/compra/x?volvio=${T0 - 20_000}`;
    vi.mocked(reintentarCobroAccion).mockResolvedValue({ ok: true, data: { abierta: false } });
    revisa.mockResolvedValue(bien(compra('sin_abrir')));
    const p = abre(compra('no_paso'), { volvio: { desde: T0 - 20_000, vigente: true } });
    await pasa(0);
    p.toca();
    await pasa(0);
    expect(marca()).toBeNull();
    expect(revisa).toHaveBeenLastCalledWith(expect.any(String), false, false);
    expect(p.activo()).toBe(true);
  });
});

describe('El correo que la pasarela no acepta (Parte zk)', () => {
  it('pregunta cada 15 s y, en cuanto ya se puede pagar, carga la página para enseñar la tarjeta', async () => {
    revisa.mockResolvedValue(bien(compra('correo_no_aceptado')));
    abre(compra('correo_no_aceptado'));
    await pasa(16_000);
    expect(revisa).toHaveBeenCalled();
    expect(recargar).not.toHaveBeenCalled();
    revisa.mockResolvedValue(bien(compra('por_pagar_sin_lugar')));
    await pasa(16_000);
    expect(recargar).toHaveBeenCalledTimes(1);
  });
});

describe('«Sin internet.» no deja el botón apagado sin salida (hallazgo 5)', () => {
  it('sin pieza y sin que el navegador avise: se vuelve a preguntar a los 5 s', async () => {
    vi.mocked(reintentarCobroAccion).mockRejectedValue(new Error('red'));
    revisa.mockResolvedValue(bien(compra('sin_abrir')));
    const p = abre(compra('sin_abrir'));
    p.toca();
    await pasa(0);
    expect(p.sinInternet()).toBe(true);
    expect(p.activo()).toBe(false);
    await pasa(5_000);
    expect(p.sinInternet()).toBe(false);
    expect(p.activo()).toBe(true);
  });
  it('en la compra cerrada: si falla «Empezar otra vez», pregunta sola y el botón vuelve, con el mismo `ventaId`', async () => {
    vi.mocked(empezarCompraAccion).mockRejectedValue(new Error('red'));
    revisa.mockResolvedValue(bien(compra('cerrada')));
    const p = abre(compra('cerrada'));
    p.toca();
    await pasa(0);
    expect(p.sinInternet()).toBe(true);
    await pasa(5_000);
    expect(p.sinInternet()).toBe(false);
    expect(p.activo()).toBe(true);
    p.toca();
    await pasa(0);
    const [a, b] = vi.mocked(empezarCompraAccion).mock.calls.map(([x]) => (x as { ventaId: string }).ventaId);
    expect(a).toBe(b);
  });
  it('en la compra cerrada, tras perder y recuperar la señal', async () => {
    revisa.mockResolvedValue(bien(compra('cerrada')));
    const p = abre(compra('cerrada'));
    evento('offline');
    await pasa(0);
    expect(p.activo()).toBe(false);
    evento('online');
    await pasa(0);
    expect(p.activo()).toBe(true);
  });
});

describe('«Sin internet.» y lo escrito (R28)', () => {
  const SOLO = { fuerte: 'Sin internet.', resto: null };
  it.each([
    ['no se abrió', compra('sin_abrir')],
    ['la compra cerrada', compra('cerrada')],
    ['confirmando', compra('confirmando')],
    ['«Ir a pagar»', compra('por_pagar_sin_lugar', { pantalla: { tipo: 'redirigir', url: 'https://pasarela.test/x' } })],
  ])('%s: sin nada escrito, a secas', async (_n, c) => {
    const p = abre(c);
    evento('offline');
    await pasa(0);
    expect(p.aviso()).toEqual(SOLO);
  });
  it('con la pieza de la tarjeta a la vista, «Lo que escribiste sigue aquí.»', async () => {
    const p = abre(conPieza());
    evento('offline');
    await pasa(0);
    expect(p.aviso()).toEqual({ fuerte: 'Sin internet.', resto: 'Lo que escribiste sigue aquí.' });
  });
  // Fable, sesión 6, punto 4 (`mas-3e-o.js:108`, `msgO('wifi', …, 1)`): es un error, con su ícono en tierra y `role="alert"`.
  it('es aviso de error (ícono en tierra)', async () => {
    const p = abre(conPieza());
    evento('offline');
    await pasa(0);
    expect(p.sinInternet()).toBe(true);
    // `abierta`: lo montado por `abre`.
    expect(buscar(abierta!.arbol, (e) => (e.props.m as { fuerte?: string } | undefined)?.fuerte === 'Sin internet.')?.props.error).toBe(true);
  });
});

describe('«Pagando…» no se queda sin salida (hallazgo 6)', () => {
  it('a los 30 s vuelven «Regresar», la ✕ y el gesto; «Pagar» sigue sin activarse', async () => {
    revisa.mockResolvedValue(bien(compra('por_pagar_sin_lugar')));
    const p = abre(conPieza());
    await p.monta(nunca);
    p.toca();
    await pasa(29_000);
    expect(p.salidas()).toBe(false);
    gesto.salir!();
    expect(ir).not.toHaveBeenCalled();
    await pasa(1_000);
    expect(p.salidas()).toBe(true);
    expect(p.dice()).toBe('Pagando…');
    expect(p.activo()).toBe(false);
    gesto.salir!();
    expect(ir).toHaveBeenCalledWith('/comprar?paquete=x');
  });
});

const REDIRIGIR = { tipo: 'redirigir' as const, url: 'https://pasarela.test/x' };
const conIr = (x: Partial<CompraParaAlumna> = {}) => compra('por_pagar_sin_lugar', { pantalla: REDIRIGIR, ...x });
/** Lo que contesta el servidor si tocaba preguntar y otra llamada tenía el turno: lo guardado (`revisarCompra`). */
const sinTurno = (c: CompraParaAlumna) => bien({ ...c, sinTurno: true } as CompraParaAlumna);

describe('«Ir a pagar» deja la marca antes de salir (tercera vuelta, 1; caso 3)', () => {
  it('la marca ya está cuando se llama a `assign`', async () => {
    const alSalir: (string | null)[] = [];
    ir.mockImplementation(() => alSalir.push(marca()));
    const p = abre(conIr());
    await pasa(1_000);
    p.toca();
    expect(ir).toHaveBeenCalledWith(REDIRIGIR.url);
    expect(alSalir).toEqual([String(T0 + 1_000)]);
  });
  it('mientras carga la pasarela: el botón queda apagado y una consulta de antes no borra la marca', async () => {
    let contesta!: (v: unknown) => void;
    revisa.mockImplementation(() => new Promise((r) => (contesta = r as (v: unknown) => void)));
    const p = abre(conIr());
    await pasa(15_000);
    p.toca();
    contesta(bien(compra('por_pagar_sin_lugar')));
    await pasa(0);
    expect(p.activo()).toBe(false);
    expect(marca()).toBe(String(T0 + 15_000));
    p.toca();
    expect(ir).toHaveBeenCalledTimes(1);
  });
  it('mientras sale, la primera pregunta va a los 15 s: no ve «Confirmando» antes de irse', async () => {
    revisa.mockResolvedValue(bien(compra('confirmando')));
    const p = abre(conIr());
    p.toca();
    await pasa(14_999);
    expect(revisa).not.toHaveBeenCalled();
    await pasa(1);
    expect(revisa).toHaveBeenCalledTimes(1);
  });
  it('mientras sale, el tope de una consulta de antes no recarga encima', async () => {
    revisa.mockImplementation(nunca);
    const p = abre(conIr());
    await pasa(20_000);
    p.toca();
    // Su tope cae a los 40 s, con la salida (de los 20 a los 45) todavía en camino.
    await pasa(24_000);
    expect(recargar).not.toHaveBeenCalled();
  });
  it('si no salió y la consulta se cuelga, vuelve a recargar sola (cuarta vuelta, 1)', async () => {
    revisa.mockImplementation(nunca);
    const p = abre(conIr());
    p.toca();
    await pasa(15_000 + CONSULTA_TOPE_MS - 1);
    expect(recargar).not.toHaveBeenCalled();
    await pasa(1);
    expect(recargar).toHaveBeenCalledTimes(1);
    expect(marca()).toBe(String(T0));
  });
  it('sin lugar apartado también se pregunta cada 15 s, y si ya se pagó se entera', async () => {
    revisa.mockResolvedValue(bien(compra('pagada_sin_clase')));
    abre(conIr());
    await pasa(15_000);
    expect(revisa).toHaveBeenCalledTimes(1);
    expect(recargar).toHaveBeenCalledTimes(1);
  });
});

describe('Una consulta que nunca contesta no detiene todo (tercera vuelta, 2)', () => {
  it('«Pagando…»: al tope recarga una vez, con la marca puesta y sin activar «Pagar»', async () => {
    revisa.mockImplementation(nunca);
    const p = abre(conPieza());
    await p.monta(async () => 'enviado');
    p.toca();
    await pasa(CONSULTA_TOPE_MS - 1_000);
    expect(recargar).not.toHaveBeenCalled();
    await pasa(1_000);
    expect(recargar).toHaveBeenCalledTimes(1);
    expect(marca()).toBe(String(T0));
    expect(p.activo()).toBe(false);
    await pasa(120_000);
    expect(recargar).toHaveBeenCalledTimes(1);
  });
  it('«Confirmando»: si al recargar sigue colgada, no recarga otra vez antes de 2 minutos', async () => {
    revisa.mockImplementation(nunca);
    abre(compra('confirmando'), { volvio: { desde: T0, vigente: true } });
    await pasa(2_000 + CONSULTA_TOPE_MS);
    expect(recargar).toHaveBeenCalledTimes(1);
    abierta!.quitar();
    abre(compra('confirmando'), { volvio: { desde: T0, vigente: true }, ahora: new Date(Date.now()).toISOString() });
    await pasa(90_000);
    expect(recargar).toHaveBeenCalledTimes(1);
    await pasa(60_000);
    expect(recargar).toHaveBeenCalledTimes(2);
  });
  it('sin `sessionStorage` no recarga sola: no sabría parar', async () => {
    vi.stubGlobal('sessionStorage', undefined);
    revisa.mockImplementation(nunca);
    abre(compra('confirmando'));
    await pasa(200_000);
    expect(recargar).not.toHaveBeenCalled();
  });
  it('sin señal no recarga (saldría la página de error del navegador); al volver, sí', async () => {
    vi.stubGlobal('navigator', { onLine: false });
    revisa.mockImplementation(nunca);
    abre(compra('confirmando'));
    await pasa(60_000);
    expect(recargar).not.toHaveBeenCalled();
    vi.stubGlobal('navigator', { onLine: true });
    evento('online');
    await pasa(2 * CONSULTA_TOPE_MS + 5_000);
    expect(recargar).toHaveBeenCalledTimes(1);
  });
  it('por pagar, sin pago mandado: no recarga ni dice «Sin internet.», no forma otra detrás y, cuando la colgada contesta, vuelve a preguntar', async () => {
    let contesta!: (v: unknown) => void;
    revisa.mockImplementationOnce(() => new Promise((r) => (contesta = r as (v: unknown) => void)) as never).mockResolvedValue(bien(compra('pagada_sin_clase')));
    const p = abre(conPieza());
    await pasa(15_000 + CONSULTA_TOPE_MS);
    expect(recargar).not.toHaveBeenCalled();
    expect(p.sinInternet()).toBe(false);
    expect(p.pieza()).not.toBeNull();
    await pasa(60_000);
    expect(revisa).toHaveBeenCalledTimes(1);
    contesta(bien(conPieza()));
    await pasa(15_000);
    expect(revisa).toHaveBeenCalledTimes(2);
    expect(recargar).toHaveBeenCalledTimes(1);
  });
  it('la respuesta que llega pasado el tope no se pinta', async () => {
    let contesta!: (v: unknown) => void;
    revisa.mockImplementationOnce(() => new Promise((r) => (contesta = r as (v: unknown) => void))).mockImplementation(nunca);
    const p = abre(conPieza());
    await pasa(15_000 + CONSULTA_TOPE_MS);
    contesta(bien(compra('no_paso')));
    await pasa(0);
    expect(p.dice()).toBe('Pagar $2,100');
  });
});

describe('Un dato anterior al envío no libera «Pagar» (tercera vuelta, 3)', () => {
  it('por saber: sin turno, sigue «Pagando…» y pregunta otra vez a los 5 s', async () => {
    revisa.mockResolvedValue(sinTurno(compra('por_pagar_sin_lugar')));
    const p = abre(conPieza());
    await p.monta(async () => 'enviado');
    p.toca();
    await pasa(0);
    expect(p.dice()).toBe('Pagando…');
    expect(p.activo()).toBe(false);
    expect(marca()).toBe(String(T0));
    await pasa(4_999);
    expect(revisa).toHaveBeenCalledTimes(1);
    revisa.mockResolvedValue(bien(compra('no_paso')));
    await pasa(1);
    expect(revisa).toHaveBeenCalledTimes(2);
    expect(p.dice()).toBe('Intentar otra vez · $2,100');
    expect(p.activo()).toBe(true);
    expect(marca()).toBeNull();
  });
  it('revisando (marca vencida): sin turno, tampoco', async () => {
    revisa.mockResolvedValue(sinTurno(compra('por_pagar_sin_lugar')));
    const p = abre(conPieza(), { volvio: { desde: T0 - 180_000, vigente: false } });
    await pasa(0);
    expect(p.activo()).toBe(false);
    revisa.mockResolvedValue(bien(compra('por_pagar_sin_lugar')));
    await pasa(5_000);
    expect(p.activo()).toBe(true);
  });
  it('«Confirmando» sin turno sí se enseña, y el pago sigue por saber', async () => {
    revisa.mockResolvedValue(sinTurno(compra('confirmando')));
    const p = abre(conPieza());
    await p.monta(async () => 'enviado');
    p.toca();
    await pasa(0);
    expect(p.boton()).toBeNull();
    revisa.mockResolvedValue(sinTurno(compra('por_pagar_sin_lugar')));
    await pasa(5_000);
    expect(p.activo()).toBe(false);
  });
  it('pagada, aunque sea sin turno: la dice la base y se recarga', async () => {
    revisa.mockResolvedValue(sinTurno(compra('pagada_sin_clase')));
    const p = abre(conPieza());
    await p.monta(async () => 'enviado');
    p.toca();
    await pasa(0);
    expect(recargar).toHaveBeenCalledTimes(1);
  });
  it('sin pago mandado, lo guardado se pinta como siempre', async () => {
    revisa.mockResolvedValue(sinTurno(compra('por_pagar_sin_lugar')));
    const p = abre(conPieza());
    await pasa(15_000);
    expect(p.activo()).toBe(true);
  });
});

describe('Mientras llega la página, al regresar con «Atrás» y ya desmontada (tercera vuelta, 4, 5 y 7)', () => {
  it('con la recarga en camino no se vuelve a preguntar', async () => {
    revisa.mockResolvedValue(bien(compra('pagada_sin_clase')));
    abre(conPieza());
    await pasa(15_000);
    evento('online');
    evento('visibilitychange');
    await pasa(60_000);
    expect(revisa).toHaveBeenCalledTimes(1);
    expect(recargar).toHaveBeenCalledTimes(1);
  });
  it('`pageshow` guardada por el navegador: se carga de nuevo y nada se activa; la primera carga, no', async () => {
    const p = abre(conPieza());
    evento('pageshow', { persisted: false });
    expect(recargar).not.toHaveBeenCalled();
    evento('pageshow', { persisted: true });
    await pasa(0);
    expect(recargar).toHaveBeenCalledTimes(1);
    expect(p.activo()).toBe(false);
  });
  it('desmontada: una respuesta que llega tarde no recarga ni cambia la marca', async () => {
    const espera: ((v: unknown) => void)[] = [];
    revisa.mockImplementation(() => new Promise((r) => espera.push(r as (v: unknown) => void)));
    const p = abre(conPieza());
    await p.monta(async () => 'enviado');
    p.toca();
    await pasa(0);
    abierta!.quitar();
    donde.href = 'https://luma.test/otra';
    espera[0](bien(compra('pagada_sin_clase')));
    await pasa(CONSULTA_TOPE_MS);
    expect(recargar).not.toHaveBeenCalled();
    expect(donde.href).toBe('https://luma.test/otra');
  });
  it('desmontada mientras la pieza manda el pago: ni marca ni pregunta en la otra página', async () => {
    let listo!: (v: EnvioPieza) => void;
    const p = abre(conPieza());
    await p.monta(() => new Promise((r) => (listo = r)));
    p.toca();
    await pasa(0);
    abierta!.quitar();
    donde.href = 'https://luma.test/otra';
    listo('enviado');
    await pasa(0);
    expect(donde.href).toBe('https://luma.test/otra');
    expect(revisa).not.toHaveBeenCalled();
  });
});

describe('«Intentar otra vez» y «Empezar otra vez» que no contestan (cuarta vuelta, 2)', () => {
  const casos = [
    ['«Intentar otra vez»', 'sin_abrir', () => vi.mocked(reintentarCobroAccion)],
    ['«Empezar otra vez»', 'cerrada', () => vi.mocked(empezarCompraAccion)],
  ] as const;
  it.each(casos)('%s: a los 60 s recarga una vez y el botón no vuelve', async (_n, estado, accion) => {
    accion().mockImplementation(nunca);
    revisa.mockResolvedValue(bien(compra(estado)));
    const p = abre(compra(estado));
    p.toca();
    await pasa(59_999);
    expect(recargar).not.toHaveBeenCalled();
    expect(p.activo()).toBe(false);
    await pasa(1);
    expect(recargar).toHaveBeenCalledTimes(1);
    await pasa(120_000);
    expect(recargar).toHaveBeenCalledTimes(1);
    expect(p.activo()).toBe(false);
    expect(accion()).toHaveBeenCalledTimes(1);
  });
  it.each(casos)('%s: sin señal al llegar al tope, recarga cuando vuelve', async (_n, estado, accion) => {
    accion().mockImplementation(nunca);
    revisa.mockImplementation(nunca);
    const p = abre(compra(estado));
    p.toca();
    vi.stubGlobal('navigator', { onLine: false });
    evento('offline');
    await pasa(60_000);
    expect(recargar).not.toHaveBeenCalled();
    expect(p.activo()).toBe(false);
    vi.stubGlobal('navigator', { onLine: true });
    evento('online');
    await pasa(0);
    expect(recargar).toHaveBeenCalledTimes(1);
  });
  it('si la página ya se está recargando (se pagó en otro lado), ni el tope la recarga otra vez ni la respuesta hace nada', async () => {
    let contesta!: (v: unknown) => void;
    vi.mocked(reintentarCobroAccion).mockImplementation(() => new Promise((r) => (contesta = r as (v: unknown) => void)));
    revisa.mockResolvedValue(bien(compra('pagada_sin_clase')));
    const p = abre(compra('sin_abrir'));
    p.toca();
    evento('visibilitychange');
    await pasa(0);
    expect(recargar).toHaveBeenCalledTimes(1);
    contesta({ ok: true, data: { abierta: true } });
    await pasa(0);
    expect(reemplazar).not.toHaveBeenCalled();
    abierta!.quitar();
    vi.mocked(reintentarCobroAccion).mockImplementation(nunca);
    const q = abre(compra('sin_abrir'));
    q.toca();
    evento('visibilitychange');
    await pasa(60_000);
    expect(recargar).toHaveBeenCalledTimes(2);
  });
  it('desmontada, el tope no recarga la otra página', async () => {
    vi.mocked(reintentarCobroAccion).mockImplementation(nunca);
    const p = abre(compra('sin_abrir'));
    p.toca();
    abierta!.quitar();
    await pasa(60_000);
    expect(recargar).not.toHaveBeenCalled();
  });
  it('la respuesta que llega pasado el tope ya no lleva a ningún lado', async () => {
    let contesta!: (v: unknown) => void;
    vi.mocked(empezarCompraAccion).mockImplementation(() => new Promise((r) => (contesta = r as (v: unknown) => void)));
    const p = abre(compra('cerrada'));
    p.toca();
    await pasa(60_000);
    contesta({ ok: true, data: { ok: true, saleId: 'otra', abierta: true } });
    await pasa(0);
    expect(ir).not.toHaveBeenCalled();
  });
});

describe('«Esta compra se cerró.» llega sola (R4)', () => {
  const vence = new Date(T0 + 60_000);
  const casos = ['sin_abrir', 'no_paso', 'por_pagar_sin_lugar'] as const;
  it.each(casos)('%s, sin pieza ni «Ir a pagar»: sigue preguntando tras vencer hasta que el servidor la cierra, y para', async (estado) => {
    revisa.mockResolvedValue(bien(compra(estado, { vence })));
    const p = abre(compra(estado, { vence }));
    await pasa(60_000);
    expect(revisa).not.toHaveBeenCalled();
    // El servidor todavía la da por abierta: la pantalla no la cierra por su cuenta.
    await pasa(50_500);
    expect(revisa).toHaveBeenCalledTimes(6);
    expect(p.dice()).not.toBe('Empezar otra vez');
    revisa.mockResolvedValue(bien(compra('cerrada', { vence })));
    await pasa(10_000);
    expect(p.dice()).toBe('Empezar otra vez');
    await pasa(10 * 60_000);
    expect(revisa).toHaveBeenCalledTimes(7);
  });
  it('si el servidor nunca la cierra, deja de preguntar a los 3.5 min y no la da por cerrada', async () => {
    revisa.mockResolvedValue(bien(compra('sin_abrir', { vence })));
    const p = abre(compra('sin_abrir', { vence }));
    await pasa(60_000 + 211_000);
    const veces = revisa.mock.calls.length;
    expect(veces).toBeGreaterThanOrEqual(21);
    expect(veces).toBeLessThanOrEqual(23);
    await pasa(30 * 60_000);
    expect(revisa).toHaveBeenCalledTimes(veces);
    expect(p.dice()).toBe('Intentar otra vez');
  });
});
