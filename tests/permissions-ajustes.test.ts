import { describe, expect, it } from 'vitest';
import { eq, inArray } from 'drizzle-orm';
import { user, userPermission } from '@/db/schema';
import { DEFAULT_ROLE_TEMPLATES, PERMISSION_CATALOG, type PermissionKey } from '@/lib/permissions/catalog';
import { describePermissions, shortPermissions } from '@/lib/permissions/describe';
import { PERMISSION_GROUPS } from '@/lib/permissions/groups';
import { LOTE_AJUSTES, repartirPermisosNuevos } from '@/lib/permissions/reparto';
import { syncCatalog } from '@/lib/permissions/service';
import { createTestDb, makeMember } from './helpers/db';

// Al equipo se le habla de las alumnas, nunca de «tú».
const A_LA_ALUMNA = /\b(tu|tus|tienes|te)\b/i;

const NUEVOS: PermissionKey[] = ['clases.abrir', 'ajustes.ver', 'horario.editar', 'paquetes.editar', 'politicas.editar', 'textos.editar'];
const DE_AJUSTES: PermissionKey[] = ['ajustes.ver', 'horario.editar', 'paquetes.editar', 'politicas.editar', 'textos.editar'];

// Los nombres de la sección 12 de la spec del panel (parte 1).
const NOMBRES: Record<string, string> = {
  'clases.abrir': 'Abrir una clase o un día antes',
  'ajustes.ver': 'Ver paquetes y políticas',
  'horario.editar': 'Cambiar el horario y los reformers',
  'paquetes.editar': 'Cambiar los paquetes',
  'politicas.editar': 'Cambiar las políticas',
  'textos.editar': 'Cambiar los textos y el ícono',
};

// Los textos cortos del dibujo del bloque 3 (p3-linea.js, `PG`).
const CORTOS: Record<string, string> = {
  'clases.abrir': 'Fuera del horario de siempre.',
  'ajustes.ver': 'Sin cambiarlos.',
  'horario.editar': 'El horario de siempre y los lugares.',
  'paquetes.editar': 'Precios, vigencias y cuáles se venden.',
  'politicas.editar': 'Cancelar, lista de espera, pausas y avisos.',
  'textos.editar': 'Términos, privacidad y el ícono de la app.',
};

describe('permisos de la semana y de Ajustes', () => {
  it('están en el catálogo con el nombre de la spec y una descripción en tercera persona', () => {
    for (const k of NUEVOS) {
      const p = PERMISSION_CATALOG.find((x) => x.key === k);
      expect(p, k).toBeDefined();
      expect(p!.label).toBe(NOMBRES[k]);
      expect(p!.description).not.toBe('');
      expect(p!.description).not.toMatch(A_LA_ALUMNA);
    }
  });

  it('«Abrir una clase o un día antes» cierra el grupo «Clases y reservas»; los otros cinco forman el grupo «Ajustes»', () => {
    const clases = PERMISSION_GROUPS.find((g) => g.id === 'clases')!;
    expect(clases.items.at(-1)).toEqual({ key: 'clases.abrir', label: NOMBRES['clases.abrir'], description: CORTOS['clases.abrir'] });
    const ajustes = PERMISSION_GROUPS.find((g) => g.id === 'ajustes')!;
    expect(ajustes.title).toBe('Ajustes');
    expect(ajustes.items.map((i) => i.key)).toEqual(DE_AJUSTES);
    for (const i of ajustes.items) {
      expect(i.label).toBe(NOMBRES[i.key]);
      expect(i.description).toBe(CORTOS[i.key]);
      expect(i.description).not.toMatch(A_LA_ALUMNA);
    }
    // Ajustes va después de Alumnas.
    expect(PERMISSION_GROUPS.map((g) => g.id).slice(-2)).toEqual(['alumnas', 'ajustes']);
  });

  it('Gerencia trae los seis, Recepción solo ver paquetes y políticas, la coach ninguno', () => {
    expect(NUEVOS.filter((k) => DEFAULT_ROLE_TEMPLATES.duena.includes(k))).toEqual(NUEVOS);
    expect(NUEVOS.filter((k) => DEFAULT_ROLE_TEMPLATES.recepcion.includes(k))).toEqual(['ajustes.ver']);
    expect(NUEVOS.filter((k) => DEFAULT_ROLE_TEMPLATES.coach.includes(k))).toEqual([]);
  });

  it('en palabras: «ver paquetes y políticas» sobra si también puede cambiar los dos', () => {
    expect(describePermissions('Vero', ['ajustes.ver'])).toBe('Vero puede ver los paquetes y las políticas. Nada más.');
    expect(describePermissions('Vero', ['ajustes.ver', 'paquetes.editar', 'politicas.editar'])).toBe('Vero puede cambiar los paquetes y cambiar las políticas. Nada más.');
    expect(shortPermissions(['ajustes.ver', 'paquetes.editar', 'politicas.editar'])).toBe('Los paquetes y las políticas');
    expect(shortPermissions(['clases.abrir', 'horario.editar'])).toBe('Abrir clases y días y el horario y los reformers');
    // La plantilla de Gerencia sigue siendo «todo».
    expect(shortPermissions(DEFAULT_ROLE_TEMPLATES.duena)).toBe('Todo');
  });

  it('el reparto da a Gerencia los seis, a Recepción solo ajustes.ver, a la coach nada, a Soporte los seis, y una sola vez', async () => {
    const db = await createTestDb();
    await syncCatalog(db);
    const g = await makeMember(db, { role: 'duena', permissions: [] });
    const r = await makeMember(db, { role: 'recepcion', permissions: [] });
    const c = await makeMember(db, { role: 'coach', permissions: [] });
    const s = await makeMember(db, { role: 'duena', permissions: [], support: true });
    const de = async (id: string) =>
      (await db.select({ k: userPermission.permissionKey }).from(userPermission).where(eq(userPermission.userId, id))).map((x) => x.k).sort();
    expect(await repartirPermisosNuevos(db, LOTE_AJUSTES)).toBe(6 + 1 + 0 + 6);
    expect(await de(g.id)).toEqual([...NUEVOS].sort());
    expect(await de(r.id)).toEqual(['ajustes.ver']);
    expect(await de(c.id)).toEqual([]);
    expect(await de(s.id)).toEqual([...NUEVOS].sort());
    expect(await repartirPermisosNuevos(db, LOTE_AJUSTES)).toBe(0);
    // Filtra por las cuatro cuentas creadas: no depende de que createTestDb no siembre ninguna.
    expect(await db.select({ id: user.id }).from(user).where(inArray(user.id, [g.id, r.id, c.id, s.id]))).toHaveLength(4);
  });
});
