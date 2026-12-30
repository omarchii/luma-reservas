import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const servidor = vi.hoisted(() => ({ pedir: (() => Promise.resolve(null)) as (...a: unknown[]) => Promise<unknown>, reintentos: [] as unknown[][] }));
vi.mock('react', async (o) => ({ ...(await o<typeof import('react')>()), ...(await import('./helpers/ganchos')).ganchos }));
vi.mock('@/app/alumna/_acciones/compra', () => ({
  revisarCompraAccion: (...a: unknown[]) => servidor.pedir(...a),
  // Si alguien la llama, queda apuntado: «Intentar otra vez» con el aviso puesto nunca abre otro cobro.
  reintentarCobroAccion: (...a: unknown[]) => (servidor.reintentos.push(a), new Promise(() => undefined)),
  empezarCompraAccion: vi.fn(),
}));
vi.mock('@/app/alumna/_acciones/compra-prueba', () => ({ pagoDePruebaAccion: vi.fn() }));
vi.mock('next/navigation', () => ({ usePathname: () => '/compra/x', useRouter: () => ({}) }));
vi.mock('@/components/alumna/regresar-gesto', () => ({ useSalidaDelGesto: () => undefined }));

import type { PagoProps } from '@/components/alumna/compra/pago';
import type { CompraParaAlumna } from '@/lib/compra/leer';
import { componenteFalso } from './helpers/componente-conekta-falso';

/*
 * Casos de Fable para romper «No pudimos abrir el pago. No se te cobró nada.» (64e354aa): el formulario de Conekta no cargó y Pago
 * enseña la pantalla de `sin_abrir` con «Intentar otra vez». Es el arnés de `casos-fable-pieza-conekta.test.tsx` en chico: la
 * página `Pago` de verdad con su motor y `PiezaConekta` de verdad, montada, vuelta a pintar con lo que Pago le pasa (`quieta`,
 * `escondida`) y quitada como haría React. Conekta y el servidor son de mentira: aquí no se llama a nadie ni hay llaves.
 *
 * Las reglas que se miden, siempre por lo que ella VE y por lo que sale:
 * - «No se te cobró nada.» solo si Conekta nunca dio su función de pagar, no hay ningún pago mandado o por saber Y el servidor
 *   lo confirmó con su turno en una consulta que salió DESPUÉS de la falla. Mientras, como cargando: barras (o su formulario) y
 *   «Pagar» apagado. Con duda, «Pagando…» o «Confirmando», y que lo diga el servidor.
 * - Sin internet manda su propio aviso. Si el formulario carga tarde, el aviso se quita solo.
 * - «Intentar otra vez» pregunta al servidor y carga la página de nuevo: nunca dos formularios, nunca otro cobro.
 * - Con el formulario a la vista y sin su función, vencer su espera no es un pago: ni «Pagando…», ni marca, ni salidas escondidas.
 *   Solo un error de Conekta con el formulario a la vista cuenta como un pago que no salió de nuestro botón.
 */

type Estado = CompraParaAlumna['vista']['estado'];
type Consulta = { vuelve: boolean; escribiendo: boolean; contesta: (e?: Estado, sinTurno?: boolean) => void; mal: (mensaje: string) => void; seCae: () => void };
const T0 = Date.parse('2026-12-09T15:51:13.000Z');
const DIRECCION = 'https://luma.test/compra/x';
const DATOS = { checkoutRequestId: '235c92c6-a174-45f7-9daa-6a1718c2d521', llavePublica: 'key_publica_de_mentira', locale: 'es' };
const POR_PAGAR: Estado = 'por_pagar_sin_lugar';
const PAGADA = 'pagada_sin_clase' as Estado;
const NO_ABRIO = 'No pudimos abrir el pago. No se te cobró nada.';
const SIN_INTERNET = 'Sin internet.';
const PAGAR = 'Pagar $2,100';
const INTENTAR = 'Intentar otra vez';
const TOPE_CONSULTA = 25_000;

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

type Abre = {
  estado?: Estado;
  volvio?: PagoProps['volvio'];
  direccion?: string;
  enLinea?: boolean;
  /** El navegador guarda la hora de la última recarga sola (`sessionStorage`): sin él, la página nunca se recarga sola. */
  almacen?: boolean;
  /** Cómo contesta el servidor desde que abre (después se cambia con `srv.modo` y `srv.sinTurno`). */
  modo?: 'solo' | 'a_mano' | 'caida' | 'mal';
  sinTurno?: boolean;
  /** Hasta dónde llega Conekta al abrir: nada (su script no carga), `montada` (cargó, sin enseñar su formulario), `visible` (se ve, sin su función) o `lista`. */
  conekta?: 'nada' | 'montada' | 'visible' | 'lista';
};
const cierres: (() => void)[] = [];
let ganchos: typeof import('./helpers/ganchos') | null = null;

