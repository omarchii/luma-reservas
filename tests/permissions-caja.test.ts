import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { and, eq, inArray } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { permission, roleTemplate, systemState, user, userPermission } from '@/db/schema';
import { DEFAULT_ROLE_TEMPLATES, PERMISSION_CATALOG, type PermissionKey } from '@/lib/permissions/catalog';
import { describePermissions, permissionPhrase, shortPermissions } from '@/lib/permissions/describe';
import { PERMISSION_GROUPS } from '@/lib/permissions/groups';
import { LOTE_CAJA, permisosDeSoporte, repartirPermisosNuevos } from '@/lib/permissions/reparto';
import { getRoleTemplate, syncCatalog } from '@/lib/permissions/service';
import { createTestDb, makeMember } from './helpers/db';

// Al equipo se le habla de las alumnas, nunca de «tú».
const A_LA_ALUMNA = /\b(tu|tus|tienes|te)\b/i;

const NUEVOS: PermissionKey[] = ['caja.corregir', 'caja.anular', 'caja.reembolsar', 'caja.corte', 'caja.ingresos', 'codigos.editar', 'codigos.dar', 'pagos.asignar'];
const RECEPCION: PermissionKey[] = ['caja.corregir', 'caja.corte', 'codigos.dar'];

// Los textos aprobados (ELECCIONES-CAJA-PERMISOS.md, 2026-12-16, versión 1797472572-683b): la tabla «Textos de Caja» del plan del 3a, como quedó.
const CATALOGO: Record<string, { label: string; description: string }> = {
  'caja.corregir': { label: 'Corregir las formas de pago de una venta', description: 'Cambia cómo se pagó una venta sin cambiar el total; por ejemplo, de efectivo a tarjeta. El recibo sale de nuevo, con otro folio.' },
  'caja.anular': { label: 'Rehacer o anular una venta', description: 'Cambia el paquete o la alumna de una venta, o la anula, mientras el paquete no se haya usado.' },
  'caja.reembolsar': { label: 'Devolver dinero', description: 'Devuelve todo o una parte de lo que pagó una alumna, en caja o a su tarjeta, y decide qué pasa con sus clases.' },
  'caja.corte': { label: 'Hacer el corte de caja', description: 'Cuenta el dinero de la caja y cierra el corte, deja el fondo y anota el efectivo que entra o sale, con su motivo.' },
  'caja.ingresos': { label: 'Ver los ingresos', description: 'Todas las ventas, los cortes pasados y el reporte por forma de pago.' },
  'codigos.editar': { label: 'Crear y cambiar códigos de descuento', description: 'Cuánto descuentan, hasta cuándo, cuántas veces se usan y en qué paquetes.' },
  'codigos.dar': { label: 'Dar un código de clase muestra', description: 'Da a una persona nueva el código de un solo uso con el que toma su clase muestra en línea. No crea descuentos.' },
  'pagos.asignar': { label: 'Asignar los pagos sin identificar', description: 'Decide a qué venta va un pago que llegó sin saber de quién era, o si se devuelve.' },
};
const RENGLONES: Record<string, { label: string; description: string }> = {
  'caja.corregir': { label: 'Corregir las formas de pago', description: 'De efectivo a tarjeta, por ejemplo.' },
  'caja.anular': { label: 'Rehacer o anular una venta', description: 'Si el paquete no se ha usado.' },
  'caja.reembolsar': { label: 'Devolver dinero', description: 'Todo o una parte.' },
  'caja.corte': { label: 'Hacer el corte', description: 'El fondo y el efectivo que entra o sale.' },
  'caja.ingresos': { label: 'Ver los ingresos', description: 'Ventas, cortes pasados y reporte.' },
  'codigos.editar': { label: 'Crear y cambiar códigos de descuento', description: 'Cuánto descuentan y hasta cuándo.' },
  'codigos.dar': { label: 'Dar un código de clase muestra', description: 'De un solo uso, por celular.' },
  'pagos.asignar': { label: 'Asignar los pagos sin identificar', description: 'A qué venta van, o si se devuelven.' },
};
const FRASES: Record<string, string> = {
  'caja.corregir': 'corregir las formas de pago de una venta',
  'caja.anular': 'rehacer o anular una venta',
  'caja.reembolsar': 'devolver dinero',
  'caja.corte': 'hacer el corte de caja',
  'caja.ingresos': 'ver los ingresos',
  'codigos.editar': 'crear y cambiar códigos de descuento',
  'codigos.dar': 'dar códigos de clase muestra',
  'pagos.asignar': 'asignar los pagos sin identificar',
};

