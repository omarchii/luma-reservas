import { describe, expect, it } from 'vitest';
import { PARTES, barraDe, esDelMenu, iconoDeRuta, menuDe, parteDe, partesDe, type ParteDef } from '@/components/shell/nav-items';
import { destinosDeBusqueda } from '@/lib/panel/buscador-destinos';
import { DEFAULT_ROLE_TEMPLATES, type PermissionKey } from '@/lib/permissions/catalog';

const de = (role: keyof typeof DEFAULT_ROLE_TEMPLATES): ReadonlySet<PermissionKey> => new Set(DEFAULT_ROLE_TEMPLATES[role]);
const con = (...keys: PermissionKey[]): ReadonlySet<PermissionKey> => new Set(keys);
const nombres = (ps: readonly ParteDef[]) => ps.map((p) => p.etiqueta);
const TODAS = { conPendientes: true };
// Sofi, de un puesto agregado («Redes»): datos del estudio, equipo y galería (p5-cuentas.js:12).
const SOFI = con('estudio.ver', 'equipo.editar', 'galeria.editar');
const SIN_PUESTO = con();
// Los permisos de Reportes (spec 4b §8): el suyo y uno de sus números.
const REPORTES_Y_CLASES = con('reportes.ver', 'clases.ver_todas');
const COACH_CON_AJUSTES = con(...DEFAULT_ROLE_TEMPLATES.coach, 'galeria.editar');

