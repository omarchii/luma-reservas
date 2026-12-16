import { describe, expect, it } from 'vitest';
import { FALLOS_POR_CORREO, FALLOS_POR_IP, VENTANA_MS, createContrasenaLimites, createFailLimiter } from '@/lib/alumna/contrasena-limites';

describe('fallos al entrar con contraseña', () => {
  it('cinco fallos por correo y el sexto intento ya no pasa; mirar no gasta', () => {
    const f = createFailLimiter();
    for (let i = 0; i < FALLOS_POR_CORREO; i++) {
      expect(f.blocked('Ana@Prueba.mx ', '1.1.1.1', 0)).toBe(false);
      f.fail('ana@prueba.mx', '1.1.1.1', 0);
    }
    expect(f.blocked('ana@prueba.mx', '1.1.1.2', 0)).toBe(true); // otra IP, mismo correo
    expect(f.blocked('otra@prueba.mx', '1.1.1.1', 0)).toBe(false);
  });

  it('por IP: veinte fallos con correos distintos frenan esa IP', () => {
    const f = createFailLimiter();
    for (let i = 0; i < FALLOS_POR_IP; i++) f.fail(`a${i}@prueba.mx`, '2.2.2.2', 0);
    expect(f.blocked('nueva@prueba.mx', '2.2.2.2', 0)).toBe(true);
    expect(f.blocked('nueva@prueba.mx', '2.2.2.3', 0)).toBe(false);
  });

  it('entrar bien borra los del correo; la ventana es de 15 minutos', () => {
    const f = createFailLimiter();
    for (let i = 0; i < FALLOS_POR_CORREO; i++) f.fail('ana@prueba.mx', '3.3.3.3', 0);
    f.clear('ANA@prueba.mx');
    expect(f.blocked('ana@prueba.mx', '3.3.3.4', 0)).toBe(false);
    for (let i = 0; i < FALLOS_POR_CORREO; i++) f.fail('eva@prueba.mx', '3.3.3.5', 0);
    expect(f.blocked('eva@prueba.mx', '3.3.3.6', VENTANA_MS - 1)).toBe(true);
    expect(f.blocked('eva@prueba.mx', '3.3.3.6', VENTANA_MS)).toBe(false);
  });

  it('apartar: mirar y sumar de una vez; por IP, veinte pasan y el 21 no; devolver deja el lugar', () => {
    const f = createFailLimiter();
    for (let i = 0; i < FALLOS_POR_IP; i++) expect(f.reserve(`r${i}@prueba.mx`, '7.7.7.7', 0)).toBe(true);
    expect(f.reserve('r21@prueba.mx', '7.7.7.7', 0)).toBe(false);
    expect(f.blocked('r21@prueba.mx', '7.7.7.7', 0)).toBe(true);
    f.release('r0@prueba.mx', '7.7.7.7', 0);
    expect(f.reserve('r21@prueba.mx', '7.7.7.7', 0)).toBe(true);
    // Por correo: cinco apartados y el sexto no; uno devuelto deja otro intento. Mirar no gasta.
    for (let i = 0; i < FALLOS_POR_CORREO; i++) expect(f.reserve('ana@prueba.mx', `8.8.8.${i}`, 0)).toBe(true);
    for (let i = 0; i < 3; i++) expect(f.blocked('ana@prueba.mx', '8.8.9.9', 0)).toBe(true);
    expect(f.reserve('ana@prueba.mx', '8.8.9.9', 0)).toBe(false);
    f.release('ANA@prueba.mx ', '8.8.8.0', 0);
    expect(f.reserve('ana@prueba.mx', '8.8.9.9', 0)).toBe(true);
    expect(f.reserve('ana@prueba.mx', '8.8.9.9', 0)).toBe(false);
  });

  it('con el código fijo de las pruebas, la IP aguanta 200', () => {
    const f = createFailLimiter({ perIp: 200 });
    for (let i = 0; i < 199; i++) f.fail(`b${i}@prueba.mx`, '4.4.4.4', 0);
    expect(f.blocked('nueva@prueba.mx', '4.4.4.4', 0)).toBe(false);
  });
});

describe('los demás límites de la contraseña', () => {
  it('paso 1: primero la IP (veinte) y luego el correo (cinco)', () => {
    const l = createContrasenaLimites();
    for (let i = 0; i < 5; i++) expect(l.correoNuevo('ana@prueba.mx', '5.5.5.5', 0)).toBe(true);
    expect(l.correoNuevo('ana@prueba.mx', '5.5.5.6', 0)).toBe(false);
    for (let i = 0; i < 15; i++) l.correoNuevo(`c${i}@prueba.mx`, '5.5.5.5', 0);
    expect(l.correoNuevo('z@prueba.mx', '5.5.5.5', 0)).toBe(false); // la IP ya llevó 20
  });

  it('por alumna: cinco códigos, diez confirmaciones, diez guardados; paso 2: treinta por IP', () => {
    const l = createContrasenaLimites();
    for (let i = 0; i < 5; i++) expect(l.pedirCodigo('a1', 0)).toBe(true);
    expect(l.pedirCodigo('a1', 0)).toBe(false);
    for (let i = 0; i < 10; i++) expect(l.confirmar('a1', 0)).toBe(true);
    expect(l.confirmar('a1', 0)).toBe(false);
    for (let i = 0; i < 10; i++) expect(l.guardar('a1', 0)).toBe(true);
    expect(l.guardar('a1', 0)).toBe(false);
    for (let i = 0; i < 30; i++) expect(l.contrasenaNueva('6.6.6.6', 0)).toBe(true);
    expect(l.contrasenaNueva('6.6.6.6', 0)).toBe(false);
  });
});
