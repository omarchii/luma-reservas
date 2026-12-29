import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MasContenido } from '@/components/shell/more-sheet';
import { PARTES } from '@/components/shell/nav-items';

const persona = { name: 'Ximena', role: 'Gerencia', photoUrl: null };
const partes = PARTES.filter((p) => ['/panel/reportes', '/panel/ajustes', '/panel/cuenta'].includes(p.href));

describe('«Más»', () => {
  const html = renderToStaticMarkup(
    <MasContenido partes={partes} pathname="/panel" person={persona} alElegir={() => {}} alCerrarSesion={() => {}} saliendo={false} />,
  );

  it('lleva tu cuenta arriba, una sola vez', () => {
    // `next/link` pinta lo que le pasas y al final el `href` (link.js: `...restProps, ...childProps`).
    expect(html).toMatch(/<a[^>]*aria-label="Ximena, Tu cuenta"[^>]*href="\/panel\/cuenta"/);
    expect(html.match(/href="\/panel\/cuenta"/g)).toHaveLength(1);
    expect(html).toContain('Gerencia · Tu cuenta');
  });

  it('lo que no cabe en la barra, «Ver mi página» en otra pestaña y «Cerrar sesión»', () => {
    expect(html).toMatch(/<a[^>]*href="\/panel\/ajustes"/);
    expect(html).toMatch(/<a[^>]*target="_blank"[^>]*>[\s\S]*Ver mi página/);
    expect(html).toMatch(/<button[^>]*>[\s\S]*Cerrar sesión/);
    expect(html).toMatch(/<a[^>]*href="\/panel\/reportes"/);
    expect(html.indexOf('Reportes')).toBeLessThan(html.indexOf('Ajustes'));
    expect(html.indexOf('Ajustes')).toBeLessThan(html.indexOf('Ver mi página'));
    expect(html.indexOf('Ver mi página')).toBeLessThan(html.indexOf('Cerrar sesión'));
  });

  it('la línea entre renglones es recta: ningún renglón de la tarjeta lleva esquinas redondas', () => {
    const tarjeta = html.slice(html.indexOf('[&amp;&gt;*+*]:border-t'));
    expect(tarjeta.match(/<div>(?=<(a|button)\b)/g)).toHaveLength(partes.filter((p) => p.parte !== 'cuenta').length + 2);
  });

  it('lo elegido va en arena', () => {
    const enAjustes = renderToStaticMarkup(
      <MasContenido partes={partes} pathname="/panel/ajustes/estudio" person={persona} alElegir={() => {}} alCerrarSesion={() => {}} saliendo={false} />,
    );
    expect(enAjustes).toMatch(/<a[^>]*aria-current="page"[^>]*href="\/panel\/ajustes"[^>]*>[\s\S]*?bg-arena/);
    expect(html).not.toContain('aria-current');
  });

  it('mientras sale, el botón dice «Cerrando sesión…» y no se puede volver a tocar', () => {
    const saliendo = renderToStaticMarkup(
      <MasContenido partes={partes} pathname="/panel" person={persona} alElegir={() => {}} alCerrarSesion={() => {}} saliendo />,
    );
    expect(saliendo).toMatch(/<button[^>]*disabled=""[^>]*>[\s\S]*Cerrando sesión…/);
  });
});
