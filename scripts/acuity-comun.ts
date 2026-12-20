/**
 * Lo que comparten los comandos del importador de Acuity (`acuity:seco`, `acuity:aplicar`, `acuity:cuadre` y
 * `acuity:comparar`; plan, T10). No se corre solo. Los textos son para el usuario: español llano.
 */
import { databaseUrl, isPglite } from '@/db';
import { ACUITY_MOTIVOS } from '@/db/schema/acuity';
import { ErrorAcuity } from '@/lib/acuity/errores';
import { NOMBRE_DEL_MOTIVO } from '@/lib/acuity/informe';
import { isRealDate, studioDate, studioTime } from '@/lib/booking/time';

/**
 * La base a la que apunta el proceso, sin conectarse. Es local solo si es PGlite o su host es `localhost` o `127.0.0.1`,
 * y sin `USAR_URL_PUBLICA=1` (con ella, `scripts/_env.ts` ya cambió `DATABASE_URL` por la pública de Railway: R15).
 * `nombre` es host, puerto y base, **sin usuario ni contraseña**.
 */
export function laBase(env: Record<string, string | undefined> = process.env): { local: boolean; nombre: string } {
  const publica = env.USAR_URL_PUBLICA === '1';
  const url = databaseUrl(env);
  if (isPglite(url)) return { local: !publica, nombre: `PGlite (${url.slice('pglite:'.length)})` };
  try {
    const u = new URL(url);
    const local = !publica && (u.hostname === 'localhost' || u.hostname === '127.0.0.1');
    return { local, nombre: `${u.hostname}${u.port ? `:${u.port}` : ''}${u.pathname}` };
  } catch {
    // No se imprime la dirección: podría traer la contraseña.
    return { local: false, nombre: '(una dirección que no se pudo leer)' };
  }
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

/** Imprime el error como lo lee el usuario (un `ErrorAcuity`, renglón por renglón) y sale con 1. */
export function salirConError(e: unknown): never {
  if (e instanceof ErrorAcuity) console.error(e.lista.join('\n'));
  else console.error(e);
  process.exit(1);
}
