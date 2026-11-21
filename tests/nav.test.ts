import { describe, expect, it } from 'vitest';
import { NAV_ITEMS, dockItems, isAllowed, navGroups } from '@/components/shell/nav-items';
import { DEFAULT_ROLE_TEMPLATES, type PermissionKey } from '@/lib/permissions/catalog';

const perms = (role: keyof typeof DEFAULT_ROLE_TEMPLATES) => new Set(DEFAULT_ROLE_TEMPLATES[role]);
const hrefs = (p: ReadonlySet<PermissionKey>) => navGroups(p).flatMap((g) => g.items.map((i) => i.href));

describe('menú', () => {
  it('agrupa el menú como en P3 y oculta lo que no se puede abrir', () => {
    const duena = new Set(['estudio.ver', 'estudio.editar', 'equipo.editar', 'perfil.aprobar', 'galeria.editar', 'cuentas.gestionar', 'web.publicar'] as const);
    expect(navGroups(duena).map((g) => [g.label, g.items.map((i) => i.label)])).toEqual([
      [null, ['Inicio']],
      ['Tu página', ['Estudio', 'Equipo', 'Galería']],
      ['Accesos', ['Usuarios']],
      ['Para ti', ['Avisos', 'Mi cuenta']],
    ]);
    const coach = new Set(['perfil.proponer'] as const);
    expect(navGroups(coach).map((g) => [g.label, g.items.map((i) => i.label)])).toEqual([
      [null, ['Inicio']],
      ['Tu página', ['Mi perfil']],
      ['Para ti', ['Avisos', 'Mi cuenta']],
    ]);
  });

  it('sin ningún permiso quedan Inicio, Avisos y Mi cuenta', () => {
    expect(hrefs(new Set())).toEqual(['/panel', '/panel/avisos', '/panel/cuenta']);
  });

  it('la barra del celular lleva 4 secciones y "Más" con el resto', () => {
    // Con las plantillas reales: si cambia lo que trae una dueña o una coach, la barra también cambia y esto avisa.
    const d = dockItems(perms('duena'));
    expect(d.main.map((i) => i.label)).toEqual(['Inicio', 'Estudio', 'Equipo', 'Galería']);
    expect(d.more.map((i) => i.label)).toEqual(['Usuarios', 'Avisos', 'Mi cuenta']);
    expect(dockItems(perms('coach')).main.map((i) => i.label)).toEqual(['Inicio', 'Mi perfil', 'Avisos']);
    expect(dockItems(perms('coach')).more.map((i) => i.label)).toEqual(['Mi cuenta']);
  });

  it('Mi cuenta va siempre en "Más", aunque haya lugar en la barra', () => {
    const four = new Set(['estudio.ver', 'galeria.editar'] as const);
    expect(dockItems(four).main.map((i) => i.label)).toEqual(['Inicio', 'Estudio', 'Galería', 'Avisos']);
    expect(dockItems(four).more.map((i) => i.label)).toEqual(['Mi cuenta']);
    expect(dockItems(new Set()).main.map((i) => i.label)).toEqual(['Inicio', 'Avisos']);
    expect(dockItems(new Set()).more.map((i) => i.label)).toEqual(['Mi cuenta']);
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

  it('Publicar no va en el menú lateral ni en la barra del celular (vive arriba)', () => {
    const all = new Set(NAV_ITEMS.flatMap((i) => i.anyOf ?? []));
    expect(hrefs(perms('duena'))).not.toContain('/panel/publicar');
    const d = dockItems(all);
    expect([...d.main, ...d.more].map((i) => i.href)).not.toContain('/panel/publicar');
  });
});
