/**
 * Lo que comparten los comandos del importador de Acuity (`acuity:seco`, `acuity:aplicar`, `acuity:cuadre` y
 * `acuity:comparar`; plan, T10). No se corre solo. Los textos son para el usuario: español llano.
 */
import { createRequire } from 'node:module';
import path from 'node:path';
import { databaseUrl, isPglite } from '@/db';
import { ACUITY_MOTIVOS } from '@/db/schema/acuity';
import { ErrorAcuity } from '@/lib/acuity/errores';
import { NOMBRE_DEL_MOTIVO } from '@/lib/acuity/informe';
import { RAIZ_DEL_REPO } from '@/lib/acuity/rutas';
import { isRealDate, studioDate, studioTime } from '@/lib/booking/time';

type ConfigPg = { host?: string | null; port?: string | null; database?: string | null };

/**
 * El mismo `parse` con que `pg` lee la URL: el `pg-connection-string` que carga `pg` (no es dependencia directa). En él,
 * `?host=` y `?port=` de la query mandan sobre el host y el puerto de la URL.
 */
const parsePg: (url: string) => ConfigPg = (() => {
  const desdeRaiz = createRequire(path.join(RAIZ_DEL_REPO, 'package.json'));
  const desdePg = createRequire(desdeRaiz.resolve('pg'));
  return (desdePg('pg-connection-string') as { parse: (url: string) => ConfigPg }).parse;
})();

const NO_SE_PUDO_LEER = { local: false, nombre: '(una dirección que no se pudo leer)' } as const;

/**
 * La base a la que apunta el proceso, sin conectarse. `nombre` es host, puerto y base, **sin usuario ni contraseña**.
 * Es local solo si:
 * - no se corre con `USAR_URL_PUBLICA=1` (con ella, `scripts/_env.ts` ya cambió `DATABASE_URL` por la pública de
 *   Railway: R15);
 * - y es PGlite, o una URL `postgres://` cuyo host, **leído como lo lee `pg`**, es `localhost` o `127.0.0.1`, sin
 *   `host`, `hostaddr` ni `port` en la query y sin socket.
 */
export function laBase(env: Record<string, string | undefined> = process.env): { local: boolean; nombre: string } {
  const publica = env.USAR_URL_PUBLICA === '1';
  const url = databaseUrl(env);
  if (isPglite(url)) return { local: !publica, nombre: `PGlite (${url.slice('pglite:'.length)})` };
  let u: URL;
  let c: ConfigPg;
  try {
    u = new URL(url); // solo una URL completa; un socket (`/ruta`) o algo a medias no se imprime
    c = parsePg(url);
  } catch {
    return NO_SE_PUDO_LEER; // no se imprime la dirección: podría traer la contraseña
  }
  const host = c.host ?? '';
  const port = c.port ?? '';
  const conQuery = ['host', 'hostaddr', 'port'].some((k) => u.searchParams.has(k));
  const socket = u.protocol === 'socket:' || host.startsWith('/') || /%2f/i.test(host);
  const postgres = u.protocol === 'postgres:' || u.protocol === 'postgresql:';
  const local = !publica && postgres && !conQuery && !socket && (host === 'localhost' || host === '127.0.0.1');
  return { local, nombre: `${host || '(sin host)'}${port ? `:${port}` : ''}/${c.database ?? ''}` };
}

/** Lanza `ErrorAcuity` con un renglón por cada opción que falta, y el uso al final. */
export function exigir(values: Record<string, unknown>, nombres: string[], uso: string): void {
  const faltan = nombres.filter((n) => typeof values[n] !== 'string' || (values[n] as string).trim() === '');
  if (faltan.length > 0) throw new ErrorAcuity([...faltan.map((n) => `Falta --${n}.`), uso]);
}

/** El corte, revisado: un día real escrito AAAA-MM-DD. */
export function elCorte(valor: string, opcion = 'corte'): string {
  const v = valor.trim();
  if (!isRealDate(v)) throw new ErrorAcuity([`--${opcion} debe ser un día como 2026-12-30 (llegó «${v}»).`]);
  return v;
}

/** Hora ISO con su zona: `2026-12-30T08:00:00-05:00`, `…T08:00-05:00`, `…T13:00:00Z`, con o sin milésimas. */
const HORA_CON_ZONA = /^(\d{4}-\d{2}-\d{2})T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/;

/**
 * `--ahora` y `--export-hora`, revisadas (T10): solo una hora ISO con su zona. Un día suelto («2026-12-30») se leería
 * como medianoche UTC, que en Cancún es el día anterior; y una hora sin zona, en la zona de la máquina. Devuelve el
 * texto tal cual (sin espacios a los lados).
 */
export function laHoraConZona(valor: string, opcion: string, ejemplo: string): string {
  const v = valor.trim();
  const m = HORA_CON_ZONA.exec(v);
  if (!m || !isRealDate(m[1]) || Number.isNaN(new Date(v).getTime())) {
    throw new ErrorAcuity([`--${opcion} debe ser una hora con su zona, como ${ejemplo} (llegó «${v}»).`]);
  }
  return v;
}

/** `20261229-2230`, con la hora de Cancún: para los nombres de archivo. */
export function marcaDeHora(ahora: Date): string {
  return `${studioDate(ahora).replaceAll('-', '')}-${studioTime(ahora).replace(':', '')}`;
}

const NOMBRE_DEL_CONTEO: Record<string, string> = {
  alumnas_nuevas: 'Alumnas nuevas',
  alumnas_existentes: 'Alumnas que ya tenían cuenta',
  paquetes: 'Paquetes',
  clases_que_se_dan: 'Clases que se dan',
  reservas_entran: 'Reservas que entran',
  reservas_no_entran: 'Reservas que no entran',
};

/** Los conteos del plan, un renglón por cada uno; los motivos de las que no entran, solo si hay alguna. */
export function conteosEnPalabras(conteos: Record<string, number>): string[] {
  const motivos = new Set<string>(ACUITY_MOTIVOS);
  const out: string[] = [];
  for (const [clave, n] of Object.entries(conteos)) {
    if (clave === 'descuenta_al_reservar') continue;
    if (motivos.has(clave)) {
      if (n > 0) out.push(`  · ${NOMBRE_DEL_MOTIVO[clave as keyof typeof NOMBRE_DEL_MOTIVO]}: ${n}`);
    } else out.push(`${NOMBRE_DEL_CONTEO[clave] ?? clave}: ${n}`);
  }
  return out;
}

/**
 * Lo que imprime el cuadre suelto: «Cuadra.» o «No cuadra:» con las fallas y, después, los datos (`cuadrar(…, { datos })`:
 * los avisos del reloj, que se ven pero no hacen fallar el cuadre).
 */
export function renglonesDelCuadre(fallas: string[], datos: string[]): { cuadra: boolean; renglones: string[] } {
  const cuadra = fallas.length === 0;
  const renglones = cuadra ? ['Cuadra.'] : ['No cuadra:', ...fallas.map((f) => `- ${f}`)];
  if (datos.length > 0) renglones.push('Dato (no es falla):', ...datos.map((d) => `- ${d}`));
  return { cuadra, renglones };
}

/** Imprime el error como lo lee el usuario (un `ErrorAcuity`, renglón por renglón) y sale con 1. */
export function salirConError(e: unknown): never {
  if (e instanceof ErrorAcuity) console.error(e.lista.join('\n'));
  else console.error(e);
  process.exit(1);
}
