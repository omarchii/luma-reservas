import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { OFFLINE_FONT, OFFLINE_HASH, OFFLINE_HTML } from '@/lib/alumna/offline-page';

describe('página «Sin conexión»', () => {
  it('trae el título, el texto, la letra Young Serif y volver a cargar la misma página', () => {
    expect(OFFLINE_HTML).toContain('<h1>Sin conexión.</h1>');
    expect(OFFLINE_HTML).toContain('Tus reservas están a salvo. Revisa tu internet y vuelve a intentar.');
    expect(OFFLINE_HTML).toContain(`@font-face { font-family: 'Young Serif'`);
    expect(OFFLINE_HTML).toContain(OFFLINE_FONT);
    expect(OFFLINE_HTML).toContain('<button type="button" onclick="location.reload()">Intentar de nuevo</button>');
    expect(OFFLINE_HTML).not.toContain('<em>');
  });

  it('trae «LÜMA» arriba y el ícono de sin señal dibujado dentro, sin pedir nada a la red (dibujo `sinconex`)', () => {
    expect(OFFLINE_HTML).toMatch(/<header>\s*<span class="marca">LÜMA<\/span>\s*<\/header>/);
    expect(OFFLINE_HTML).toMatch(/<span class="ico" aria-hidden="true"><svg viewBox="0 0 24 24"[^>]*><path d="M2\.5 8\.8[^"]+"\/><\/svg><\/span>/);
    // Lo único que pide es su letra: nada de imágenes ni hojas de estilo de fuera.
    expect(OFFLINE_HTML).not.toMatch(/<img|<link|url\((?!\/reservas\/fuentes\/)/);
  });

  it('los tamaños del dibujo: título de 30 en celular y 40 en computadora, texto de 18, sin tope que lo parta', () => {
    expect(OFFLINE_HTML).toMatch(/h1 \{[^}]*font: 400 30px\/1\.1/);
    expect(OFFLINE_HTML).toMatch(/@media \(min-width: 1024px\) \{[^@]*h1 \{ font-size: 40px; \}/);
    expect(OFFLINE_HTML).toMatch(/body \{[^}]*font: 400 18px\/1\.625/);
    expect(OFFLINE_HTML).not.toContain('22rem');
  });

  it('su resumen sale del HTML, así que cambia si la página o la dirección de su letra cambian', () => {
    expect(OFFLINE_HASH).toBe(createHash('sha256').update(OFFLINE_HTML).digest('hex').slice(0, 8));
    expect(createHash('sha256').update(OFFLINE_HTML.replace(OFFLINE_FONT, '/otra.woff2')).digest('hex').slice(0, 8)).not.toBe(OFFLINE_HASH);
  });
});
