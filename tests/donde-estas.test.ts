import { describe, expect, it } from 'vitest';
import { estaEnSuCuenta, madreDe, migasDe } from '@/lib/panel/donde-estas';
import type { PermissionKey } from '@/lib/permissions/catalog';

describe('dónde estás (D-55)', () => {
  it('las pantallas del menú no llevan', () => {
    for (const r of ['/panel', '/panel/ajustes', '/panel/cuenta', '/panel/mi-perfil', '/panel/reportes']) expect(migasDe(r), r).toEqual([]);
  });
  it('un renglón de Ajustes empieza con «Ajustes ›»', () => {
    expect(migasDe('/panel/estudio')).toEqual([{ etiqueta: 'Ajustes', href: '/panel/ajustes' }, { etiqueta: 'Estudio' }]);
    expect(migasDe('/panel/usuarios')).toEqual([{ etiqueta: 'Ajustes', href: '/panel/ajustes' }, { etiqueta: 'Permisos' }]);
  });
  it('una hija de un renglón: con su nombre o, si la página no lo pone, el genérico', () => {
    expect(migasDe('/panel/equipo/abc', 'Vero')).toEqual([
      { etiqueta: 'Ajustes', href: '/panel/ajustes' },
      { etiqueta: 'Equipo', href: '/panel/equipo' },
      { etiqueta: 'Vero' },
    ]);
    expect(migasDe('/panel/equipo/nueva').at(-1)).toEqual({ etiqueta: 'Agregar al equipo' });
    expect(migasDe('/panel/equipo/solicitudes/7').at(-1)).toEqual({ etiqueta: 'Solicitud' });
    expect(migasDe('/panel/usuarios/u1').at(-1)).toEqual({ etiqueta: 'Persona' });
  });
  it('una hija de una parte del menú', () => {
    expect(migasDe('/panel/cuenta/clave', 'Contraseña')).toEqual([{ etiqueta: 'Cuenta', href: '/panel/cuenta' }, { etiqueta: 'Contraseña' }]);
  });
  it('Permisos vive en Ajustes aunque su dirección siga siendo /panel/usuarios', () => {
    expect(migasDe('/panel/usuarios').map((m) => m.etiqueta)).toEqual(['Ajustes', 'Permisos']);
    expect(migasDe('/panel/usuarios/abc', 'Dani').map((m) => m.etiqueta)).toEqual(['Ajustes', 'Permisos', 'Dani']);
    expect(migasDe('/panel/usuarios/nueva').map((m) => m.etiqueta)).toEqual(['Ajustes', 'Permisos', 'Agregar persona']);
  });
  it('una parte de Reportes empieza con «Reportes ›»', () => {
    for (const [ruta, etiqueta] of [['clases', 'Clases'], ['alumnas', 'Alumnas'], ['paquetes', 'Paquetes']]) {
      expect(migasDe(`/panel/reportes/${ruta}`)).toEqual([{ etiqueta: 'Reportes', href: '/panel/reportes' }, { etiqueta }]);
    }
    expect(madreDe('/panel/reportes/clases')).toBe('/panel/reportes');
  });
  it('Avisos no lleva (en el paso 5 se abre desde la campana)', () => {
    expect(migasDe('/panel/avisos')).toEqual([]);
  });
  it('«Por revisar» es hija del Inicio (T4 de las pantallas de la compra; DIBUJO-q §4.11)', () => {
    expect(migasDe('/panel/por-revisar')).toEqual([{ etiqueta: 'Inicio', href: '/panel' }, { etiqueta: 'Por revisar' }]);
    expect(madreDe('/panel/por-revisar')).toBe('/panel');
    // Solo esa ruta: otra que empiece igual no es «Por revisar».
    expect(migasDe('/panel/por-revisarla')).toEqual([]);
  });
});

