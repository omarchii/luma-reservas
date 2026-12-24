import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ opciones: [] as unknown[], taken: true, rail: {} as unknown, planes: [] as unknown[] }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }), usePathname: () => '/', useSearchParams: () => new URLSearchParams(), redirect: vi.fn() }));
vi.mock('@/db', () => ({ db: {} }));
vi.mock('@/app/alumna/_acciones/compra', () => ({ empezarCompraAccion: vi.fn() }));
vi.mock('@/components/alumna/avisos/campana', () => ({ CampanaPc: () => null }));
vi.mock('@/components/alumna/cabecera-cel', () => ({ CabeceraCel: () => null }));
vi.mock('@/components/alumna/shell', () => ({
  AppColumns: ({ rail, children }: { rail: React.ReactNode; children: React.ReactNode }) => (
    <>
      <aside>{rail}</aside>
      <main>{children}</main>
    </>
  ),
}));
vi.mock('@/lib/alumna/session', () => ({ getAlumna: async () => ({ id: 'a1', name: 'Ana' }) }));
vi.mock('@/lib/alumna/escribenos', () => ({ loadEscribenos: async () => ({ whatsapp: null }) }));
vi.mock('@/lib/alumna/escribir-pago', () => ({ escribirDePago: () => null }));
vi.mock('@/lib/alumna/movimientos', () => ({ loadMovimientos: vi.fn() }));
vi.mock('@/lib/alumna/precios', async (o) => ({ ...(await o<object>()), hasTakenClass: async () => m.taken, loadPlans: async (_db: unknown, q: { trial: boolean }) => (m.planes as { trial: boolean }[]).filter((p) => q.trial || !p.trial) }));
vi.mock('@/lib/alumna/tu-paquete', async (o) => {
  const real = await o<typeof import('@/lib/alumna/tu-paquete')>();
  const { DEFAULT_BOOKING_RULES } = await import('@/lib/booking/rules');
  return { ...real, loadTuPaquete: async () => ({ t: { kind: 'sin' }, vista: real.tuPaqueteVista(real.tuPaquete([], new Map(), '2026-11-30', DEFAULT_BOOKING_RULES), '2026-11-30'), rules: DEFAULT_BOOKING_RULES }) };
});
vi.mock('@/lib/alumna/rail', async (o) => ({ ...(await o<object>()), loadRail: async () => m.rail }));
vi.mock('@/lib/compra/opciones', async (o) => ({ ...(await o<object>()), paquetesParaComprar: async () => m.opciones }));

import PaquetesPage from '@/app/alumna/(app)/paquetes/page';
import { RailInicio } from '@/app/alumna/(app)/rail-inicio';
import { planFrom } from '@/lib/alumna/plan';

/*
 * Las dos páginas que suman una entrada a la compra, con «Cobrar en línea» apagado: la columna del horario sin «Comprar
 * paquete» y Paquetes sin nada que comprar, letra por letra como antes de T8 (D1). Las fotos de texto de `__snapshots__` se
 * sacaron con las dos páginas de b9cfb4f7. Aparte, en qué paquete abre Paquetes en computadora (R33).
 */

const plan = (id: string, name: string, priceCents: number, classes: number | null, o: { isTrial?: boolean; recommended?: boolean } = {}) =>
  planFrom({ id, key: id, name, subtitle: '', priceCents, classes, validityDays: 30, isTrial: false, recommended: false, ...o });
const op = (typeId: string, priceCents: number, classes: number | null) => ({ typeId, name: typeId, classes, validityDays: 30, priceCents, sirveParaClase: null, empiezaEnFila: false });
const NOW = new Date('2026-11-30T14:00:00.000Z');

beforeEach(() => {
  m.opciones = [];
  m.taken = true;
  m.planes = [plan('m', 'Clase muestra', 15000, 1, { isTrial: true }), plan('o', '8 clases', 145000, 8), plan('d', '12 clases', 210000, 12, { recommended: true }), plan('i', 'Ilimitado', 340000, null)];
  m.rail = { proxima: null, mas: 2, tomadas: 10, metas: [1, 10, 25] };
});

const rail = async (o: { compacta?: boolean; comprarDesde?: number | null } = {}) => renderToStaticMarkup(await RailInicio({ alumna: { id: 'a1', name: 'Ana' }, now: NOW, ...o }));
const paquetes = async () => renderToStaticMarkup(await PaquetesPage({ searchParams: Promise.resolve({}) }));
/** Las fichas de computadora y si están marcadas. */
const fichas = (h: string) => Object.fromEntries([...h.matchAll(/role="radio" aria-checked="(true|false)" aria-label="([^"]*)"/g)].map((x) => [x[2], x[1] === 'true']));

describe('Con «Cobrar en línea» apagado, igual que antes de T8', () => {
  it('la columna del horario, ancha y compacta', async () => {
    expect(await rail()).toMatchSnapshot();
    expect(await rail({ compacta: true })).toMatchSnapshot();
  });
  it('Paquetes, de quien ya vino y de quien nunca ha venido', async () => {
    expect(await paquetes()).toMatchSnapshot();
    m.taken = false;
    const h = await paquetes();
    expect(h).toMatchSnapshot();
    expect(fichas(h)).toMatchObject({ 'Clase muestra': false, '12 clases, recomendado': true });
  });
});

describe('Paquetes en computadora con «Cobrar en línea» encendido (R33; `n-c-paq-1280-nueva`)', () => {
  beforeEach(() => {
    m.opciones = [op('o', 145000, 8), op('d', 210000, 12), op('i', 340000, null)];
  });
  it('quien nunca ha venido abre con la muestra marcada, que se paga en el estudio', async () => {
    m.taken = false;
    const h = await paquetes();
    expect(fichas(h)).toEqual({ 'Clase muestra': true, '8 clases': false, '12 clases, recomendado': false, Ilimitado: false });
    expect(h).not.toContain('>Comprar<');
  });
  it('quien ya vino, o si el estudio no enseña la muestra, abre con el recomendado', async () => {
    expect(fichas(await paquetes())).toMatchObject({ '12 clases, recomendado': true });
    m.taken = false;
    m.planes = m.planes.slice(1);
    const h = await paquetes();
    expect(fichas(h)).toMatchObject({ '12 clases, recomendado': true });
    expect(h).toContain('>Comprar<');
  });
});
