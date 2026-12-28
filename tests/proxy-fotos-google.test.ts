import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FOTOS_GOOGLE, securityHeaders } from '@/lib/security-headers';
import { proxy } from '@/proxy';

const ALUMNA = 'reservas.lumapilates.mx';
const PANEL = 'panel.lumapilates.mx';
const pedir = (path: string, host: string) => proxy(new NextRequest(`https://${host}${path}`, { headers: { 'x-forwarded-host': host, cookie: 'better-auth.session_token=x' } }));
const csp = (path: string, host: string) => pedir(path, host).headers.get('content-security-policy');
const siempre = () => securityHeaders(process.env)[0].value;
beforeEach(() => {
  vi.stubEnv('ALUMNA_HOST', ALUMNA);
  vi.stubEnv('NODE_ENV', 'production');
  vi.stubEnv('R2_PUBLIC_URL', 'https://fotos.lumapilates.mx');
});
afterEach(() => vi.unstubAllEnvs());

describe('la CSP deja la foto de Google solo donde se ve la de una alumna', () => {
  it('es un dominio completo, sin comodines', () => {
    expect(FOTOS_GOOGLE).toBe('https://lh3.googleusercontent.com');
  });

  it.each(['/panel', '/panel/alumnas', '/panel/alumnas?alumna=a1', '/panel/clases', '/%70anel/alumnas'])('%s: la de siempre más ese dominio, solo en img-src', (path) => {
    const img = "img-src 'self' data: blob: https://fotos.lumapilates.mx";
    expect(siempre()).toContain(`${img};`);
    expect(csp(path, PANEL)).toBe(siempre().replace(img, `${img} ${FOTOS_GOOGLE}`));
  });

  // Entrar pasa al panel sin cargar la página otra vez (`router.replace`): manda la CSP con la que se abrió la primera.
  it.each(['/entrar', '/entrar?volver=%2Fpanel%2Falumnas', '/olvide-mi-contrasena', '/poner-contrasena', '/confirmar-correo'])('%s, por la dirección del panel: también', (path) => {
    expect(csp(path, PANEL)).toContain(FOTOS_GOOGLE);
  });

  it.each(['/', '/entrar', '/cuenta', '/horario', '/panel', '/poner-contrasena'])('%s, por la dirección de la alumna: no la toca (la pone next.config)', (path) => {
    expect(csp(path, ALUMNA)).toBeNull();
  });

  it.each([
    ['/compra/abc', ALUMNA],
    ['/compra/abc', PANEL],
    ['/COMPRA/abc', PANEL],
  ])('la compra no cambia: %s por %s', (path, host) => {
    expect(csp(path, host)).toBe(siempre());
  });

  it.each(['/fotos/x-sm.webp', '/api/salud', '/no-hay', '/entrar/otra', '/manifest.webmanifest'])('%s, por la del panel: la de siempre', (path) => {
    expect(csp(path, PANEL)).toBeNull();
  });
});