describe('«sin acceso»: sin «dónde estás» ni ✕', () => {
  const con = (...p: PermissionKey[]) => new Set(p);
  it('en los renglones de Ajustes que no están en su cuenta, con sus hijas', () => {
    expect(estaEnSuCuenta('/panel/estudio', con())).toBe(false);
    expect(estaEnSuCuenta('/panel/equipo/abc', con('galeria.editar'))).toBe(false);
    expect(estaEnSuCuenta('/panel/equipo', con('perfil.aprobar'))).toBe(true);
    expect(estaEnSuCuenta('/panel/usuarios/u1', con('cuentas.gestionar'))).toBe(true);
    expect(estaEnSuCuenta('/panel/avisos', con())).toBe(true);
  });
  it('en una parte del menú que no le sale, con sus hijas; lo que no es una parte, sí', () => {
    for (const r of ['/panel/reportes', '/panel/reportes/clases', '/panel/reportes/paquetes']) {
      expect(estaEnSuCuenta(r, con('clases.ver_todas', 'alumnas.ver')), r).toBe(false);
      expect(estaEnSuCuenta(r, con('reportes.ver')), r).toBe(false);
      expect(estaEnSuCuenta(r, con('reportes.ver', 'clases.ver_todas', 'alumnas.ver')), r).toBe(true);
    }
    expect(estaEnSuCuenta('/panel/alumnas', con())).toBe(false);
    for (const r of ['/panel', '/panel/cuenta/clave', '/panel/por-revisar', '/panel/avisos']) expect(estaEnSuCuenta(r, con()), r).toBe(true);
  });
});

describe('cada parte de Reportes pide, además, el permiso de su dato', () => {
  const suyas = (dato: PermissionKey) => ['', '/clases', '/alumnas', '/paquetes'].filter((r) => estaEnSuCuenta(`/panel/reportes${r}`, new Set<PermissionKey>(['reportes.ver', dato])));
  it('con uno solo, las otras van sin «dónde estás» ni ✕', () => {
    expect(suyas('clases.ver_todas')).toEqual(['', '/clases']);
    expect(suyas('alumnas.ver')).toEqual(['', '/alumnas', '/paquetes']);
  });
});

describe('la madre: a dónde va la ✕ sin pantalla anterior', () => {
  it('la miga anterior o, si no hay, Inicio', () => {
    expect(madreDe('/panel/estudio')).toBe('/panel/ajustes');
    expect(madreDe('/panel/equipo/abc')).toBe('/panel/equipo');
    expect(madreDe('/panel/avisos')).toBe('/panel');
    expect(madreDe('/panel/cuenta')).toBe('/panel');
  });
});

describe('la página de un puesto (plan de Ajustes, B3)', () => {
  it('migas: Ajustes › Permisos › «Puesto nuevo» o su nombre; «Permisos» lleva a «Puestos» (decisión 27)', () => {
    expect(migasDe('/panel/usuarios/puestos/nuevo')).toEqual([
      { etiqueta: 'Ajustes', href: '/panel/ajustes' },
      { etiqueta: 'Permisos', href: '/panel/usuarios?lado=puestos' },
      { etiqueta: 'Puesto nuevo' },
    ]);
    expect(migasDe('/panel/usuarios/puestos/p_abc123def4', 'Redes').at(-1)).toEqual({ etiqueta: 'Redes' });
    expect(migasDe('/panel/usuarios/puestos/recepcion').at(-1)).toEqual({ etiqueta: 'Puesto' });
  });
  it('la madre de la ✕, sin pantalla anterior, es Permisos en «Puestos»', () => {
    expect(madreDe('/panel/usuarios/puestos/nuevo')).toBe('/panel/usuarios?lado=puestos');
    expect(madreDe('/panel/usuarios/puestos/p_abc123def4')).toBe('/panel/usuarios?lado=puestos');
  });
  it('lo demás de Permisos no cambia', () => {
    expect(madreDe('/panel/usuarios/u1')).toBe('/panel/usuarios');
    expect(migasDe('/panel/usuarios/nueva').at(-1)).toEqual({ etiqueta: 'Agregar persona' });
    expect(migasDe('/panel/usuarios')).toEqual([{ etiqueta: 'Ajustes', href: '/panel/ajustes' }, { etiqueta: 'Permisos' }]);
  });
});
