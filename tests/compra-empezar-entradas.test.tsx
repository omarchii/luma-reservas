import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('react', async (o) => {
  const real = await o<typeof import('react')>();
  const { ganchos, enMontaje } = await import('./helpers/ganchos');
  // Dentro de `montar`, los ganchos de prueba; al pintar con `renderToStaticMarkup`, los de React.
  const dobles = { ...ganchos, useId: () => 'falla' };
  const doble = Object.fromEntries(Object.entries(dobles).map(([k, f]) => [k, (...a: unknown[]) => ((enMontaje() ? f : (real as unknown as Record<string, unknown>)[k]) as (...x: unknown[]) => unknown)(...a)]));
  return { ...real, ...doble };
});
const m = vi.hoisted(() => ({ empezar: vi.fn(), refresh: vi.fn(), push: vi.fn(), replace: vi.fn() }));
vi.mock('next/navigation', () => {
  const router = { refresh: m.refresh, push: m.push, replace: m.replace };
  return { useRouter: () => router, usePathname: () => '/', useSearchParams: () => new URLSearchParams() };
});
vi.mock('@/app/alumna/_acciones/compra', () => ({ empezarCompraAccion: m.empezar, revisarCompraAccion: vi.fn(), reintentarCobroAccion: vi.fn() }));
vi.mock('@/app/alumna/_acciones/compra-prueba', () => ({ pagoDePruebaAccion: vi.fn() }));
vi.mock('@/app/alumna/_acciones/horario', () => ({ reservarAction: vi.fn(), markNoClassesNoticeAction: vi.fn(async () => ({ ok: true, data: undefined })) }));
vi.mock('@/components/alumna/regresar-gesto', () => ({ useSalidaDelGesto: () => undefined }));
vi.mock('@base-ui/react/dialog', () => {
  const Parte = (Tag: 'div' | 'h2' | 'p' | 'button') =>
    function Parte({ className, children }: { className?: string; children?: React.ReactNode }) {
      return <Tag className={className}>{children}</Tag>;
    };
  const Pasa = ({ children }: { children?: React.ReactNode }) => <>{children}</>;
  return { Dialog: { Root: Pasa, Portal: Pasa, Backdrop: () => null, Popup: Parte('div'), Title: Parte('h2'), Description: Parte('p'), Close: Parte('button') } };
});
vi.mock('@/components/kit/use-sheet-drag', () => ({ useSheetDrag: () => ({ dragging: false, style: undefined, handle: {}, reset: () => undefined }) }));

import { EligeProveedor, type AccionesElige, type DatosElige, type EstadoElige } from '@/components/alumna/compra/elige-paquete';
import { EligeCelular } from '@/components/alumna/compra/elige-paquete-celular';
import { EligeCompu } from '@/components/alumna/compra/elige-paquete-compu';
import { LugarApartadoCuerpo, useLugarApartado } from '@/components/alumna/compra/lugar-apartado';
import { Pago, type PagoProps } from '@/components/alumna/compra/pago';
import { PaquetesComprarCel, PaquetesComprarPc } from '@/components/alumna/compra/paquetes-comprar';
import { SinClasesCompra } from '@/components/alumna/compra/sin-clases-compra';
import type { Clase } from '@/lib/alumna/clase';
import { planFrom } from '@/lib/alumna/plan';
import type { CompraParaAlumna } from '@/lib/compra/leer';
import type { MiLugarEnPago } from '@/lib/compra/lugar';
import type { OpcionCompra } from '@/lib/compra/opciones';
import { buscar, montar, type Elemento } from './helpers/ganchos';

/*
 * Las entradas que empiezan una compra, montadas de verdad con la acción simulada: `muchas_compras` y la que no contesta.
 *
 * `muchas_compras` (respuesta 6 del usuario): en cada lugar que empieza una compra, el texto de «muchos intentos» y «Escribir
 * al estudio», que toma el lugar del botón que se tocó como en Pago (DIBUJO-o, 12). Sin WhatsApp en Datos del estudio, el botón
 * de siempre.
 */

const WA = 'https://wa.me/5219981234567?text=hola';
const T0 = Date.parse('2026-11-30T14:00:00.000Z');
const PLAN = planFrom({ id: 'd', key: 'd', name: '12 clases', subtitle: '', priceCents: 210000, classes: 12, validityDays: 30, isTrial: false, recommended: true });
const OPCION: OpcionCompra = { typeId: 'd', name: '12 clases', classes: 12, validityDays: 30, priceCents: 210000, sirveParaClase: true, empiezaEnFila: false };
const DATOS: DatosElige = { plans: [PLAN], opciones: [OPCION], clase: null, whatsappMuestra: null, escribirUrl: WA, madre: { href: '/paquetes', nombre: 'Paquetes' }, ahora: new Date(T0).toISOString(), reglas: { llegaMinutosAntes: 10, cancelarHoras: 6 } };
const MIO: MiLugarEnPago = { saleId: 'v1', reformerId: 'r3', reformer: 3, hasta: new Date(T0 + 372_000).toISOString(), typeId: 'd', priceCents: 210000, classes: 12, validityDays: 30 };
const CLASE = { id: 'c1', date: '2026-11-30', time: '10:00', seats: [2, 3, 4].map((n) => ({ id: `r${n}`, number: n, free: n !== 3 })), notaLineas: [] } as unknown as Clase;

