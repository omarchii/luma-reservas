import { describe, expect, it } from 'vitest';
import { DEFAULT_ROLE_TEMPLATES, PERMISSION_CATALOG, type PermissionKey } from '@/lib/permissions/catalog';
import { GRUPO_IDS, PERMISSION_GROUPS } from '@/lib/permissions/groups';

const enGrupos = PERMISSION_GROUPS.flatMap((g) => g.items.map((i) => i.key));
const item = (key: PermissionKey) => PERMISSION_GROUPS.flatMap((g) => g.items).find((i) => i.key === key)!;
const grupo = (id: string) => PERMISSION_GROUPS.find((g) => g.id === id)!;
const claves = (id: string) => grupo(id).items.map((i) => i.key);
const delCatalogo = (key: PermissionKey) => PERMISSION_CATALOG.find((p) => p.key === key)!;

describe('los 6 grupos de Permisos (sección 12 de la spec del panel; dibujo `PG`, p3-linea.js:308-321)', () => {
  it('cada permiso del catálogo tiene su interruptor, una sola vez: son 36', () => {
    expect(PERMISSION_CATALOG).toHaveLength(36);
    expect([...enGrupos].sort()).toEqual(PERMISSION_CATALOG.map((p) => p.key).sort());
  });

  it('son seis, en su orden, con su título y cuántos trae cada uno; ids sin espacios ni acentos', () => {
    expect(PERMISSION_GROUPS.map((g) => [g.id, g.title, g.items.length])).toEqual([
      ['clases', 'Clases', 12],
      ['salud', 'Salud', 2],
      ['alumnas', 'Alumnas', 9],
      ['ajustes', 'Ajustes', 5],
      ['pagina', 'Tu página', 6],
      ['accesos', 'Accesos', 2],
    ]);
    expect(PERMISSION_GROUPS.map((g) => g.id)).toEqual([...GRUPO_IDS]);
    for (const g of PERMISSION_GROUPS) expect(g.id).toMatch(/^[a-z0-9-]+$/);
  });

  it('cada grupo trae los suyos, en el orden del dibujo («en todas» junto a «de las que da»)', () => {
    expect(claves('clases')).toEqual([
      'clases.ver_todas', 'clases.ver_propias', 'lista.pasar', 'lista.corregir', 'clases.nota', 'clases.nota_todas',
      'reservas.alumnas', 'pausas.contestar', 'clases.cancelar', 'clases.mover', 'clases.coach', 'clases.abrir',
    ]);
    expect(claves('salud')).toEqual(['salud.ver_propias', 'salud.ver_todas']);
    expect(claves('alumnas')).toEqual([
      'alumnas.ver', 'alumnas.alta', 'alumnas.datos', 'paquetes.vender', 'paquetes.cortesia', 'clases.devolver',
      'clases.devolver_vencido', 'saldo.ajustar', 'alumnas.nota',
    ]);
    expect(claves('ajustes')).toEqual(['ajustes.ver', 'horario.editar', 'paquetes.editar', 'politicas.editar', 'textos.editar']);
    expect(claves('pagina')).toEqual(['estudio.ver', 'estudio.editar', 'equipo.editar', 'galeria.editar', 'web.publicar', 'perfil.proponer']);
    expect(claves('accesos')).toEqual(['perfil.aprobar', 'cuentas.gestionar']);
  });

  it('los nombres que fija la sección 12, iguales en el catálogo (la bitácora dice «Le dio a … el permiso "…"»)', () => {
    expect(item('clases.nota').label).toBe('Escribir la nota de las clases que da');
    expect(item('clases.nota_todas').label).toBe('Escribir la nota en todas las clases');
    expect(item('clases.abrir').label).toBe('Agregar una clase o abrir un día antes');
    for (const k of ['clases.nota', 'clases.nota_todas', 'clases.abrir'] as const) expect(delCatalogo(k).label).toBe(item(k).label);
  });

  it('todo trae nombre y texto corto', () => {
    for (const i of PERMISSION_GROUPS.flatMap((g) => g.items)) {
      expect(i.label).not.toBe('');
      expect(i.description).not.toBe('');
    }
  });

  it('la plantilla de fábrica: Gerencia y Recepción empiezan con «en todas»; Coach, no; los tres con «de las que da»', () => {
    expect(DEFAULT_ROLE_TEMPLATES.duena).toContain('clases.nota_todas');
    expect(DEFAULT_ROLE_TEMPLATES.recepcion).toContain('clases.nota_todas');
    expect(DEFAULT_ROLE_TEMPLATES.coach).not.toContain('clases.nota_todas');
    for (const p of ['duena', 'recepcion', 'coach'] as const) expect(DEFAULT_ROLE_TEMPLATES[p]).toContain('clases.nota');
  });
});

describe('los textos dicen la regla de hoy (casos de Fable del panel, 1, 5, 18 y 20)', () => {
  const textos = (key: PermissionKey) => [delCatalogo(key).description, item(key).description];

  it('salud en sus clases: de hoy en adelante y de los últimos días, sin un número fijo (sale de un ajuste)', () => {
    for (const t of textos('salud.ver_propias')) {
      expect(t).toMatch(/de hoy en adelante y de los últimos días/i);
      expect(t).not.toMatch(/\d/);
    }
  });

  it('salud en todas las clases: sin ventana', () => {
    for (const t of textos('salud.ver_todas')) expect(t).toContain('de cualquier fecha');
  });

  it('la nota: «de las que da», solo en las suyas; «en todas», en cualquiera que vea', () => {
    expect(delCatalogo('clases.nota').description).toContain('en las clases que da');
    expect(delCatalogo('clases.nota_todas').description).toContain('en cualquier clase que vea');
    expect(item('clases.nota_todas').description).toContain('En cualquier clase que vea');
  });

  it('una clase que no se dio se cancela ese mismo día', () => {
    for (const t of textos('clases.cancelar')) expect(t).toContain('Una clase que no se dio, también ese mismo día.');
  });

  it('la coach se cambia hasta que termina; si no ha empezado, se avisa', () => {
    for (const t of textos('clases.coach')) expect(t).toMatch(/hasta que termina.*Si no ha empezado, se les avisa a las alumnas\./i);
  });
});
