import { describe, expect, it } from 'vitest';
import { NAV_ITEMS, isAllowed, mobileBarItems, visibleItems } from '@/components/shell/nav-items';
import { DEFAULT_ROLE_TEMPLATES } from '@/lib/permissions/catalog';

const perms = (role: keyof typeof DEFAULT_ROLE_TEMPLATES) => new Set(DEFAULT_ROLE_TEMPLATES[role]);

describe('menú', () => {
  it('la barra del teléfono solo trae lo que se puede abrir, máximo 5', () => {
    const all = new Set(NAV_ITEMS.flatMap((i) => i.anyOf ?? []));
    expect(mobileBarItems(all).length).toBeLessThanOrEqual(5);
    expect(mobileBarItems(perms('duena')).map((i) => i.label)).toEqual(['Inicio', 'Estudio', 'Equipo', 'Galería', 'Publicar']);
    expect(mobileBarItems(perms('coach')).map((i) => i.label)).toEqual(['Inicio', 'Mi perfil']);
    expect(mobileBarItems(perms('recepcion')).map((i) => i.label)).toEqual(['Inicio']);
  });

  it('en computadora, lo demás se ve con candado', () => {
    expect(visibleItems(perms('coach')).map((i) => i.label)).toEqual(['Inicio', 'Estudio', 'Equipo', 'Galería', 'Mi perfil', 'Usuarios']);
  });

  it('Mi perfil solo aparece a quien puede proponer cambios', () => {
    expect(visibleItems(perms('duena')).map((i) => i.href)).not.toContain('/panel/mi-perfil');
    expect(visibleItems(perms('coach')).map((i) => i.href)).toContain('/panel/mi-perfil');
  });

  it('Equipo lo abre quien edita el equipo o aprueba solicitudes', () => {
    const equipo = NAV_ITEMS.find((i) => i.href === '/panel/equipo')!;
    expect(isAllowed(equipo, new Set(['perfil.aprobar']))).toBe(true);
    expect(isAllowed(equipo, new Set(['equipo.editar']))).toBe(true);
    expect(isAllowed(equipo, perms('coach'))).toBe(false);
  });

  it('Publicar va en la barra del teléfono, no en el menú lateral', () => {
    expect(visibleItems(perms('duena')).map((i) => i.href)).not.toContain('/panel/publicar');
    expect(visibleItems(perms('coach')).map((i) => i.href)).not.toContain('/panel/publicar');
    expect(mobileBarItems(perms('coach')).map((i) => i.href)).not.toContain('/panel/publicar');
  });

  it('si no caben, Publicar se queda en la barra', () => {
    const all = new Set(NAV_ITEMS.flatMap((i) => i.anyOf ?? []));
    const bar = mobileBarItems(all);
    expect(bar).toHaveLength(5);
    expect(bar.at(-1)!.href).toBe('/panel/publicar');
  });
});
