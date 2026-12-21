import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ empezar: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }), usePathname: () => '/', useSearchParams: () => new URLSearchParams() }));
vi.mock('@/app/alumna/_acciones/compra', () => ({ empezarCompraAccion: m.empezar }));

import { ComprarPaqueteTarjeta } from '@/components/alumna/compra/comprar-paquete-tarjeta';
import { comprarDesdePaquetes, PaquetesComprarCel, PaquetesComprarPc } from '@/components/alumna/compra/paquetes-comprar';
import { PlanesLista } from '@/components/alumna/paquetes/planes-lista';
import { planFrom } from '@/lib/alumna/precios';
import { desdeDe, type OpcionCompra } from '@/lib/compra/opciones';

/* N4 de la compra (T8): Paquetes que se tocan, «Comprar» en computadora y la tarjeta del horario (`n-c-paq-*`, `n-c-hor-1280`). */

const plan = (id: string, name: string, priceCents: number, classes: number | null, o: { isTrial?: boolean; recommended?: boolean } = {}) =>
  planFrom({ id, key: id, name, subtitle: '', priceCents, classes, validityDays: 30, isTrial: false, recommended: false, ...o });
const MUESTRA = plan('m', 'Clase muestra', 15000, 1, { isTrial: true });
const PLANES = [plan('s', 'Clase suelta', 20000, 1), plan('o', '8 clases', 145000, 8), plan('d', '12 clases', 210000, 12, { recommended: true })];
const op = (typeId: string, priceCents: number, classes: number | null): OpcionCompra => ({ typeId, name: typeId, classes, validityDays: 30, priceCents, sirveParaClase: null, empiezaEnFila: false });
const OPCIONES = [op('s', 20000, 1), op('o', 145000, 8), op('d', 210000, 12)];

beforeEach(() => vi.clearAllMocks());

describe('Celular: cada tarjeta se toca', () => {
  it('un botón por paquete, con su flecha; la muestra no se toca y se paga en el estudio', () => {
    const h = renderToStaticMarkup(<PaquetesComprarCel plans={[MUESTRA, ...PLANES]} opciones={OPCIONES} escribirUrl={null} />);
    expect(h.match(/<button/g)).toHaveLength(3);
    expect(h.match(/lucide-chevron-right/g)).toHaveLength(3);
    expect(h).toContain('Se paga en el estudio');
    expect(h).toMatch(/<div data-muestra[^>]*>[\s\S]*Clase muestra/);
    expect(h).not.toMatch(/regal/i);
  });
  it('mientras carga, el aro toma el lugar de la flecha solo en esa tarjeta', () => {
    const h = renderToStaticMarkup(<PlanesLista plans={PLANES} compra={{ seVende: () => true, onComprar: () => {}, cargando: 'd', enEstudio: 'Se paga en el estudio' }} />);
    expect(h.match(/aria-busy="true"/g)).toHaveLength(1);
    expect(h.match(/lucide-chevron-right/g)).toHaveLength(2);
    expect(h.match(/animate-spin/g)).toHaveLength(1);
  });
  it('un paquete que no se vende en línea va como hoy, sin flecha', () => {
    const h = renderToStaticMarkup(<PaquetesComprarCel plans={PLANES} opciones={OPCIONES.slice(1)} escribirUrl={null} />);
    expect(h.match(/<button/g)).toHaveLength(2);
  });
});

describe('Computadora: «Comprar» bajo el precio', () => {
  it('de contorno en el marcado; con la muestra, «Se paga en el estudio»', () => {
    expect(renderToStaticMarkup(<PaquetesComprarPc plans={PLANES} opciones={OPCIONES} escribirUrl={null} />)).toMatch(/<button[^>]*border-ink[^>]*>Comprar<\/button>/);
    const h = renderToStaticMarkup(<PaquetesComprarPc plans={[{ ...MUESTRA, recommended: true }]} opciones={OPCIONES} escribirUrl={null} />);
    expect(h).not.toContain('>Comprar<');
    expect(h).toContain('Se paga en el estudio');
    expect(h).toContain('lucide-map-pin');
  });
});

describe('Al tocar', () => {
  const e = () => ({ pedir: m.empezar, conTope: <T,>(p: Promise<T>) => p, irACompra: vi.fn(), push: vi.fn(), refresh: vi.fn(), poner: vi.fn() });
  const a = () => ({ o: OPCIONES[2], ventaId: () => 'u1', candado: { current: false } });
  it('pide la compra sin clase, con lo que vio, una sola vez con doble toque, y va a Pago', async () => {
    m.empezar.mockResolvedValue({ ok: true, data: { ok: true, saleId: 'v1', abierta: true } });
    const [x, y] = [a(), e()];
    await Promise.all([comprarDesdePaquetes(x, y), comprarDesdePaquetes(x, y)]);
    expect(m.empezar).toHaveBeenCalledTimes(1);
    expect(m.empezar).toHaveBeenCalledWith({ ventaId: 'u1', typeId: 'd', vio: { priceCents: 210000, classes: 12, validityDays: 30 } });
    expect(y.irACompra).toHaveBeenCalledWith('v1');
    expect(y.poner).not.toHaveBeenCalledWith(expect.objectContaining({ cargando: null }));
  });
  it('el precio cambió: a Elige tu paquete con ese marcado, sin cobrar', async () => {
    m.empezar.mockResolvedValue({ ok: true, data: { ok: false, motivo: 'paquete_cambio', nuevo: { ...OPCIONES[2], priceCents: 220000 } } });
    const y = e();
    await comprarDesdePaquetes(a(), y);
    expect(y.push).toHaveBeenCalledWith('/comprar?paquete=d');
    expect(y.irACompra).not.toHaveBeenCalled();
  });
  it('sin internet: el error y se puede tocar otra vez', async () => {
    m.empezar.mockRejectedValue(new Error('red'));
    const [x, y] = [a(), e()];
    await comprarDesdePaquetes(x, y);
    expect(y.poner).toHaveBeenLastCalledWith({ cargando: null, falla: { tipo: 'red' } });
    expect(x.candado.current).toBe(false);
  });
  it('ya no se vende o algo cambió: se relee', async () => {
    m.empezar.mockResolvedValue({ ok: true, data: { ok: false, motivo: 'no_se_vende' } });
    const y = e();
    await comprarDesdePaquetes(a(), y);
    expect(y.refresh).toHaveBeenCalled();
  });
});

describe('La tarjeta del horario', () => {
  it('«Desde» cuenta solo paquetes de más de una clase (D4)', () => {
    expect(desdeDe(OPCIONES)).toBe(145000);
    expect(desdeDe([OPCIONES[0], op('i', 340000, null)])).toBe(340000);
    expect(desdeDe([OPCIONES[0]])).toBeNull();
  });
  it('acostada, a Elige tu paquete con carga completa', () => {
    const h = renderToStaticMarkup(<ComprarPaqueteTarjeta desdeCents={145000} />);
    expect(h).toMatch(/^<a href="\/comprar"/);
    expect(h).toContain('Comprar paquete');
    expect(h).toContain('Desde $1,450');
    expect(h).toContain('lucide-chevron-right');
  });
});
