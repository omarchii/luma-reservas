import { describe, expect, it } from 'vitest';
import { PARTES, barraDe, esDelMenu, iconoDeRuta, menuDe, parteDe, partesDe, searchSections, searchesPeople, type ParteDef } from '@/components/shell/nav-items';
import { DEFAULT_ROLE_TEMPLATES, type PermissionKey } from '@/lib/permissions/catalog';
import { matchItems } from '@/lib/search';

const de = (role: keyof typeof DEFAULT_ROLE_TEMPLATES): ReadonlySet<PermissionKey> => new Set(DEFAULT_ROLE_TEMPLATES[role]);
const con = (...keys: PermissionKey[]): ReadonlySet<PermissionKey> => new Set(keys);
const nombres = (ps: readonly ParteDef[]) => ps.map((p) => p.etiqueta);
const TODAS = { conPendientes: true };
// Sofi, de un puesto agregado («Redes»): datos del estudio, equipo y galería (p5-cuentas.js:12).
const SOFI = con('estudio.ver', 'equipo.editar', 'galeria.editar');
const SIN_PUESTO = con();
const COACH_CON_AJUSTES = con(...DEFAULT_ROLE_TEMPLATES.coach, 'galeria.editar');

describe('las partes del panel, por permisos (spec §4; p5-cuentas.js:19-26)', () => {
  it('hoy: Clases y Alumnas aún no tienen pantalla y no salen', () => {
    expect(nombres(partesDe(de('duena')))).toEqual(['Inicio', 'Ajustes', 'Cuenta']);
    expect(nombres(partesDe(de('recepcion')))).toEqual(['Inicio', 'Cuenta']);
    expect(nombres(partesDe(de('coach')))).toEqual(['Inicio', 'Mi perfil', 'Cuenta']);
    expect(nombres(partesDe(SIN_PUESTO))).toEqual(['Inicio', 'Cuenta']);
    expect(nombres(partesDe(SOFI))).toEqual(['Inicio', 'Ajustes', 'Cuenta']);
  });
  it('con todas las partes, en el orden del dibujo', () => {
    expect(nombres(partesDe(de('duena'), TODAS))).toEqual(['Inicio', 'Clases', 'Alumnas', 'Ajustes', 'Cuenta']);
    // Recepción, hoy, no tiene ningún renglón de Ajustes: Paquetes y Políticas llegan con el plan de Ajustes.
    expect(nombres(partesDe(de('recepcion'), TODAS))).toEqual(['Inicio', 'Clases', 'Alumnas', 'Cuenta']);
    expect(nombres(partesDe(de('coach'), TODAS))).toEqual(['Inicio', 'Mis clases', 'Mi perfil', 'Cuenta']);
    expect(nombres(partesDe(SIN_PUESTO, TODAS))).toEqual(['Inicio', 'Cuenta']);
    expect(nombres(partesDe(SOFI, TODAS))).toEqual(['Inicio', 'Ajustes', 'Cuenta']);
  });
  it('«Mis clases» a quien solo ve las suyas', () => {
    expect(nombres(partesDe(con('clases.ver_propias'), TODAS))).toContain('Mis clases');
    expect(nombres(partesDe(con('clases.ver_propias', 'clases.ver_todas'), TODAS))).toContain('Clases');
    expect(nombres(partesDe(con('lista.pasar'), TODAS))).not.toContain('Mis clases');
  });
  it('Ajustes sale con cualquier permiso de sus renglones, sin importar el puesto', () => {
    for (const k of ['estudio.ver', 'equipo.editar', 'perfil.aprobar', 'galeria.editar', 'web.publicar', 'cuentas.gestionar'] as const) {
      expect(nombres(partesDe(con(k))), k).toEqual(['Inicio', 'Ajustes', 'Cuenta']);
    }
  });
  it('Usuarios y Avisos ya no son partes del menú', () => {
    expect(PARTES.map((p) => p.href)).not.toContain('/panel/usuarios');
    expect(PARTES.map((p) => p.href)).not.toContain('/panel/avisos');
  });
});

