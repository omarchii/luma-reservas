import { describe, expect, it } from 'vitest';
import { ALUMNA_AUTH_ERRORS } from '@/lib/alumna-auth';
import { authMessage, googleReturn } from '@/lib/alumna/auth-messages';
import { inAppBrowser } from '@/lib/alumna/in-app';
import { safeReturn } from '@/lib/alumna/safe-return';

describe('a dónde regresar al terminar de entrar', () => {
  it.each(['/clase/8f0c2a', '/mis-clases', '/paquetes?ver=12', '/'])('acepta %s', (path) => {
    expect(safeReturn(path)).toBe(path);
  });

  it.each([undefined, null, '', 'clase/1', '//otro.mx', 'https://otro.mx', '/\\otro.mx', '/ir?a=https://otro.mx', '/entrar', '/entrar?volver=/', '/api/alumna/auth/ok', '/alumna/entrar', '/panel', '/_next/x', '/sw.js', '/manifest.webmanifest', '/sin-conexion'])(
    '%j lleva al horario',
    (path) => {
      expect(safeReturn(path)).toBe('/');
    },
  );

  // El navegador borra tabuladores y saltos de línea de una dirección: «/\t/otro.mx» acabaría en «//otro.mx».
  it.each(['/\t/otro.mx', '/\n/otro.mx', '/\r/otro.mx', ' //otro.mx', '/\u0000/otro.mx'])('%j lleva al horario', (path) => {
    expect(safeReturn(path)).toBe('/');
  });

  // Se revisa la ruta como la resuelve el navegador: «.», «..» y «%2e%2e» no esconden lo cerrado ni sacan del sitio.
  it.each(['/./entrar', '/x/../entrar', '/x/%2e%2e/api/alumna/auth/ok', '/..//otro.mx', '/x/..//otro.mx', '/%2e%2e//otro.mx'])('%j lleva al horario', (path) => {
    expect(safeReturn(path)).toBe('/');
  });

  // /entrar?volver=/a&volver=/b llega como lista: no es una dirección, y no debe tumbar la página.
  it.each([[['/a', '/b']], [[]], [5], [{}], [true]])('%j (no es un texto) lleva al horario', (value) => {
    expect(safeReturn(value)).toBe('/');
  });

  it('regresa la ruta ya resuelta, con su búsqueda y su ancla', () => {
    expect(safeReturn('/x/../clase/8f0c2a?lugar=3#arriba')).toBe('/clase/8f0c2a?lugar=3#arriba');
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

describe('lo que se le dice cuando algo no sale al entrar', () => {
  it.each([
    [{ status: 400, code: 'INVALID_OTP' }, 'Mmm, ese código no coincide. ¿Puedes revisarlo de nuevo?'],
    [{ status: 400, code: 'OTP_EXPIRED' }, 'Ese código ya venció. Pide uno nuevo y listo.'],
    [{ status: 403, code: 'TOO_MANY_ATTEMPTS' }, 'Ese código ya no sirve. Pide uno nuevo.'],
    [{ status: 403, code: 'CUENTA_DESACTIVADA' }, 'Tu cuenta está en pausa, así que por ahora no puedes entrar. Escríbenos y lo vemos contigo.'],
    [{ status: 429, code: 'DEMASIADOS_CODIGOS' }, 'Ya te mandamos varios códigos. Espera unos minutos y pide otro.'],
    [{ status: 429 }, 'Hiciste varios intentos. Espera un minuto y vuelve a intentar.'],
    [{ status: 500 }, 'Algo falló de nuestro lado. Intenta de nuevo en un momento.'],
    [{}, 'Parece que no hay internet. Revisa tu conexión y vuelve a intentar.'],
  ])('%j', (error, message) => {
    expect(authMessage(error)).toBe(message);
  });
});

describe('al regresar de Google con un error', () => {
  it('la cuenta en pausa tiene su propio aviso', () => {
    expect(googleReturn(ALUMNA_AUTH_ERRORS.inactive, true)).toBe('pausa');
  });

  it.each(['unable_to_create_user', 'access_denied', 'invalid_code', 'email_not_verified', 'cualquier-cosa'])('%s es un fallo de Google', (error) => {
    expect(googleReturn(error, true)).toBe('fallo');
  });

  it('sin error no hay aviso', () => {
    expect(googleReturn(undefined, true)).toBeNull();
    expect(googleReturn('', true)).toBeNull();
  });

  it('sin Google encendido, ningún error dice nada, tampoco el de cuenta en pausa', () => {
    expect(googleReturn('access_denied', false)).toBeNull();
    expect(googleReturn(ALUMNA_AUTH_ERRORS.inactive, false)).toBeNull();
  });

  // /entrar?error=a&error=b llega como lista: vale el primero.
  it('con dos errores en la dirección, vale el primero', () => {
    expect(googleReturn([ALUMNA_AUTH_ERRORS.inactive, 'x'], true)).toBe('pausa');
    expect(googleReturn(['x', ALUMNA_AUTH_ERRORS.inactive], true)).toBe('fallo');
  });
});
