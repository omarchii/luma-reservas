import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { and, eq, inArray } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { permission, roleTemplate, systemState, user, userPermission } from '@/db/schema';
import { DEFAULT_ROLE_TEMPLATES, PERMISSION_CATALOG, type PermissionKey } from '@/lib/permissions/catalog';
import { describePermissions, permissionPhrase, shortPermissions } from '@/lib/permissions/describe';
import { PERMISSION_GROUPS } from '@/lib/permissions/groups';
import { LOTE_AJUSTES, LOTE_ALUMNAS, LOTE_CAJA, LOTE_CAJA_3C, LOTE_RESERVAS, permisosDeSoporte, repartirPermisosNuevos } from '@/lib/permissions/reparto';
import { getRoleTemplate, syncCatalog } from '@/lib/permissions/service';
import { createTestDb, makeMember, makePuesto } from './helpers/db';

// Al equipo se le habla de las alumnas, nunca de «tú».
const A_LA_ALUMNA = /\b(tu|tus|tienes|te)\b/i;

// El grupo «Caja» como queda con el 3c, en su orden; y los de Recepción.
const NUEVOS: PermissionKey[] = ['caja.hoy', 'caja.ingresos', 'caja.corregir', 'caja.corregir.otros', 'caja.anular', 'caja.reembolsar', 'caja.corte', 'codigos.editar', 'codigos.dar', 'pagos.asignar'];
const RECEPCION: PermissionKey[] = ['caja.hoy', 'caja.corregir', 'caja.corte', 'codigos.dar'];
// Los ocho del lote del 3a, que ya se repartió en producción, y los tres que suma el 3c en el suyo.
const DEL_3A: PermissionKey[] = ['caja.corregir', 'caja.anular', 'caja.reembolsar', 'caja.corte', 'caja.ingresos', 'codigos.editar', 'codigos.dar', 'pagos.asignar'];
const RECEPCION_3A: PermissionKey[] = ['caja.corregir', 'caja.corte', 'codigos.dar'];
const DEL_3C: PermissionKey[] = ['caja.hoy', 'caja.corregir.otros', 'cobros.editar'];

