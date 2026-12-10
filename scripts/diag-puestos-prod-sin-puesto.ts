// scripts/diag-puestos-prod-sin-puesto.ts
/*
 * A1 del plan de Ajustes (spec del panel, parte 1, sección 9, «Servidor › Migración»): antes de desplegar la migración de
 * los puestos (A2), a quién dejaría sin puesto. Solo lee, en una transacción READ ONLY: no cambia nada.
 *
 * La corre el usuario, nunca un agente. No carga .env ni lee DATABASE_URL: la base se le da en DIAG_DATABASE_URL (o, con
 * USAR_URL_PUBLICA=1, la DATABASE_PUBLIC_URL de Railway), y antes de leer dice a qué base entra, sin usuario ni
 * contraseña. Así nunca lee la base de la computadora creyendo que es producción.
 *
 * Los tres puestos van escritos aquí y no salen de catalog.ts: A3 quita la lista fija de catalog.ts.
 */
import { and, asc, desc, eq, inArray, isNull, ne, notInArray, or, sql } from 'drizzle-orm';
import { closeDb, createDb, type Db, type Tx } from '../src/db';
import { roleTemplate, user, userPermission } from '../src/db/schema';

const LOS_TRES = ['duena', 'recepcion', 'coach'];

export const USO = [
  'Falta la base. Esta lectura no lee .env ni DATABASE_URL: dale la URL a propósito.',
  "  PowerShell, con la URL copiada: $env:DIAG_DATABASE_URL = (Get-Clipboard); $env:DATABASE_SSL = '1'; pnpm exec tsx scripts/diag-puestos-prod-sin-puesto.ts",
  "  Con Railway: $env:USAR_URL_PUBLICA = '1'; railway run --service Postgres -- pnpm exec tsx scripts/diag-puestos-prod-sin-puesto.ts",
].join('\n');

export type CuentaSinPuesto = { id: string; nombre: string; correo: string; puesto: string | null; activa: boolean; permisos: number };
export type SoporteSinGerencia = { id: string; nombre: string; puesto: string | null };
export type PlantillaSobrante = { puesto: string; permisos: number };
/**
 * `delEquipo`: todas las cuentas sin contar Soporte, también las desactivadas.
 * `gestionanDespues`: cuentas activas, sin Soporte, con uno de los tres y `cuentas.gestionar` guardado (como `countActiveHolders`).
 */
export type Lectura = { cuentas: CuentaSinPuesto[]; soporte: SoporteSinGerencia[]; plantillas: PlantillaSobrante[]; delEquipo: number; gestionanDespues: number };

const NO_SE_PUDO_LEER = '(una dirección que no se pudo leer)';

/**
 * La URL que se le dio. Nunca DATABASE_URL: esa puede ser la de .env o la interna de Railway. Si está mal pegada no se
 * conecta: el error de Postgres podría repetir un pedazo de la contraseña como si fuera la base o el servidor.
 */
export function urlDeLaLectura(env: Record<string, string | undefined>): { url: string; ssl: boolean } {
  const dada = env.DIAG_DATABASE_URL?.trim();
  const publica = env.USAR_URL_PUBLICA === '1' ? env.DATABASE_PUBLIC_URL?.trim() : undefined;
  const url = dada || publica;
  if (!url) throw new Error(USO);
  if (describirBase(url) === NO_SE_PUDO_LEER) {
    throw new Error('La dirección que se dio no es la de una base de Postgres: no se leyó nada. Vuelve a copiarla completa.');
  }
  return { url, ssl: dada ? env.DATABASE_SSL === '1' : true };
}

/** Servidor, puerto y base; nunca usuario ni contraseña. Con una «@» después del servidor, la contraseña quedó partida. */
export function describirBase(url: string): string {
  if (url.startsWith('pglite:')) return url;
  try {
    const u = new URL(url);
    const dePostgres = u.protocol === 'postgres:' || u.protocol === 'postgresql:';
    if (!dePostgres || !u.hostname || `${u.pathname}${u.search}${u.hash}`.includes('@')) return NO_SE_PUDO_LEER;
    return `${u.hostname}${u.port ? `:${u.port}` : ''}${u.pathname}`;
  } catch {
    return NO_SE_PUDO_LEER;
  }
}

/** Lo que respondió Postgres (Drizzle lo trae en `cause`, detrás de su «Failed query…»); nunca la cadena de conexión. */
export function mensajeDeError(e: unknown): string {
  const mensaje = e instanceof Error ? (e.cause instanceof Error && e.cause.message) || e.message : String(e);
  return mensaje.replace(/postgres(?:ql)?:\S+/gi, '(la dirección de la base)');
}

/** Todo dentro de una transacción READ ONLY: si algo intentara escribir, Postgres lo frena (25006). */
export async function soloLectura<T>(db: Db, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return db.transaction(
    async (tx) => {
      // Si algo tarda de más en producción, se corta solo.
      await tx.execute(sql`set local statement_timeout = '15s'`);
      return fn(tx);
    },
    { accessMode: 'read only' },
  );
}

