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

  it('«Clases y reservas» trae los doce en el orden del catálogo, con su nombre del catálogo', () => {
    const grupo = PERMISSION_GROUPS.find((g) => g.title === 'Clases y reservas')!;
    const delCatalogo = PERMISSION_CATALOG.slice(PERMISSION_CATALOG.findIndex((p) => p.key === 'clases.ver_todas'));
    expect(grupo.items.map((i) => i.key)).toEqual(delCatalogo.map((p) => p.key));
    expect(grupo.items.map((i) => i.label)).toEqual(delCatalogo.map((p) => p.label));
    for (const i of grupo.items) expect(i.description).not.toBe('');
  });
});
