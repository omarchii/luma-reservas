import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

/*
 * Alumna nueva, lo apartado (H del dibujo de lo apartado de Alumnas, aprobado el 2026-12-12): el paso único mientras da de
 * alta. Sin navegador no corre ningún efecto: lo leído y el «guardando» se ponen aquí.
 */
vi.mock('@/app/panel/alumnas/actions', () => ({ alumnaPorCorreoAction: vi.fn(), darDeAltaAction: vi.fn(), paquetesParaVenderAction: vi.fn(() => new Promise(() => {})) }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), replace: vi.fn(), push: vi.fn(), back: vi.fn() }) }));
// Quien no puede vender ni dar cortesía: un solo paso (`vende` falso).
// Siempre el mismo objeto: la hoja guarda lo leído y lo compara.
vi.mock('@/components/panel/use-lectura', () => {
  const leido = { tipo: 'lista', datos: { paquetes: [], puede: { vender: false, cortesia: false } } };
  return { useLectura: vi.fn(() => leido) };
});
vi.mock('react', async (original) => {
  const r = await original<typeof import('react')>();
  return { ...r, useTransition: vi.fn(r.useTransition) };
});

import { useTransition } from 'react';
import { PasosAlta } from '@/components/panel/alumnas/pasos-alta';

const nada = () => {};

describe('Alumna nueva, el paso único', () => {
  it('con sus datos: «Darla de alta» y sin «Cancelar» (sale con la ✕: D-69; crítica 1, 2026-12-15), sin puntitos', () => {
    const html = renderToStaticMarkup(<PasosAlta alCrear={nada} cerrar={nada} />);
    expect(html).toContain('Darla de alta');
    expect(html).not.toContain('Cancelar');
    expect(html.match(/<button/g)).toHaveLength(1); // solo «Darla de alta»
    expect(html).not.toContain('aria-label="Paso 1');
  });
  it('dándola de alta: «Dándola de alta…» y sin «Cancelar»', () => {
    vi.mocked(useTransition).mockReturnValue([true, () => {}]);
    let html: string;
    try {
      html = renderToStaticMarkup(<PasosAlta alCrear={nada} cerrar={nada} />);
    } finally {
      vi.mocked(useTransition).mockRestore();
    }
    expect(html).toContain('Dándola de alta…');
    expect(html).not.toContain('Cancelar');
  });
});
