import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReciboParaAlumna } from '@/lib/compra/recibos';
import type { ReciboSnapshot } from '@/lib/dinero/recibo-esquema';

/*
 * La página del recibo (T5, P3; revisión de T5, B7 y C1): la de otra alumna da 404, la rehecha para ella misma lleva a la
 * nueva y «Pedir factura» manda el mensaje con su nombre y el folio. Las piezas se cambian por marcas: aquí solo importa
 * lo que la página decide y lo que les pasa.
 */

const reciboDeAlumna = vi.hoisted(() => vi.fn());
const contacto = vi.hoisted(() => ({ whatsapp: { texto: '+52 998 123 4567', digits: '529981234567' } as { texto: string; digits: string } | null }));
const alumna = vi.hoisted(() => ({ id: 'alumna-1', name: 'Sofía', lastName: 'Martínez' as string | null }));
const salidas = vi.hoisted(() => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`redirect:${url}`);
  }),
  notFound: vi.fn(() => {
    throw new Error('notFound');
  }),
}));
vi.mock('next/navigation', () => salidas);
vi.mock('@/db', () => ({ db: {} }));
vi.mock('@/lib/alumna/session', () => ({ requireAlumna: async () => alumna }));
vi.mock('@/lib/compra/recibos', () => ({ reciboDeAlumna }));
vi.mock('@/lib/alumna/contacto', async (original) => ({ ...(await original<object>()), loadStudioContact: async () => contacto }));
vi.mock('@/components/alumna/shell', async () => {
  const { createElement } = await import('react');
  return { AppColumns: ({ children }: { children: ReactElement }) => createElement('main', null, children) };
});
vi.mock('@/components/alumna/cuenta/cabeza', async () => {
  const { createElement } = await import('react');
  return { CuentaCabeza: (p: { regresa: { href: string }; migaMedia?: { href: string; nombre: string } }) => createElement('header', { 'data-regresa': p.regresa.href, 'data-miga': p.migaMedia?.nombre }) };
});
vi.mock('@/components/alumna/recibos/recibo', async () => {
  const { createElement } = await import('react');
  return { ReciboVista: (p: { factura: string | null }) => createElement('section', { 'data-factura': p.factura ?? 'ninguna' }) };
});

const { default: ReciboPage } = await import('@/app/alumna/(app)/cuenta/pagos/[venta]/page');

const VENTA = '0b6f5c1e-3c2a-4d7e-9f10-2a3b4c5d6e7f';
const NUEVA = '9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d';
const SNAP = { folio: 'R-2026-00128' } as ReciboSnapshot;
const recibo = (x: Partial<ReciboParaAlumna> = {}): ReciboParaAlumna => ({
  saleId: VENTA,
  estado: 'vigente',
  snapshot: SNAP,
  sustituidoPor: null,
  devoluciones: [],
  devolucionesEmitido: [],
  emitido: new Date('2026-11-30T14:12:00Z'),
  vigenciaDias: 30,
  clases: 12,
  reemplazaA: null,
  ...x,
});
const abrir = async (venta = VENTA) => renderToStaticMarkup((await ReciboPage({ params: Promise.resolve({ venta }) })) as ReactElement);
/** La liga de «Pedir factura», con su mensaje ya legible. */
const factura = (h: string) => decodeURIComponent((h.match(/data-factura="([^"]*)"/)?.[1] ?? '').replaceAll('&amp;', '&'));

beforeEach(() => {
  reciboDeAlumna.mockReset();
  contacto.whatsapp = { texto: '+52 998 123 4567', digits: '529981234567' };
  alumna.lastName = 'Martínez';
});

describe('la página del recibo', () => {
  it('el de otra alumna (o uno que no existe): 404', async () => {
    reciboDeAlumna.mockResolvedValue(null);
    await expect(abrir()).rejects.toThrow('notFound');
    expect(reciboDeAlumna).toHaveBeenCalledWith({}, 'alumna-1', VENTA);
  });

  it('un id que no es uuid: 404 sin preguntar a la base', async () => {
    await expect(abrir('no-es-uuid')).rejects.toThrow('notFound');
    expect(reciboDeAlumna).not.toHaveBeenCalled();
  });

  it('sustituido por una venta suya: lleva al recibo nuevo', async () => {
    reciboDeAlumna.mockResolvedValue(recibo({ estado: 'cancelado', sustituidoPor: NUEVA }));
    await expect(abrir()).rejects.toThrow(`redirect:/cuenta/pagos/${NUEVA}`);
  });

  it('cancelado sin sustituto: se queda y lo dice (no redirige)', async () => {
    reciboDeAlumna.mockResolvedValue(recibo({ estado: 'cancelado' }));
    const h = await abrir();
    expect(salidas.redirect).not.toHaveBeenCalledWith(expect.stringContaining('/cuenta/pagos/'));
    expect(h).toContain('data-regresa="/cuenta/pagos"');
    expect(h).toContain('data-miga="Pagos y recibos"');
  });

  it('«Pedir factura»: WhatsApp del estudio con su nombre y el folio', async () => {
    reciboDeAlumna.mockResolvedValue(recibo());
    expect(factura(await abrir())).toBe('https://wa.me/529981234567?text=Hola, soy Sofía Martínez. Quiero pedir la factura de mi recibo R-2026-00128.');
  });

  it('«Pedir factura» sin apellido: solo su nombre', async () => {
    alumna.lastName = null;
    reciboDeAlumna.mockResolvedValue(recibo());
    expect(factura(await abrir())).toContain('Hola, soy Sofía. Quiero pedir');
  });

  it('sin WhatsApp en Datos del estudio, no hay «Pedir factura»', async () => {
    contacto.whatsapp = null;
    reciboDeAlumna.mockResolvedValue(recibo());
    expect(await abrir()).toContain('data-factura="ninguna"');
  });
});