describe('las partes del panel, por permisos (spec §4; p5-cuentas.js:19-26)', () => {
  // B2: Clases ya tiene pantalla (plan de Hoy y Clases). Recepción tiene Ajustes por Políticas (ajustes.ver, plan de Ajustes C5).
  it('hoy: lo que tiene pantalla sale; «Mis clases» a quien solo ve las suyas', () => {
    expect(nombres(partesDe(de('duena')))).toEqual(['Inicio', 'Clases', 'Alumnas', 'Reportes', 'Ajustes', 'Cuenta']); // Alumnas: tarea 5, ya tiene pantalla
    expect(nombres(partesDe(de('recepcion')))).toEqual(['Inicio', 'Clases', 'Alumnas', 'Ajustes', 'Cuenta']); // Alumnas: tarea 5, ya tiene pantalla
    expect(nombres(partesDe(de('coach')))).toEqual(['Inicio', 'Mis clases', 'Mi perfil', 'Cuenta']);
    expect(nombres(partesDe(SIN_PUESTO))).toEqual(['Inicio', 'Cuenta']);
    expect(nombres(partesDe(SOFI))).toEqual(['Inicio', 'Ajustes', 'Cuenta']);
  });
  it('con todas las partes, en el orden del dibujo', () => {
    expect(nombres(partesDe(de('duena'), TODAS))).toEqual(['Inicio', 'Clases', 'Alumnas', 'Reportes', 'Ajustes', 'Cuenta']);
    // Recepción ve Políticas (ajustes.ver, plan de Ajustes C5); Paquetes también (C4).
    expect(nombres(partesDe(de('recepcion'), TODAS))).toEqual(['Inicio', 'Clases', 'Alumnas', 'Ajustes', 'Cuenta']);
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
  it('Alumnas ya tiene pantalla: sale con «Ver las alumnas», después de Clases (plan de Alumnas, tarea 5)', () => {
    expect(partesDe(new Set<PermissionKey>(['alumnas.ver'])).map((p) => p.etiqueta)).toEqual(['Inicio', 'Alumnas', 'Cuenta']);
    const ambas = partesDe(new Set<PermissionKey>(['clases.ver_todas', 'alumnas.ver']));
    expect(ambas.map((p) => p.etiqueta).indexOf('Alumnas')).toBe(ambas.map((p) => p.etiqueta).indexOf('Clases') + 1);
    // La coach no la ve (spec 7): sin `alumnas.ver`.
    const coach = partesDe(new Set<PermissionKey>(['perfil.proponer', 'clases.ver_propias', 'lista.pasar', 'salud.ver_propias', 'clases.nota']));
    expect(coach.map((p) => p.etiqueta)).not.toContain('Alumnas');
  });
  it('Reportes: con «Ver los reportes» y uno de sus números; uno solo no basta (spec 4b §8)', () => {
    expect(nombres(partesDe(REPORTES_Y_CLASES))).toEqual(['Inicio', 'Clases', 'Reportes', 'Cuenta']);
    expect(nombres(partesDe(con('reportes.ver', 'alumnas.ver')))).toEqual(['Inicio', 'Alumnas', 'Reportes', 'Cuenta']);
    for (const p of [con('reportes.ver'), con('reportes.ver', 'clases.ver_propias'), con('reportes.exportar', 'clases.ver_todas', 'alumnas.ver')]) {
      expect(nombres(partesDe(p))).not.toContain('Reportes');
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
    expect(barra(de('duena'))).toEqual([['Inicio', 'Clases', 'Alumnas'], ['Reportes', 'Ajustes', 'Cuenta']]);
    expect(barra(de('recepcion'))).toEqual([['Inicio', 'Clases', 'Alumnas'], ['Ajustes', 'Cuenta']]);
    expect(barra(de('coach'))).toEqual([['Inicio', 'Mis clases', 'Mi perfil', 'Cuenta'], []]);
    expect(barra(SOFI)).toEqual([['Inicio', 'Ajustes', 'Cuenta'], []]);
    expect(barra(SIN_PUESTO)).toEqual([['Inicio', 'Cuenta'], []]);
    expect(barra(COACH_CON_AJUSTES)).toEqual([['Inicio', 'Mis clases', 'Mi perfil'], ['Ajustes', 'Cuenta']]);
  });
  it('con cuatro partes o menos, Reportes va en la barra y no hay «Más»', () => {
    expect(barra(REPORTES_Y_CLASES)).toEqual([['Inicio', 'Clases', 'Reportes', 'Cuenta'], []]);
  });
  it('Gerencia ya tiene «Más»: con Clases, Alumnas y Reportes son seis', () => {
    expect(barra(de('duena'), { conPendientes: false })).toEqual([['Inicio', 'Clases', 'Alumnas'], ['Reportes', 'Ajustes', 'Cuenta']]); // Alumnas: tarea 5, ya tiene pantalla
    expect(barra(de('coach'), { conPendientes: false })).toEqual([['Inicio', 'Mis clases', 'Mi perfil', 'Cuenta'], []]);
  });
});

describe('el menú de computadora: arriba el trabajo, abajo Reportes y Ajustes; sin Cuenta (la foto lleva a ella; crítica 1, 2026-12-15)', () => {
  const menu = (perms: ReadonlySet<PermissionKey>) => {
    const { arriba, abajo } = menuDe(partesDe(perms, TODAS));
    return [nombres(arriba), nombres(abajo)];
  };
  it('como en el dibujo (p5-linea.js:36-42)', () => {
    expect(menu(de('duena'))).toEqual([['Inicio', 'Clases', 'Alumnas'], ['Reportes', 'Ajustes']]);
    expect(menu(de('coach'))).toEqual([['Inicio', 'Mis clases', 'Mi perfil'], []]);
    expect(menu(SOFI)).toEqual([['Inicio'], ['Ajustes']]);
  });
});

describe('dónde está cada ruta', () => {
  it('la parte encendida', () => {
    expect(parteDe('/panel')).toBe('inicio');
    expect(parteDe('/panel/ajustes')).toBe('ajustes');
    expect(parteDe('/panel/estudio')).toBe('ajustes');
    expect(parteDe('/panel/usuarios/7')).toBe('ajustes');
    expect(parteDe('/panel/reportes')).toBe('reportes');
    expect(parteDe('/panel/reportes/clases')).toBe('reportes');
    expect(parteDe('/panel/cuenta')).toBe('cuenta');
    expect(parteDe('/panel/mi-perfil')).toBe('mi-perfil');
    expect(parteDe('/panel/avisos')).toBeNull();
    // «Por revisar» es hija del Inicio (DIBUJO-q §4.11): el menú marca «Inicio», como el dibujo.
    expect(parteDe('/panel/por-revisar')).toBe('inicio');
  });
  it('las del menú son las madres; lo demás es hija', () => {
    for (const r of ['/panel', '/panel/ajustes', '/panel/cuenta', '/panel/mi-perfil', '/panel/clases', '/panel/alumnas', '/panel/reportes']) expect(esDelMenu(r), r).toBe(true);
    for (const r of ['/panel/estudio', '/panel/avisos', '/panel/equipo/1', '/panel/usuarios', '/panel/reportes/clases', '/panel/'])
      expect(esDelMenu(r), r).toBe(false);
  });
});

describe('el buscador', () => {
  // Sus destinos y su orden se prueban en tests/buscador-destinos.test.ts.
  it('cada destino tiene su ícono', () => {
    for (const i of [...destinosDeBusqueda(de('duena')), ...destinosDeBusqueda(de('coach'))]) expect(iconoDeRuta(i.href), i.href).not.toBeNull();
  });
});
