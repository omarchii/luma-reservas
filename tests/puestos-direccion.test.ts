import { describe, expect, it } from 'vitest';
import {
  agregarPersonaHref,
  esPaginaDePuesto,
  FILTRO_SIN_PUESTO,
  FILTRO_SOPORTE,
  leerPermisos,
  permisosHref,
  personaHref,
  PUESTO_NUEVO_HREF,
  puestoHref,
  PUESTOS_HREF,
} from '@/lib/puestos/direccion';

describe('la dirección de Permisos (decisión 21; lectura 10)', () => {
  it('«Personas» y «Todas» no se escriben; el lado y el filtro sí', () => {
    expect(permisosHref()).toBe('/panel/usuarios');
    expect(permisosHref({ lado: 'personas', puesto: null })).toBe('/panel/usuarios');
    expect(permisosHref({ lado: 'puestos' })).toBe('/panel/usuarios?lado=puestos');
    expect(permisosHref({ puesto: 'coach' })).toBe('/panel/usuarios?puesto=coach');
    expect(permisosHref({ lado: 'puestos', puesto: 'p_ab12cd34ef' })).toBe('/panel/usuarios?lado=puestos&puesto=p_ab12cd34ef');
  });
  it('lee lo que dice la dirección; lo que no entiende es «Personas»', () => {
    expect(leerPermisos(new URLSearchParams('lado=puestos&puesto=recepcion'))).toEqual({ lado: 'puestos', puesto: 'recepcion' });
    expect(leerPermisos(new URLSearchParams('lado=otro&puesto='))).toEqual({ lado: 'personas', puesto: null });
    expect(leerPermisos(new URLSearchParams(''))).toEqual({ lado: 'personas', puesto: null });
  });
  it('«Sin puesto» y «Soporte» no chocan con una clave (los tres de siempre o p_…)', () => {
    expect([FILTRO_SIN_PUESTO, FILTRO_SOPORTE]).toEqual(['sin-puesto', 'soporte']);
  });
  it('las otras direcciones de Permisos', () => {
    expect(PUESTO_NUEVO_HREF).toBe('/panel/usuarios/puestos/nuevo');
    expect(puestoHref('p_ab12cd34ef')).toBe('/panel/usuarios/puestos/p_ab12cd34ef');
    expect(agregarPersonaHref()).toBe('/panel/usuarios/nueva');
    expect(agregarPersonaHref('recepcion')).toBe('/panel/usuarios/nueva?puesto=recepcion');
    expect(personaHref('u1')).toBe('/panel/usuarios/u1');
  });
  it('la página de un puesto, nuevo o uno que existe (B3: sus migas y su madre)', () => {
    expect(PUESTOS_HREF).toBe('/panel/usuarios/puestos');
    expect(esPaginaDePuesto('/panel/usuarios/puestos/nuevo')).toBe(true);
    expect(esPaginaDePuesto('/panel/usuarios/puestos/p_ab12cd34ef')).toBe(true);
    expect(esPaginaDePuesto('/panel/usuarios/puestos')).toBe(false);
    expect(esPaginaDePuesto('/panel/usuarios/u1')).toBe(false);
  });
});
