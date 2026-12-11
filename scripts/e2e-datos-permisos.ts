import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import type { Db } from '../src/db';
import { account, puesto, roleTemplate, user, verification } from '../src/db/schema';
import { insertMember } from '../src/lib/accounts/service';
import type { PermissionKey } from '../src/lib/permissions/catalog';
import { normalizarNombre } from '../src/lib/puestos/nombres';

/**
 * Los datos de las capturas de Permisos (plan de Ajustes, B1 y B2): los del dibujo del bloque 7 con cinco puestos
 * (`perm7`, p5-cuentas.js:7-12 y p7-puesto.js:9), más «Contabilidad», un puesto sin nadie, y Paola sin puesto. Solo con
 * CAPTURAS_PERMISOS=1 (su propia variable: con CAPTURAS_AJUSTES, las capturas de B3 y B6 crean «Redes» con la pantalla y
 * chocarían con este). Con la red sola (CAPTURAS=1) y en las pruebas de siempre no existen, así la red de hoy no cambia y las
 * demás pruebas siguen viendo los tres puestos de siempre. Correos de @prueba.mx, sin contraseña: nadie entra con ellas.
 * Con CAPTURAS_PERMISOS=muchos, además lo que aprieta la pantalla: diez puestos (uno de 24 letras sin espacios), nombres
 * largos y la cuenta de Soporte, que sí entra (`hash`, la contraseña de prueba): es la única que ve «Soporte» en el filtro.
 *
 * Los puestos se escriben directo en la tabla, como `makePuesto` (A6): `crearPuesto` vive en `src/lib/puestos/cambiar.ts`,
 * que lleva `import 'server-only'`, y este archivo corre con tsx dentro de `e2e-prepare`, fuera de Next (ahí truena).
 */
async function puestoDeCaptura(db: Db, clave: string, nombre: string, permisos: PermissionKey[], creadoAt: Date) {
  await db.insert(puesto).values({ clave, nombre, nombreComparar: normalizarNombre(nombre), creadoAt });
  await db.insert(roleTemplate).values(permisos.map((permissionKey) => ({ role: clave, permissionKey })));
  return { clave, nombre };
}

export async function prepararPermisosCapturas(db: Db, hash: string) {
  // Uno tras otro por `creadoAt`: así salen en el orden de creación (decisión 25).
  const t = (n: number) => new Date(Date.UTC(2026, 11, 8, 10, n));
  const redes = await puestoDeCaptura(db, 'p_redes00001', 'Redes', ['estudio.ver', 'equipo.editar', 'galeria.editar'], t(0));
  const coordinacion = await puestoDeCaptura(
    db,
    'p_coord00001',
    'Coordinación del estudio',
    [
      'clases.ver_todas', 'lista.corregir', 'clases.nota', 'reservas.alumnas', 'pausas.contestar', 'clases.cancelar',
      'clases.mover', 'clases.coach', 'alumnas.ver', 'alumnas.datos', 'clases.devolver', 'ajustes.ver',
    ],
    t(1),
  );
  await puestoDeCaptura(db, 'p_conta00001', 'Contabilidad', ['alumnas.ver', 'ajustes.ver'], t(2));

  const dias = (n: number) => new Date(Date.now() - n * 24 * 3600 * 1000);
  const cuentas: { nombre: string; correo: string; puesto: string; estado: 'activa' | 'invitada' | 'desactivada'; entro: Date | null; sinMandar?: boolean }[] = [
    { nombre: 'Dani', correo: 'dani@prueba.mx', puesto: 'recepcion', estado: 'activa', entro: dias(0) },
    { nombre: 'Jimena', correo: 'jimena@prueba.mx', puesto: 'coach', estado: 'activa', entro: dias(1) },
    { nombre: 'Karla', correo: 'karla@prueba.mx', puesto: 'coach', estado: 'activa', entro: dias(3) },
    { nombre: 'Rosa', correo: 'rosa@prueba.mx', puesto: 'coach', estado: 'invitada', entro: null },
    { nombre: 'Andrea', correo: 'andrea@prueba.mx', puesto: 'coach', estado: 'desactivada', entro: dias(40) },
    { nombre: 'Sofi', correo: 'sofi@prueba.mx', puesto: redes.clave, estado: 'invitada', entro: null },
    // Su invitación no salió: «Falta mandar su invitación».
    { nombre: 'Teresa', correo: 'teresa@prueba.mx', puesto: coordinacion.clave, estado: 'invitada', entro: null, sinMandar: true },
    { nombre: 'Paola', correo: 'paola@prueba.mx', puesto: 'coach', estado: 'activa', entro: dias(90) },
  ];
  for (const c of cuentas) {
    const id = await insertMember(db, { name: c.nombre, email: c.correo, role: c.puesto }, null);
    await db
      .update(user)
      .set({ emailVerified: c.estado !== 'invitada', active: c.estado !== 'desactivada', lastSignInAt: c.entro, updatedAt: new Date() })
      .where(eq(user.id, id));
    if (c.estado === 'invitada' && !c.sinMandar) await invitacionMandada(db, id);
  }
  // Paola imita una cuenta de antes de la migración que se quedó sin puesto (duda nueva: solo existe en las capturas).
  await db.update(user).set({ role: null, updatedAt: new Date() }).where(eq(user.email, 'paola@prueba.mx'));
  if (process.env.CAPTURAS_PERMISOS === 'muchos') await prepararMuchos(db, hash, t);
}

/** El enlace que queda guardado cuando la invitación sí salió. */
async function invitacionMandada(db: Db, id: string) {
  await db.insert(verification).values({ id: randomUUID(), identifier: `e2e-permisos-${id}`, value: id, expiresAt: new Date(Date.now() + 24 * 3600 * 1000) });
}

async function prepararMuchos(db: Db, hash: string, t: (n: number) => Date) {
  await puestoDeCaptura(db, 'p_venta00001', 'Ventas', ['clases.ver_todas', 'reservas.alumnas', 'alumnas.ver', 'ajustes.ver'], t(3));
  await puestoDeCaptura(db, 'p_suple00001', 'Suplentes', ['clases.nota'], t(4));
  await puestoDeCaptura(db, 'p_admin00001', 'Administradorasgenerales', ['alumnas.ver', 'galeria.editar'], t(5));
  await puestoDeCaptura(db, 'p_event00001', 'Eventos y colaboraciones', ['clases.ver_todas', 'alumnas.ver', 'galeria.editar', 'ajustes.ver'], t(6));
  const ya = { emailVerified: true, lastSignInAt: new Date(), updatedAt: new Date() };
  for (const [name, email, role] of [
    ['María Fernanda de los Ángeles Villaseñor', 'maria.fernanda.de.los.angeles.villasenor@prueba.mx', 'p_admin00001'],
    ['Guadalupe Montserrat Echeverría', 'guadalupe.montserrat.echeverria@prueba.mx', 'p_event00001'],
  ] as const) {
    const id = await insertMember(db, { name, email, role }, null);
    // Una activa y la otra invitada, sin que su invitación haya salido: el estado más largo con el nombre más largo.
    if (role === 'p_event00001') await db.update(user).set(ya).where(eq(user.id, id));
  }
  const soporte = await insertMember(db, { name: 'Soporte Prueba', email: 'soporte@prueba.mx', role: 'duena' }, null);
  await db.insert(account).values({ id: randomUUID(), accountId: soporte, providerId: 'credential', userId: soporte, password: hash });
  await db.update(user).set({ ...ya, support: true }).where(eq(user.id, soporte));
}
