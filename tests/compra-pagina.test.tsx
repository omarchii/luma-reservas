import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
vi.mock('next/navigation', () => ({ notFound: vi.fn(), redirect: vi.fn(), usePathname: () => '/compra/x', useRouter: () => ({}) }));
vi.mock('@/app/alumna/_acciones/compra', () => ({ revisarCompraAccion: vi.fn(), reintentarCobroAccion: vi.fn(), empezarCompraAccion: vi.fn() }));
vi.mock('@/app/alumna/_acciones/compra-prueba', () => ({ pagoDePruebaAccion: vi.fn() }));
vi.mock('@/db', () => {
  const q: Record<string, unknown> = {};
  for (const k of ['select', 'from', 'where', 'orderBy']) q[k] = () => q;
  q.limit = async () => [];
  return { db: q };
});
vi.mock('@/lib/alumna/session', () => ({ requireAlumna: async () => ({ id: 'ana', name: 'Sofía', lastName: 'Martínez' }) }));
vi.mock('@/lib/alumna/contacto', async (o) => ({ ...(await o<typeof import('@/lib/alumna/contacto')>()), loadStudioContact: async () => ({ whatsapp: { texto: '', digits: '529981234567' }, telefono: null }) }));
vi.mock('@/lib/alumna/escribenos', async (o) => ({ ...(await o<typeof import('@/lib/alumna/escribenos')>()), loadEscribenos: async () => ({ topics: [] }) }));
vi.mock('@/lib/pagos/conductores', () => ({ conductorDe: () => null }));
vi.mock('@/lib/compra/leer', () => ({ compraParaAlumna: vi.fn() }));

import CompraPage from '@/app/alumna/(app)/compra/[id]/page';
import type { PagoProps } from '@/components/alumna/compra/pago';
import { compraParaAlumna, type CompraParaAlumna } from '@/lib/compra/leer';

/* La página de la compra (servidor): qué hora enseña el boleto y cómo lee la marca de la vuelta (segunda revisión de T3). */

const VIO = new Date('2026-12-10T15:00:00.000Z');
const MOVIDA = new Date('2026-12-10T17:00:00.000Z');
const compra = (x: Partial<CompraParaAlumna>) =>
  ({
    saleId: 's',
    vista: { estado: 'confirmando' },
    paquete: { name: '12 clases', classes: 12, validityDays: 30 },
    clase: { id: 'c', startsAt: MOVIDA, coach: 'Mary Tere' },
    lugar: null,
    eleccion: { typeId: 't', precioVistoCents: 210_000, reformerId: 'r3', reformerNumber: 3, claseVista: VIO },
    coach: null,
    ...x,
  }) as unknown as CompraParaAlumna;
const abre = async (c: CompraParaAlumna, busqueda: Record<string, string> = {}) => {
  vi.mocked(compraParaAlumna).mockResolvedValue(c);
  const e = await CompraPage({ params: Promise.resolve({ id: 's' }), searchParams: Promise.resolve(busqueda) });
  return (e as unknown as { props: PagoProps }).props;
};
const vuelve = () => vi.mocked(compraParaAlumna).mock.calls[0][4]?.vuelveDePagar;
beforeEach(() => {
  vi.clearAllMocks();
});

describe('La hora de la clase en el boleto (hallazgo 7)', () => {
  it('movida con el lugar ya cerrado: la hora de ahora; lo que vio al apartar sigue yendo en `vio`', async () => {
    const p = await abre(compra({}));
    expect(p.clase?.cuando).toContain('12:00 PM');
    expect(p.eleccion.vio.startsAt).toBe(VIO.toISOString());
  });
  it('con el lugar apartado, la que vio', async () => {
    const p = await abre(compra({ lugar: { reformerNumber: 3, hasta: VIO } }));
    expect(p.clase?.cuando).toContain('10:00 AM');
  });
  it('el mensaje para transferir nombra la misma hora que el boleto', async () => {
    const dice = async (x: Partial<CompraParaAlumna>) => new URL((await abre(compra(x))).transferir.whatsapp!.conClase).searchParams.get('text');
    expect(await dice({})).toMatch(/^Hola, soy Sofía Martínez\. Quiero pagar por transferencia el paquete 12 clases, para mi clase .+ a las 12:00 PM\.$/);
    expect(await dice({ lugar: { reformerNumber: 3, hasta: VIO } })).toMatch(/ a las 10:00 AM\.$/);
    expect(await dice({ clase: null })).toBe('Hola, soy Sofía Martínez. Quiero pagar por transferencia el paquete 12 clases.');
  });
});

describe('La marca de la vuelta (hallazgo 3)', () => {
  it('recargar con el pago recién mandado: vuelve de pagar', async () => {
    const hace = Date.now() - 30_000;
    const p = await abre(compra({}), { volvio: String(hace) });
    expect(vuelve()).toBe(true);
    expect(p.volvio).toEqual({ desde: hace, vigente: true });
  });
  it('a los 2 minutos ya no, y la página lo sabe para preguntar antes de dejar pagar', async () => {
    const hace = Date.now() - 121_000;
    const p = await abre(compra({}), { volvio: String(hace) });
    expect(vuelve()).toBe(false);
    expect(p.volvio).toEqual({ desde: hace, vigente: false });
  });
  it('una hora futura no es vigente, y la página lo sabe para preguntar antes de dejar pagar', async () => {
    const p = await abre(compra({}), { volvio: String(Date.now() + 3_600_000) });
    expect(vuelve()).toBe(false);
    expect(p.volvio?.vigente).toBe(false);
  });
  it('`?volvio=1`, la de la pasarela, sigue valiendo', async () => {
    const p = await abre(compra({}), { volvio: '1' });
    expect(vuelve()).toBe(true);
    expect(p.volvio?.vigente).toBe(true);
  });
});
