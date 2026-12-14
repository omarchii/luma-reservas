import { describe, expect, it } from 'vitest';
import { NAV_ICONS } from '@/components/shell/nav-icons';
import { GRUPOS_AJUSTES, RENGLONES_AJUSTES, ajusteDe, avisoDeRenglon, gruposPara, renglonesPara, veAjustes } from '@/lib/panel/ajustes-registro';
import { DEFAULT_ROLE_TEMPLATES, type PermissionKey } from '@/lib/permissions/catalog';

const de = (role: keyof typeof DEFAULT_ROLE_TEMPLATES): ReadonlySet<PermissionKey> => new Set(DEFAULT_ROLE_TEMPLATES[role]);
const con = (...keys: PermissionKey[]): ReadonlySet<PermissionKey> => new Set(keys);

describe('el registro de Ajustes', () => {
  it('los grupos, con «Tu página» arriba como en el dibujo (p5-v2.js:76)', () => {
    expect(GRUPOS_AJUSTES).toEqual(['Tu página', 'Las clases', 'Lo que vendes', 'Las reglas', 'La app y el equipo']);
  });
  it('Gerencia: «Tu página», «Las clases», Paquetes, Políticas, Ícono y Permisos', () => {
    expect(gruposPara(de('duena')).map((g) => [g.grupo, g.renglones.map((r) => r.etiqueta)])).toEqual([
      ['Tu página', ['Estudio', 'Equipo', 'Galería', 'Publicar']],
      ['Las clases', ['El horario de siempre', 'Los reformers']],
      ['Lo que vendes', ['Paquetes']],
      ['Las reglas', ['Políticas', 'Textos legales']],
      ['La app y el equipo', ['Ícono de la app', 'Permisos']],
    ]);
  });
  it('sin grupos vacíos ni renglones sin permiso', () => {
    expect(gruposPara(con('galeria.editar')).map((g) => [g.grupo, g.renglones.map((r) => r.etiqueta)])).toEqual([['Tu página', ['Galería']]]);
  });
  it('Recepción ve Paquetes y Políticas (ajustes.ver); la coach no ve Ajustes', () => {
    expect(veAjustes(de('recepcion'))).toBe(true);
    expect(renglonesPara(de('recepcion')).map((r) => r.clave)).toEqual(['paquetes', 'politicas']);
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

describe('los seis renglones del plan de Ajustes (C1)', () => {
  // Con todo encendido: así la prueba no cambia cuando la sesión pasa cada uno a `existe: true`.
  const ENCENDIDOS = RENGLONES_AJUSTES.map((r) => ({ ...r, existe: true }));
  const claves = (perms: ReadonlySet<PermissionKey>) => renglonesPara(perms, ENCENDIDOS).map((r) => r.clave);
  const fila = (clave: string) => {
    const r = RENGLONES_AJUSTES.find((x) => x.clave === clave);
    return r ? [r.grupo, r.etiqueta, r.href, r.anyOf, r.icono] : null;
  };

  it('cada uno con su grupo, su nombre, su dirección, sus permisos y su ícono (p3-linea.js:70-73)', () => {
    expect(['horario', 'reformers', 'paquetes', 'politicas', 'textos', 'icono'].map(fila)).toEqual([
      ['Las clases', 'El horario de siempre', '/panel/ajustes/horario', ['horario.editar'], 'horario'],
      ['Las clases', 'Los reformers', '/panel/ajustes/reformers', ['horario.editar'], 'reformers'],
      ['Lo que vendes', 'Paquetes', '/panel/ajustes/paquetes', ['ajustes.ver', 'paquetes.editar'], 'paquetes'],
      ['Las reglas', 'Políticas', '/panel/ajustes/politicas', ['ajustes.ver', 'politicas.editar'], 'politicas'],
      ['Las reglas', 'Textos legales', '/panel/ajustes/textos', ['textos.editar'], 'textos'],
      ['La app y el equipo', 'Ícono de la app', '/panel/ajustes/icono', ['textos.editar'], 'icono'],
    ]);
  });

  it('Gerencia, con todo encendido: los once, en el orden de la página', () => {
    expect(claves(de('duena'))).toEqual(['estudio', 'equipo', 'galeria', 'publicar', 'horario', 'reformers', 'paquetes', 'politicas', 'textos', 'icono', 'permisos']);
  });

  it('Recepción ve Paquetes y Políticas por «Ver paquetes y políticas» (ajustes.ver), sin nada más', () => {
    expect(claves(de('recepcion'))).toEqual(['paquetes', 'politicas']);
    expect(claves(con('ajustes.ver'))).toEqual(['paquetes', 'politicas']);
  });

  it('quien los cambia sin ajustes.ver también los ve', () => {
    expect(claves(con('paquetes.editar'))).toEqual(['paquetes']);
    expect(claves(con('politicas.editar'))).toEqual(['politicas']);
  });

  it('el horario y los reformers con horario.editar; los textos y el ícono con textos.editar', () => {
    expect(claves(con('horario.editar'))).toEqual(['horario', 'reformers']);
    expect(claves(con('textos.editar'))).toEqual(['textos', 'icono']);
  });

  it('la coach no ve ninguno', () => {
    expect(claves(de('coach'))).toEqual([]);
  });

  it('el ícono de la app va antes de Permisos', () => {
    const grupo = renglonesPara(con('textos.editar', 'cuentas.gestionar'), ENCENDIDOS).filter((r) => r.grupo === 'La app y el equipo');
    expect(grupo.map((r) => r.etiqueta)).toEqual(['Ícono de la app', 'Permisos']);
  });

  it('cada renglón tiene su ícono dibujado', () => {
    for (const r of RENGLONES_AJUSTES) expect(NAV_ICONS[r.icono], r.clave).toBeTruthy();
  });

  it('«dónde estás»: cada dirección y sus hijas son de su renglón', () => {
    expect(ajusteDe('/panel/ajustes/horario')?.clave).toBe('horario');
    expect(ajusteDe('/panel/ajustes/reformers')?.clave).toBe('reformers');
    expect(ajusteDe('/panel/ajustes/paquetes/nuevo')?.clave).toBe('paquetes');
    expect(ajusteDe('/panel/ajustes/icono')?.clave).toBe('icono');
    expect(ajusteDe('/panel/ajustes')).toBeNull();
  });
});
