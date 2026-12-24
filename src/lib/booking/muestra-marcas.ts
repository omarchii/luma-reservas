import { eq, sql } from 'drizzle-orm';
import type { DbOrTx, Tx } from '@/db';
import { systemState } from '@/db/schema';
import { readState, type StateKey } from '@/lib/system-state';

/*
 * Quién ya tomó la clase muestra y después pidió que la borraran (decidido por el usuario, 2026-12-22): no la toma otra vez.
 * De ella solo queda una marca de su correo y otra de su celular, sueltas y en orden alfabético, para que no se sepa cuál
 * va con cuál. Son HMAC con `BETTER_AUTH_SECRET`: con un hash simple, un celular se adivina probando números.
 *
 * Se guardan por clave (`huella`): si `BETTER_AUTH_SECRET` cambia, las de antes ya no reconocen a nadie y no hay forma de
 * rehacerlas, pero ahí siguen por si vuelve la de antes. Lo lee `muestra.ts`, que llega a un componente de cliente: por eso
 * Web Crypto y no `node:crypto`.
 */

const CLAVE: StateKey = 'muestra.borradas';
type Marcas = Record<string, { correos: string[]; celulares: string[] }>;
type Quien = { email: string; phone: string | null };

export const SIN_CLAVE = 'Falta BETTER_AUTH_SECRET: sin ella no se puede guardar ni revisar quién ya tomó la clase muestra.';
export class SinClaveError extends Error {
  constructor() {
    super(SIN_CLAVE);
    this.name = 'SinClaveError';
  }
}
export const hayClave = () => !!process.env.BETTER_AUTH_SECRET?.trim();

/**
 * El celular siempre igual. La app los guarda con lada, pero uno viejo o de Acuity puede venir a 10 números o con el 1 que
 * antes llevaban los celulares de México. Vacío si no hay.
 */
export function celularParaMarca(phone: string | null): string {
  const d = (phone ?? '').replace(/\D/g, '');
  if (d.length === 10) return `52${d}`;
  return d.length === 13 && d.startsWith('521') ? `52${d.slice(3)}` : d;
}

async function firmador() {
  if (!hayClave()) throw new SinClaveError();
  const texto = new TextEncoder();
  const llave = await crypto.subtle.importKey('raw', texto.encode(process.env.BETTER_AUTH_SECRET!.trim()), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const firma = async (que: string) =>
    btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.sign('HMAC', llave, texto.encode(`luma:muestra:${que}`))))).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
  return {
    huella: (await firma('huella')).slice(0, 12),
    correo: (email: string) => firma(`correo:${email.trim().toLowerCase()}`),
    celular: async (phone: string | null) => {
      const c = celularParaMarca(phone);
      return c ? firma(`celular:${c}`) : null;
    },
  };
}

/**
 * De estos correos y celulares, los que tienen marca (tal como llegaron). Sin marcas guardadas no pide la clave; con marcas
 * y sin clave lanza: no se sabe, y decir que no la tomó sería suponer.
 */
export async function conMarca(db: DbOrTx, de: { correos?: string[]; celulares?: (string | null)[] }): Promise<{ correos: string[]; celulares: string[] }> {
  const marcas = await readState<Marcas>(db, CLAVE);
  const out = { correos: [] as string[], celulares: [] as string[] };
  if (!marcas || Object.keys(marcas).length === 0) return out;
  const f = await firmador();
  const suyas = marcas[f.huella];
  if (!suyas) return out;
  const correos = new Set(suyas.correos);
  const celulares = new Set(suyas.celulares);
  for (const c of de.correos ?? []) if (correos.has(await f.correo(c))) out.correos.push(c);
  for (const c of de.celulares ?? []) {
    const m = await f.celular(c);
    if (c && m && celulares.has(m)) out.celulares.push(c);
  }
  return out;
}

/** ¿Hay marcas hechas con una clave que no es la de este proceso? Esas no reconocen a nadie. */
export async function hayMarcasConOtraClave(db: DbOrTx): Promise<boolean> {
  const huellas = Object.keys((await readState<Marcas>(db, CLAVE)) ?? {});
  if (huellas.length === 0 || !hayClave()) return false;
  const { huella } = await firmador();
  return huellas.some((h) => h !== huella);
}

/** Guarda la marca de una alumna que se va a borrar, en su misma transacción. Dos a la vez van una detrás de la otra. */
export async function guardarMarca(tx: Tx, de: Quien): Promise<void> {
  const f = await firmador();
  await tx.insert(systemState).values({ key: CLAVE, value: {} }).onConflictDoNothing();
  const [fila] = await tx.select({ value: systemState.value }).from(systemState).where(eq(systemState.key, CLAVE)).for('update');
  const marcas = fila.value as Marcas;
  const suyas = marcas[f.huella] ?? { correos: [], celulares: [] };
  const con = (lista: string[], x: string | null) => (x ? [...new Set([...lista, x])].sort() : lista);
  const value: Marcas = { ...marcas, [f.huella]: { correos: con(suyas.correos, await f.correo(de.email)), celulares: con(suyas.celulares, await f.celular(de.phone)) } };
  await tx.update(systemState).set({ value, updatedAt: sql`now()` }).where(eq(systemState.key, CLAVE));
}
