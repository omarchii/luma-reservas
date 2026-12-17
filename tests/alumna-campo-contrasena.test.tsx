import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CampoContrasena } from '@/components/alumna/campo-contrasena';

const html = (p: Partial<Parameters<typeof CampoContrasena>[0]> = {}) =>
  renderToStaticMarkup(<CampoContrasena id="pw" label="Tu contraseña" value="" onChange={() => {}} autoComplete="current-password" ve={false} onVe={() => {}} {...p} />);

describe('CampoContrasena', () => {
  it('oculta, con su autocompletar, tope de 128 y el ojo «Ver la contraseña»', () => {
    const h = html();
    expect(h).toContain('type="password"');
    // `renderToStaticMarkup` deja estos dos como se escriben en React (el navegador no distingue mayúsculas en HTML).
    expect(h).toContain('autoComplete="current-password"');
    expect(h).toContain('maxLength="128"');
    expect(h).toContain('aria-label="Ver la contraseña"');
    expect(h).toContain('aria-pressed="false"');
  });

  it('con el ojo apretado se ve, y el botón dice «Ocultar la contraseña»', () => {
    const h = html({ ve: true });
    expect(h).toContain('type="text"');
    expect(h).toContain('aria-label="Ocultar la contraseña"');
    expect(h).toContain('aria-pressed="true"');
  });

  it('sin `onVe` no hay ojo (el segundo campo)', () => {
    expect(html({ onVe: undefined })).not.toContain('aria-pressed');
  });

  it('con error: campo marcado y el texto ligado', () => {
    const h = html({ error: 'Muy corta: pon 8 caracteres o más.' });
    expect(h).toContain('aria-invalid="true"');
    expect(h).toContain('aria-describedby="pw-error"');
    expect(h).toContain('Muy corta: pon 8 caracteres o más.');
    // Tierra con el puntero encima solo sin el foco (`.error:not(:focus-within)`): con el foco, el aro carbón.
    expect(h).toContain('hover:not-focus-within:border-em');
    expect(h).not.toMatch(/(?<![\w-])hover:border-em/);
  });

  it('sin etiqueta (la hoja con el teclado y un error, `k-s4a`): sale de la vista y sigue para el lector de pantalla', () => {
    const h = html({ sinEtiqueta: true });
    expect(h).toMatch(/<label for="pw" class="[^"]*\bsr-only\b[^"]*"><span[^>]*>Tu contraseña<\/span><\/label>/);
    expect(html()).not.toContain('sr-only');
  });
});
