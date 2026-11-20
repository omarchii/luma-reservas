import { describe, expect, it } from 'vitest';
import { NAV_ITEMS, isAllowed, mobileBarItems, navGroups } from '@/components/shell/nav-items';
import { DEFAULT_ROLE_TEMPLATES, type PermissionKey } from '@/lib/permissions/catalog';

const perms = (role: keyof typeof DEFAULT_ROLE_TEMPLATES) => new Set(DEFAULT_ROLE_TEMPLATES[role]);
const hrefs = (p: ReadonlySet<PermissionKey>) => navGroups(p).flatMap((g) => g.items.map((i) => i.href));

describe('menú', () => {
  it('agrupa el menú como en P3 y oculta lo que no se puede abrir', () => {
    const duena = new Set(['estudio.ver', 'estudio.editar', 'equipo.editar', 'perfil.aprobar', 'galeria.editar', 'cuentas.gestionar', 'web.publicar'] as const);
    expect(navGroups(duena).map((g) => [g.label, g.items.map((i) => i.label)])).toEqual([
      ['Tu página', ['Inicio', 'Estudio', 'Equipo', 'Galería']],
      ['Accesos', ['Usuarios']],
      ['Para ti', ['Avisos', 'Mi cuenta']],
    ]);
    const coach = new Set(['perfil.proponer'] as const);
    expect(navGroups(coach).map((g) => [g.label, g.items.map((i) => i.label)])).toEqual([
      ['Tu página', ['Inicio', 'Mi perfil']],
      ['Para ti', ['Avisos', 'Mi cuenta']],
    ]);
  });

  it('sin ningún permiso quedan Inicio, Avisos y Mi cuenta', () => {
    expect(hrefs(new Set())).toEqual(['/panel', '/panel/avisos', '/panel/cuenta']);
  });

  it('la barra del teléfono solo trae lo que se puede abrir, máximo 5', () => {
    const all = new Set(NAV_ITEMS.flatMap((i) => i.anyOf ?? []));
    expect(mobileBarItems(all).length).toBeLessThanOrEqual(5);
    expect(mobileBarItems(perms('duena')).map((i) => i.label)).toEqual(['Inicio', 'Estudio', 'Equipo', 'Galería', 'Publicar']);
    expect(mobileBarItems(perms('coach')).map((i) => i.label)).toEqual(['Inicio', 'Mi perfil']);
    expect(mobileBarItems(perms('recepcion')).map((i) => i.label)).toEqual(['Inicio']);
  });

  it('Mi perfil solo aparece a quien puede proponer cambios', () => {
    expect(hrefs(perms('duena'))).not.toContain('/panel/mi-perfil');
    expect(hrefs(perms('coach'))).toContain('/panel/mi-perfil');
  });

  it('Equipo lo abre quien edita el equipo o aprueba solicitudes', () => {
    const equipo = NAV_ITEMS.find((i) => i.href === '/panel/equipo')!;
    expect(isAllowed(equipo, new Set(['perfil.aprobar']))).toBe(true);
    expect(isAllowed(equipo, new Set(['equipo.editar']))).toBe(true);
    expect(isAllowed(equipo, perms('coach'))).toBe(false);
  });

  it('Publicar va en la barra del teléfono, no en el menú lateral', () => {
    expect(hrefs(perms('duena'))).not.toContain('/panel/publicar');
    expect(hrefs(perms('coach'))).not.toContain('/panel/publicar');
    expect(mobileBarItems(perms('coach')).map((i) => i.href)).not.toContain('/panel/publicar');
  });

  it('si no caben, Publicar se queda en la barra', () => {
    const all = new Set(NAV_ITEMS.flatMap((i) => i.anyOf ?? []));
    const bar = mobileBarItems(all);
    expect(bar).toHaveLength(5);
    expect(bar.at(-1)!.href).toBe('/panel/publicar');
  });
});
