import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

/*
 * Las hojas de minutos y de formas de «Cobro en línea» llevan el título a todo lo ancho (`p16cob`: la ✕ a la altura del
 * ícono, sin apartar el título). Lo hacen con un selector que entra a la `Sheet` del kit: si la `Sheet` cambia cómo arma
 * el ícono o el hueco de la ✕, esta prueba avisa.
 */
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {} }) }));
vi.mock('@/app/panel/ajustes/politicas/actions-cobro', () => ({ cambiarCobroEnLineaAction: vi.fn(), guardarMinutosApartadoAction: vi.fn(), cobroEnLineaAction: vi.fn() }));
vi.mock('@/app/panel/ajustes/actions', () => ({ cambiarReglaAction: vi.fn(), vistaPreviaReglaAction: vi.fn(), avisarCambioReglaAction: vi.fn() }));
// La hoja sale en un portal, que sin navegador no se pinta: se pinta lo que se le pasa a la `Sheet` (la clase y la ✕).
vi.mock('@/components/panel/hoja-d33', async (original) => {
  const d33 = await original<typeof import('@/components/panel/hoja-d33')>();
  return {
    ...d33,
    HojaD33: ({ open, titulo, sinSalida, className }: Parameters<typeof d33.HojaD33>[0]) =>
      open ? <section data-clase={className ?? ''} data-sin-salida={sinSalida || undefined}>{titulo}</section> : null,
  };
});
const { HojaFormas, HojaMinutos, HojaPregunta } = await import('@/app/panel/ajustes/politicas/hojas-cobro');

const SELECTOR = '[&amp;_div:has(&gt;[data-icono])]:px-0';
const nada = () => {};

describe('el título a todo lo ancho en las hojas con ✕ de «Cobro en línea»', () => {
  it('minutos (pago y lugar) y formas llevan la clase; la pregunta del interruptor (sin ✕) no', () => {
    for (const h of [
      <HojaMinutos key="c" cual="cobro" hoy={30} otro={10} open onOpenChange={nada} />,
      <HojaMinutos key="l" cual="lugar" hoy={10} otro={30} open onOpenChange={nada} />,
      <HojaFormas key="f" hoy={['tarjeta']} ofrece={['tarjeta', 'apple_pay']} open onOpenChange={nada} />,
    ]) {
      const html = renderToStaticMarkup(h);
      expect(html).toContain(`data-clase="${SELECTOR}"`);
      expect(html).toContain('data-sin-salida');
    }
    expect(renderToStaticMarkup(<HojaPregunta encender cobro={30} lugar={10} open onOpenChange={nada} />)).not.toContain(SELECTOR);
  });
  it('la `Sheet` del kit sigue como la supone el selector: el ícono con `data-icono`, hijo directo del bloque que se aparta de la ✕', () => {
    const kit = readFileSync('src/components/kit/sheet.tsx', 'utf8');
    expect(kit).toMatch(/<div className=\{cn\([^)]*sinSalida && \(alCentro \? 'px-9' : 'pr-9'\)\)\}>\s*(?:\{\/\*[\s\S]*?\*\/\}\s*)?\{icon \? \(\s*<span aria-hidden data-icono=""/);
  });
});
