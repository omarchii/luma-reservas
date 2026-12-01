import { describe, expect, it } from 'vitest';
import { alumnaHost, alumnaOrigin, isAlumnaHost, routeFor } from '@/lib/alumna/host';

const prod = { NODE_ENV: 'production', ALUMNA_HOST: 'reservas.lumapilates.mx' };

describe('la dirección de la alumna', () => {
  it('sale de ALUMNA_HOST, sin mayúsculas ni espacios', () => {
    expect(alumnaHost({ ALUMNA_HOST: ' Reservas.LumaPilates.mx ' })).toBe('reservas.lumapilates.mx');
  });

  it('en local, sin la variable, es reservas.localhost:3000', () => {
    expect(alumnaHost({ NODE_ENV: 'development' })).toBe('reservas.localhost:3000');
  });

  it('en producción es obligatoria', () => {
    expect(() => alumnaHost({ NODE_ENV: 'production' })).toThrow('Falta ALUMNA_HOST');
  });

  it('su origen lleva https, salvo en local', () => {
    expect(alumnaOrigin(prod)).toBe('https://reservas.lumapilates.mx');
    expect(alumnaOrigin({ ALUMNA_HOST: 'reservas.localhost:3100' })).toBe('http://reservas.localhost:3100');
    expect(alumnaOrigin({ ALUMNA_HOST: '192.168.1.20:3000' })).toBe('http://192.168.1.20:3000');
  });

  it('reconoce su dirección en la petición', () => {
    expect(isAlumnaHost('reservas.lumapilates.mx', prod)).toBe(true);
    expect(isAlumnaHost('RESERVAS.lumapilates.mx', prod)).toBe(true);
    expect(isAlumnaHost('app.lumapilates.mx', prod)).toBe(false);
    expect(isAlumnaHost(null, prod)).toBe(false);
  });
});

describe('qué se sirve por la dirección de la alumna', () => {
  it.each([
    ['/', '/alumna'],
    ['/entrar', '/alumna/entrar'],
    ['/mis-clases', '/alumna/mis-clases'],
    ['/clase/8f0c', '/alumna/clase/8f0c'],
    ['/manifest.webmanifest', '/alumna/manifest.webmanifest'],
    ['/sw.js', '/alumna/sw.js'],
  ])('%s muestra %s', (path, to) => {
    expect(routeFor(true, path)).toEqual({ kind: 'rewrite', to });
  });

  it.each(['/api/alumna/auth/get-session', '/api/salud', '/fotos/abc-sm.webp', '/favicon.ico', '/icon.svg', '/reservas/estudio-arcos.webp', '/entrar/logo-luma.svg', '/_next/static/chunks/a.js'])(
    '%s pasa igual',
    (path) => {
      expect(routeFor(true, path)).toEqual({ kind: 'pass' });
    },
  );

  it.each(['/panel', '/panel/equipo', '/panel/equipo/1.5', '/api/auth/get-session', '/api/public/site', '/api/fotos', '/alumna', '/alumna/entrar', '/alumna/sw.js'])('%s no existe', (path) => {
    expect(routeFor(true, path)).toEqual({ kind: 'not-found' });
  });
});

describe('qué se sirve por la dirección del panel', () => {
  it.each(['/panel', '/panel/equipo'])('%s es del panel y revisa la sesión', (path) => {
    expect(routeFor(false, path)).toEqual({ kind: 'panel' });
  });

  // /manifest.webmanifest pasa: es el manifiesto del panel (src/app/manifest.ts).
  it.each(['/', '/entrar', '/api/auth/get-session', '/api/salud', '/fotos/abc-sm.webp', '/favicon.ico', '/_next/static/chunks/a.js', '/mis-clases', '/manifest.webmanifest'])('%s pasa igual', (path) => {
    expect(routeFor(false, path)).toEqual({ kind: 'pass' });
  });

  it.each(['/alumna', '/alumna/entrar', '/alumna/manifest.webmanifest', '/api/alumna', '/api/alumna/auth/get-session', '/sw.js'])('%s no existe', (path) => {
    expect(routeFor(false, path)).toEqual({ kind: 'not-found' });
  });
});