export async function leerSinPuesto(db: Db): Promise<Lectura> {
  return soloLectura(db, async (tx) => {
    const cuentas = await tx
      .select({
        id: user.id,
        nombre: user.name,
        correo: user.email,
        puesto: user.role,
        activa: user.active,
        permisos: sql<number>`(select count(*)::int from ${userPermission} where ${userPermission.userId} = ${user.id})`,
      })
      .from(user)
      .where(and(eq(user.support, false), or(isNull(user.role), notInArray(user.role, LOS_TRES))))
      .orderBy(desc(user.active), asc(user.name), asc(user.id));
    const soporte = await tx
      .select({ id: user.id, nombre: user.name, puesto: user.role })
      .from(user)
      .where(and(eq(user.support, true), or(isNull(user.role), ne(user.role, 'duena'))))
      .orderBy(asc(user.name), asc(user.id));
    const plantillas = await tx
      .select({ puesto: roleTemplate.role, permisos: sql<number>`count(*)::int` })
      .from(roleTemplate)
      .where(notInArray(roleTemplate.role, LOS_TRES))
      .groupBy(roleTemplate.role)
      .orderBy(asc(roleTemplate.role));
    const [{ delEquipo }] = await tx.select({ delEquipo: sql<number>`count(*)::int` }).from(user).where(eq(user.support, false));
    // Quién sigue pudiendo dar puestos después de la migración: lo mismo que cuenta countActiveHolders
    // (activa, sin Soporte; no mira el correo), y además con uno de los tres (la migración deja sin puesto a las demás).
    const [{ gestionanDespues }] = await tx
      .select({ gestionanDespues: sql<number>`count(distinct ${user.id})::int` })
      .from(user)
      .innerJoin(userPermission, eq(userPermission.userId, user.id))
      .where(and(eq(userPermission.permissionKey, 'cuentas.gestionar'), eq(user.active, true), eq(user.support, false), inArray(user.role, LOS_TRES)));
    return { cuentas, soporte, plantillas, delEquipo, gestionanDespues };
  });
}

const puestoTexto = (p: string | null) => (p === null ? 'sin puesto' : `puesto «${p}»`);
const permisosTexto = (n: number, guardados: boolean) =>
  `${n} ${n === 1 ? 'permiso' : 'permisos'}${guardados ? (n === 1 ? ' guardado' : ' guardados') : ''}`;

export function informe(l: Lectura): string {
  const n = l.cuentas.length;
  const activas = l.cuentas.filter((c) => c.activa).length;
  const r: string[] = [
    `Cuentas del equipo, sin contar Soporte, cuyo puesto no es duena, recepcion ni coach: ${n ? `${n} (${activas} ${activas === 1 ? 'activa' : 'activas'})` : 'ninguna'}`,
  ];
  for (const c of l.cuentas) {
    r.push(`  ${(c.activa ? 'activa' : 'desactivada').padEnd(11)}  ${c.nombre} · ${c.correo} · ${puestoTexto(c.puesto)} · ${permisosTexto(c.permisos, true)}`);
  }
  r.push(`Soporte cuyo puesto no es duena (la migración se lo pone): ${l.soporte.length || 'ninguna'}`);
  for (const s of l.soporte) r.push(`  ${s.nombre} · ${puestoTexto(s.puesto)}`);
  r.push(`Plantillas de puestos que no existen (la migración las borra): ${l.plantillas.length || 'ninguna'}`);
  for (const p of l.plantillas) r.push(`  «${p.puesto}» · ${permisosTexto(p.permisos, false)}`);
  r.push(`Cuentas activas, sin contar Soporte, que siguen manejando las cuentas después de la migración: ${l.gestionanDespues}`);
  r.push(
    n === 0
      ? 'Ninguna cuenta queda sin puesto.'
      : `Hay ${n} ${n === 1 ? 'cuenta' : 'cuentas'} que la migración deja sin puesto: no se despliega sin el OK del usuario, que decide qué puesto darles.`,
  );
  if (l.delEquipo === 0) r.push('Todavía no hay cuentas del estudio: es lo esperado antes de la entrega.');
  else if (l.gestionanDespues === 0) r.push('Nadie del estudio podría manejar las cuentas: no se despliega; antes, en Usuarios, dale Gerencia a alguien con su cuenta activa y enciéndele «Decidir quién entra al panel» (cuentas.gestionar): cambiar el puesto no cambia sus permisos.');
  return r.join('\n');
}

async function main() {
  const { url, ssl } = urlDeLaLectura(process.env);
  // createDb lee DATABASE_SSL al armar la conexión (pgConfig, src/db/index.ts).
  if (ssl) process.env.DATABASE_SSL = '1';
  console.log(`Leyendo ${describirBase(url)}, solo lectura: no cambia nada.`);
  const db = createDb(url);
  try {
    console.log(informe(await leerSinPuesto(db)));
  } finally {
    await closeDb(db);
  }
}

// Solo corre al llamarlo con tsx; las pruebas importan sus funciones sin correrlo.
if (/diag-puestos-prod-sin-puesto\.ts$/.test(process.argv[1] ?? '')) {
  main().catch((e: unknown) => {
    console.error(mensajeDeError(e));
    process.exitCode = 1;
  });
}
