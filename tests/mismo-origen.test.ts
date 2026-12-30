import { describe, expect, it } from 'vitest';
import { esDeEstaPagina } from '@/lib/mismo-origen';

describe('esDeEstaPagina', () => {
  const es = (h: Record<string, string>) => esDeEstaPagina(new Headers(h));

  it('sí, desde la misma dirección', () => {
    expect(es({ host: 'panel.mx', origin: 'https://panel.mx', 'sec-fetch-site': 'same-origin' })).toBe(true);
    // Un navegador que no manda Sec-Fetch-Site.
    expect(es({ host: 'localhost:3000', origin: 'http://localhost:3000' })).toBe(true);
    // Detrás de Railway, la dirección de verdad.
    expect(es({ host: 'interno:8080', 'x-forwarded-host': 'panel.mx', origin: 'https://panel.mx' })).toBe(true);
    expect(es({ host: 'panel.mx', 'sec-fetch-site': 'same-origin' })).toBe(true);
  });

  it.each([
    ['otro sitio', { host: 'panel.mx', origin: 'https://otro.mx' }],
    ['otro sitio, según el navegador', { host: 'panel.mx', origin: 'https://panel.mx', 'sec-fetch-site': 'cross-site' }],
    ['la app de la alumna', { host: 'panel.mx', origin: 'https://reservas.panel.mx', 'sec-fetch-site': 'same-site' }],
    ['otro puerto', { host: 'localhost:3000', origin: 'http://localhost:4000' }],
    ['un origen oculto', { host: 'panel.mx', origin: 'null' }],
    ['escrita a mano en la barra', { host: 'panel.mx', 'sec-fetch-site': 'none' }],
    ['no dice de dónde viene', { host: 'panel.mx' }],
  ])('no: %s', (_, h) => expect(es(h)).toBe(false));
});