const oyentes = new Map<string, () => void>();
const ventana = { addEventListener: (n: string, f: () => void) => void oyentes.set(n, f), removeEventListener: (n: string, f: () => void) => void (oyentes.get(n) === f && oyentes.delete(n)), location: { reload: vi.fn(), assign: vi.fn(), replace: vi.fn(), pathname: '/compra/x', href: 'https://luma.test/compra/x' }, matchMedia: () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }), history: { state: null, replaceState: vi.fn() } };
beforeEach(() => {
  vi.useFakeTimers({ now: T0 });
  vi.clearAllMocks();
  oyentes.clear();
  m.empezar.mockResolvedValue({ ok: true, data: { ok: false, motivo: 'muchas_compras' } });
  vi.stubGlobal('window', ventana);
  vi.stubGlobal('document', { title: '', visibilityState: 'visible', addEventListener: vi.fn(), removeEventListener: vi.fn() });
  vi.stubGlobal('navigator', { onLine: true });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
const pasa = () => vi.advanceTimersByTimeAsync(0);
const pinta = (x: unknown) => renderToStaticMarkup(<>{x as React.ReactNode}</>);
const LIGA = /<a[^>]*href="https:\/\/wa\.me\/5219981234567\?text=hola"[^>]*>[\s\S]*?Escribir al estudio<\/a>/;
const conMuchos = (h: string) => {
  expect(h).toContain('Van varios intentos.');
  expect(h).toContain('Espera una hora o escríbenos.');
};

describe('Elige tu paquete', () => {
  type Valor = { datos: DatosElige; estado: EstadoElige; acciones: AccionesElige };
  const toca = async (escribirUrl: string | null) => {
    const c = montar(() => EligeProveedor({ datos: { ...DATOS, escribirUrl }, inicial: { cel: 'd', pc: 'd' }, children: null }));
    const v = () => (c.arbol as Elemento).props.value as Valor;
    v().acciones.continuar('pc');
    await pasa();
    return v();
  };
  it.each([
    ['celular', EligeCelular],
    ['computadora', EligeCompu],
  ] as const)('%s: «Escribir al estudio» en lugar de «Continuar»', async (_n, Vista) => {
    const h = pinta(<Vista {...await toca(WA)} />);
    conMuchos(h);
    expect(h).toMatch(LIGA);
    expect(h).not.toContain('Continuar');
    const sin = pinta(<Vista {...await toca(null)} />);
    conMuchos(sin);
    expect(sin).toContain('Continuar');
    expect(sin).not.toContain('Escribir al estudio');
  });
});

describe('Paquetes', () => {
  it('celular: bajo la tarjeta que tocó, el texto y «Escribir al estudio»', async () => {
    const c = montar(() => PaquetesComprarCel({ plans: [PLAN], opciones: [OPCION], escribirUrl: WA }));
    ((c.arbol as Elemento).props.compra as { onComprar: (id: string) => void }).onComprar('d');
    await pasa();
    const h = pinta(c.arbol);
    conMuchos(h);
    expect(h).toMatch(LIGA);
  });
  it('computadora: en lugar de «Comprar», y solo en el paquete que tocó', async () => {
    const c = montar(() => PaquetesComprarPc({ plans: [PLAN], opciones: [OPCION], escribirUrl: WA }));
    const comprar = (id = 'd') => ((c.arbol as Elemento).props.comprar as (p: typeof PLAN) => unknown)({ ...PLAN, id });
    (buscar(comprar(), (e) => 'onClick' in e.props)!.props.onClick as () => void)();
    await pasa();
    const h = pinta(comprar());
    conMuchos(h);
    expect(h).toMatch(LIGA);
    expect(h).not.toContain('>Comprar<');
    const sin = montar(() => PaquetesComprarPc({ plans: [PLAN], opciones: [OPCION], escribirUrl: null }));
    const boton = () => ((sin.arbol as Elemento).props.comprar as (p: typeof PLAN) => unknown)(PLAN);
    (buscar(boton(), (e) => 'onClick' in e.props)!.props.onClick as () => void)();
    await pasa();
    expect(pinta(boton())).toContain('>Comprar<');
  });
});

describe('Elegir lugar con su lugar apartado', () => {
  it('«Escribir al estudio» en lugar de «Seguir con el lugar 4»; al marcar otro, regresa el botón', async () => {
    const c = montar(() => useLugarApartado(CLASE, MIO));
    const l = () => c.arbol as ReturnType<typeof useLugarApartado>;
    const h = (escribirUrl: string | null) => pinta(<LugarApartadoCuerpo clase={CLASE} l={l()} escribirUrl={escribirUrl} />);
    l().choose('r4');
    await pasa();
    l().seguir();
    await pasa();
    conMuchos(h(WA));
    expect(h(WA)).toMatch(LIGA);
    expect(h(WA)).not.toContain('Seguir con');
    expect(h(null)).toContain('Seguir con el lugar 4');
    l().choose('r3');
    await pasa();
    expect(h(WA)).toContain('Seguir con mi compra');
    expect(h(WA)).not.toContain('Escribir al estudio');
  });
});

describe('«Comprar otro igual»', () => {
  const toca = async (escribirUrl: string | null) => {
    const c = montar(() => SinClasesCompra({ v: { clases: 12, vencioEl: null, palomitas: null, igual: OPCION }, clase: { id: 'c1', startsAt: DATOS.ahora, reformerId: null }, dia: '2026-11-30', escribirUrl }));
    ((c.arbol as Elemento).props.onIgual as () => void)();
    await pasa();
    return pinta(c.arbol);
  };
  it('«Escribir al estudio» en su lugar, y «Ver paquetes» sigue', async () => {
    const h = await toca(WA);
    conMuchos(h);
    expect(h).toMatch(LIGA);
    expect(h).not.toContain('Comprar otro igual');
    expect(h).toContain('Ver paquetes');
    const sin = await toca(null);
    conMuchos(sin);
    expect(sin).toContain('Comprar otro igual');
  });
});

describe('Pago: «Empezar otra vez» en la compra cerrada', () => {
  const props = (escribirUrl: string | null) =>
    ({
      compra: {
        saleId: 'v1',
        vista: { estado: 'cerrada', motivoRechazo: null, porQuePerdio: null, lugarHasta: null, revisandoLugar: false, claseDespues: null, devolverCents: null, devueltoCents: null, enRevision: false },
        paquete: { name: '12 clases', classes: 12, validityDays: 30 },
        totalCents: 210_000,
        empiezaEnFila: false,
        clase: null,
        lugar: null,
        pantalla: null,
        pagoId: 'p1',
        ofertaHasta: null,
        ofertaReformer: null,
        reformerCambio: null,
        vence: new Date(T0 - 60_000),
        eleccion: { typeId: 'd', precioVistoCents: 210_000, reformerId: null, reformerNumber: null, claseVista: null },
        coach: null,
      } as CompraParaAlumna,
      ahora: new Date(T0).toISOString(),
      volvio: null,
      clase: null,
      escribirUrl,
      pedir: null,
      transferir: { whatsapp: null, telefono: null },
      eleccion: { typeId: 'd', vio: { priceCents: 210_000, classes: 12, validityDays: 30 } },
      regresarHref: '/comprar?paquete=d',
      cerrarHref: '/paquetes',
      piezaDePrueba: false,
      motivos: [],
    }) satisfies PagoProps;
  const toca = async (escribirUrl: string | null) => {
    const c = montar(() => Pago(props(escribirUrl)));
    const boton = () => buscar(c.arbol, (e) => 'data-boton-pago' in e.props)!;
    (boton().props.onClick as () => void)();
    await pasa();
    return { boton, dice: () => !!buscar(c.arbol, (e) => (e.props.m as { fuerte?: string } | undefined)?.fuerte === 'Van varios intentos.') };
  };
  it('lo dice ahí, con «Escribir al estudio», sin mandarla a Elige tu paquete a tocar otra vez', async () => {
    const p = await toca(WA);
    expect(p.dice()).toBe(true);
    expect(pinta(p.boton())).toMatch(LIGA);
    expect(ventana.location.assign).not.toHaveBeenCalled();
    const sin = await toca(null);
    expect(sin.dice()).toBe(true);
    expect(pinta(sin.boton())).toContain('Empezar otra vez');
    expect(sin.boton().props.loading).toBe(false);
  });
});

describe('Empezar la compra que no contesta (como «Empezar otra vez» en Pago)', () => {
  type Entrada = { quitar: () => void; toca: () => void; ocupado: () => boolean };
  const elige = (): Entrada => {
    const c = montar(() => EligeProveedor({ datos: DATOS, inicial: { cel: 'd', pc: 'd' }, children: null }));
    const v = () => (c.arbol as Elemento).props.value as { estado: EstadoElige; acciones: AccionesElige };
    return { quitar: c.quitar, toca: () => v().acciones.continuar('cel'), ocupado: () => v().estado.ocupado };
  };
  const paquetes = (): Entrada => {
    const c = montar(() => PaquetesComprarCel({ plans: [PLAN], opciones: [OPCION], escribirUrl: WA }));
    const compra = () => (c.arbol as Elemento).props.compra as { onComprar: (id: string) => void; cargando: string | null };
    return { quitar: c.quitar, toca: () => compra().onComprar('d'), ocupado: () => compra().cargando === 'd' };
  };
  const apartado = (): Entrada => {
    const c = montar(() => useLugarApartado(CLASE, MIO));
    const l = () => c.arbol as ReturnType<typeof useLugarApartado>;
    l().choose('r4');
    return { quitar: c.quitar, toca: () => l().seguir(), ocupado: () => l().ocupado };
  };
  const otroIgual = (): Entrada => {
    const c = montar(() => SinClasesCompra({ v: { clases: 12, vencioEl: null, palomitas: null, igual: OPCION }, clase: { id: 'c1', startsAt: DATOS.ahora, reformerId: null }, dia: '2026-11-30', escribirUrl: WA }));
    const h = () => (c.arbol as Elemento).props;
    return { quitar: c.quitar, toca: () => (h().onIgual as () => void)(), ocupado: () => h().ocupado as boolean };
  };
  const casos = [
    ['Elige tu paquete', elige],
    ['Paquetes', paquetes],
    ['su lugar apartado', apartado],
    ['«Comprar otro igual»', otroIgual],
  ] as const;
  const avanza = (ms: number) => vi.advanceTimersByTimeAsync(ms);
  let contesta!: (v: unknown) => void;
  // Con llaves: lo que devuelve un `beforeEach` se llama al terminar.
  beforeEach(() => {
    m.empezar.mockImplementation(() => new Promise((r) => (contesta = r)));
  });

  it.each(casos)('%s: a los 60 s recarga una vez, el botón no vuelve y lo que conteste después ya no cuenta', async (_n, abre) => {
    const p = abre();
    await pasa();
    p.toca();
    await avanza(59_999);
    expect(ventana.location.reload).not.toHaveBeenCalled();
    expect(p.ocupado()).toBe(true);
    await avanza(1);
    expect(ventana.location.reload).toHaveBeenCalledTimes(1);
    contesta({ ok: true, data: { ok: true, saleId: 'otra', abierta: true } });
    await avanza(120_000);
    expect(ventana.location.assign).not.toHaveBeenCalled();
    p.toca();
    await avanza(0);
    expect(p.ocupado()).toBe(true);
    expect(m.empezar).toHaveBeenCalledTimes(1);
    expect(ventana.location.reload).toHaveBeenCalledTimes(1);
  });
  it.each(casos)('%s: sin señal al llegar al tope, recarga cuando vuelve', async (_n, abre) => {
    const p = abre();
    await pasa();
    p.toca();
    vi.stubGlobal('navigator', { onLine: false });
    await avanza(60_000);
    expect(ventana.location.reload).not.toHaveBeenCalled();
    expect(p.ocupado()).toBe(true);
    oyentes.get('online')!();
    expect(ventana.location.reload).toHaveBeenCalledTimes(1);
  });
  it.each(casos)('%s: si salió por el menú antes de la respuesta, nada la lleva a la compra ni al salón', async (_n, abre) => {
    for (const data of [{ ok: true, saleId: 'v9', abierta: true }, { ok: false, motivo: 'lugar_tomado' }, { ok: false, motivo: 'algo_cambio' }]) {
      const p = abre();
      await pasa();
      p.toca();
      await avanza(1_000);
      p.quitar();
      contesta({ ok: true, data });
      await avanza(0);
    }
    expect(m.empezar).toHaveBeenCalledTimes(3);
    expect(ventana.location.assign).not.toHaveBeenCalled();
    expect(ventana.location.reload).not.toHaveBeenCalled();
    for (const f of [m.push, m.replace, m.refresh]) expect(f).not.toHaveBeenCalled();
  });
  it.each(casos)('%s: ya en otra página, no recarga esa, ni al volver la señal', async (_n, abre) => {
    const p = abre();
    await pasa();
    p.toca();
    p.quitar();
    await avanza(60_000);
    expect(ventana.location.reload).not.toHaveBeenCalled();
    const q = abre();
    await pasa();
    q.toca();
    vi.stubGlobal('navigator', { onLine: false });
    await avanza(60_000);
    q.quitar();
    expect(oyentes.has('online')).toBe(false);
  });
});
