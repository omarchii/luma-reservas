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

  it('su resumen sale del HTML, así que cambia si la página o la dirección de su letra cambian', () => {
    expect(OFFLINE_HASH).toBe(createHash('sha256').update(OFFLINE_HTML).digest('hex').slice(0, 8));
    expect(createHash('sha256').update(OFFLINE_HTML.replace(OFFLINE_FONT, '/otra.woff2')).digest('hex').slice(0, 8)).not.toBe(OFFLINE_HASH);
  });
});
