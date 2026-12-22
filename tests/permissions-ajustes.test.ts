import { describe, expect, it } from 'vitest';
import { and, eq } from 'drizzle-orm';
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
// Con «Cambiar los cobros y recibos» (3c, dibujo J4), que va en el lote de Caja 3c.
const DE_AJUSTES: PermissionKey[] = ['ajustes.ver', 'horario.editar', 'paquetes.editar', 'cobros.editar', 'politicas.editar', 'textos.editar'];

// Los nombres de la sección 12 de la spec del panel (parte 1).
const NOMBRES: Record<string, string> = {
  'clases.abrir': 'Agregar una clase o abrir un día antes',
  'ajustes.ver': 'Ver paquetes y políticas',
  'horario.editar': 'Cambiar el horario y los reformers',
  'paquetes.editar': 'Cambiar los paquetes',
  'cobros.editar': 'Cambiar los cobros y recibos',
  'politicas.editar': 'Cambiar las políticas',
  'textos.editar': 'Cambiar los textos y el ícono',
};

// Los textos cortos del dibujo del bloque 3 (p3-linea.js, `PG`); el de las políticas, del dibujo de H9 (R3, `p16per`,
// aprobado el 2026-12-20, 1797790293-4a3b), que suma «y el cobro en línea».
const CORTOS: Record<string, string> = {
  'clases.abrir': 'Fuera del horario de siempre.',
  'ajustes.ver': 'Sin cambiarlos.',
  'horario.editar': 'El horario de siempre y los lugares.',
  'paquetes.editar': 'Precios, vigencias y cuáles se venden.',
  'cobros.editar': 'Formas de pago, IVA y datos del recibo.',
  'politicas.editar': 'Las reglas para cancelar, la lista de espera, las pausas, los avisos y el cobro en línea.',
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
    // R3 de H9: la del catálogo también suma «y el cobro en línea» (DIBUJO-s.md §5).
    expect(PERMISSION_CATALOG.find((x) => x.key === 'politicas.editar')!.description).toBe('Las reglas para cancelar, la lista de espera, las pausas, los avisos y el cobro en línea.');
    // D-55: crear una clase extra se dice «agregar», también en la descripción larga.
    expect(PERMISSION_CATALOG.find((x) => x.key === 'clases.abrir')!.description).toMatch(/^Agrega una clase fuera del horario de siempre/);
  });

  it('«Agregar una clase o abrir un día antes» cierra el grupo «Clases»; los de Ajustes, con «Cambiar los cobros y recibos» (3c), forman el grupo «Ajustes»', () => {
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
    // Ajustes va después de Alumnas y de Caja (sección 12 de la spec del panel; spec del dinero §14).
    expect(PERMISSION_GROUPS.map((g) => g.id)).toEqual(['clases', 'salud', 'alumnas', 'caja', 'ajustes', 'pagina', 'accesos']);
  });

  it('Gerencia trae los seis, Recepción solo ver paquetes y políticas, la coach ninguno', () => {
    expect(NUEVOS.filter((k) => DEFAULT_ROLE_TEMPLATES.duena.includes(k))).toEqual(NUEVOS);
    expect(NUEVOS.filter((k) => DEFAULT_ROLE_TEMPLATES.recepcion.includes(k))).toEqual(['ajustes.ver']);
    expect(NUEVOS.filter((k) => DEFAULT_ROLE_TEMPLATES.coach.includes(k))).toEqual([]);
  });

  it('en palabras: «ver paquetes y políticas» sobra si también puede cambiar los dos', () => {
    expect(describePermissions('Vero', ['ajustes.ver'])).toBe('Vero puede ver los paquetes y las políticas. Nada más.');
    expect(describePermissions('Vero', ['ajustes.ver', 'paquetes.editar', 'politicas.editar'])).toBe('Vero puede cambiar los paquetes y cambiar las políticas. Nada más.');
    // Con solo una de las dos ediciones, el «ver» sigue: las políticas (o los paquetes) solo los ve.
    expect(describePermissions('Vero', ['ajustes.ver', 'paquetes.editar'])).toBe('Vero puede ver los paquetes y las políticas y cambiar los paquetes. Nada más.');
    expect(describePermissions('Vero', ['ajustes.ver', 'politicas.editar'])).toBe('Vero puede ver los paquetes y las políticas y cambiar las políticas. Nada más.');
    expect(shortPermissions(['ajustes.ver', 'paquetes.editar', 'politicas.editar'])).toBe('Los paquetes y las políticas');
    expect(shortPermissions(['clases.abrir', 'horario.editar'])).toBe('Agregar clases y abrir días y el horario y los reformers');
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
    // El total que devuelve el reparto cuenta todas las cuentas de la base: aquí solo están estas cuatro.
    expect((await db.select({ id: user.id }).from(user)).map((u) => u.id).sort()).toEqual([g.id, r.id, c.id, s.id].sort());
    expect(await repartirPermisosNuevos(db, LOTE_AJUSTES)).toBe(6 + 1 + 0 + 6);
    expect(await de(g.id)).toEqual([...NUEVOS].sort());
    expect(await de(r.id)).toEqual(['ajustes.ver']);
    expect(await de(c.id)).toEqual([]);
    expect(await de(s.id)).toEqual([...NUEVOS].sort());
    expect(await repartirPermisosNuevos(db, LOTE_AJUSTES)).toBe(0);
  });

  it('una vez repartido, si a alguien se le quita un permiso del lote, volver a correrlo no se lo regresa', async () => {
    const db = await createTestDb();
    await syncCatalog(db);
    const g = await makeMember(db, { role: 'duena', permissions: [] });
    const r = await makeMember(db, { role: 'recepcion', permissions: [] });
    const de = async (id: string) =>
      (await db.select({ k: userPermission.permissionKey }).from(userPermission).where(eq(userPermission.userId, id))).map((x) => x.k).sort();
    await repartirPermisosNuevos(db, LOTE_AJUSTES);
    await db.delete(userPermission).where(and(eq(userPermission.userId, g.id), eq(userPermission.permissionKey, 'horario.editar')));
    await db.delete(userPermission).where(eq(userPermission.userId, r.id));
    expect(await repartirPermisosNuevos(db, LOTE_AJUSTES)).toBe(0);
    expect(await de(g.id)).toEqual(NUEVOS.filter((k) => k !== 'horario.editar').sort());
    expect(await de(r.id)).toEqual([]);
  });
});
