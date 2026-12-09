import { describe, expect, it } from 'vitest';
import { PERMISSION_CATALOG } from '@/lib/permissions/catalog';
import { PERMISSION_GROUPS } from '@/lib/permissions/groups';

const enGrupos = PERMISSION_GROUPS.flatMap((g) => g.items.map((i) => i.key));

describe('grupos de permisos de la pantalla de una cuenta', () => {
  it('cada permiso del catálogo tiene su interruptor, una sola vez', () => {
    expect([...enGrupos].sort()).toEqual(PERMISSION_CATALOG.map((p) => p.key).sort());
  });

  it('cada grupo tiene un id distinto, sin espacios ni acentos (aria-labelledby lee ids separados por espacio)', () => {
    const ids = PERMISSION_GROUPS.map((g) => g.id);
    for (const id of ids) expect(id).toMatch(/^[a-z0-9-]+$/);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('«Clases y reservas» trae los trece en el orden del catálogo, con su nombre del catálogo', () => {
    const grupo = PERMISSION_GROUPS.find((g) => g.title === 'Clases y reservas')!;
    // Hasta `clases.abrir` (+1 de la 2b, 2026-12-07): después vienen los nueve de Alumnas y los cinco de Ajustes, en sus grupos.
    const delCatalogo = PERMISSION_CATALOG.slice(
      PERMISSION_CATALOG.findIndex((p) => p.key === 'clases.ver_todas'),
      PERMISSION_CATALOG.findIndex((p) => p.key === 'clases.abrir') + 1,
    );
    expect(delCatalogo).toHaveLength(13);
    expect(grupo.items.map((i) => i.key)).toEqual(delCatalogo.map((p) => p.key));
    expect(grupo.items.map((i) => i.label)).toEqual(delCatalogo.map((p) => p.label));
    for (const i of grupo.items) expect(i.description).not.toBe('');
  });
});

describe('los textos dicen la regla de hoy (casos de Fable del panel, 18 y 20)', () => {
  const textos = (key: string) => [
    PERMISSION_CATALOG.find((p) => p.key === key)!.description,
    PERMISSION_GROUPS.flatMap((g) => g.items).find((i) => i.key === key)!.description,
  ];

  it('salud en sus clases: de hoy en adelante y de los últimos días, sin un número fijo (sale de un ajuste)', () => {
    for (const t of textos('salud.ver_propias')) {
      expect(t).toContain('de hoy en adelante y de los últimos días');
      expect(t).not.toMatch(/\d/);
    }
  });

  it('salud en todas las clases: sin ventana', () => {
    for (const t of textos('salud.ver_todas')) expect(t).toContain('de cualquier fecha');
  });

  it('la nota: una coach la escribe solo en las clases que da', () => {
    for (const t of textos('clases.nota')) expect(t).toContain('una coach la escribe solo en las clases que da');
  });
});

describe('cancelar y cambiar la coach, con las decisiones del 2026-12-06 (casos de Fable del panel, 1 y 5)', () => {
  const textos = (key: string) => [
    PERMISSION_CATALOG.find((p) => p.key === key)!.description,
    PERMISSION_GROUPS.flatMap((g) => g.items).find((i) => i.key === key)!.description,
  ];
  it('una clase que no se dio se cancela ese mismo día', () => {
    for (const t of textos('clases.cancelar')) expect(t).toContain('Una clase que no se dio, también ese mismo día.');
  });
  it('la coach se cambia hasta que termina; si no ha empezado, se avisa', () => {
    for (const t of textos('clases.coach')) expect(t).toMatch(/hasta que termina.*Si no ha empezado, se les avisa a las alumnas\./i);
  });
});
