import QRCode from 'qrcode';
import { describe, expect, it } from 'vitest';
import { qrSvg } from '@/lib/alumna/qr';

describe('el código QR', () => {
  const url = 'https://reservas.lumapilates.mx/instalar';
  const label = 'Código QR para abrir LÜMA en tu celular';

  it('es un SVG con el nombre accesible que se le da y sin colores escritos a mano', () => {
    const svg = qrSvg(url, label);
    expect(svg.startsWith('<svg')).toBe(true);
    expect(svg).toContain('role="img"');
    expect(svg).toContain(`aria-label="${label}"`);
    expect(svg).not.toMatch(/#[0-9a-f]{3,8}/i);
    expect(svg).not.toContain('rgb(');
    expect(svg).toContain('currentColor');
  });

  it('da siempre lo mismo para la misma dirección', () => {
    expect(qrSvg(url, label)).toBe(qrSvg(url, label));
    expect(qrSvg(url, label)).not.toBe(qrSvg('https://reservas.lumapilates.mx/otra', label));
  });

  it('junta los módulos oscuros seguidos: menos trazos que módulos y los mismos cuadros', () => {
    const { modules } = QRCode.create(url, { errorCorrectionLevel: 'M' });
    const oscuros = modules.data.reduce((n, m) => n + (m ? 1 : 0), 0);
    const svg = qrSvg(url, label);
    const d = /<path d="([^"]+)"/.exec(svg)![1];
    expect(d.match(/M/g)!.length).toBeLessThan(oscuros);
    // La suma de lo largo de cada trazo es la cantidad de módulos oscuros.
    const area = [...d.matchAll(/h(\d+)v1/g)].reduce((n, m) => n + Number(m[1]), 0);
    expect(area).toBe(oscuros);
    // Margen de 4 módulos a cada lado.
    expect(svg).toContain(`viewBox="0 0 ${modules.size + 8} ${modules.size + 8}"`);
  });
});