// Los textos aprobados: ELECCIONES-CAJA-PERMISOS.md (2026-12-16, versión 1797472572-683b) y, en los renglones que cambian o nacen con
// el 3c, el dibujo J4 (p15-j.js:96-101, aprobado el 2026-12-17).
const CATALOGO: Record<string, { label: string; description: string }> = {
  'caja.hoy': { label: 'Ver las ventas de hoy', description: 'Las ventas del día en Caja, sin el total.' },
  'caja.ingresos': { label: 'Ver todas las ventas y el total', description: 'Las ventas y el total de cualquier día, los cortes pasados y el reporte por forma de pago.' },
  'caja.corregir': { label: 'Corregir cómo pagó, el mismo día', description: 'Cambia cómo se pagó una venta de hoy sin cambiar el total; por ejemplo, de efectivo a tarjeta. El recibo sale de nuevo, con otro folio.' },
  'caja.corregir.otros': { label: 'Corregir ventas de otros días', description: 'Cambia cómo se pagó una venta de cualquier fecha. El cambio se nota en el total del día en que se corrige.' },
  'caja.anular': { label: 'Cambiar o anular una venta', description: 'Cambia el paquete o la alumna de una venta, o la anula, mientras no haya usado sus clases.' },
  'caja.reembolsar': { label: 'Devolver dinero', description: 'Devuelve todo o una parte de lo que pagó una alumna, en caja o a su tarjeta, y decide qué pasa con sus clases.' },
  'caja.corte': { label: 'Hacer el corte de caja', description: 'Cuenta el dinero de la caja y cierra el corte, deja el fondo y anota el efectivo que entra o sale, con su motivo.' },
  'codigos.editar': { label: 'Crear y cambiar códigos de descuento', description: 'Cuánto descuentan, hasta cuándo, cuántas veces se usan y en qué paquetes.' },
  'codigos.dar': { label: 'Dar un código de clase muestra', description: 'Da a una persona nueva el código de un solo uso con el que toma su clase muestra en línea. No crea descuentos.' },
  'pagos.asignar': { label: 'Asignar los pagos sin identificar', description: 'Decide a qué venta va un pago que llegó sin saber de quién era, o si se devuelve.' },
};
const RENGLONES: Record<string, { label: string; description: string }> = {
  'caja.hoy': { label: 'Ver las ventas de hoy', description: 'Sin el total del día.' },
  'caja.ingresos': { label: 'Ver todas las ventas y el total', description: 'De cualquier día.' },
  'caja.corregir': { label: 'Corregir cómo pagó, el mismo día', description: 'Solo las ventas de hoy.' },
  'caja.corregir.otros': { label: 'Corregir ventas de otros días', description: 'Cómo pagó, en cualquier fecha.' },
  'caja.anular': { label: 'Cambiar o anular una venta', description: 'Si no ha usado sus clases.' },
  'caja.reembolsar': { label: 'Devolver dinero', description: 'Todo o una parte.' },
  'caja.corte': { label: 'Hacer el corte', description: 'El fondo y el efectivo que entra o sale.' },
  'codigos.editar': { label: 'Crear y cambiar códigos de descuento', description: 'Cuánto descuentan y hasta cuándo.' },
  'codigos.dar': { label: 'Dar un código de clase muestra', description: 'De un solo uso, por celular.' },
  'pagos.asignar': { label: 'Asignar los pagos sin identificar', description: 'A qué venta van, o si se devuelven.' },
};
const FRASES: Record<string, string> = {
  'caja.hoy': 'ver las ventas de hoy',
  'caja.ingresos': 'ver todas las ventas y el total',
  'caja.corregir': 'corregir cómo pagó, el mismo día',
  'caja.corregir.otros': 'corregir ventas de otros días',
  'caja.anular': 'cambiar o anular una venta',
  'caja.reembolsar': 'devolver dinero',
  'caja.corte': 'hacer el corte de caja',
  'codigos.editar': 'crear y cambiar códigos de descuento',
  'codigos.dar': 'dar códigos de clase muestra',
  'pagos.asignar': 'asignar los pagos sin identificar',
};

const de = async (db: Awaited<ReturnType<typeof createTestDb>>, id: string) =>
  (await db.select({ k: userPermission.permissionKey }).from(userPermission).where(eq(userPermission.userId, id))).map((x) => x.k).sort();

