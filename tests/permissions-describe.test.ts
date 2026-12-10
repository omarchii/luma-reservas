import { describe, expect, it } from 'vitest';
import { DEFAULT_ROLE_TEMPLATES } from '@/lib/permissions/catalog';
import { describePermissions, extrasForRole, missingForRole, shortPermissions } from '@/lib/permissions/describe';

describe('permisos en palabras', () => {
  it('coach con un extra', () => {
    expect(describePermissions('Gaby', ['perfil.proponer', 'galeria.editar'])).toBe('Gaby puede proponer cambios a su perfil y cambiar las fotos de la galería. Nada más.');
  });
  it('sin permisos', () => {
    expect(describePermissions('Mariana', [])).toBe('Mariana todavía no puede cambiar nada. Puede entrar y ver sus avisos.');
  });
  it('dueña completa', () => {
    expect(describePermissions('Ximena', DEFAULT_ROLE_TEMPLATES.duena)).toBe('Ximena puede hacer todo en el panel.');
  });
  it('"ver" sobra si también puede cambiar', () => {
    expect(describePermissions('Recepción', ['estudio.ver', 'estudio.editar'])).toBe('Recepción puede cambiar los datos del estudio. Nada más.');
    expect(describePermissions('Recepción', ['estudio.ver'])).toBe('Recepción puede ver los datos del estudio. Nada más.');
  });
  it('tres o más se juntan con comas y "y"', () => {
    expect(describePermissions('Vero', ['perfil.proponer', 'equipo.editar', 'web.publicar'])).toBe('Vero puede cambiar el equipo, proponer cambios a su perfil y publicar en la página. Nada más.');
  });
  it('marca lo que se sale del rol', () => {
    expect(extrasForRole('coach', ['perfil.proponer', 'galeria.editar'])).toEqual(['galeria.editar']);
    expect(extrasForRole('duena', ['estudio.ver'])).toEqual([]);
    expect(extrasForRole(null, ['estudio.ver'])).toEqual(['estudio.ver']);
  });
  it('usa la plantilla guardada si se la dan', () => {
    expect(extrasForRole('coach', ['perfil.proponer', 'galeria.editar'], ['perfil.proponer', 'galeria.editar'])).toEqual([]);
    expect(missingForRole('coach', ['galeria.editar'])).toEqual(['perfil.proponer', 'clases.ver_propias', 'lista.pasar', 'salud.ver_propias', 'clases.nota']);
    expect(missingForRole('coach', ['galeria.editar'], [])).toEqual([]);
  });
  it('la coach de arranque, en palabras', () => {
    expect(describePermissions('Gaby', DEFAULT_ROLE_TEMPLATES.coach)).toBe('Gaby puede proponer cambios a su perfil, ver sus clases, pasar lista en sus clases, ver lo de salud en sus clases y escribir la nota de las clases que da. Nada más.');
  });
  it('la nota: «en todas» cubre a «de las que da»', () => {
    expect(describePermissions('Dani', ['clases.nota', 'clases.nota_todas'])).toBe('Dani puede escribir la nota en todas las clases. Nada más.');
    expect(shortPermissions(['clases.nota'])).toBe('La nota de sus clases');
    expect(shortPermissions(DEFAULT_ROLE_TEMPLATES.duena)).toBe('Todo');
  });
  it('"sus clases" sobra si ve todas', () => {
    expect(shortPermissions(['clases.ver_todas', 'clases.ver_propias', 'salud.ver_propias', 'salud.ver_todas'])).toBe('Todas las clases y salud en todas las clases');
  });
  it('sin "Ver los datos del estudio" no es todo, aunque pueda cambiarlos', () => {
    const sinVer = DEFAULT_ROLE_TEMPLATES.duena.filter((k) => k !== 'estudio.ver');
    expect(shortPermissions(sinVer)).not.toBe('Todo');
    expect(describePermissions('Ximena', sinVer)).not.toBe('Ximena puede hacer todo en el panel.');
  });
  it('frase corta para la tabla', () => {
    expect(shortPermissions(['perfil.proponer'])).toBe('Su perfil');
    expect(shortPermissions(['perfil.proponer', 'galeria.editar'])).toBe('Su perfil y la galería');
    expect(shortPermissions(['estudio.ver', 'estudio.editar'])).toBe('Datos del estudio');
    expect(shortPermissions([])).toBe('Nada todavía');
    expect(shortPermissions(DEFAULT_ROLE_TEMPLATES.duena)).toBe('Todo');
    expect(shortPermissions(['estudio.ver', 'estudio.editar', 'equipo.editar', 'perfil.aprobar', 'galeria.editar', 'cuentas.gestionar', 'web.publicar'])).not.toBe('Todo');
  });
});
