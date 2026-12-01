import { describe, expect, it } from 'vitest';
import { inAppBrowser } from '@/lib/alumna/in-app';
import { safeReturn } from '@/lib/alumna/safe-return';

describe('a dónde regresar al terminar de entrar', () => {
  it.each(['/clase/8f0c2a', '/mis-clases', '/paquetes?ver=12', '/'])('acepta %s', (path) => {
    expect(safeReturn(path)).toBe(path);
  });

  it.each([undefined, null, '', 'clase/1', '//otro.mx', 'https://otro.mx', '/\\otro.mx', '/ir?a=https://otro.mx', '/entrar', '/entrar?volver=/', '/api/alumna/auth/ok', '/alumna/entrar', '/panel', '/_next/x'])(
    '%j lleva al horario',
    (path) => {
      expect(safeReturn(path)).toBe('/');
    },
  );

  // El navegador borra tabuladores y saltos de línea de una dirección: «/\t/otro.mx» acabaría en «//otro.mx».
  it.each(['/\t/otro.mx', '/\n/otro.mx', '/\r/otro.mx', ' //otro.mx', '/\u0000/otro.mx'])('%j lleva al horario', (path) => {
    expect(safeReturn(path)).toBe('/');
  });
});

describe('dentro de Instagram o Facebook', () => {
  it('reconoce el navegador de Instagram', () => {
    expect(inAppBrowser('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22B83 Instagram 356.0.0.24.108 (iPhone16,2; iOS 18_1; es_MX)')).toBe('instagram');
  });

  it('reconoce el de Facebook', () => {
    expect(inAppBrowser('Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/130.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/489.0.0.66.81;]')).toBe('facebook');
    expect(inAppBrowser('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22B83 [FBAN/FBIOS;FBAV/489.0.0;]')).toBe('facebook');
  });

  it('Safari y Chrome no lo son', () => {
    expect(inAppBrowser('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1')).toBeNull();
    expect(inAppBrowser('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36')).toBeNull();
    expect(inAppBrowser('')).toBeNull();
  });
});
