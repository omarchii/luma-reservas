import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const conductor = vi.hoisted(() => ({ value: {} as unknown }));
const cargo = vi.hoisted(() => ({ value: null as unknown }));
vi.mock('server-only', () => ({}));
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND');
  },
  useRouter: () => ({ refresh: () => {} }),
}));
vi.mock('@/db', () => ({ db: {} }));
vi.mock('@/lib/pagos/conductores', () => ({ conductorDe: () => conductor.value }));
vi.mock('@/app/dev/pasarela/[ref]/leer', () => ({ cargoSimulado: async () => cargo.value }));

import { ACCIONES_QUE_VUELVEN, adondeVolver, volverDeLaPasarela } from '@/app/dev/pasarela/[ref]/botones';
import Page from '@/app/dev/pasarela/[ref]/page';
import { direccionDeCompra } from '@/lib/pagos/reloj';
import { ACCIONES_SIMULADO } from '@/lib/pagos/simulado';

const ALUMNA = 'http://reservas.localhost:3184';
const VENTA = '3f2b8c1e-5d4a-4b6c-9e7f-1a2b3c4d5e6f';
const COMPRA = `${ALUMNA}/compra/${VENTA}`;

const UN_COBRO = {
  ref: 'sim-tarjeta-1',
  kind: 'cobro',
  amountCents: 210000,
  status: 'pendiente',
  paymentId: 'p1',
  refundId: null,
  estadoPago: 'pendiente',
  estadoReembolso: null,
  updatedAt: new Date('2026-12-20T15:00:00Z'),
};

/** La página con su `?volver=` (o sin él). Los botones salen como un renglón con la dirección a la que regresarían. */
const abrir = (volver?: string | string[]) =>
  Page({ params: Promise.resolve({ ref: UN_COBRO.ref }), searchParams: Promise.resolve(volver === undefined ? {} : { volver }) });

// T0, paso 4: la pasarela de prueba regresa a la compra de la alumna, como la de verdad (`volverA`), y a ninguna otra parte.
describe('a dónde regresa la pasarela de prueba', () => {
  it('a la misma dirección de la compra, sin agregar nada (como Conekta con `success_url`)', () => {
    // La que da `direccionDeCompra`, que ya trae «volvió de pagar».
    const deLaCompra = direccionDeCompra(VENTA, { ALUMNA_HOST: 'reservas.localhost:3184' });
    expect(deLaCompra).toBe(`${COMPRA}?volvio=1`);
    expect(volverDeLaPasarela(deLaCompra, ALUMNA)).toBe(deLaCompra);
    // Sin consulta, sin consulta: la pasarela de prueba no inventa el «volvió».
    expect(volverDeLaPasarela(COMPRA, ALUMNA)).toBe(COMPRA);
    // La consulta viaja tal cual; el ancla no.
    expect(volverDeLaPasarela(`${COMPRA}?volvio=1&x=1#y`, ALUMNA)).toBe(`${COMPRA}?volvio=1&x=1`);
    expect(volverDeLaPasarela(`${ALUMNA}/compra/${VENTA.toUpperCase()}`, ALUMNA)).toBe(`${ALUMNA}/compra/${VENTA.toUpperCase()}`);
  });

  it('nada que no sea la compra de la alumna', () => {
    for (const otra of [
      `http://localhost:3184/compra/${VENTA}`, // el panel
      `https://reservas.localhost:3184/compra/${VENTA}`, // otro esquema
      `http://reservas.localhost:3185/compra/${VENTA}`, // otro puerto
      `https://malo.example/compra/${VENTA}`,
      `${ALUMNA}/compra/no-es-uuid`,
      `${ALUMNA}/compra/${VENTA}/otra`,
      `${ALUMNA}/cuenta`,
      `${ALUMNA}//malo.example/compra/${VENTA}`,
      `javascript:alert(1)//${ALUMNA}/compra/${VENTA}`,
      `/compra/${VENTA}`,
      '',
    ]) {
      expect(volverDeLaPasarela(otra, ALUMNA), otra).toBeNull();
    }
    expect(volverDeLaPasarela(undefined, ALUMNA)).toBeNull();
    expect(volverDeLaPasarela([COMPRA, COMPRA], ALUMNA)).toBeNull();
  });

  it('solo tras pagar, rechazar el intento o vencer, y si la acción se hizo', () => {
    expect([...ACCIONES_QUE_VUELVEN].sort()).toEqual(['pagar', 'rechazar_intento', 'vencer']);
    const volverA = `${COMPRA}?volvio=1`;
    for (const a of ACCIONES_SIMULADO) {
      expect(adondeVolver(a, 200, volverA), a).toBe(ACCIONES_QUE_VUELVEN.includes(a) ? volverA : null);
    }
    // La acción no se hizo (no existe, no va con ese cobro, el simulado apagado): se queda a enseñar la respuesta.
    for (const status of [400, 404, 409, 500]) expect(adondeVolver('pagar', status, volverA)).toBeNull();
    // Sin una dirección permitida, se queda.
    expect(adondeVolver('pagar', 200, null)).toBeNull();
  });
});

describe('/dev/pasarela/[ref]?volver=', () => {
  beforeEach(() => {
    conductor.value = {};
    cargo.value = UN_COBRO;
    vi.stubEnv('ALUMNA_HOST', 'reservas.localhost:3184');
  });
  afterEach(() => vi.unstubAllEnvs());

  it('le da a los botones la compra de la alumna', async () => {
    const html = renderToStaticMarkup(await abrir(`${COMPRA}?volvio=1`));
    expect(html).toContain(`data-volver="${COMPRA}?volvio=1"`);
  });

  it('otra dirección se ignora: los botones no regresan a ninguna parte', async () => {
    for (const volver of [`http://localhost:3184/compra/${VENTA}`, 'https://malo.example/', [COMPRA, COMPRA]]) {
      const html = renderToStaticMarkup(await abrir(volver));
      expect(html).not.toContain('data-volver');
    }
    expect(renderToStaticMarkup(await abrir())).not.toContain('data-volver');
  });

  it('en producción sigue sin existir, aunque traiga a dónde volver', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    await expect(abrir(COMPRA)).rejects.toThrow('NEXT_NOT_FOUND');
  });
});