async function abre(x: Abre = {}) {
  // El script de Conekta se carga una vez por página: todo nuevo en cada caso.
  vi.resetModules();
  servidor.reintentos = [];
  const c = componenteFalso({ enLinea: x.enLinea });
  Object.assign(c.red, { userAgent: 'node', platform: '', maxTouchPoints: 0 });
  const oyentes = new Map<string, Set<() => void>>();
  const recarga = vi.fn();
  const otraDireccion = vi.fn();
  /** La dirección con la que salió cada recarga: lo que la página nueva va a leer. */
  const recargadaCon: string[] = [];
  recarga.mockImplementation(() => void recargadaCon.push(window.location.href));
  Object.assign(window, {
    addEventListener: (n: string, f: () => void) => void (oyentes.get(n) ?? oyentes.set(n, new Set()).get(n)!).add(f),
    removeEventListener: (n: string, f: () => void) => void oyentes.get(n)?.delete(f),
    location: { href: x.direccion ?? DIRECCION, pathname: '/compra/x', reload: recarga, replace: otraDireccion, assign: otraDireccion },
    history: { replaceState: (_a: unknown, _b: string, u: string) => void (window.location.href = new URL(u, window.location.href).href) },
  });
  const deLaPestana = new Set<() => void>();
  Object.assign(document, { visibilityState: 'visible', addEventListener: (n: string, f: () => void) => void (n === 'visibilitychange' && deLaPestana.add(f)), removeEventListener: (_n: string, f: () => void) => void deLaPestana.delete(f) });
  if (x.almacen) {
    const guardado = new Map<string, string>();
    vi.stubGlobal('sessionStorage', { getItem: (k: string) => guardado.get(k) ?? null, setItem: (k: string, v: string) => void guardado.set(k, v) });
  }

  const inicial = compraDe(x.estado ?? POR_PAGAR);
  const srv = { dice: inicial.vista.estado, sinTurno: x.sinTurno ?? false, modo: (x.modo ?? 'solo') as 'solo' | 'a_mano' | 'caida' | 'mal', mensaje: 'Algo salió mal.', consultas: [] as Consulta[] };
  // El sondeo nunca trae la pieza (`pantalla: null`).
  const respuesta = (e: Estado, sinTurno: boolean) => ({ ok: true as const, data: { ...inicial, vista: { ...inicial.vista, estado: e }, pantalla: null, ...(sinTurno && { sinTurno: true as const }) } });
  servidor.pedir = (_id, vuelve, escribiendo) => {
    const k: Consulta = { vuelve: vuelve === true, escribiendo: escribiendo === true, contesta: () => undefined, mal: () => undefined, seCae: () => undefined };
    srv.consultas.push(k);
    if (srv.modo === 'caida') return Promise.reject(new Error('sin red'));
    if (srv.modo === 'mal') return Promise.resolve({ ok: false as const, message: srv.mensaje });
    if (srv.modo === 'solo') return Promise.resolve(respuesta(srv.dice, srv.sinTurno));
    return new Promise((bien, cae) => {
      k.contesta = (e = srv.dice, st = false) => bien(respuesta(e, st));
      k.mal = (message) => bien({ ok: false as const, message });
      k.seCae = () => cae(new Error('sin red'));
    });
  };

  // El `react` de mentira se arma una vez y se queda con los ganchos de entonces: los mismos para todos los casos.
  ganchos ??= await import('./helpers/ganchos');
  const { montar, buscar } = ganchos;
  const usaEstado = ganchos.ganchos.useState;
  const { Pago, CabezaPago } = await import('@/components/alumna/compra/pago');
  const { PiezaCobro, PiezaConekta } = await import('@/components/alumna/compra/pieza-cobro');
  const { Transferir, HojaTransferir } = await import('@/components/alumna/compra/transferir');
  const { POR_CONFIRMAR, ID_PIEZA } = await import('@/components/alumna/compra/conekta-componente');

  const props: PagoProps = {
    compra: inicial, ahora: new Date(T0).toISOString(), volvio: x.volvio ?? null, clase: null, escribirUrl: null, pedir: null, transferir: { whatsapp: null, telefono: null } as PagoProps['transferir'],
    eleccion: { typeId: '33333333-3333-4333-8333-333333333333', vio: { priceCents: 210_000, classes: 12, validityDays: 30 } },
    regresarHref: '/comprar', cerrarHref: '/', piezaDePrueba: false, motivos: [],
  };
  type Montado = { arbol: unknown; quitar(): void };
  const caja: { pago: Montado | null; pieza: Montado | null; repinta: () => void; pasadas: string; cerrada: boolean; montadas: number; liga: Montado | null; repintaLiga: () => void; pasadasLiga: string } = { pago: null, pieza: null, repinta: () => undefined, pasadas: '', cerrada: false, montadas: 0, liga: null, repintaLiga: () => undefined, pasadasLiga: '' };
  const arbol = () => caja.pago?.arbol ?? null;
  const enPago = () => buscar(arbol(), (y) => y.type === PiezaCobro);
  type PropsLiga = Parameters<typeof Transferir>[0];
  const ligaEnPago = () => buscar(arbol(), (y) => y.type === Transferir)?.props as PropsLiga | undefined;
  const clave = (p: PropsLiga | undefined) => `${!!p?.sale}/${!!p?.escondida}/${!!p?.sinAbrir}`;
  // Lo que haría React tras cada pintada de Pago: monta la pieza si el árbol la trae, la vuelve a pintar si le cambió lo que le
  // pasa (`quieta`, `escondida`) y la quita si ya no viene.
  const acomoda = () => {
    if (caja.cerrada) return;
    if (caja.liga && clave(ligaEnPago()) !== caja.pasadasLiga) {
      caja.pasadasLiga = clave(ligaEnPago());
      caja.repintaLiga();
    }
    const e = enPago();
    if (!e) {
      caja.pieza?.quitar();
      caja.pieza = null;
      return;
    }
    const pasadas = `${!!e.props.quieta}/${!!e.props.escondida}`;
    if (!caja.pieza) {
      caja.montadas += 1;
      caja.pasadas = pasadas;
      const primeras = e.props;
      caja.pieza = montar(() => {
        const [, pon] = usaEstado(0);
        caja.repinta = () => pon((n) => n + 1);
        const p = enPago()?.props ?? primeras;
        return PiezaConekta({ datos: p.conekta as typeof DATOS, quieta: !!p.quieta, escondida: !!p.escondida, alPagarSola: p.alPagarSola as () => void, mango: p.ref as never });
      });
    } else if (pasadas !== caja.pasadas) {
      caja.pasadas = pasadas;
      caja.repinta();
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
    caja.liga?.quitar();
    caja.pago?.quitar();
  };
  cierres.push(cierra);

  const paso = async (ms = 0) => {
    await vi.advanceTimersByTimeAsync(ms);
    for (let i = 0; i < 8; i++) await vi.advanceTimersByTimeAsync(0);
  };
  const boton = () => buscar(arbol(), (e) => 'data-boton-pago' in e.props);
  const clases = (e: { props: Record<string, unknown> } | null) => String(e?.props.className ?? '').split(/\s+/);
  const t = {
    c, srv, recarga, recargadaCon, otraDireccion, paso, cierra, POR_CONFIRMAR,
    /** Qué pantalla es (`data-pago`). */
    ve: () => buscar(arbol(), (e) => 'data-pago' in e.props)?.props['data-pago'],
    /** El aviso que se lee, en un renglón; '' si no hay. */
    aviso: () => {
      const m = buscar(arbol(), (e) => !!(e.props.m as { fuerte?: string } | undefined)?.fuerte)?.props.m as { fuerte: string; resto: string | null } | undefined;
      return m ? [m.fuerte, m.resto].filter(Boolean).join(' ') : '';
    },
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
    /**
     * La pieza como la ve ella, leída de lo que pinta `PiezaConekta`: `no hay` (quitada de la página), `escondida` (montada, sin
     * verse ni ocupar lugar), `barras` (cargando) o `formulario`.
     */
    pieza: (): 'no hay' | 'escondida' | 'barras' | 'formulario' => {
      if (!caja.pieza) return 'no hay';
      const seccion = buscar(caja.pieza.arbol, (e) => 'data-pieza-cobro' in e.props);
      if (clases(seccion).includes('invisible')) return 'escondida';
      const hueco = buscar(caja.pieza.arbol, (e) => e.props.id === ID_PIEZA);
      return clases(hueco).includes('invisible') ? 'barras' : 'formulario';
    },
    /** Cuántas veces se puso la pieza en la página (no cuántos formularios montó Conekta: eso es `c.montajes`). */
    piezasPuestas: () => caja.montadas,
    /** «¿Prefieres transferir?»: `se ve`, `guarda su lugar` (no se ve ni se toca) o `no sale`. */
    liga: (): 'se ve' | 'guarda su lugar' | 'no sale' => {
      const p = buscar(arbol(), (e) => e.type === Transferir)?.props;
      return !p?.sale ? 'no sale' : p.escondida ? 'guarda su lugar' : 'se ve';
    },
    /**
     * La liga y su hoja de verdad (`Transferir`), con lo que Pago le pasa en cada pintada: `abre` toca la liga y `abierta` dice si
     * la hoja se ve.
     */
    hojaTransferir: () => {
      caja.pasadasLiga = clave(ligaEnPago());
      caja.liga ??= montar(() => {
        const [, pon] = usaEstado(0);
        caja.repintaLiga = () => pon((n) => n + 1);
        // Todo lo que Pago le pasa en esta pintada, tal cual.
        return Transferir(ligaEnPago() ?? { datos: props.transferir, conClase: false, sale: false, escondida: false });
      });
      const m = caja.liga;
      return {
        abre: () => (buscar(m.arbol, (e) => 'data-liga-transferir' in e.props)?.props.onClick as (() => void) | undefined)?.(),
        abierta: () => buscar(m.arbol, (e) => e.type === HojaTransferir)?.props.open === true,
      };
    },
    /** Mientras paga, «Regresar» y la ✕ escondidas. */
    sinSalida: () => buscar(arbol(), (e) => e.type === CabezaPago)?.props.pagando === true,
    marca: () => new URL(window.location.href).searchParams.get('volvio'),
    red: (hay: boolean) => {
      c.red.onLine = hay;
      oyentes.get(hay ? 'online' : 'offline')?.forEach((f) => f());
    },
    /** Vuelve a la pestaña. */
    vuelveALaPestana: () => deLaPestana.forEach((f) => f()),
    ultima: () => srv.consultas.at(-1)!,
    reintentos: () => servidor.reintentos.length,
    /** Todo lo que ella ve, junto. */
    foto: () => ({ ve: t.ve(), aviso: t.aviso(), letrero: t.letrero(), activo: t.activo(), pieza: t.pieza(), liga: t.liga() }),
    /** El script de Conekta no carga: falla cada intento (el primero y sus tres repeticiones, cada 5 s). */
    scriptFalla: async (veces = 4) => {
      for (let i = 0; i < veces; i++) {
        await c.falla();
        await paso(i < veces - 1 ? 5_000 : 0);
      }
    },
    /** Conekta enseña su formulario (todavía sin dar su función). */
    seVe: async () => {
      c.avisa('onGetInfoSuccess', { initLoadTime: 900 });
      await paso();
    },
    /** Conekta da su función de pagar. */
    daFuncion: async () => {
      c.lista();
      await paso();
    },
  };
  await paso();
  const hasta = x.conekta ?? 'nada';
  if (hasta !== 'nada') {
    await c.llega();
    if (hasta !== 'montada') c.avisa('onGetInfoSuccess', { initLoadTime: 900 });
    if (hasta === 'lista') c.lista();
    await paso();
  }
  return t;
}

/** Lo que se ve con el aviso puesto. */
const CON_AVISO = { ve: 'sin_abrir', aviso: NO_ABRIO, letrero: INTENTAR, activo: true, pieza: 'escondida', liga: 'no sale' };

/** Abre y deja pasar la espera del formulario sin que Conekta lo enseñe; el servidor confirma que sigue por pagar: el aviso queda puesto. */
async function conAviso(x: Abre = {}) {
  const t = await abre(x);
  await t.paso(t.POR_CONFIRMAR.esperaFormularioMs);
  expect(t.foto()).toEqual(CON_AVISO);
  return t;
}

/** Abre con el formulario a la vista y sin su función, y deja pasar su espera: la consulta al servidor queda en el aire. */
async function aLaVistaSinFuncion(x: Abre = {}) {
  const t = await abre({ ...x, conekta: 'visible' });
  await t.paso(t.POR_CONFIRMAR.esperaFuncionMs - 1_000);
  t.srv.modo = 'a_mano';
  await t.paso(1_000);
  return t;
}

beforeEach(() => void vi.useFakeTimers({ now: T0 }));
afterEach(() => {
  for (const f of cierres.splice(0)) f();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** Con el formulario cargando: barras, «Pagar» apagado y sin aviso. */
const CARGANDO = { ve: POR_PAGAR, aviso: '', letrero: PAGAR, activo: false, pieza: 'barras', liga: 'se ve' };
/** Con un pago por saber: «Pagando…», sin aviso, y «¿Prefieres transferir?» guardando su lugar. */
const PAGANDO = { ve: POR_PAGAR, aviso: '', letrero: 'Pagando…', activo: false, liga: 'guarda su lugar' };
/** Con la página entera en camino: nada de dinero y nada que tocar. */
const RECARGANDO = { ve: POR_PAGAR, aviso: '', letrero: PAGAR, activo: false, liga: 'guarda su lugar' };
const VIEJA = T0 - 200_000;

describe('Cuándo se dice «No se te cobró nada.»', () => {
  it('el script de Conekta nunca llega: barras y «Pagar» apagado hasta su espera; después se le pregunta al servidor y, con su respuesta, el aviso', async () => {
    const t = await abre();
    await t.paso(t.POR_CONFIRMAR.esperaFormularioMs - 1);
    expect(t.foto()).toEqual(CARGANDO);
    // Con el formulario cargando, el sondeo va como quien escribe (que una pasarela muda no se lo quite).
    expect(t.srv.consultas.every((k) => k.escribiendo && !k.vuelve)).toBe(true);
    t.srv.modo = 'a_mano';
    const n = t.srv.consultas.length;
    await t.paso(1);
    // Ya falló, pero nadie ha confirmado nada: sigue como cargando.
    expect(t.foto()).toEqual(CARGANDO);
    expect(t.srv.consultas).toHaveLength(n + 1);
    expect(t.ultima()).toMatchObject({ vuelve: false, escribiendo: false });
    t.ultima().contesta(POR_PAGAR);
    await t.paso();
    expect(t.foto()).toEqual(CON_AVISO);
    // Nada salió: ni su función, ni marca, ni otro cobro.
    expect([t.c.submit.mock.calls.length, t.marca(), t.reintentos(), t.recarga.mock.calls.length, t.c.montajes.length]).toEqual([0, null, 0, 0, 0]);
    expect(t.sinSalida()).toBe(false);
  });
  it('el servidor contesta sin turno, luego con error, luego no contesta: sigue como cargando y se vuelve a preguntar cada 5 s; el aviso, solo con una respuesta con turno', async () => {
    const t = await abre({ conekta: 'montada' });
    await t.paso(t.POR_CONFIRMAR.esperaFormularioMs - 1);
    t.srv.modo = 'a_mano';
    await t.paso(1);
    const n = t.srv.consultas.length;
    t.ultima().contesta(POR_PAGAR, true);
    await t.paso();
    expect(t.foto()).toEqual(CARGANDO);
    await t.paso(5_000);
    expect(t.srv.consultas).toHaveLength(n + 1);
    t.ultima().mal('Algo salió mal.');
    await t.paso();
    expect(t.foto()).toEqual(CARGANDO);
    await t.paso(5_000);
    expect(t.srv.consultas).toHaveLength(n + 2);
    // Esta no contesta: a su tope, nada; y mientras siga colgada no se forma otra detrás.
    const colgada = t.ultima();
    await t.paso(TOPE_CONSULTA + 60_000);
    expect(t.foto()).toEqual(CARGANDO);
    expect([t.srv.consultas.length, t.recarga.mock.calls.length]).toEqual([n + 2, 0]);
    // Contesta tarde, pasado su tope: ya no cuenta.
    colgada.contesta(POR_PAGAR);
    await t.paso();
    expect(t.foto()).toEqual(CARGANDO);
    await t.paso(5_000);
    expect(t.srv.consultas).toHaveLength(n + 3);
    expect(t.ultima()).toMatchObject({ vuelve: false, escribiendo: false });
    t.ultima().contesta(POR_PAGAR);
    await t.paso();
    expect(t.foto()).toEqual(CON_AVISO);
    expect(t.marca()).toBeNull();
  });
  it('un sondeo que salió antes de la falla contesta «por pagar» después: esa respuesta no trae el aviso; lo trae la que salió después', async () => {
    const t = await abre();
    await t.paso(29_000);
    t.srv.modo = 'a_mano';
    const n = t.srv.consultas.length;
    t.vuelveALaPestana();
    await t.paso(1_000);
    // La consulta de los 29 s sigue en el aire y a los 30 s venció la espera del formulario.
    expect(t.srv.consultas).toHaveLength(n + 1);
    expect(t.ultima()).toMatchObject({ escribiendo: true });
    t.ultima().contesta(POR_PAGAR);
    await t.paso();
    expect(t.foto()).toEqual(CARGANDO);
    expect(t.srv.consultas).toHaveLength(n + 2);
    expect(t.ultima()).toMatchObject({ vuelve: false, escribiendo: false });
    t.ultima().contesta(POR_PAGAR);
    await t.paso();
    expect(t.foto()).toEqual(CON_AVISO);
  });
  it('el script falla cada vez (un bloqueador): no antes de su cuarto intento, y después ya no lo pide solo', async () => {
    const t = await abre();
    await t.scriptFalla(3);
    expect(t.foto()).toEqual(CARGANDO);
    await t.paso(5_000);
    expect(t.c.guiones).toHaveLength(4);
    await t.c.falla();
    await t.paso();
    expect(t.foto()).toEqual(CON_AVISO);
    await t.paso(120_000);
    expect([t.c.guiones.length, t.c.montajes.length]).toEqual([4, 0]);
    expect(t.foto()).toEqual(CON_AVISO);
  });
  it('el script cargó y su formulario nunca se vio: el aviso, con un solo formulario montado y escondido', async () => {
    const t = await abre({ conekta: 'montada' });
    await t.paso(t.POR_CONFIRMAR.esperaFormularioMs - 1);
    expect(t.foto()).toEqual(CARGANDO);
    await t.paso(1);
    expect(t.foto()).toEqual(CON_AVISO);
    expect([t.c.montajes.length, t.piezasPuestas()]).toEqual([1, 1]);
  });
  it('recarga con la marca vieja: mientras el servidor no conteste con su turno, ni aviso ni «Pagar»; con su turno, el aviso y la marca se va', async () => {
    const t = await abre({ volvio: { desde: VIEJA, vigente: false }, direccion: `${DIRECCION}?volvio=${VIEJA}`, sinTurno: true });
    await t.paso(t.POR_CONFIRMAR.esperaFormularioMs + 20_000);
    // El formulario ya no abrió, pero hay un pago del que no se sabe: nada de «No se te cobró nada.».
    expect(t.foto()).toEqual({ ...CARGANDO, liga: 'guarda su lugar' });
    expect(t.marca()).toBe(String(VIEJA));
    expect(t.srv.consultas.length).toBeGreaterThan(3);
    t.srv.sinTurno = false;
    await t.paso(5_000);
    expect(t.foto()).toEqual(CON_AVISO);
    expect(t.marca()).toBeNull();
  });
  it('recarga con la marca vieja y el servidor dice «Confirmando»: nunca el aviso, y la pieza se quita', async () => {
    const t = await abre({ volvio: { desde: VIEJA, vigente: false }, direccion: `${DIRECCION}?volvio=${VIEJA}`, modo: 'a_mano' });
    await t.paso(10_000);
    t.ultima().contesta('confirmando');
    t.srv.modo = 'solo';
    t.srv.dice = 'confirmando';
    await t.paso(t.POR_CONFIRMAR.esperaFormularioMs);
    expect([t.ve(), t.aviso(), t.pieza()]).toEqual(['confirmando', '', 'no hay']);
    expect(t.marca()).toBe(String(VIEJA));
  });
  it('recarga con la marca vigente y el servidor, que sabe que vuelve, dijo «por pagar»: el aviso sí va, y la marca ya no está', async () => {
    const t = await abre({ volvio: { desde: T0 - 10_000, vigente: true }, direccion: `${DIRECCION}?volvio=${T0 - 10_000}` });
    await t.paso(t.POR_CONFIRMAR.esperaFormularioMs);
    expect(t.foto()).toEqual(CON_AVISO);
    expect(t.marca()).toBeNull();
  });
  it('con el aviso puesto, Conekta avisa de un cargo: el aviso se quita en ese instante, queda la marca y se pregunta como vuelta de pagar', async () => {
    const t = await conAviso({ conekta: 'montada' });
    t.srv.modo = 'a_mano';
    const n = t.srv.consultas.length;
    t.c.avisa('onChargeFailed', { code: 'card_declined', message: 'x' });
    await t.paso();
    expect(t.foto()).toEqual({ ...PAGANDO, pieza: 'barras' });
    expect(Number(t.marca())).toBeGreaterThan(T0);
    expect(t.srv.consultas).toHaveLength(n + 1);
    expect(t.ultima()).toMatchObject({ vuelve: true, escribiendo: false });
    // Sin turno no dice cómo quedó: sigue sin decir nada de dinero.
    t.ultima().contesta(POR_PAGAR, true);
    await t.paso();
    expect(t.foto()).toEqual({ ...PAGANDO, pieza: 'barras' });
    await t.paso(5_000);
    t.ultima().contesta('confirmando');
    await t.paso();
    expect([t.ve(), t.aviso(), t.pieza()]).toEqual(['confirmando', '', 'no hay']);
    expect([t.recarga.mock.calls.length, t.c.submit.mock.calls.length]).toEqual([0, 0]);
  });
  it('vence la espera y el servidor dice «Confirmando»: se ve eso; el aviso no alcanzó a salir ni un instante', async () => {
    const t = await abre();
    await t.paso(20_000);
    t.srv.modo = 'a_mano';
    await t.paso(10_000);
    expect(t.foto()).toEqual(CARGANDO);
    t.ultima().contesta('confirmando');
    await t.paso();
    expect([t.ve(), t.aviso(), t.pieza()]).toEqual(['confirmando', '', 'no hay']);
  });
});

describe('El formulario llega tarde, truena o avisa un error antes de verse', () => {
  it('con el aviso puesto, el formulario se ve (todavía sin su función): el aviso se quita solo; «Pagar» sigue apagado hasta que la dé', async () => {
    const t = await conAviso();
    await t.c.llega();
    await t.paso();
    // El script ya cargó, pero su formulario no se ve todavía.
    expect(t.foto()).toEqual(CON_AVISO);
    await t.seVe();
    expect(t.foto()).toEqual({ ...CARGANDO, pieza: 'formulario' });
    await t.daFuncion();
    expect(t.foto()).toEqual({ ...CARGANDO, pieza: 'formulario', activo: true });
    expect([t.c.montajes.length, t.c.submit.mock.calls.length, t.marca(), t.recarga.mock.calls.length]).toEqual([1, 0, null, 0]);
  });
  it('Conekta truena al montarse: el aviso ya, y ni la red que va y viene ni el tiempo montan otro encima', async () => {
    const t = await abre();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    t.c.Integration.mockImplementation(() => {
      throw new Error('boom');
    });
    await t.c.llega();
    await t.paso();
    expect(t.foto()).toEqual(CON_AVISO);
    t.red(false);
    await t.paso(1_000);
    t.red(true);
    await t.paso(120_000);
    expect([t.c.Integration.mock.calls.length, t.c.guiones.length]).toEqual([1, 1]);
    expect(t.foto()).toEqual(CON_AVISO);
    expect(t.marca()).toBeNull();
  });
  it('avisa un error antes de enseñar su formulario (ella no pudo escribir nada): no cuenta como pago; se pregunta sin marca, y con la respuesta, el aviso', async () => {
    const t = await abre({ conekta: 'montada' });
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    t.srv.modo = 'a_mano';
    const n = t.srv.consultas.length;
    t.c.avisa('onErrorPayment', { message: 'x' });
    await t.paso();
    expect(t.foto()).toEqual(CARGANDO);
    expect(t.srv.consultas).toHaveLength(n + 1);
    expect(t.ultima()).toMatchObject({ vuelve: false, escribiendo: false });
    expect(t.marca()).toBeNull();
    t.ultima().contesta(POR_PAGAR);
    await t.paso();
    expect(t.foto()).toEqual(CON_AVISO);
    // Lo que dijo Conekta no va al registro: podría traer datos del cobro.
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('"x"');
  });
});

describe('Con el formulario a la vista y sin su función: vencer su espera no es un pago', () => {
  it('a su espera: nada cambia a la vista (ni «Pagando…», ni marca, ni salidas escondidas); se pregunta, y solo con turno sale el aviso', async () => {
    const t = await abre({ conekta: 'visible' });
    const ESPERANDO = { ...CARGANDO, pieza: 'formulario' };
    expect(t.foto()).toEqual(ESPERANDO);
    await t.paso(t.POR_CONFIRMAR.esperaFuncionMs - 1_000);
    expect(t.foto()).toEqual(ESPERANDO);
    t.srv.modo = 'a_mano';
    const n = t.srv.consultas.length;
    await t.paso(1_000);
    expect(t.foto()).toEqual(ESPERANDO);
    expect([t.sinSalida(), t.marca()]).toEqual([false, null]);
    expect(t.srv.consultas).toHaveLength(n + 1);
    expect(t.ultima()).toMatchObject({ vuelve: false, escribiendo: false });
    t.ultima().contesta(POR_PAGAR, true);
    await t.paso();
    expect(t.foto()).toEqual(ESPERANDO);
    await t.paso(5_000);
    expect(t.srv.consultas).toHaveLength(n + 2);
    t.ultima().contesta(POR_PAGAR);
    await t.paso();
    expect(t.foto()).toEqual(CON_AVISO);
    expect([t.marca(), t.c.submit.mock.calls.length, t.c.montajes.length, t.recarga.mock.calls.length]).toEqual([null, 0, 1, 0]);
  });
  it('el servidor dice «Confirmando» (pagó con Enter): se ve eso, la pieza se quita y el aviso no sale ni cuando vuelve a «por pagar»', async () => {
    const t = await aLaVistaSinFuncion();
    t.ultima().contesta('confirmando');
    await t.paso();
    expect([t.ve(), t.aviso(), t.pieza()]).toEqual(['confirmando', '', 'no hay']);
    t.srv.modo = 'solo';
    t.srv.dice = POR_PAGAR;
    await t.paso(2_000);
    // Ya no hay pieza en esta página: nada que diga «No pudimos abrir el pago.».
    expect([t.ve(), t.aviso(), t.pieza(), t.piezasPuestas()]).toEqual([POR_PAGAR, '', 'no hay', 1]);
  });
  it('el servidor dice que ya está pagada: la página entera, y nada de dinero mientras llega', async () => {
    const t = await aLaVistaSinFuncion();
    t.ultima().contesta(PAGADA);
    await t.paso();
    expect(t.recarga).toHaveBeenCalledTimes(1);
    expect(t.foto()).toEqual({ ...RECARGANDO, pieza: 'formulario' });
    await t.paso(t.POR_CONFIRMAR.esperaFuncionMs);
    expect(t.foto()).toEqual({ ...RECARGANDO, pieza: 'formulario' });
    expect(t.recarga).toHaveBeenCalledTimes(1);
  });
  it('la consulta nunca contesta: a su tope, la página entera una sola vez (si no, se quedaba con «Pagar» apagado para siempre); ni aviso ni marca', async () => {
    const t = await aLaVistaSinFuncion({ almacen: true });
    await t.paso(TOPE_CONSULTA - 1_000);
    expect(t.foto()).toEqual({ ...CARGANDO, pieza: 'formulario' });
    expect(t.recarga).not.toHaveBeenCalled();
    await t.paso(5 * 60_000);
    expect(t.foto()).toEqual({ ...RECARGANDO, pieza: 'formulario' });
    expect([t.recarga.mock.calls.length, t.marca(), t.sinSalida()]).toEqual([1, null, false]);
  });
  it('vencida su espera, Conekta avisa un error (pudo ser un pago con Enter): ahora sí «Pagando…» con la marca, y el aviso solo con la respuesta de después', async () => {
    const t = await aLaVistaSinFuncion();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const primera = t.ultima();
    t.c.avisa('onErrorPayment', { message: 'x' });
    await t.paso();
    expect(t.foto()).toEqual({ ...PAGANDO, pieza: 'formulario' });
    expect(t.marca()).not.toBeNull();
    // La consulta de antes del error contesta que sigue por pagar: es de antes, no dice nada.
    const n = t.srv.consultas.length;
    primera.contesta(POR_PAGAR);
    await t.paso();
    expect(t.foto()).toEqual({ ...PAGANDO, pieza: 'formulario' });
    expect(t.srv.consultas).toHaveLength(n + 1);
    expect(t.ultima()).toMatchObject({ vuelve: true, escribiendo: false });
    t.ultima().contesta(POR_PAGAR);
    await t.paso();
    expect(t.foto()).toEqual(CON_AVISO);
    expect(t.marca()).toBeNull();
  });
  it('sin internet al vencer su espera: «Sin internet.», no el aviso; al volver la red se pregunta y, con la respuesta, el aviso', async () => {
    const t = await abre({ conekta: 'visible' });
    await t.paso(t.POR_CONFIRMAR.esperaFuncionMs - 10_000);
    t.srv.modo = 'caida';
    t.red(false);
    await t.paso(60_000);
    expect(t.foto()).toEqual({ ...CARGANDO, aviso: SIN_INTERNET, pieza: 'formulario' });
    expect(t.marca()).toBeNull();
    t.srv.modo = 'a_mano';
    t.red(true);
    await t.paso();
    expect(t.aviso()).toBe(SIN_INTERNET);
    expect(t.ultima()).toMatchObject({ vuelve: false, escribiendo: false });
    t.ultima().contesta(POR_PAGAR);
    await t.paso();
    expect(t.foto()).toEqual(CON_AVISO);
  });
  it('un error de Conekta con el formulario a la vista y sin función: se pregunta primero; si la función llega con la consulta en el aire, el aviso nunca sale', async () => {
    const t = await abre({ conekta: 'visible' });
    t.srv.modo = 'a_mano';
    t.c.avisa('onErrorPayment', { message: 'x' });
    await t.paso();
    expect(t.foto()).toEqual({ ...PAGANDO, pieza: 'formulario' });
    expect(t.ultima()).toMatchObject({ vuelve: true, escribiendo: false });
    await t.daFuncion();
    expect(t.foto()).toEqual({ ...PAGANDO, pieza: 'formulario' });
    t.ultima().contesta(POR_PAGAR);
    await t.paso();
    expect(t.foto()).toEqual({ ve: POR_PAGAR, aviso: '', letrero: PAGAR, activo: true, pieza: 'formulario', liga: 'se ve' });
    expect([t.marca(), t.c.montajes.length, t.c.submit.mock.calls.length]).toEqual([null, 1, 0]);
  });
  it('formulario a la vista, error, el servidor dice que no hay cobro y después llega la función: el aviso se quita solo y «Pagar» cobra una vez', async () => {
    const t = await abre({ conekta: 'visible' });
    t.c.avisa('onErrorPayment', { message: 'x' });
    await t.paso();
    expect(t.foto()).toEqual(CON_AVISO);
    await t.daFuncion();
    expect(t.foto()).toEqual({ ve: POR_PAGAR, aviso: '', letrero: PAGAR, activo: true, pieza: 'formulario', liga: 'se ve' });
    t.srv.modo = 'a_mano';
    expect(t.toca()).toBe(true);
    await t.paso();
    expect(t.c.submit).toHaveBeenCalledTimes(1);
    expect(t.foto()).toEqual({ ...PAGANDO, pieza: 'formulario' });
    // Ya dio su función: ni su espera ni otro error traen el aviso.
    await t.paso(t.POR_CONFIRMAR.esperaFuncionMs);
    expect(t.aviso()).toBe('');
  });
  it('el reloj vence con un sondeo en el aire: la respuesta de ese sondeo salió antes y no trae el aviso; lo trae la siguiente', async () => {
    const t = await abre({ conekta: 'montada' });
    await t.paso(1_000);
    await t.seVe();
    await t.paso(169_000);
    t.srv.modo = 'a_mano';
    await t.paso(10_000);
    // El sondeo de los 180 s está en el aire; un segundo después vence la espera de la función.
    const n = t.srv.consultas.length;
    expect(t.ultima()).toMatchObject({ vuelve: false, escribiendo: true });
    await t.paso(1_000);
    const ESPERANDO = { ...CARGANDO, pieza: 'formulario' };
    expect(t.foto()).toEqual(ESPERANDO);
    expect(t.srv.consultas).toHaveLength(n);
    t.ultima().contesta(POR_PAGAR);
    await t.paso();
    expect(t.foto()).toEqual(ESPERANDO);
    expect(t.srv.consultas).toHaveLength(n + 1);
    expect(t.ultima()).toMatchObject({ vuelve: false, escribiendo: false });
    t.ultima().contesta(POR_PAGAR);
    await t.paso();
    expect(t.foto()).toEqual(CON_AVISO);
  });
  it('con la marca vieja sin resolver y el formulario a la vista: a su espera sigue sin aviso y la marca queda como estaba; con turno, el aviso', async () => {
    const t = await abre({ volvio: { desde: VIEJA, vigente: false }, direccion: `${DIRECCION}?volvio=${VIEJA}`, sinTurno: true, conekta: 'visible' });
    await t.paso(t.POR_CONFIRMAR.esperaFuncionMs + 10_000);
    expect(t.foto()).toEqual({ ...CARGANDO, pieza: 'formulario', liga: 'guarda su lugar' });
    expect(t.marca()).toBe(String(VIEJA));
    t.srv.sinTurno = false;
    await t.paso(5_000);
    expect(t.foto()).toEqual(CON_AVISO);
    expect(t.marca()).toBeNull();
  });
  it('con el aviso ya puesto (el formulario se vio y nunca dio su función), Conekta avisa un error: el aviso se quita, «Pagando…», y vuelve solo con otra respuesta', async () => {
    const t = await aLaVistaSinFuncion();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    t.ultima().contesta(POR_PAGAR);
    await t.paso();
    expect(t.foto()).toEqual(CON_AVISO);
    t.c.avisa('onErrorPayment', { message: 'x' });
    await t.paso();
    expect(t.foto()).toEqual({ ...PAGANDO, pieza: 'formulario' });
    expect(t.ultima()).toMatchObject({ vuelve: true, escribiendo: false });
    t.ultima().contesta(POR_PAGAR, true);
    await t.paso();
    expect(t.foto()).toEqual({ ...PAGANDO, pieza: 'formulario' });
    await t.paso(5_000);
    t.ultima().contesta(POR_PAGAR);
    await t.paso();
    expect(t.foto()).toEqual(CON_AVISO);
  });
});

describe('Conekta caída del todo: su script falla y el servidor tampoco tiene respuesta de ella', () => {
  it('el servidor dice «Confirmando» por no tener respuesta: nunca el aviso, ni cuando Conekta vuelve y dice «por pagar»', async () => {
    const t = await abre();
    await t.scriptFalla(3);
    await t.paso(5_000);
    t.srv.modo = 'a_mano';
    const n = t.srv.consultas.length;
    await t.c.falla();
    await t.paso();
    expect(t.foto()).toEqual(CARGANDO);
    // Con el formulario caído no hay nada escrito que cuidar: se pregunta sin «escribiendo», y el servidor puede decir que no sabe.
    expect(t.srv.consultas).toHaveLength(n + 1);
    expect(t.ultima()).toMatchObject({ vuelve: false, escribiendo: false });
    t.ultima().contesta('confirmando');
    await t.paso();
    expect([t.ve(), t.aviso(), t.pieza()]).toEqual(['confirmando', '', 'no hay']);
    t.srv.modo = 'solo';
    t.srv.dice = 'confirmando';
    await t.paso(3 * 60_000);
    expect([t.ve(), t.aviso()]).toEqual(['confirmando', '']);
    t.srv.dice = POR_PAGAR;
    expect(t.toca()).toBe(true);
    await t.paso();
    expect([t.ve(), t.aviso(), t.pieza(), t.piezasPuestas()]).toEqual([POR_PAGAR, '', 'no hay', 1]);
    expect([t.c.submit.mock.calls.length, t.marca(), t.c.guiones.length]).toEqual([0, null, 4]);
  });
  it('el servidor contesta siempre lo guardado (sin turno) o no contesta: dos minutos como cargando, sin aviso y sin recargar sola', async () => {
    const t = await abre({ sinTurno: true });
    await t.scriptFalla();
    await t.paso(60_000);
    expect(t.foto()).toEqual(CARGANDO);
    t.srv.modo = 'a_mano';
    await t.paso(60_000);
    expect(t.foto()).toEqual(CARGANDO);
    expect([t.recarga.mock.calls.length, t.marca()]).toEqual([0, null]);
  });
});

describe('La falla va y viene: una confirmación vieja no se aprovecha', () => {
  it('falla (confirmado, con aviso), vuelve la red y empieza de nuevo, falla otra vez: el aviso no vuelve con la confirmación de antes', async () => {
    const t = await abre();
    await t.scriptFalla();
    expect(t.foto()).toEqual(CON_AVISO);
    t.red(true);
    await t.paso();
    expect(t.foto()).toEqual(CARGANDO);
    await t.scriptFalla(3);
    await t.paso(5_000);
    t.srv.modo = 'a_mano';
    await t.c.falla();
    await t.paso();
    // Falló otra vez: lo que el servidor dijo antes de este intento ya no cuenta.
    expect(t.foto()).toEqual(CARGANDO);
    expect(t.ultima()).toMatchObject({ vuelve: false, escribiendo: false });
    t.ultima().contesta(POR_PAGAR);
    await t.paso();
    expect(t.foto()).toEqual(CON_AVISO);
  });
  it('falla, y con esa consulta en el aire empieza de nuevo y falla otra vez: la respuesta que salió antes de la última falla no trae el aviso', async () => {
    const t = await abre();
    await t.scriptFalla(3);
    await t.paso(5_000);
    t.srv.modo = 'a_mano';
    await t.c.falla();
    await t.paso();
    // Primera falla: su consulta queda en el aire.
    const vieja = t.ultima();
    expect(vieja).toMatchObject({ vuelve: false, escribiendo: false });
    t.red(true);
    await t.paso();
    await t.scriptFalla();
    // Segunda falla, 15 s después, con la consulta de la primera todavía sin contestar.
    expect(t.foto()).toEqual(CARGANDO);
    const n = t.srv.consultas.length;
    vieja.contesta(POR_PAGAR);
    await t.paso();
    // Salió antes del segundo intento: no dice nada de lo que pasó en él.
    expect(t.foto()).toEqual(CARGANDO);
    expect(t.srv.consultas).toHaveLength(n + 1);
    t.ultima().contesta(POR_PAGAR);
    await t.paso();
    expect(t.foto()).toEqual(CON_AVISO);
  });
  it('falla, se ve el formulario (abre) y Conekta avisa un error con la primera consulta en el aire: esa respuesta no trae el aviso ni devuelve nada', async () => {
    const t = await abre({ conekta: 'montada' });
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await t.paso(t.POR_CONFIRMAR.esperaFormularioMs - 1);
    t.srv.modo = 'a_mano';
    await t.paso(1);
    const vieja = t.ultima();
    await t.seVe();
    expect(t.foto()).toEqual({ ...CARGANDO, pieza: 'formulario' });
    // Con el formulario a la vista pudo pagar con Enter; el error lo cuenta como un pago que no salió de nuestro botón.
    t.c.avisa('onErrorPayment', { message: 'x' });
    await t.paso();
    expect(t.foto()).toEqual({ ...PAGANDO, pieza: 'formulario' });
    const n = t.srv.consultas.length;
    vieja.contesta(POR_PAGAR);
    await t.paso();
    expect(t.foto()).toEqual({ ...PAGANDO, pieza: 'formulario' });
    expect(t.srv.consultas).toHaveLength(n + 1);
    expect(t.ultima()).toMatchObject({ vuelve: true });
    t.ultima().contesta('confirmando');
    await t.paso();
    expect([t.ve(), t.aviso()]).toEqual(['confirmando', '']);
  });
  it('falla y abre con la consulta en el aire: la respuesta llega con el formulario ya abierto y no trae el aviso', async () => {
    const t = await abre();
    await t.paso(t.POR_CONFIRMAR.esperaFormularioMs - 1);
    t.srv.modo = 'a_mano';
    await t.paso(1);
    await t.c.llega();
    await t.seVe();
    await t.daFuncion();
    t.ultima().contesta(POR_PAGAR);
    await t.paso();
    expect(t.foto()).toEqual({ ve: POR_PAGAR, aviso: '', letrero: PAGAR, activo: true, pieza: 'formulario', liga: 'se ve' });
  });
});

describe('Ya dio su función: el aviso no sale nunca', () => {
  it('la retira y pasa su espera: sin aviso; un error entonces se pregunta como pago', async () => {
    const t = await abre({ conekta: 'lista' });
    t.c.avisa('onUpdateSubmitTrigger', null);
    await t.paso();
    const SIN_FUNCION = { ve: POR_PAGAR, aviso: '', letrero: PAGAR, activo: false, pieza: 'formulario', liga: 'se ve' };
    expect(t.foto()).toEqual(SIN_FUNCION);
    await t.paso(t.POR_CONFIRMAR.esperaFuncionMs + t.POR_CONFIRMAR.esperaFormularioMs);
    expect(t.foto()).toEqual(SIN_FUNCION);
    t.srv.modo = 'a_mano';
    t.c.avisa('onErrorPayment', { message: 'x' });
    await t.paso();
    expect(t.foto()).toEqual({ ...PAGANDO, pieza: 'formulario' });
    expect(t.ultima()).toMatchObject({ vuelve: true });
    t.ultima().contesta(POR_PAGAR);
    await t.paso();
    expect(t.foto()).toEqual(SIN_FUNCION);
  });
  it('la da un segundo antes de vencer su espera y ella toca «Pagar»: la espera vence a medio envío y no pasa nada', async () => {
    const t = await abre({ conekta: 'visible' });
    await t.paso(t.POR_CONFIRMAR.esperaFuncionMs - 1_000);
    await t.daFuncion();
    t.srv.modo = 'a_mano';
    expect(t.toca()).toBe(true);
    await t.paso(20_000);
    expect(t.foto()).toEqual({ ...PAGANDO, pieza: 'formulario' });
    expect(t.c.submit).toHaveBeenCalledTimes(1);
    // Ninguna consulta dice todavía que vuelve de pagar con un aviso de la pieza: sigue mandando.
    t.c.avisa('onChargeFailed', { message: 'x' });
    await t.paso();
    expect(t.foto()).toEqual({ ...PAGANDO, pieza: 'formulario' });
    expect(t.c.submit).toHaveBeenCalledTimes(1);
  });
  it('la da a los 29 s (el script llegó tarde) y ella paga: la primera espera vence a medio envío sin aviso', async () => {
    const t = await abre();
    await t.paso(29_000);
    await t.c.llega();
    await t.seVe();
    await t.daFuncion();
    t.srv.modo = 'a_mano';
    expect(t.toca()).toBe(true);
    await t.paso(60_000);
    expect(t.foto()).toEqual({ ...PAGANDO, pieza: 'formulario' });
    expect([t.c.submit.mock.calls.length, t.c.montajes.length]).toEqual([1, 1]);
  });
});

describe('El sondeo contesta con el aviso puesto', () => {
  it('pagada (pagó en otra pestaña): la página entera, sin aviso mientras llega', async () => {
    const t = await conAviso();
    t.srv.dice = PAGADA;
    await t.paso(15_000);
    expect(t.recarga).toHaveBeenCalledTimes(1);
    expect(t.foto()).toEqual({ ...RECARGANDO, pieza: 'barras' });
  });
  it('«Confirmando»: se ve eso y la pieza se quita', async () => {
    const t = await conAviso();
    t.srv.dice = 'confirmando';
    await t.paso(15_000);
    expect([t.ve(), t.aviso(), t.pieza(), t.recarga.mock.calls.length]).toEqual(['confirmando', '', 'no hay', 0]);
  });
  it('cerrada: «Esta compra se cerró» con «Empezar otra vez» activo', async () => {
    const t = await conAviso();
    t.srv.dice = 'cerrada';
    await t.paso(15_000);
    expect([t.ve(), t.aviso(), t.letrero(), t.activo(), t.pieza()]).toEqual(['cerrada', '', 'Empezar otra vez', true, 'no hay']);
  });
  it('no pasó (un cobro de otra pestaña): se ve el rechazo, no «No pudimos abrir el pago.»', async () => {
    const t = await conAviso();
    t.srv.dice = 'no_paso';
    await t.paso(15_000);
    expect([t.ve(), t.pieza()]).toEqual(['no_paso', 'no hay']);
    expect(t.aviso()).not.toBe(NO_ABRIO);
    expect(t.aviso()).not.toBe('');
  });
  it('sin turno, o igual que antes: el aviso se queda, y la pieza sigue montada sin otro formulario', async () => {
    const t = await conAviso({ conekta: 'montada' });
    t.srv.sinTurno = true;
    await t.paso(60_000);
    expect(t.foto()).toEqual(CON_AVISO);
    expect([t.piezasPuestas(), t.c.montajes.length, t.c.guiones.length, t.marca()]).toEqual([1, 1, 1, null]);
  });
  it('se acaba el tiempo de su lugar con el aviso puesto: el aviso se queda y la pieza no se monta otra vez', async () => {
    const t = await conAviso({ estado: 'por_pagar_con_lugar' });
    t.srv.dice = 'por_pagar_sin_lugar';
    await t.paso(15_000);
    expect(t.foto()).toEqual(CON_AVISO);
    expect([t.piezasPuestas(), t.c.guiones.length]).toEqual([1, 1]);
  });
  it('la compra vence con el aviso puesto: llega sola a «Esta compra se cerró»', async () => {
    const t = await conAviso();
    await t.paso(49 * 60_000);
    expect(t.foto()).toEqual(CON_AVISO);
    t.srv.dice = 'cerrada';
    await t.paso(60_000);
    expect([t.ve(), t.aviso(), t.letrero(), t.pieza()]).toEqual(['cerrada', '', 'Empezar otra vez', 'no hay']);
    expect(t.recarga).not.toHaveBeenCalled();
  });
  it('vuelve a la pestaña con el aviso puesto: se pregunta, y si sigue igual el aviso se queda', async () => {
    const t = await conAviso();
    const n = t.srv.consultas.length;
    t.vuelveALaPestana();
    await t.paso();
    expect(t.srv.consultas).toHaveLength(n + 1);
    expect(t.foto()).toEqual(CON_AVISO);
  });
});

describe('«Intentar otra vez»', () => {
  it('pregunta al servidor y carga la página de nuevo: una consulta, una recarga, ningún cobro nuevo ni otro formulario', async () => {
    const t = await conAviso();
    t.srv.modo = 'a_mano';
    const n = t.srv.consultas.length;
    expect(t.toca()).toBe(true);
    await t.paso();
    // Mientras pregunta: el aviso sigue y el botón está ocupado.
    expect(t.foto()).toEqual({ ...CON_AVISO, activo: false });
    expect(t.srv.consultas).toHaveLength(n + 1);
    expect(t.ultima()).toMatchObject({ vuelve: false });
    expect(t.recarga).not.toHaveBeenCalled();
    t.ultima().contesta();
    await t.paso();
    expect(t.recarga).toHaveBeenCalledTimes(1);
    expect(t.recargadaCon).toEqual([DIRECCION]);
    expect(t.foto()).toEqual({ ...RECARGANDO, pieza: 'barras' });
    await t.paso(5 * 60_000);
    expect([t.recarga.mock.calls.length, t.srv.consultas.length, t.reintentos(), t.otraDireccion.mock.calls.length, t.c.guiones.length, t.c.montajes.length, t.c.submit.mock.calls.length]).toEqual([1, n + 1, 0, 0, 1, 0, 0]);
    expect(t.foto()).toEqual({ ...RECARGANDO, pieza: 'barras' });
  });
  it('dos toques seguidos, antes de que la página se vuelva a pintar: una consulta y una recarga', async () => {
    const t = await conAviso();
    const n = t.srv.consultas.length;
    expect(t.toca()).toBe(true);
    t.toca();
    t.toca();
    await t.paso();
    expect([t.srv.consultas.length, t.recarga.mock.calls.length]).toEqual([n + 1, 1]);
    expect(t.toca()).toBe(false);
  });
  it('dos toques con la consulta en el aire: el segundo no puede; una consulta y una recarga', async () => {
    const t = await conAviso();
    t.srv.modo = 'a_mano';
    const n = t.srv.consultas.length;
    t.toca();
    await t.paso(3_000);
    expect(t.toca()).toBe(false);
    t.ultima().contesta();
    await t.paso();
    expect([t.srv.consultas.length, t.recarga.mock.calls.length]).toEqual([n + 1, 1]);
  });
  it.each([
    ['confirmando', 'confirmando', '', false],
    ['cerrada', 'cerrada', 'Empezar otra vez', true],
    ['no_paso', 'no_paso', 'Intentar otra vez · $2,100', true],
  ] as const)('el servidor dice %s: se ve eso, sin recargar, y el botón de esa pantalla queda libre', async (dice, ve, letrero, activo) => {
    const t = await conAviso();
    t.srv.dice = dice;
    t.toca();
    await t.paso();
    expect([t.ve(), t.letrero(), t.activo(), t.pieza(), t.recarga.mock.calls.length]).toEqual([ve, letrero, activo, 'no hay', 0]);
    expect(t.aviso()).not.toBe(NO_ABRIO);
  });
  it('el servidor dice que ya está pagada: una sola recarga', async () => {
    const t = await conAviso();
    t.srv.dice = PAGADA;
    t.toca();
    await t.paso();
    expect(t.recarga).toHaveBeenCalledTimes(1);
    expect(t.foto()).toEqual({ ...RECARGANDO, pieza: 'barras' });
  });
  it('el servidor contesta sin turno (lo guardado): no se dice nada nuevo de dinero; la página entera pregunta', async () => {
    const t = await conAviso();
    t.srv.sinTurno = true;
    t.toca();
    await t.paso();
    expect(t.recarga).toHaveBeenCalledTimes(1);
    expect(t.foto()).toEqual({ ...RECARGANDO, pieza: 'barras' });
  });
  it('el servidor no contesta (se cayó la red): «Sin internet.» sin recargar; con una respuesta buena vuelve el aviso y el botón', async () => {
    const t = await conAviso();
    t.srv.modo = 'caida';
    t.toca();
    await t.paso();
    expect(t.foto()).toEqual({ ...CARGANDO, aviso: SIN_INTERNET });
    expect(t.recarga).not.toHaveBeenCalled();
    t.srv.modo = 'solo';
    await t.paso(5_000);
    expect(t.foto()).toEqual(CON_AVISO);
    t.toca();
    await t.paso();
    expect(t.recarga).toHaveBeenCalledTimes(1);
  });
  it('su sesión se cerró: la página entera la lleva a entrar', async () => {
    const t = await conAviso();
    t.srv.modo = 'mal';
    t.srv.mensaje = 'Tu sesión se cerró. Entra de nuevo.';
    t.toca();
    await t.paso();
    expect(t.recarga).toHaveBeenCalledTimes(1);
    expect(t.aviso()).toBe('');
  });
  it('la consulta nunca contesta: el botón ocupado hasta su tope de 25 s y entonces una recarga, sin otra consulta', async () => {
    const t = await conAviso();
    t.srv.modo = 'a_mano';
    const n = t.srv.consultas.length;
    t.toca();
    await t.paso(TOPE_CONSULTA - 1);
    expect(t.foto()).toEqual({ ...CON_AVISO, activo: false });
    expect(t.recarga).not.toHaveBeenCalled();
    await t.paso(1);
    expect(t.recarga).toHaveBeenCalledTimes(1);
    await t.paso(60_000);
    expect([t.srv.consultas.length, t.recarga.mock.calls.length, t.reintentos()]).toEqual([n + 1, 1, 0]);
  });
  it('un sondeo ya estaba colgado: el toque espera el tope de ese sondeo y recarga una vez, sin formar otra consulta detrás', async () => {
    const t = await conAviso();
    t.srv.modo = 'a_mano';
    await t.paso(15_000);
    const n = t.srv.consultas.length;
    await t.paso(5_000);
    t.toca();
    await t.paso(TOPE_CONSULTA - 5_000 - 1);
    expect(t.recarga).not.toHaveBeenCalled();
    expect(t.activo()).toBe(false);
    await t.paso(1);
    expect([t.srv.consultas.length, t.recarga.mock.calls.length]).toEqual([n, 1]);
  });
  it('el formulario termina de cargar mientras el servidor contesta: el aviso ya se quitó solo, así que no se recarga y «Pagar» queda libre', async () => {
    const t = await conAviso();
    t.srv.modo = 'a_mano';
    t.toca();
    await t.paso();
    await t.c.llega();
    await t.seVe();
    await t.daFuncion();
    // Ya tiene su formulario delante y puede estar escribiendo su tarjeta.
    expect(t.foto()).toEqual({ ve: POR_PAGAR, aviso: '', letrero: PAGAR, activo: false, pieza: 'formulario', liga: 'se ve' });
    t.ultima().contesta();
    await t.paso();
    // Recargar aquí le borra lo que lleve escrito, y trae otro formulario cuando el primero sí abrió.
    expect(t.recarga).not.toHaveBeenCalled();
    expect(t.foto()).toEqual({ ve: POR_PAGAR, aviso: '', letrero: PAGAR, activo: true, pieza: 'formulario', liga: 'se ve' });
    expect(t.c.montajes).toHaveLength(1);
  });
  it('el formulario termina de cargar y la consulta nunca contesta: 25 s escribiendo su tarjeta y no se le recarga encima', async () => {
    const t = await conAviso();
    t.srv.modo = 'a_mano';
    t.toca();
    await t.paso(2_000);
    await t.c.llega();
    await t.seVe();
    await t.daFuncion();
    await t.paso(TOPE_CONSULTA);
    expect(t.recarga).not.toHaveBeenCalled();
    expect([t.aviso(), t.pieza()]).toEqual(['', 'formulario']);
  });
  it('Conekta avisa de un cargo con la consulta en el aire: esa respuesta es de antes; no se recarga ni vuelve el aviso, y se pregunta otra vez', async () => {
    const t = await conAviso({ conekta: 'montada' });
    t.srv.modo = 'a_mano';
    t.toca();
    await t.paso();
    const n = t.srv.consultas.length;
    t.c.avisa('onChargeFailed', { message: 'x' });
    await t.paso();
    expect(t.foto()).toEqual({ ...PAGANDO, pieza: 'barras' });
    t.ultima().contesta(POR_PAGAR);
    await t.paso();
    expect(t.recarga).not.toHaveBeenCalled();
    expect(t.foto()).toEqual({ ...PAGANDO, pieza: 'barras' });
    expect(t.srv.consultas).toHaveLength(n + 1);
    expect(t.ultima()).toMatchObject({ vuelve: true, escribiendo: false });
    t.ultima().contesta(PAGADA);
    await t.paso();
    expect(t.recarga).toHaveBeenCalledTimes(1);
    expect(t.recargadaCon[0]).toContain('volvio=');
  });
  it('Conekta avisa de un cargo con la recarga ya en camino: ni aviso, ni botón, ni otra recarga', async () => {
    const t = await conAviso({ conekta: 'montada' });
    t.toca();
    await t.paso();
    expect(t.recarga).toHaveBeenCalledTimes(1);
    t.c.avisa('onFinalizePayment', { id: 'ord_1', status: 'paid' });
    await t.paso(60_000);
    expect(t.foto()).toEqual({ ...RECARGANDO, pieza: 'barras' });
    expect(t.recarga).toHaveBeenCalledTimes(1);
  });
  it('el script llega con la recarga ya en camino: el formulario se ve, pero «Pagar» no se activa y no hay otra recarga', async () => {
    const t = await conAviso();
    t.toca();
    await t.paso();
    await t.c.llega();
    await t.seVe();
    await t.daFuncion();
    expect(t.foto()).toEqual({ ...RECARGANDO, pieza: 'formulario' });
    expect(t.toca()).toBe(false);
    expect([t.recarga.mock.calls.length, t.c.submit.mock.calls.length, t.c.montajes.length]).toEqual([1, 0, 1]);
  });
  it('la red se va mientras el servidor contesta y la respuesta sí llega: no se recarga sin señal (traería la página de error), se dice «Sin internet.»', async () => {
    const t = await conAviso();
    t.srv.modo = 'a_mano';
    t.toca();
    await t.paso();
    t.red(false);
    t.ultima().contesta();
    await t.paso();
    expect(t.recarga).not.toHaveBeenCalled();
    expect(t.aviso()).toBe(SIN_INTERNET);
    expect(t.activo()).toBe(false);
    // Vuelve la red: se pregunta, y con la respuesta vuelve el aviso con su botón libre (no se quedó ocupado).
    t.red(true);
    await t.paso();
    t.ultima().contesta();
    await t.paso();
    expect(t.foto()).toEqual(CON_AVISO);
    expect(t.recarga).not.toHaveBeenCalled();
  });
  it('la red se va y vuelve con la consulta en el aire, y la consulta falla: «Sin internet.» hasta una respuesta buena; nunca dos recargas', async () => {
    const t = await conAviso();
    t.srv.modo = 'a_mano';
    t.toca();
    await t.paso();
    const primera = t.ultima();
    t.red(false);
    t.red(true);
    primera.seCae();
    await t.paso();
    expect(t.aviso()).toBe(SIN_INTERNET);
    expect(t.recarga).not.toHaveBeenCalled();
    t.ultima().contesta();
    await t.paso(10_000);
    expect(t.recarga.mock.calls.length).toBeLessThanOrEqual(1);
    expect(t.aviso()).not.toBe(SIN_INTERNET);
  });
  it('después de preguntarle al servidor por el formulario a la vista: la recarga sale sin la marca de «vuelve de pagar»', async () => {
    const t = await aLaVistaSinFuncion();
    t.ultima().contesta(POR_PAGAR);
    await t.paso();
    expect(t.foto()).toEqual(CON_AVISO);
    t.srv.modo = 'solo';
    t.toca();
    await t.paso();
    expect(t.recargadaCon).toEqual([DIRECCION]);
  });
});

describe('`no_paso` con pieza (la pasarela reintenta en el mismo cobro)', () => {
  it('el formulario no abre: el aviso con «Intentar otra vez» a secas, que pregunta y recarga; nunca cobra por la pieza ni abre otro cobro', async () => {
    const t = await abre({ estado: 'no_paso' });
    await t.paso(t.POR_CONFIRMAR.esperaFormularioMs);
    expect(t.foto()).toEqual(CON_AVISO);
    t.toca();
    await t.paso();
    expect([t.recarga.mock.calls.length, t.c.submit.mock.calls.length, t.reintentos(), t.otraDireccion.mock.calls.length]).toEqual([1, 0, 0, 0]);
  });
  it('el formulario carga tarde: el aviso se quita y el botón vuelve a ser el que cobra por la pieza, con su precio', async () => {
    const t = await abre({ estado: 'no_paso' });
    await t.paso(t.POR_CONFIRMAR.esperaFormularioMs);
    await t.c.llega();
    await t.seVe();
    await t.daFuncion();
    expect([t.ve(), t.letrero(), t.activo(), t.pieza()]).toEqual(['no_paso', 'Intentar otra vez · $2,100', true, 'formulario']);
    expect(t.aviso()).not.toBe(NO_ABRIO);
  });
  it('toca «Intentar otra vez» del aviso en el instante en que la función llega (la página aún no se pinta): no manda ningún cobro', async () => {
    const t = await abre({ estado: 'no_paso', conekta: 'montada' });
    await t.paso(t.POR_CONFIRMAR.esperaFormularioMs);
    expect(t.foto()).toEqual(CON_AVISO);
    t.c.avisa('onGetInfoSuccess', {});
    t.c.lista();
    expect(t.toca()).toBe(true);
    await t.paso(60_000);
    expect([t.c.submit.mock.calls.length, t.reintentos(), t.marca()]).toEqual([0, 0, null]);
  });
});

describe('`no_paso` con pieza y un pago avisado sin nuestro botón', () => {
  it('formulario a la vista, error de Conekta y el servidor sigue diciendo «no pasó» (puede ser el rechazo de antes): nunca «No se te cobró nada.»', async () => {
    const t = await abre({ estado: 'no_paso', conekta: 'visible' });
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    t.c.avisa('onErrorPayment', { message: 'x' });
    await t.paso(5 * 60_000);
    expect(t.ve()).toBe('no_paso');
    expect(t.aviso()).not.toBe(NO_ABRIO);
    expect([t.activo(), t.pieza(), t.marca()]).toEqual([false, 'formulario', null]);
    expect(t.c.submit).not.toHaveBeenCalled();
  });
  it('sin ningún pago avisado, el aviso sale solo con la respuesta de después de la falla, también sin turno la primera vez', async () => {
    const t = await abre({ estado: 'no_paso', sinTurno: true });
    await t.paso(t.POR_CONFIRMAR.esperaFormularioMs + 10_000);
    expect([t.ve(), t.pieza()]).toEqual(['no_paso', 'barras']);
    expect(t.aviso()).not.toBe(NO_ABRIO);
    t.srv.sinTurno = false;
    await t.paso(15_000);
    expect(t.foto()).toEqual(CON_AVISO);
  });
});

describe('La red va y viene', () => {
  it('sin internet desde que abre y el script falla: «Sin internet.», nunca el aviso; al volver la red empieza de nuevo y monta un solo formulario', async () => {
    const t = await abre({ enLinea: false, modo: 'caida' });
    await t.scriptFalla();
    const SIN_RED = { ...CARGANDO, aviso: SIN_INTERNET };
    expect(t.foto()).toEqual(SIN_RED);
    await t.paso(120_000);
    expect(t.foto()).toEqual(SIN_RED);
    t.srv.modo = 'solo';
    t.red(true);
    await t.paso();
    expect(t.foto()).toEqual(CARGANDO);
    expect(t.c.guiones).toHaveLength(5);
    await t.c.llega();
    await t.seVe();
    await t.daFuncion();
    expect(t.foto()).toEqual({ ve: POR_PAGAR, aviso: '', letrero: PAGAR, activo: true, pieza: 'formulario', liga: 'se ve' });
    expect(t.c.montajes).toHaveLength(1);
  });
  it('con el aviso puesto se va la red: «Sin internet.» en su lugar y el botón apagado; vuelve: empieza de nuevo sin aviso', async () => {
    const t = await abre();
    await t.scriptFalla();
    expect(t.foto()).toEqual(CON_AVISO);
    t.srv.modo = 'caida';
    t.red(false);
    await t.paso();
    expect(t.foto()).toEqual({ ...CARGANDO, aviso: SIN_INTERNET });
    t.srv.modo = 'solo';
    t.red(true);
    await t.paso();
    expect(t.foto()).toEqual(CARGANDO);
    expect(t.c.guiones).toHaveLength(5);
    // Y si tampoco esta vez llega, el aviso otra vez a su espera.
    await t.paso(t.POR_CONFIRMAR.esperaFormularioMs);
    expect(t.foto()).toEqual(CON_AVISO);
  });
  it('con el aviso puesto y el script todavía pedido: la red va y viene y el aviso vuelve igual, sin pedir otro script', async () => {
    const t = await conAviso();
    t.srv.modo = 'caida';
    t.red(false);
    await t.paso(7_000);
    expect(t.foto()).toEqual({ ...CARGANDO, aviso: SIN_INTERNET });
    t.srv.modo = 'solo';
    t.red(true);
    await t.paso();
    expect(t.foto()).toEqual(CON_AVISO);
    expect(t.c.guiones).toHaveLength(1);
  });
  it('la red va y viene cinco veces con el aviso puesto: un script a la vez y, al llegar, un solo formulario', async () => {
    const t = await abre();
    await t.scriptFalla();
    for (let i = 0; i < 5; i++) {
      t.red(false);
      await t.paso(300);
      t.red(true);
      await t.paso(300);
    }
    expect(t.c.guiones).toHaveLength(5);
    await t.c.llega();
    await t.seVe();
    await t.daFuncion();
    expect([t.c.montajes.length, t.c.Integration.mock.calls.length, t.piezasPuestas()]).toEqual([1, 1, 1]);
    expect(t.foto()).toEqual({ ve: POR_PAGAR, aviso: '', letrero: PAGAR, activo: true, pieza: 'formulario', liga: 'se ve' });
    expect(t.recarga).not.toHaveBeenCalled();
  });
  it('la red se cae a medio sondeo y su respuesta alcanza a llegar (quita «Sin internet.» sin que haya señal): «Intentar otra vez» no recarga sin señal', async () => {
    const t = await abre();
    await t.scriptFalla();
    t.srv.modo = 'a_mano';
    await t.paso(15_000);
    t.red(false);
    await t.paso();
    expect(t.aviso()).toBe(SIN_INTERNET);
    t.ultima().contesta();
    await t.paso();
    // Hoy: una respuesta buena quita «Sin internet.» aunque el navegador siga sin señal, y vuelve el aviso (lo que dice es cierto).
    expect([t.c.red.onLine, t.aviso()]).toEqual([false, NO_ABRIO]);
    t.srv.modo = 'caida';
    expect(t.toca()).toBe(true);
    await t.paso();
    // Recargar sin señal traería la página de error del navegador.
    expect(t.recarga).not.toHaveBeenCalled();
    expect(t.foto()).toEqual({ ...CARGANDO, aviso: SIN_INTERNET });
  });
});

describe('La hoja «¿Prefieres transferir?» abierta mientras carga el formulario', () => {
  it('vence la espera del formulario con la hoja abierta: no llegó ningún pago, así que no se le cierra sola mientras la lee', async () => {
    const t = await abre();
    await t.paso(10_000);
    const hoja = t.hojaTransferir();
    hoja.abre();
    await t.paso();
    expect(hoja.abierta()).toBe(true);
    await t.paso(t.POR_CONFIRMAR.esperaFormularioMs);
    expect(t.aviso()).toBe(NO_ABRIO);
    // Abrió la hoja justo porque la tarjeta no cargaba: está leyendo con quién hablar.
    expect(hoja.abierta()).toBe(true);
  });
  it('con la hoja abierta bajo el aviso, Conekta avisa de un cargo: entonces sí se cierra', async () => {
    const t = await abre({ conekta: 'montada' });
    Object.assign(document, { querySelectorAll: () => [] });
    await t.paso(10_000);
    const hoja = t.hojaTransferir();
    hoja.abre();
    await t.paso(t.POR_CONFIRMAR.esperaFormularioMs);
    expect([t.aviso(), hoja.abierta()]).toEqual([NO_ABRIO, true]);
    t.srv.modo = 'a_mano';
    t.c.avisa('onChargeFailed', { message: 'x' });
    await t.paso();
    expect([t.aviso(), hoja.abierta()]).toEqual(['', false]);
  });
  it('con la hoja abierta bajo el aviso, el formulario carga tarde: el aviso se quita y la hoja sigue abierta', async () => {
    const t = await abre();
    await t.paso(10_000);
    const hoja = t.hojaTransferir();
    hoja.abre();
    await t.paso(t.POR_CONFIRMAR.esperaFormularioMs);
    expect([t.aviso(), hoja.abierta()]).toEqual([NO_ABRIO, true]);
    await t.c.llega();
    await t.seVe();
    await t.daFuncion();
    expect([t.aviso(), hoja.abierta(), t.liga()]).toEqual(['', true, 'se ve']);
  });
  it('con un pago que sí llega (Conekta avisa de un cargo), la hoja se cierra como siempre', async () => {
    const t = await abre({ conekta: 'lista' });
    Object.assign(document, { querySelectorAll: () => [] });
    const hoja = t.hojaTransferir();
    hoja.abre();
    await t.paso();
    expect(hoja.abierta()).toBe(true);
    t.srv.modo = 'a_mano';
    t.c.avisa('onFinalizePayment', { id: 'ord_1', status: 'paid' });
    await t.paso();
    expect(hoja.abierta()).toBe(false);
  });
});

describe('La recarga sola con la marca vieja', () => {
  it('la consulta nunca contesta: la página entera con la marca tal como estaba (no se reescribe a «vigente»), y sin aviso', async () => {
    const t = await abre({ volvio: { desde: VIEJA, vigente: false }, direccion: `${DIRECCION}?volvio=${VIEJA}`, modo: 'a_mano', almacen: true });
    await t.paso(TOPE_CONSULTA);
    expect(t.recarga).toHaveBeenCalledTimes(1);
    expect(t.recargadaCon).toEqual([`${DIRECCION}?volvio=${VIEJA}`]);
    await t.paso(t.POR_CONFIRMAR.esperaFormularioMs);
    expect(t.foto()).toEqual({ ...RECARGANDO, pieza: 'barras' });
    expect(t.recarga).toHaveBeenCalledTimes(1);
  });
});

describe('NO SE SABE hasta el día de las llaves', () => {
  it('si Conekta da su función hasta que los campos están completos: a los 3 minutos de tener el formulario delante, y con el servidor diciendo que sigue por pagar, se le quita a medio escribir', async () => {
    const t = await aLaVistaSinFuncion();
    // Mientras el servidor contesta ya no se ve nada raro: su formulario sigue ahí y puede salir.
    expect(t.foto()).toEqual({ ...CARGANDO, pieza: 'formulario' });
    expect(t.sinSalida()).toBe(false);
    expect(t.c.submit).not.toHaveBeenCalled();
  });
  it('y cuando el servidor dice que no hay cobro, se le quita el formulario a medio escribir: «Intentar otra vez» recarga y lo escrito se pierde', async () => {
    const t = await aLaVistaSinFuncion();
    t.ultima().contesta(POR_PAGAR);
    await t.paso();
    // Hoy: el formulario que sí abrió queda escondido. Si la función llega al completar los campos, ya no puede completarlos.
    expect(t.foto()).toEqual(CON_AVISO);
    t.srv.modo = 'solo';
    t.toca();
    await t.paso();
    expect(t.recarga).toHaveBeenCalledTimes(1);
  });
  it('si Enter dentro del formulario cobra y Conekta avisa después de la recarga pedida: ese aviso no deja marca en la dirección', async () => {
    const t = await conAviso({ conekta: 'montada' });
    t.toca();
    await t.paso();
    t.c.avisa('onFinalizePayment', { id: 'ord_1', status: 'paid' });
    await t.paso();
    // Hoy: con la página entera en camino el aviso no cuenta. La página nueva pregunta al cargar, pero sin «vuelve de pagar».
    expect(t.marca()).toBeNull();
    expect(t.recargadaCon).toEqual([DIRECCION]);
  });
});
