import { describe, expect, it } from 'vitest';
import { DEFAULT_ROLE_TEMPLATES, PERMISSION_CATALOG, isPermissionKey, type PermissionKey } from '@/lib/permissions/catalog';
import type { PuestoDeSiempre } from '@/lib/puestos/nombres';

const NUEVOS = [
  'clases.ver_todas',
  'clases.ver_propias',
  'lista.pasar',
  'lista.corregir',
  'salud.ver_propias',
  'salud.ver_todas',
  'clases.nota',
  'reservas.alumnas',
  'pausas.contestar',
  'clases.cancelar',
  'clases.mover',
  'clases.coach',
] as const;

describe('permisos del panel de reservas', () => {
  it('existen en el catálogo, con nombre y descripción', () => {
    for (const k of NUEVOS) {
      expect(isPermissionKey(k)).toBe(true);
      const p = PERMISSION_CATALOG.find((x) => x.key === k)!;
      expect(p.label).not.toBe('');
      expect(p.description).not.toBe('');
    }
  });

  it('las plantillas de arranque son las aprobadas (2026-12-06, decisiones 7 a 12)', () => {
    const tiene = (rol: PuestoDeSiempre) => NUEVOS.filter((k) => (DEFAULT_ROLE_TEMPLATES[rol] as readonly PermissionKey[]).includes(k));
    expect(tiene('duena')).toEqual([
      'clases.ver_todas', 'lista.pasar', 'lista.corregir', 'salud.ver_todas', 'clases.nota', 'reservas.alumnas', 'pausas.contestar',
      'clases.cancelar', 'clases.mover', 'clases.coach',
    ]);
    expect(tiene('recepcion')).toEqual(['clases.ver_todas', 'clases.nota', 'reservas.alumnas', 'pausas.contestar']);
    expect(tiene('coach')).toEqual(['clases.ver_propias', 'lista.pasar', 'salud.ver_propias', 'clases.nota']);
  });
});
