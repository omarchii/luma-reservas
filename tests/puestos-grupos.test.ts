import { describe, expect, it } from 'vitest';
import { PERMISSION_CATALOG } from '@/lib/permissions/catalog';
import { PERMISSION_GROUPS } from '@/lib/permissions/groups';
import { cuentaDeGrupo, textoDeCuenta } from '@/lib/puestos/grupos';

const grupo = (id: string) => PERMISSION_GROUPS.find((g) => g.id === id)!;

describe('cuentaDeGrupo: «N de M» de un grupo (p3-linea.js:334)', () => {
  it('cuenta solo lo prendido de ese grupo', () => {
    expect(cuentaDeGrupo(grupo('salud'), new Set(['salud.ver_todas', 'clases.ver_todas']))).toEqual({ prendidos: 1, total: 2 });
    expect(cuentaDeGrupo(grupo('salud'), new Set())).toEqual({ prendidos: 0, total: 2 });
  });
  it('los seis grupos juntos son todo el catálogo', () => {
    expect(PERMISSION_GROUPS.reduce((n, g) => n + cuentaDeGrupo(g, new Set()).total, 0)).toBe(PERMISSION_CATALOG.length);
    const todo = new Set(PERMISSION_CATALOG.map((p) => p.key));
    expect(PERMISSION_GROUPS.every((g) => cuentaDeGrupo(g, todo).prendidos === g.items.length)).toBe(true);
  });
  it('se escribe «3 de 9»', () => {
    expect(textoDeCuenta({ prendidos: 3, total: 9 })).toBe('3 de 9');
  });
});
