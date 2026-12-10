// tests/puestos-frase.test.ts
import { describe, expect, it } from 'vitest';
import { DEFAULT_ROLE_TEMPLATES, type PermissionKey } from '@/lib/permissions/catalog';
import { esDeFabrica, fraseDePuesto, partesSinInicioNiCuenta } from '@/lib/puestos/frase';

const REDES = 'p_redes00001';
const COACH: PermissionKey[] = [...DEFAULT_ROLE_TEMPLATES.coach];
const set = (...ks: PermissionKey[]) => new Set<PermissionKey>(ks);

describe('esDeFabrica', () => {
  it('solo los tres, y solo si su plantilla es la de fábrica (sin importar el orden)', () => {
    expect(esDeFabrica('coach', [...COACH].reverse())).toBe(true);
    expect(esDeFabrica('coach', COACH.filter((k) => k !== 'clases.nota'))).toBe(false);
    expect(esDeFabrica('coach', [...COACH, 'galeria.editar'])).toBe(false);
    expect(esDeFabrica('duena', DEFAULT_ROLE_TEMPLATES.duena)).toBe(true);
    expect(esDeFabrica('recepcion', DEFAULT_ROLE_TEMPLATES.recepcion)).toBe(true);
    expect(esDeFabrica(REDES, COACH)).toBe(false);
  });
});

describe('partesSinInicioNiCuenta', () => {
  it('las partes del panel que deja ver, en el orden del menú, sin Inicio ni Cuenta', () => {
    expect(partesSinInicioNiCuenta(set('clases.ver_todas', 'alumnas.ver', 'cuentas.gestionar'))).toEqual(['Clases', 'Alumnas', 'Ajustes']);
    expect(partesSinInicioNiCuenta(set('clases.ver_propias', 'perfil.proponer'))).toEqual(['Mis clases', 'Mi perfil']);
    expect(partesSinInicioNiCuenta(set('clases.nota'))).toEqual([]);
    expect(partesSinInicioNiCuenta(set())).toEqual([]);
  });
});

describe('fraseDePuesto (spec del panel, sección 9, «Su puesto» y «En el resto de Permisos»)', () => {
  it('de fábrica: la frase dibujada, en tarjetas y hojas y en el filtro', () => {
    expect(fraseDePuesto({ clave: 'coach', permisos: COACH }, 'puesto')).toBe('Su perfil, sus clases, pasar lista y la nota de la clase.');
    expect(fraseDePuesto({ clave: 'coach', permisos: COACH }, 'filtro')).toBe('Sus clases y su perfil');
    const recepcion: PermissionKey[] = [...DEFAULT_ROLE_TEMPLATES.recepcion];
    expect(fraseDePuesto({ clave: 'recepcion', permisos: recepcion }, 'puesto')).toBe('Todas las clases, reservar por una alumna y contestar pausas.');
    expect(fraseDePuesto({ clave: 'recepcion', permisos: recepcion }, 'filtro')).toBe('Clases, alumnas y reservas');
    const duena: PermissionKey[] = [...DEFAULT_ROLE_TEMPLATES.duena];
    expect(fraseDePuesto({ clave: 'duena', permisos: duena }, 'puesto')).toBe('Todo en el panel.');
    expect(fraseDePuesto({ clave: 'duena', permisos: duena }, 'filtro')).toBe('Hace todo en el panel');
  });

  it('uno de los tres que ya no empieza con lo de fábrica: sus partes y, en tarjetas y hojas, cuántos permisos', () => {
    const sinNota = COACH.filter((k) => k !== 'clases.nota');
    expect(fraseDePuesto({ clave: 'coach', permisos: sinNota }, 'puesto')).toBe('Mis clases y Mi perfil · 4 permisos');
    expect(fraseDePuesto({ clave: 'coach', permisos: sinNota }, 'filtro')).toBe('Mis clases y Mi perfil');
  });

  it('un agregado: sus partes y, en tarjetas y hojas, cuántos permisos', () => {
    expect(fraseDePuesto({ clave: REDES, permisos: ['estudio.ver', 'galeria.editar', 'web.publicar'] }, 'puesto')).toBe('Ajustes · 3 permisos');
    expect(fraseDePuesto({ clave: REDES, permisos: ['estudio.ver', 'galeria.editar', 'web.publicar'] }, 'filtro')).toBe('Ajustes');
    expect(fraseDePuesto({ clave: REDES, permisos: ['clases.ver_todas', 'alumnas.ver', 'cuentas.gestionar'] }, 'puesto')).toBe('Clases, Alumnas y Ajustes · 3 permisos');
  });

  it('sin ninguna parte, solo cuántos permisos, en singular si es uno', () => {
    expect(fraseDePuesto({ clave: REDES, permisos: ['clases.nota'] }, 'puesto')).toBe('1 permiso');
    expect(fraseDePuesto({ clave: REDES, permisos: ['clases.nota'] }, 'filtro')).toBe('1 permiso');
    expect(fraseDePuesto({ clave: REDES, permisos: [] }, 'puesto')).toBe('0 permisos');
  });
});