describe('la barra del celular: cuatro o menos, todas; si no, tres y «Más»', () => {
  const barra = (perms: ReadonlySet<PermissionKey>, o = TODAS) => {
    const { barra: b, mas } = barraDe(partesDe(perms, o));
    return [nombres(b), nombres(mas)];
  };
  it('como en el dibujo', () => {
    expect(barra(de('duena'))).toEqual([['Inicio', 'Clases', 'Alumnas'], ['Ajustes', 'Cuenta']]);
    expect(barra(de('recepcion'))).toEqual([['Inicio', 'Clases', 'Alumnas', 'Cuenta'], []]);
    expect(barra(de('coach'))).toEqual([['Inicio', 'Mis clases', 'Mi perfil', 'Cuenta'], []]);
    expect(barra(SOFI)).toEqual([['Inicio', 'Ajustes', 'Cuenta'], []]);
    expect(barra(SIN_PUESTO)).toEqual([['Inicio', 'Cuenta'], []]);
    expect(barra(COACH_CON_AJUSTES)).toEqual([['Inicio', 'Mis clases', 'Mi perfil'], ['Ajustes', 'Cuenta']]);
  });
  it('hoy, Gerencia no tiene «Más»', () => {
    expect(barra(de('duena'), { conPendientes: false })).toEqual([['Inicio', 'Ajustes', 'Cuenta'], []]);
  });
});

describe('el menú de computadora: arriba el trabajo, abajo Ajustes y Cuenta', () => {
  const menu = (perms: ReadonlySet<PermissionKey>) => {
    const { arriba, abajo } = menuDe(partesDe(perms, TODAS));
    return [nombres(arriba), nombres(abajo)];
  };
  it('como en el dibujo (p5-linea.js:36-42)', () => {
    expect(menu(de('duena'))).toEqual([['Inicio', 'Clases', 'Alumnas'], ['Ajustes', 'Cuenta']]);
    expect(menu(de('coach'))).toEqual([['Inicio', 'Mis clases', 'Mi perfil'], ['Cuenta']]);
    expect(menu(SOFI)).toEqual([['Inicio'], ['Ajustes', 'Cuenta']]);
  });
});

describe('dónde está cada ruta', () => {
  it('la parte encendida', () => {
    expect(parteDe('/panel')).toBe('inicio');
    expect(parteDe('/panel/ajustes')).toBe('ajustes');
    expect(parteDe('/panel/estudio')).toBe('ajustes');
    expect(parteDe('/panel/usuarios/7')).toBe('ajustes');
    expect(parteDe('/panel/cuenta')).toBe('cuenta');
    expect(parteDe('/panel/mi-perfil')).toBe('mi-perfil');
    expect(parteDe('/panel/avisos')).toBeNull();
  });
  it('las del menú son las madres; lo demás es hija', () => {
    for (const r of ['/panel', '/panel/ajustes', '/panel/cuenta', '/panel/mi-perfil', '/panel/clases', '/panel/alumnas']) expect(esDelMenu(r), r).toBe(true);
    for (const r of ['/panel/estudio', '/panel/avisos', '/panel/equipo/1', '/panel/usuarios', '/panel/'])
      expect(esDelMenu(r), r).toBe(false);
  });
});

describe('el buscador', () => {
  it('Gerencia: las partes, los renglones de Ajustes y Avisos; Permisos en vez de Usuarios', () => {
    const s = searchSections(de('duena'));
    expect(s.map((i) => i.label)).toEqual(['Inicio', 'Ajustes', 'Cuenta', 'Estudio', 'Equipo', 'Galería', 'Publicar', 'Permisos', 'Avisos']);
    expect(s.find((i) => i.label === 'Permisos')?.href).toBe('/panel/usuarios');
    expect(matchItems(s, 'permisos')[0]?.label).toBe('Permisos');
    expect(matchItems(s, 'contraseña')[0]?.label).toBe('Cuenta');
  });
  it('la coach', () => {
    expect(searchSections(de('coach')).map((i) => i.label)).toEqual(['Inicio', 'Mi perfil', 'Cuenta', 'Avisos']);
  });
  it('cada destino tiene su ícono', () => {
    for (const i of [...searchSections(de('duena')), ...searchSections(de('coach'))]) expect(iconoDeRuta(i.href), i.href).not.toBeNull();
  });
  it('busca personas quien edita el equipo o maneja cuentas', () => {
    expect(searchesPeople(de('duena'))).toBe(true);
    expect(searchesPeople(de('coach'))).toBe(false);
  });
});
