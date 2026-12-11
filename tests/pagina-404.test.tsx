import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import NotFoundAlumna from '@/app/alumna/not-found';
import NotFoundPanel from '@/app/not-found';

// Una 404 por lado (D-60): la de la alumna lleva al horario y a Escríbenos; la del equipo, al inicio.
describe('la página que no existe', () => {
  it.each([
    ['la de la alumna', NotFoundAlumna],
    ['la del panel', NotFoundPanel],
  ])('%s: «LÜMA» arriba, el título y el texto', (_, Pagina) => {
    const html = renderToStaticMarkup(<Pagina />);
    expect(html).toMatch(/<header[^>]*>.*LÜMA.*<\/header>/);
    expect(html).toContain('Uy, aquí no hay nada.');
    expect(html).toContain('Puede que la liga esté incompleta o que la página ya no exista.');
  });

  it('la alumna va al horario, o a Escríbenos', () => {
    const html = renderToStaticMarkup(<NotFoundAlumna />);
    expect(html).toMatch(/<a[^>]*href="\/"[^>]*>Ir al horario<\/a>/);
    expect(html).toMatch(/<a[^>]*href="\/escribenos"[^>]*><span>Escríbenos<\/span><\/a>/);
    expect(html).not.toContain('Ir al inicio');
  });

  it('el equipo va al inicio, sin Escríbenos', () => {
    const html = renderToStaticMarkup(<NotFoundPanel />);
    expect(html).toMatch(/<a[^>]*href="\/"[^>]*>Ir al inicio<\/a>/);
    expect(html).not.toContain('Escríbenos');
    expect(html).not.toContain('horario');
  });
});
