import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { alumnaHost } from '@/lib/alumna/host';

// La 404 de la raíz pinta la de su lado por la dirección de la petición (D-60): Next la dibuja como página normal (HTML
// completo y 404) cuando ninguna ruta coincide, también por la dirección de la alumna.
const state = vi.hoisted(() => ({ host: 'panel.lumapilates.mx' }));
vi.mock('next/headers', () => ({ headers: async () => new Headers({ host: state.host }) }));
// La guarda no pinta nada; aquí deja una marca para saber si va puesta.
vi.mock('@/components/alumna/compra/guarda-compra', () => ({ GuardaCompra: () => <i data-guarda-compra /> }));

const { default: NotFoundRaiz } = await import('@/app/not-found');
const { default: NotFoundAlumna } = await import('@/app/alumna/not-found');

const raiz = async () => renderToStaticMarkup(await NotFoundRaiz());
beforeEach(() => {
  state.host = 'panel.lumapilates.mx';
});

describe('la página que no existe', () => {
  it.each([
    ['la de la alumna', () => renderToStaticMarkup(<NotFoundAlumna />)],
    ['la de la raíz por la dirección de la alumna', () => ((state.host = alumnaHost()), raiz())],
    ['la del panel', raiz],
  ])('%s: «LÜMA» arriba, el título y el texto', async (_, pintar) => {
    const html = await pintar();
    expect(html).toMatch(/<header[^>]*>.*LÜMA.*<\/header>/);
    expect(html).toContain('Página no encontrada');
    expect(html).toContain('Uy, aquí no hay nada.');
    expect(html).toContain('Puede que la liga esté incompleta o que la página ya no exista.');
  });

  it('la alumna va al horario, o a Escríbenos', () => {
    const html = renderToStaticMarkup(<NotFoundAlumna />);
    expect(html).toMatch(/<a[^>]*href="\/"[^>]*>Ir al horario<\/a>/);
    expect(html).toMatch(/<a[^>]*href="\/escribenos"[^>]*><span>Escríbenos<\/span><\/a>/);
    expect(html).not.toContain('Ir al inicio');
  });

  it('por la dirección de la alumna, la raíz pinta la de la alumna, con su marco (letra de 17 y 560 al centro)', async () => {
    state.host = alumnaHost();
    const html = await raiz();
    // La letra de 17 es --a-l-txt (C7: baja un paso bajo 430); `data-a-marco` lleva el zoom del monitor grande (PC3).
    expect(html).toMatch(/<div data-alumna="true" data-a-marco="true" class="[^"]*text-\(length:--a-l-txt\)[^"]*max-lg:max-w-\[560px\]/);
    expect(html).toContain('min-h-(--a-alto,100dvh)');
    expect(html).toMatch(/<a[^>]*href="\/"[^>]*>Ir al horario<\/a>/);
    expect(html).toMatch(/<a[^>]*href="\/escribenos"[^>]*><span>Escríbenos<\/span><\/a>/);
    expect(html).not.toContain('Ir al inicio');
  });

  it('en tableta, solo la de la alumna va en la columna de tableta (e-404-768); la del panel queda como estaba', async () => {
    const tableta = 'min-[600px]:max-lg:max-w-none';
    expect(renderToStaticMarkup(<NotFoundAlumna />)).toContain(tableta);
    expect(await raiz()).not.toContain(tableta);
  });

  // F1: `/compra/a/b` cae en la de la raíz con la CSP abierta a la pasarela; sin la guarda, «Ir al horario» la dejaba puesta.
  it('por la dirección de la alumna, la raíz lleva la guarda de la CSP de la compra; la del panel no', async () => {
    expect(await raiz()).not.toContain('data-guarda-compra');
    state.host = alumnaHost();
    expect(await raiz()).toContain('data-guarda-compra');
  });

  it('por la del panel (o sin dirección), el equipo va al inicio, sin Escríbenos', async () => {
    for (const host of ['panel.lumapilates.mx', '']) {
      state.host = host;
      const html = await raiz();
      expect(html).toMatch(/<a[^>]*href="\/"[^>]*>Ir al inicio<\/a>/);
      expect(html).not.toContain('Escríbenos');
      expect(html).not.toContain('horario');
      expect(html).not.toContain('data-alumna');
    }
  });
});
