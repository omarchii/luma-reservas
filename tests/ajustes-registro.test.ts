import { describe, expect, it } from 'vitest';
import { GRUPOS_AJUSTES, RENGLONES_AJUSTES, ajusteDe, avisoDeRenglon, gruposPara, renglonesPara, veAjustes } from '@/lib/panel/ajustes-registro';
import { DEFAULT_ROLE_TEMPLATES, type PermissionKey } from '@/lib/permissions/catalog';

const de = (role: keyof typeof DEFAULT_ROLE_TEMPLATES): ReadonlySet<PermissionKey> => new Set(DEFAULT_ROLE_TEMPLATES[role]);
const con = (...keys: PermissionKey[]): ReadonlySet<PermissionKey> => new Set(keys);

describe('el registro de Ajustes', () => {
  it('los grupos, con «Tu página» arriba como en el dibujo (p5-v2.js:76)', () => {
    expect(GRUPOS_AJUSTES).toEqual(['Tu página', 'Las clases', 'Lo que vendes', 'Las reglas', 'La app y el equipo']);
  });
  it('Gerencia: «Tu página» y Permisos', () => {
    expect(gruposPara(de('duena')).map((g) => [g.grupo, g.renglones.map((r) => r.etiqueta)])).toEqual([
      ['Tu página', ['Estudio', 'Equipo', 'Galería', 'Publicar']],
      ['La app y el equipo', ['Permisos']],
    ]);
  });
  it('sin grupos vacíos ni renglones sin permiso', () => {
    expect(gruposPara(con('galeria.editar')).map((g) => [g.grupo, g.renglones.map((r) => r.etiqueta)])).toEqual([['Tu página', ['Galería']]]);
  });
  it('Recepción y la coach, hoy, no tienen renglones: no ven Ajustes', () => {
    expect(veAjustes(de('recepcion'))).toBe(false);
    expect(veAjustes(de('coach'))).toBe(false);
    expect(veAjustes(con())).toBe(false);
    expect(veAjustes(de('duena'))).toBe(true);
  });
  it('Equipo lo abre quien edita el equipo o aprueba solicitudes', () => {
    expect(renglonesPara(con('perfil.aprobar')).map((r) => r.clave)).toEqual(['equipo']);
    expect(renglonesPara(con('equipo.editar')).map((r) => r.clave)).toEqual(['equipo']);
  });
  it('Usuarios se llama Permisos y su dirección no cambia', () => {
    const p = RENGLONES_AJUSTES.find((r) => r.clave === 'permisos')!;
    expect([p.etiqueta, p.href, p.grupo, p.anyOf]).toEqual(['Permisos', '/panel/usuarios', 'La app y el equipo', ['cuentas.gestionar']]);
  });
  it('un renglón cuya pantalla no existe no aparece', () => {
    const lista = RENGLONES_AJUSTES.map((r) => (r.clave === 'galeria' ? { ...r, existe: false } : r));
    expect(renglonesPara(de('duena'), lista).map((r) => r.clave)).not.toContain('galeria');
  });
  it('a qué renglón pertenece cada ruta, con sus hijas', () => {
    expect(ajusteDe('/panel/estudio')?.clave).toBe('estudio');
    expect(ajusteDe('/panel/equipo/abc')?.clave).toBe('equipo');
    expect(ajusteDe('/panel/equipo/solicitudes/1')?.clave).toBe('equipo');
    expect(ajusteDe('/panel/usuarios/nueva')?.clave).toBe('permisos');
    expect(ajusteDe('/panel/equipos')).toBeNull();
    expect(ajusteDe('/panel/avisos')).toBeNull();
    expect(ajusteDe('/panel/ajustes')).toBeNull();
  });
});

describe('lo que dice un renglón de Ajustes, solo si hay algo pendiente', () => {
  const cuentas = (porRevisar: number, porPublicar: number) => ({ porRevisar, porPublicar });
  it('Equipo, con cambios de las coaches por revisar', () => {
    expect(avisoDeRenglon('equipo', cuentas(1, 0))).toEqual({ texto: '1 cambio por revisar' });
    expect(avisoDeRenglon('equipo', cuentas(3, 0))).toEqual({ texto: '3 cambios por revisar' });
    expect(avisoDeRenglon('equipo', cuentas(0, 5))).toBeNull();
  });
  it('Publicar, con su número', () => {
    expect(avisoDeRenglon('publicar', cuentas(0, 2))).toEqual({ numero: 2, etiqueta: '2 por publicar' });
    expect(avisoDeRenglon('publicar', cuentas(4, 0))).toBeNull();
  });
  it('los demás no dicen nada', () => {
    for (const c of ['estudio', 'galeria', 'permisos']) expect(avisoDeRenglon(c, cuentas(9, 9))).toBeNull();
  });
});
