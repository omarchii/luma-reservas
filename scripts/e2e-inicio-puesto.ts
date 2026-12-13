import { randomUUID } from 'node:crypto';
import { asc, eq } from 'drizzle-orm';
import type { Db } from '../src/db';
import { account, puesto, roleTemplate, teamMember, user, userPermission } from '../src/db/schema';
import { insertMember } from '../src/lib/accounts/service';
import type { PermissionKey } from '../src/lib/permissions/catalog';
import { normalizarNombre } from '../src/lib/puestos/nombres';

/**
 * El Inicio de un puesto sin clases ni alumnas y el Inicio en blanco (plan de Ajustes, E1; dibujo `iniciop`): Sofi, del
 * puesto «Redes» (ver Estudio y cambiar Equipo y Galería), y Bea, sin puesto ni permisos. Las dos entran con la contraseña
 * de prueba (inicio-puesto-preparar.setup.ts).
 *
 * Con la regla de los datos del Inicio (`INICIO_DATOS`, e2e-prepare.ts) y su propia variable: en las pruebas de siempre y
 * con CAPTURAS_INICIO_PUESTO=1, nunca con la red sola (CAPTURAS=1), así sus fotos no cambian. Tampoco con CAPTURAS_PERMISOS
 * (crea su propio «Redes», y el nombre no se repite) ni con CAPTURAS_AJUSTES (B3 y B6 crean «Redes» con la pantalla). Por
 * eso su clave es otra que la de las capturas de Permisos (`p_redes00001`).
 *
 * El puesto se escribe directo en la tabla, como `puestoDeCaptura` (e2e-datos-permisos.ts): `crearPuesto` lleva `server-only`.
 */
export const DATOS_INICIO_PUESTO =
  (!process.env.CAPTURAS || !!process.env.CAPTURAS_INICIO_PUESTO) && !process.env.CAPTURAS_PERMISOS && !process.env.CAPTURAS_AJUSTES;

const REDES = { clave: 'p_inipuest01', nombre: 'Redes', permisos: ['estudio.ver', 'equipo.editar', 'galeria.editar'] satisfies PermissionKey[] };

export async function sembrarInicioPuesto(db: Db, hash: string) {
  await db.insert(puesto).values({ clave: REDES.clave, nombre: REDES.nombre, nombreComparar: normalizarNombre(REDES.nombre) });
  await db.insert(roleTemplate).values(REDES.permisos.map((permissionKey) => ({ role: REDES.clave, permissionKey })));

  const sofi = await insertMember(db, { name: 'Sofi', email: 'redes@prueba.mx', role: REDES.clave }, null); // la plantilla del puesto la lee el alta
  // «Sin puesto» la app nunca lo crea: se da de alta con uno y luego se le quita todo, como en e2e-cuentas-persona.ts.
  const bea = await insertMember(db, { name: 'Bea', email: 'blanco@prueba.mx', role: 'coach' }, null);
  await db.delete(userPermission).where(eq(userPermission.userId, bea));
  await db.update(user).set({ role: null, updatedAt: new Date() }).where(eq(user.id, bea));
  for (const id of [sofi, bea]) {
    await db.transaction(async (tx) => {
      await tx.insert(account).values({ id: randomUUID(), accountId: id, providerId: 'credential', userId: id, password: hash });
      await tx.update(user).set({ emailVerified: true, updatedAt: new Date() }).where(eq(user.id, id));
    });
  }

  // Solo para sus capturas: tres cambios por publicar (la presentación de tres fichas), el estado del dibujo. Va después de
  // la publicación de arranque, así que cuentan como cambios.
  if (process.env.CAPTURAS_INICIO_PUESTO) {
    // Lola, del mismo puesto y con su ficha (escondida de la página) y «perfil.proponer»: así salen «Mi perfil» en «Hacer
    // algo», en el menú y en la barra, de verdad (bloque 13, parte 13). Su ficha entra a la publicación de arranque.
    const lola = await insertMember(db, { name: 'Lola', email: 'perfil@prueba.mx', role: REDES.clave }, null);
    await db.insert(userPermission).values({ userId: lola, permissionKey: 'perfil.proponer' });
    await db.transaction(async (tx) => {
      await tx.insert(account).values({ id: randomUUID(), accountId: lola, providerId: 'credential', userId: lola, password: hash });
      await tx.update(user).set({ emailVerified: true, updatedAt: new Date() }).where(eq(user.id, lola));
    });
    await db.insert(teamMember).values({ name: 'Lola', role: 'Redes', kind: 'instructora', sortOrder: 999, visible: false, userId: lola });
    const { refreshStartupPublication } = await import('../src/lib/publish/startup');
    await refreshStartupPublication(db);
    const fichas = await db.select({ id: teamMember.id, bio: teamMember.bio }).from(teamMember).where(eq(teamMember.visible, true)).orderBy(asc(teamMember.name)).limit(3);
    for (const f of fichas) await db.update(teamMember).set({ bio: `${f.bio} Nueva.`.trim(), updatedAt: new Date() }).where(eq(teamMember.id, f.id));
  }
}