const de = async (db: Awaited<ReturnType<typeof createTestDb>>, id: string) =>
  (await db.select({ k: userPermission.permissionKey }).from(userPermission).where(eq(userPermission.userId, id))).map((x) => x.k).sort();

describe('permisos de Caja (spec del dinero §14)', () => {
  it('están juntos en el catálogo, en su orden, con el nombre y la descripción aprobados', () => {
    const desde = PERMISSION_CATALOG.findIndex((p) => p.key === NUEVOS[0]);
    expect(PERMISSION_CATALOG.slice(desde, desde + NUEVOS.length).map((p) => p.key)).toEqual(NUEVOS);
    for (const k of NUEVOS) {
      const p = PERMISSION_CATALOG.find((x) => x.key === k)!;
      expect({ label: p.label, description: p.description }, k).toEqual(CATALOGO[k]);
      expect(p.description, k).not.toMatch(A_LA_ALUMNA);
    }
  });

  it('el grupo «Caja», después de Alumnas (como Caja en el menú), con los ocho en su orden', () => {
    expect(PERMISSION_GROUPS.map((g) => g.id)).toEqual(['clases', 'salud', 'alumnas', 'caja', 'reportes', 'ajustes', 'pagina', 'accesos']);
    const caja = PERMISSION_GROUPS.find((g) => g.id === 'caja')!;
    expect(caja.title).toBe('Caja');
    expect(caja.items).toEqual(NUEVOS.map((key) => ({ key, ...RENGLONES[key] })));
  });

  it('Gerencia los trae todos; Recepción, corregir las formas, el corte y dar códigos de muestra; la coach, ninguno', () => {
    expect(NUEVOS.filter((k) => DEFAULT_ROLE_TEMPLATES.duena.includes(k))).toEqual(NUEVOS);
    expect(NUEVOS.filter((k) => DEFAULT_ROLE_TEMPLATES.recepcion.includes(k))).toEqual(RECEPCION);
    expect(NUEVOS.filter((k) => DEFAULT_ROLE_TEMPLATES.coach.includes(k))).toEqual([]);
  });

  it('«Vender un paquete» pasa a «Cobrar y dar un paquete», con la misma clave y en el mismo lugar', () => {
    const p = PERMISSION_CATALOG.find((x) => x.key === 'paquetes.vender')!;
    expect([p.label, p.description]).toEqual(['Cobrar y dar un paquete', 'Cobra un paquete en efectivo, con tarjeta o por transferencia y se lo da a la alumna en ese momento.']);
    const alumnas = PERMISSION_GROUPS.find((g) => g.id === 'alumnas')!;
    expect(alumnas.items.find((i) => i.key === 'paquetes.vender')).toEqual({ key: 'paquetes.vender', label: 'Cobrar y dar un paquete', description: 'En efectivo, tarjeta o transferencia.' });
    expect(permissionPhrase('paquetes.vender')).toBe('cobrar y dar un paquete');
    expect(shortPermissions(['paquetes.vender'])).toBe('Cobrar paquetes');
  });

  it('en palabras: cada uno con su frase; Gerencia sigue pudiendo «todo» y Soporte los trae', () => {
    for (const k of NUEVOS) expect(permissionPhrase(k), k).toBe(FRASES[k]);
    expect(describePermissions('Dani', RECEPCION)).toBe('Dani puede corregir las formas de pago de una venta, hacer el corte de caja y dar códigos de clase muestra. Nada más.');
    expect(shortPermissions(RECEPCION)).toBe('Corregir formas de pago, el corte de caja y códigos de muestra');
    expect(shortPermissions(DEFAULT_ROLE_TEMPLATES.duena)).toBe('Todo');
    expect(describePermissions('Ximena', DEFAULT_ROLE_TEMPLATES.duena)).toBe('Ximena puede hacer todo en el panel.');
    for (const k of NUEVOS) expect(permisosDeSoporte()).toContain(k);
  });

  it('el reparto: a Gerencia los ocho, a Recepción tres, a la coach nada, a Soporte los ocho, y una sola vez', async () => {
    const db = await createTestDb();
    await syncCatalog(db);
    const g = await makeMember(db, { role: 'duena', permissions: [] });
    const r = await makeMember(db, { role: 'recepcion', permissions: [] });
    const c = await makeMember(db, { role: 'coach', permissions: [] });
    const s = await makeMember(db, { role: 'duena', permissions: [], support: true });
    // El total cuenta todas las cuentas de la base: aquí solo están estas cuatro.
    expect((await db.select({ id: user.id }).from(user)).map((u) => u.id).sort()).toEqual([g.id, r.id, c.id, s.id].sort());
    expect(await repartirPermisosNuevos(db, LOTE_CAJA)).toBe(8 + 3 + 0 + 8);
    expect(await de(db, g.id)).toEqual([...NUEVOS].sort());
    expect(await de(db, r.id)).toEqual([...RECEPCION].sort());
    expect(await de(db, c.id)).toEqual([]);
    expect(await de(db, s.id)).toEqual([...NUEVOS].sort());
    expect(await repartirPermisosNuevos(db, LOTE_CAJA)).toBe(0);
  });

  it('como en producción: plantillas ya iniciadas sin los ocho; syncCatalog les suma 8 y 3, y el lote reparte 8, 3 y 0 una sola vez', async () => {
    const db = await createTestDb();
    await syncCatalog(db);
    // La base de antes del 3a: los ocho no existen, ni en el catálogo ni en las plantillas, y el lote no se ha corrido.
    await db.delete(roleTemplate).where(inArray(roleTemplate.permissionKey, NUEVOS));
    await db.delete(permission).where(inArray(permission.key, NUEVOS));
    await db.delete(systemState).where(eq(systemState.key, LOTE_CAJA.key));
    const g = await makeMember(db, { role: 'duena', permissions: [] });
    const r = await makeMember(db, { role: 'recepcion', permissions: [] });
    const c = await makeMember(db, { role: 'coach', permissions: [] });
    expect((await getRoleTemplate(db, 'duena')).filter((k) => NUEVOS.includes(k))).toEqual([]);
    // El despliegue: syncCatalog suma a las plantillas iniciadas solo los permisos nuevos de su plantilla de fábrica.
    await syncCatalog(db);
    expect((await getRoleTemplate(db, 'duena')).filter((k) => NUEVOS.includes(k))).toEqual(NUEVOS);
    expect((await getRoleTemplate(db, 'recepcion')).filter((k) => NUEVOS.includes(k))).toEqual(RECEPCION);
    expect((await getRoleTemplate(db, 'coach')).filter((k) => NUEVOS.includes(k))).toEqual([]);
    expect(await repartirPermisosNuevos(db, LOTE_CAJA)).toBe(8 + 3 + 0);
    expect(await de(db, g.id)).toEqual([...NUEVOS].sort());
    expect(await de(db, r.id)).toEqual([...RECEPCION].sort());
    expect(await de(db, c.id)).toEqual([]);
    // Otra vez: no da nada ni cambia lo que cada una tiene.
    expect(await repartirPermisosNuevos(db, LOTE_CAJA)).toBe(0);
    expect(await de(db, g.id)).toEqual([...NUEVOS].sort());
    expect(await de(db, r.id)).toEqual([...RECEPCION].sort());
    expect(await de(db, c.id)).toEqual([]);
  });

  it('una vez repartido, si a alguien se le quita uno, volver a correrlo no se lo regresa', async () => {
    const db = await createTestDb();
    await syncCatalog(db);
    const g = await makeMember(db, { role: 'duena', permissions: [] });
    await repartirPermisosNuevos(db, LOTE_CAJA);
    await db.delete(userPermission).where(and(eq(userPermission.userId, g.id), eq(userPermission.permissionKey, 'caja.reembolsar')));
    expect(await repartirPermisosNuevos(db, LOTE_CAJA)).toBe(0);
    expect(await de(db, g.id)).toEqual(NUEVOS.filter((k) => k !== 'caja.reembolsar').sort());
  });

  it('el lote trae los ocho en el orden del catálogo, con su clave de estado', () => {
    expect([...LOTE_CAJA.keys]).toEqual(NUEVOS);
    expect(LOTE_CAJA.key).toBe('permisos.reparto.caja');
  });

  it('release y seed reparten Caja después de Ajustes y antes de la nota en todas', () => {
    for (const f of ['release-pasos.ts', 'seed.ts']) {
      const src = readFileSync(join(__dirname, '..', 'scripts', f), 'utf8');
      const ajustes = src.indexOf('LOTE_AJUSTES)');
      const caja = src.indexOf('LOTE_CAJA)');
      const nota = src.indexOf('repartirNotaTodas(db)');
      expect(ajustes, f).toBeGreaterThan(-1);
      expect(caja, f).toBeGreaterThan(ajustes);
      expect(nota, f).toBeGreaterThan(caja);
    }
  });
});
