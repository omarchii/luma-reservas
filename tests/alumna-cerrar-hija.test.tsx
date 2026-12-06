import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CerrarHija } from '@/components/alumna/cerrar-hija';
import { CuentaCabeza } from '@/components/alumna/cuenta/cabeza';
import { EscribenosVista } from '@/components/alumna/escribenos/vista';
import { TOPICS } from '@/lib/alumna/escribenos';

// D-32 (2026-12-06): una página hija que es una vuelta hacia atrás lleva la ✕ en el lugar de la campana, y es su única
// salida. Las páginas enteras se prueban en el navegador (`tests/e2e/cerrar-hija.alumna.ts`); aquí, la pieza.

/** Las ligas con ese nombre accesible y a dónde llevan. */
const ligas = (html: string, nombre: string) => [...html.matchAll(new RegExp(`<a [^>]*aria-label="${nombre}"[^>]*>`, 'g'))].map((m) => /href="([^"]+)"/.exec(m[0])?.[1]);

describe('la ✕ de las páginas hijas', () => {
  it('es una liga a la madre, del tamaño de la campana, con la ✕ de 16 px y trazo 2', () => {
    const html = renderToStaticMarkup(<CerrarHija href="/cuenta" nombre="Cuenta" />);
    expect(ligas(html, 'Regresar a Cuenta')).toEqual(['/cuenta']);
    // `.camp`: 44 px, blanca con la sombra de tarjeta.
    expect(html).toContain('size-11');
    expect(html).toContain('bg-(--a-card)');
    expect(html).toContain('shadow-(--a-card-shadow)');
    expect(html).toContain('lucide-x');
    expect(html).toContain('stroke-width="2"');
    expect(html).toContain('size-4');
  });

  it('en la cabeza de la cuenta: una ✕ por ancho, sin campana ni el círculo de «Regresar» con flecha', () => {
    const html = renderToStaticMarkup(<CuentaCabeza et="Mis datos" titulo="Mis datos" regresa={{ href: '/cuenta', nombre: 'Cuenta' }} />);
    // Celular (en la cabecera, `lg:hidden`) y computadora (al final del renglón del título, `hidden lg:grid`).
    expect(ligas(html, 'Regresar a Cuenta')).toEqual(['/cuenta', '/cuenta']);
    expect(html).toContain('hidden lg:grid');
    expect(html).not.toContain('Tus avisos');
    expect(html).not.toContain('lucide-chevron-left');
    // Las migas de computadora se quedan.
    expect(html).toMatch(/<a [^>]*href="\/cuenta"[^>]*><span>Cuenta<\/span><\/a> · Mis datos/);
  });

  it('Tu salud regresa a Mis datos', () => {
    const html = renderToStaticMarkup(<CuentaCabeza et="Tu salud" titulo="Tu salud" regresa={{ href: '/cuenta/datos', nombre: 'Mis datos' }} />);
    expect(ligas(html, 'Regresar a Mis datos')).toEqual(['/cuenta/datos', '/cuenta/datos']);
  });

  it('Escríbenos: la ✕ a Tu cuenta y sin campana', () => {
    const topics = TOPICS.map((t) => ({ ...t, message: 'Hola. ', whatsappUrl: null, hints: [] }));
    const html = renderToStaticMarkup(<EscribenosVista e={{ horario: [], telefono: null, whatsapp: null, donde: null, topics }} />);
    expect(ligas(html, 'Regresar a Cuenta')).toEqual(['/cuenta', '/cuenta']);
    expect(html).not.toContain('Tus avisos');
  });
});
