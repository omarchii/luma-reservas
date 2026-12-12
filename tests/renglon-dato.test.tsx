import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { buttonVariants } from '@/components/ui/button';
import { LIGA, RENGLONES, RenglonDato, TITULO_TARJETA } from '@/components/kit/renglon-dato';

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

  it('un correo largo en la etiqueta, el título o el apoyo se parte en vez de salirse: la columna entera lo permite', () => {
    const html = renderToStaticMarkup(<RenglonDato etiqueta="Correo" titulo="Ana" apoyo="ana.maria.lopez@prueba.mx" />);
    expect(html).toMatch(/<span class="[^"]*\bmin-w-0\b[^"]*\[overflow-wrap:anywhere\][^"]*"><span[^>]*>Correo/);
  });

  it('no acepta ícono y foto a la vez', () => {
    // @ts-expect-error: icono e inicio son uno u otro.
    const ambos = <RenglonDato icono={<svg />} inicio={<span data-foto="" />} titulo="x" />;
    expect(ambos).toBeTruthy();
  });
});

describe('RENGLONES y TITULO_TARJETA', () => {
  it('sin línea bajo el título de la tarjeta, sea h2 o h3', () => {
    expect(RENGLONES.split(' ')).toContain('[&>*+*]:border-t');
    expect(RENGLONES.split(' ')).toContain('[&>:is(h2,h3)+*]:border-t-0');
  });

  it('el título va en Outfit aunque sea un h2 (globals.css le pone Young Serif)', () => {
    expect(TITULO_TARJETA.split(' ')).toContain('font-sans');
  });
});

describe('LIGA', () => {
  it('sin raya en celular y tableta, ni al tocarla (D-61): solo sale en computadora, al pasar el ratón', () => {
    for (const liga of [LIGA, buttonVariants({ variant: 'link' })]) {
      expect(liga.split(' ').filter((c) => /(^|:)!?underline$/.test(c))).toEqual(['lg:not-disabled:not-aria-busy:hover:underline']);
    }
  });
  it('se ve igual que la liga de Button (variant="link"): letra, raya, color, apagado y al apretar', () => {
    const boton = buttonVariants({ variant: 'link' });
    for (const clase of [
      'min-h-11',
      'text-ink',
      'decoration-(--line-2)',
      'decoration-1',
      'underline-offset-4',
      'not-disabled:not-aria-busy:hover:text-em',
      'lg:not-disabled:not-aria-busy:hover:underline',
      'disabled:not-aria-busy:opacity-50',
      'aria-disabled:not-aria-busy:opacity-50',
      'not-disabled:not-aria-busy:active:opacity-60',
    ]) {
      expect(LIGA.split(' ')).toContain(clase);
      expect(boton.split(' ')).toContain(clase);
    }
  });

  it('se encoge si no cabe y su ícono es de 20 y no se encoge, como en Button', () => {
    const boton = buttonVariants({ variant: 'link' }).split(' ');
    expect(LIGA.split(' ')).not.toContain('flex-none');
    for (const clase of ['[&_svg]:shrink-0', "[&_svg:not([class*='size-'])]:size-5"]) {
      expect(LIGA.split(' ')).toContain(clase);
      expect(boton).toContain(clase);
    }
  });
});
