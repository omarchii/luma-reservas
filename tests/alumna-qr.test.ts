import { describe, expect, it } from 'vitest';
import { qrSvg } from '@/lib/alumna/qr';

describe('el código QR', () => {
  const url = 'https://reservas.lumapilates.mx/instalar';

  it('es un SVG con nombre accesible y sin colores escritos a mano', () => {
    const svg = qrSvg(url);
    expect(svg.startsWith('<svg')).toBe(true);
    expect(svg).toContain('role="img"');
    expect(svg).toContain('aria-label="Código QR para abrir LÜMA en tu celular"');
    expect(svg).not.toMatch(/#[0-9a-f]{3,8}/i);
    expect(svg).not.toContain('rgb(');
    expect(svg).toContain('currentColor');
  });

  it('da siempre lo mismo para la misma dirección', () => {
    expect(qrSvg(url)).toBe(qrSvg(url));
    expect(qrSvg(url)).not.toBe(qrSvg('https://reservas.lumapilates.mx/otra'));
  });
});
