import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { buttonVariants } from '@/components/ui/button';
import { LIGA, RenglonDato } from '@/components/kit/renglon-dato';

describe('RenglonDato', () => {
  it('lleva el ícono escondido al lector, el título, su apoyo y la acción, en ese orden', () => {
    const html = renderToStaticMarkup(
      <RenglonDato icono={<svg data-i="" />} titulo="Contraseña" apoyo="La cambiaste el 3 nov" accion={<button type="button">Cambiar</button>} />,
    );
    expect(html).toMatch(/<span aria-hidden="true"[^>]*><svg data-i=""/);
    expect(html.indexOf('Contraseña')).toBeLessThan(html.indexOf('La cambiaste'));
    expect(html.indexOf('La cambiaste')).toBeLessThan(html.indexOf('Cambiar</button>'));
  });

  it('sin ícono va lo de inicio (una foto), la etiqueta arriba del título y lo de abajo al final del texto', () => {
    const html = renderToStaticMarkup(
      <RenglonDato inicio={<img alt="" src="/f.webp" />} etiqueta="Correo" titulo="ana@prueba.mx" abajo={<button type="button">Corregir</button>} />,
    );
    expect(html).not.toContain('aria-hidden');
    expect(html.indexOf('Correo')).toBeLessThan(html.indexOf('ana@prueba.mx'));
    expect(html.indexOf('ana@prueba.mx')).toBeLessThan(html.indexOf('Corregir'));
  });
});

describe('LIGA', () => {
  it('se ve igual que la liga de Button (variant="link"): letra, raya, color, apagado y al apretar', () => {
    const boton = buttonVariants({ variant: 'link' });
    for (const clase of [
      'min-h-11',
      'text-ink',
      'underline',
      'decoration-(--line-2)',
      'decoration-1',
      'underline-offset-4',
      'not-disabled:not-aria-busy:hover:text-em',
      'lg:no-underline',
      'lg:not-disabled:not-aria-busy:hover:underline',
      'disabled:not-aria-busy:opacity-50',
      'aria-disabled:not-aria-busy:opacity-50',
      'not-disabled:not-aria-busy:active:opacity-60',
    ]) {
      expect(LIGA.split(' ')).toContain(clase);
      expect(boton.split(' ')).toContain(clase);
    }
  });
});