describe('permisos de Caja (spec del dinero §14)', () => {
  it('están al final del catálogo, en su orden, con el nombre y la descripción aprobados', () => {
    expect(PERMISSION_CATALOG.slice(-NUEVOS.length).map((p) => p.key)).toEqual(NUEVOS);
    for (const k of NUEVOS) {
      const p = PERMISSION_CATALOG.find((x) => x.key === k)!;
      expect({ label: p.label, description: p.description }, k).toEqual(CATALOGO[k]);
      expect(p.description, k).not.toMatch(A_LA_ALUMNA);
    }
  });

  it('el grupo «Caja», entre Alumnas y Ajustes (como Caja en el menú), con los diez en su orden', () => {
    expect(PERMISSION_GROUPS.map((g) => g.id)).toEqual(['clases', 'salud', 'alumnas', 'caja', 'ajustes', 'pagina', 'accesos']);
    const caja = PERMISSION_GROUPS.find((g) => g.id === 'caja')!;
    expect(caja.title).toBe('Caja');
    expect(caja.items).toEqual(NUEVOS.map((key) => ({ key, ...RENGLONES[key] })));
  });

  it('«Cambiar los cobros y recibos»: en el catálogo va después de «Cambiar las políticas»; en el grupo «Ajustes», cuarto, como en el dibujo J4', () => {
    const i = PERMISSION_CATALOG.findIndex((p) => p.key === 'cobros.editar');
    expect(PERMISSION_CATALOG[i - 1].key).toBe('politicas.editar');
    expect(PERMISSION_CATALOG[i]).toEqual({ key: 'cobros.editar', label: 'Cambiar los cobros y recibos', description: 'Las formas de pago, el IVA y los datos del recibo.' });
    const ajustes = PERMISSION_GROUPS.find((g) => g.id === 'ajustes')!;
    expect(ajustes.items[3]).toEqual({ key: 'cobros.editar', label: 'Cambiar los cobros y recibos', description: 'Formas de pago, IVA y datos del recibo.' });
    expect(permissionPhrase('cobros.editar')).toBe('cambiar los cobros y recibos');
    expect(shortPermissions(['cobros.editar'])).toBe('Los cobros y recibos');
  });

  it('Gerencia los trae todos; Recepción, ver las de hoy, corregir el mismo día, el corte y dar códigos de muestra; la coach, ninguno', () => {
    expect(NUEVOS.filter((k) => DEFAULT_ROLE_TEMPLATES.duena.includes(k))).toEqual(NUEVOS);
    expect(NUEVOS.filter((k) => DEFAULT_ROLE_TEMPLATES.recepcion.includes(k))).toEqual(RECEPCION);
    expect(NUEVOS.filter((k) => DEFAULT_ROLE_TEMPLATES.coach.includes(k))).toEqual([]);
    for (const [p, tiene] of [['duena', true], ['recepcion', false], ['coach', false]] as const) expect(DEFAULT_ROLE_TEMPLATES[p].includes('cobros.editar'), p).toBe(tiene);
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
    expect(describePermissions('Dani', RECEPCION)).toBe('Dani puede ver las ventas de hoy, corregir cómo pagó, el mismo día, hacer el corte de caja y dar códigos de clase muestra. Nada más.');
    expect(shortPermissions(RECEPCION)).toBe('Las ventas de hoy, corregir cómo pagó, el corte de caja y códigos de muestra');
    expect(shortPermissions(DEFAULT_ROLE_TEMPLATES.duena)).toBe('Todo');
    expect(describePermissions('Ximena', DEFAULT_ROLE_TEMPLATES.duena)).toBe('Ximena puede hacer todo en el panel.');
    for (const k of [...NUEVOS, ...DEL_3C]) expect(permisosDeSoporte()).toContain(k);
  });

  it('el reparto del 3a: a Gerencia los ocho, a Recepción tres, a la coach nada, a Soporte los ocho, y una sola vez', async () => {
    const db = await createTestDb();
    await syncCatalog(db);
    const g = await makeMember(db, { role: 'duena', permissions: [] });
    const r = await makeMember(db, { role: 'recepcion', permissions: [] });
    const c = await makeMember(db, { role: 'coach', permissions: [] });
    const s = await makeMember(db, { role: 'duena', permissions: [], support: true });
    // El total cuenta todas las cuentas de la base: aquí solo están estas cuatro.
    expect((await db.select({ id: user.id }).from(user)).map((u) => u.id).sort()).toEqual([g.id, r.id, c.id, s.id].sort());
    expect(await repartirPermisosNuevos(db, LOTE_CAJA)).toBe(8 + 3 + 0 + 8);
    expect(await de(db, g.id)).toEqual([...DEL_3A].sort());
    expect(await de(db, r.id)).toEqual([...RECEPCION_3A].sort());
    expect(await de(db, c.id)).toEqual([]);
    expect(await de(db, s.id)).toEqual([...DEL_3A].sort());
    expect(await repartirPermisosNuevos(db, LOTE_CAJA)).toBe(0);
  });

  it('el 3a como en producción: plantillas ya iniciadas sin los ocho; syncCatalog les suma 8 y 3, y el lote reparte 8, 3 y 0 una sola vez', async () => {
    const db = await createTestDb();
    await syncCatalog(db);
    // La base de antes del 3a: los ocho no existen, ni en el catálogo ni en las plantillas, y el lote no se ha corrido.
    await db.delete(roleTemplate).where(inArray(roleTemplate.permissionKey, DEL_3A));
    await db.delete(permission).where(inArray(permission.key, DEL_3A));
    await db.delete(systemState).where(eq(systemState.key, LOTE_CAJA.key));
    const g = await makeMember(db, { role: 'duena', permissions: [] });
    const r = await makeMember(db, { role: 'recepcion', permissions: [] });
    const c = await makeMember(db, { role: 'coach', permissions: [] });
    expect((await getRoleTemplate(db, 'duena')).filter((k) => DEL_3A.includes(k))).toEqual([]);
    // El despliegue: syncCatalog suma a las plantillas iniciadas solo los permisos nuevos de su plantilla de fábrica.
    await syncCatalog(db);
    expect((await getRoleTemplate(db, 'duena')).filter((k) => DEL_3A.includes(k))).toEqual(NUEVOS.filter((k) => DEL_3A.includes(k))); // en el orden del catálogo
    expect((await getRoleTemplate(db, 'recepcion')).filter((k) => DEL_3A.includes(k))).toEqual(RECEPCION_3A);
    expect((await getRoleTemplate(db, 'coach')).filter((k) => DEL_3A.includes(k))).toEqual([]);
    expect(await repartirPermisosNuevos(db, LOTE_CAJA)).toBe(8 + 3 + 0);
    expect(await de(db, g.id)).toEqual([...DEL_3A].sort());
    expect(await de(db, r.id)).toEqual([...RECEPCION_3A].sort());
    expect(await de(db, c.id)).toEqual([]);
    // Otra vez: no da nada ni cambia lo que cada una tiene.
    expect(await repartirPermisosNuevos(db, LOTE_CAJA)).toBe(0);
    expect(await de(db, g.id)).toEqual([...DEL_3A].sort());
    expect(await de(db, r.id)).toEqual([...RECEPCION_3A].sort());
    expect(await de(db, c.id)).toEqual([]);
  });

  it('una vez repartido, si a alguien se le quita uno, volver a correrlo no se lo regresa', async () => {
    const db = await createTestDb();
    await syncCatalog(db);
    const g = await makeMember(db, { role: 'duena', permissions: [] });
    await repartirPermisosNuevos(db, LOTE_CAJA);
    await db.delete(userPermission).where(and(eq(userPermission.userId, g.id), eq(userPermission.permissionKey, 'caja.reembolsar')));
    expect(await repartirPermisosNuevos(db, LOTE_CAJA)).toBe(0);
    expect(await de(db, g.id)).toEqual(DEL_3A.filter((k) => k !== 'caja.reembolsar').sort());
  });

  it('el lote del 3a sigue con sus ocho, con su clave de estado: ya se repartió en producción', () => {
    expect([...LOTE_CAJA.keys]).toEqual(DEL_3A);
    expect(LOTE_CAJA.key).toBe('permisos.reparto.caja');
  });

  /** Lo de antes del 3c, según el usuario (2026-12-22): lo que cada quien tenga de Caja decide qué le llega. */
  it.each<[string, { role: 'duena' | 'recepcion' | 'coach'; permissions: PermissionKey[]; support?: boolean }, PermissionKey[]]>([
    ['Gerencia con todo lo de Caja: los tres', { role: 'duena', permissions: DEL_3A }, DEL_3C],
    ['Gerencia sin «Corregir cómo pagó, el mismo día»: no le llega el de otros días', { role: 'duena', permissions: DEL_3A.filter((k) => k !== 'caja.corregir') }, ['caja.hoy', 'cobros.editar']],
    ['Gerencia solo con «Corregir cómo pagó, el mismo día»: los tres', { role: 'duena', permissions: ['caja.corregir'] }, DEL_3C],
    ['Gerencia sin nada de Caja: solo los cobros y recibos, que son de Ajustes', { role: 'duena', permissions: ['paquetes.vender'] }, ['cobros.editar']],
    ['Recepción con lo suyo: ver las de hoy', { role: 'recepcion', permissions: RECEPCION_3A }, ['caja.hoy']],
    ['Recepción solo con el corte: ver las de hoy', { role: 'recepcion', permissions: ['caja.corte'] }, ['caja.hoy']],
    ['Recepción solo con los códigos de muestra, que son del grupo «Caja»: ver las de hoy', { role: 'recepcion', permissions: ['codigos.dar'] }, ['caja.hoy']],
    ['Recepción sin nada de Caja, aunque cobre paquetes: nada', { role: 'recepcion', permissions: ['paquetes.vender', 'alumnas.ver'] }, []],
    ['Coach, aunque le hayan dado algo de Caja: nada', { role: 'coach', permissions: ['caja.corregir', 'caja.corte'] }, []],
    ['Soporte, tenga lo que tenga: los tres', { role: 'duena', permissions: [], support: true }, DEL_3C],
  ])('LOTE_CAJA_3C · %s', async (_, cuenta, llegan) => {
    const db = await createTestDb();
    await syncCatalog(db);
    const c = await makeMember(db, cuenta);
    expect(await repartirPermisosNuevos(db, LOTE_CAJA_3C)).toBe(llegan.length);
    expect(await de(db, c.id)).toEqual([...cuenta.permissions, ...llegan].sort());
    // Otra vez: nada, aunque después le den lo que le faltaba, o le quiten lo que le llegó.
    await db.delete(userPermission).where(and(eq(userPermission.userId, c.id), inArray(userPermission.permissionKey, DEL_3C)));
    await db.insert(userPermission).values({ userId: c.id, permissionKey: 'caja.corregir' }).onConflictDoNothing();
    expect(await repartirPermisosNuevos(db, LOTE_CAJA_3C)).toBe(0);
    expect(await de(db, c.id)).toEqual([...new Set([...cuenta.permissions, 'caja.corregir'])].sort());
  });

  it('LOTE_CAJA_3C · a un puesto agregado no le llega nada, aunque tenga todo lo de Caja y su plantilla traiga los nuevos', async () => {
    const db = await createTestDb();
    await syncCatalog(db);
    const role = await makePuesto(db, { nombre: 'Redes' });
    await db.insert(roleTemplate).values(DEL_3C.map((permissionKey) => ({ role, permissionKey })));
    const c = await makeMember(db, { role, permissions: DEL_3A });
    expect(await repartirPermisosNuevos(db, LOTE_CAJA_3C)).toBe(0);
    expect(await de(db, c.id)).toEqual([...DEL_3A].sort());
  });

  it('una base donde los dos lotes corren en el mismo despliegue: el de Caja va primero y el del 3c ya ve lo que dio', async () => {
    const db = await createTestDb();
    const [g, r, c] = [await makeMember(db, { role: 'duena', permissions: [] }), await makeMember(db, { role: 'recepcion', permissions: [] }), await makeMember(db, { role: 'coach', permissions: [] })];
    const s = await makeMember(db, { role: 'duena', permissions: [], support: true });
    await syncCatalog(db);
    expect(await repartirPermisosNuevos(db, LOTE_CAJA)).toBe(8 + 3 + 0 + 8);
    expect(await repartirPermisosNuevos(db, LOTE_CAJA_3C)).toBe(3 + 1 + 0 + 3);
    expect(await de(db, g.id)).toEqual([...DEL_3A, ...DEL_3C].sort());
    expect(await de(db, r.id)).toEqual([...RECEPCION_3A, 'caja.hoy'].sort());
    expect(await de(db, c.id)).toEqual([]);
    expect(await de(db, s.id)).toEqual([...DEL_3A, ...DEL_3C].sort());
  });

  it('«todo lo de Caja» es el grupo «Caja» como estaba antes del 3c; los demás lotes no piden nada', () => {
    const grupo = PERMISSION_GROUPS.find((g) => g.id === 'caja')!.items.map((i) => i.key);
    expect([...LOTE_CAJA_3C.siTiene!['caja.hoy']!].sort()).toEqual(grupo.filter((k) => !DEL_3C.includes(k)).sort());
    expect(LOTE_CAJA_3C.siTiene!['caja.corregir.otros']).toEqual(['caja.corregir']);
    expect(Object.keys(LOTE_CAJA_3C.siTiene!)).toHaveLength(2);
    for (const l of [LOTE_RESERVAS, LOTE_ALUMNAS, LOTE_AJUSTES, LOTE_CAJA]) expect(l.siTiene, l.key).toBeUndefined();
  });

  it('el 3c como en producción, con Caja ya repartida: el despliegue da solo los tres nuevos, no regresa uno quitado antes ni después, y el segundo no da nada', async () => {
    const db = await createTestDb();
    // El catálogo y las plantillas de antes del 3c, con el lote del 3a ya corrido.
    await syncCatalog(db);
    await db.delete(roleTemplate).where(inArray(roleTemplate.permissionKey, DEL_3C));
    await db.delete(permission).where(inArray(permission.key, DEL_3C));
    const g = await makeMember(db, { role: 'duena', permissions: [] });
    const r = await makeMember(db, { role: 'recepcion', permissions: [] });
    const c = await makeMember(db, { role: 'coach', permissions: [] });
    const agregado = await makeMember(db, { role: await makePuesto(db, { nombre: 'Redes' }), permissions: [] });
    await repartirPermisosNuevos(db, LOTE_CAJA);
    // Gerencia le quitó el corte a Recepción, a la persona y a su plantilla.
    await db.delete(userPermission).where(and(eq(userPermission.userId, r.id), eq(userPermission.permissionKey, 'caja.corte')));
    await db.delete(roleTemplate).where(and(eq(roleTemplate.role, 'recepcion'), eq(roleTemplate.permissionKey, 'caja.corte')));

    // Lo que corre `release`, en su orden.
    const despliegue = async () => {
      await syncCatalog(db);
      return [await repartirPermisosNuevos(db, LOTE_CAJA), await repartirPermisosNuevos(db, LOTE_CAJA_3C)];
    };
    expect(await despliegue()).toEqual([0, 3 + 1]);
    expect(await de(db, g.id)).toEqual([...DEL_3A, ...DEL_3C].sort());
    expect(await de(db, r.id)).toEqual(['caja.corregir', 'caja.hoy', 'codigos.dar']);
    expect(await de(db, c.id)).toEqual([]);
    expect(await de(db, agregado.id)).toEqual([]);

    // Después se le quita a cada una uno de los nuevos, también de la plantilla de Recepción: el siguiente despliegue no los regresa.
    await db.delete(userPermission).where(and(eq(userPermission.userId, g.id), eq(userPermission.permissionKey, 'cobros.editar')));
    await db.delete(userPermission).where(and(eq(userPermission.userId, r.id), eq(userPermission.permissionKey, 'caja.hoy')));
    await db.delete(roleTemplate).where(and(eq(roleTemplate.role, 'recepcion'), eq(roleTemplate.permissionKey, 'caja.hoy')));
    expect(await despliegue()).toEqual([0, 0]);
    expect(await de(db, g.id)).toEqual([...DEL_3A, 'caja.hoy', 'caja.corregir.otros'].sort());
    expect(await de(db, r.id)).toEqual(['caja.corregir', 'codigos.dar']);
    expect((await getRoleTemplate(db, 'recepcion')).filter((k) => NUEVOS.includes(k))).toEqual(['caja.corregir', 'codigos.dar']);
  });

  it('el lote del 3c trae los tres, con su propia clave de estado', () => {
    expect([...LOTE_CAJA_3C.keys]).toEqual(DEL_3C);
    expect(LOTE_CAJA_3C.key).toBe('permisos.reparto.caja-3c');
  });

  it('release y seed reparten Caja después de Ajustes, luego lo del 3c, y al final la nota en todas', () => {
    for (const f of ['release-pasos.ts', 'seed.ts']) {
      const src = readFileSync(join(__dirname, '..', 'scripts', f), 'utf8');
      const ajustes = src.indexOf('LOTE_AJUSTES)');
      const caja = src.indexOf('LOTE_CAJA)');
      const caja3c = src.indexOf('LOTE_CAJA_3C)');
      const nota = src.indexOf('repartirNotaTodas(db)');
      expect(ajustes, f).toBeGreaterThan(-1);
      expect(caja, f).toBeGreaterThan(ajustes);
      expect(caja3c, f).toBeGreaterThan(caja);
      expect(nota, f).toBeGreaterThan(caja3c);
    }
  });
});
