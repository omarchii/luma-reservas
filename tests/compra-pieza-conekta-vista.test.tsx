import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('react', async (o) => ({ ...(await o<typeof import('react')>()), ...(await import('./helpers/ganchos')).ganchos }));
vi.mock('@/app/alumna/_acciones/compra', () => ({ revisarCompraAccion: vi.fn(), reintentarCobroAccion: vi.fn(), empezarCompraAccion: vi.fn() }));
vi.mock('@/app/alumna/_acciones/compra-prueba', () => ({ pagoDePruebaAccion: vi.fn() }));
vi.mock('next/navigation', () => ({ usePathname: () => '/compra/x', useRouter: () => ({}) }));
vi.mock('@/components/alumna/regresar-gesto', () => ({ useSalidaDelGesto: () => undefined }));

import { Pago, type PagoProps } from '@/components/alumna/compra/pago';
import { PiezaCobro, PiezaConekta, type PiezaCobroRef } from '@/components/alumna/compra/pieza-cobro';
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
  ahora: new Date(T0).toISOString(), volvio: null, clase: null, escribirUrl: null, transferir: { whatsapp: null, telefono: null },
  eleccion: { typeId: '33333333-3333-4333-8333-333333333333', vio: { priceCents: 210_000, classes: 12, validityDays: 30 } },
  regresarHref: '/comprar', cerrarHref: '/', piezaDePrueba: false, motivos: [],
  ...x,
});

let falso: ReturnType<typeof componenteFalso>;
beforeEach(() => {
  vi.useFakeTimers({ now: T0 });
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
      await vi.advanceTimersByTimeAsync(0);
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
  it('mientras paga se atenúa, pero se puede tocar: el banco puede pedir su código ahí', async () => {
    const m = montar(() => PiezaConekta({ datos: DATOS, quieta: true, alPagarSola: () => undefined, mango: () => undefined }));
    const h = renderToStaticMarkup(m.arbol as React.ReactElement);
    expect(h).toContain('opacity-45');
    expect(h).not.toContain('pointer-events-none');
    m.quitar();
  });
});
