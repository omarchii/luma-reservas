import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { EmptyState } from '@/components/kit/empty-state';
import { NoAccess } from '@/components/shell/no-access';

describe('sin acceso', () => {
  it('es la misma página en todo el panel: título de página, la frase y «Ir a Inicio»', () => {
    const html = renderToStaticMarkup(<NoAccess />);
    expect(html).toMatch(/<h1[^>]*>Esta parte no está en tu cuenta<\/h1>/);
    expect(html).toContain('Si la necesitas para tu trabajo, pídesela a Gerencia.');
    expect(html).toMatch(/<a[^>]*href="\/panel"[^>]*>Ir a Inicio<\/a>/);
    expect(html).toContain('shadow-card');
  });

  it('cambia el texto y a dónde lleva (Mi perfil para Gerencia)', () => {
    const html = renderToStaticMarkup(<NoAccess titulo="Mi perfil es de las coaches" texto="La ficha de cada quien la cambias tú, en Equipo." ir={{ href: '/panel/equipo', etiqueta: 'Ir a Equipo' }} />);
    expect(html).toMatch(/<a[^>]*href="\/panel\/equipo"[^>]*>Ir a Equipo<\/a>/);
  });

  it('dentro de una tarjeta, el arco va en marfil y sin sombra, sin bajar el título', () => {
    const html = renderToStaticMarkup(<EmptyState enTarjeta icon={<svg />} title="Todo en calma" />);
    expect(html).toContain('bg-background');
    expect(html).not.toContain('shadow-card');
    expect(html).toMatch(/<h2[^>]*>Todo en calma<\/h2>/);
  });

  it('sin arco, el ícono suelto', () => {
    const html = renderToStaticMarkup(<EmptyState sinArco icon={<svg />} title="No se pudieron cargar" />);
    expect(html).not.toContain('h-24');
    expect(html).toMatch(/<span aria-hidden="true" class="[^"]*\[&amp;_svg\]:size-\[2\.125rem\][^"]*"><svg><\/svg><\/span>/);
  });
});
