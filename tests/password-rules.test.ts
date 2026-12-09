import { describe, expect, it } from 'vitest';
import {
  CONTRASENA_DE_HOY_FALTA,
  CONTRASENA_NO_COINCIDE,
  CONTRASENA_OTRA_VEZ_FALTA,
  PASSWORD_MISSING_RULE,
  PASSWORD_TOO_LONG,
  passwordRules,
  revisarCambioDeContrasena,
} from '@/lib/password-rules';

describe('passwordRules', () => {
  it('menos de 8 no pasa', () => {
    expect(passwordRules('pilates')).toEqual({ length: false, ok: false });
  });
  it('8 o más pasa, sin pedir números ni letras (lo mismo que el servidor)', () => {
    expect(passwordRules('reformer')).toEqual({ length: true, ok: true });
    expect(passwordRules('12345678').ok).toBe(true);
    expect(passwordRules('prueba-e2e-123').ok).toBe(true);
  });
});

describe('revisarCambioDeContrasena (Cuenta, tres campos)', () => {
  const r = (deHoy: string, nueva: string, otraVez: string) => revisarCambioDeContrasena({ deHoy, nueva, otraVez });

  it('con las tres bien, nada que decir', () => {
    expect(r('prueba-e2e-123', 'otra-clave-456', 'otra-clave-456')).toEqual({});
  });
  it('la de hoy vacía se dice en su campo', () => {
    expect(r('', 'otra-clave-456', 'otra-clave-456')).toEqual({ deHoy: CONTRASENA_DE_HOY_FALTA });
  });
  it('la nueva corta o larga se dice en la nueva; la tercera espera a que la nueva sirva', () => {
    expect(r('x', 'corta', 'otra')).toEqual({ nueva: PASSWORD_MISSING_RULE });
    expect(r('x', 'a'.repeat(129), 'a'.repeat(129))).toEqual({ nueva: PASSWORD_TOO_LONG });
  });
  it('la tercera: vacía o distinta de la nueva, el error va en ella', () => {
    expect(r('x', 'otra-clave-456', '')).toEqual({ otraVez: CONTRASENA_OTRA_VEZ_FALTA });
    expect(r('x', 'otra-clave-456', 'otra-clave-457')).toEqual({ otraVez: CONTRASENA_NO_COINCIDE });
  });
  it('varios a la vez: cada uno en su campo', () => {
    expect(r('', 'otra-clave-456', 'otra')).toEqual({ deHoy: CONTRASENA_DE_HOY_FALTA, otraVez: CONTRASENA_NO_COINCIDE });
  });
});
