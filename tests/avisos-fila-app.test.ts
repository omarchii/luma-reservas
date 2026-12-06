import { describe, expect, it } from 'vitest';
import { filaApp } from '@/lib/avisos/fila-app';

describe('«En la app»: la cuenta y este aparato', () => {
  it('lo que el aparato no puede manda, esté como esté la cuenta', () => {
    for (const app of [true, false]) {
      expect(filaApp(app, 'bloqueado')).toBe('bloqueado');
      expect(filaApp(app, 'instalar')).toBe('instalar');
      expect(filaApp(app, 'no-disponible')).toBe('no-disponible');
    }
  });
  it('prendido en la cuenta: con permiso aquí, prendido; sin él, falta aquí', () => {
    expect(filaApp(true, 'activo')).toBe('prendido');
    expect(filaApp(true, 'preguntar')).toBe('falta-aqui');
  });
  it('apagado en la cuenta: si aquí no hay permiso, al prenderlo se pide', () => {
    expect(filaApp(false, 'activo')).toBe('apagado');
    expect(filaApp(false, 'preguntar')).toBe('apagado-pide');
  });
});
