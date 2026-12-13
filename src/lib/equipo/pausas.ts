import type { Db, DbOrTx } from '@/db';
import { resolveFreeze } from '@/lib/booking/freeze';
import { countPendingFreezes, listFreezeRequests, type FreezeForTeam, type FreezeStatus } from '@/lib/booking/freeze-list';
import { letterCount } from '@/lib/content/limits';
import { UserFacingError } from '@/lib/errors';
import { isUuid } from '@/lib/validation';
import { puede as puedeCon, type Equipo } from './acceso';
import { NOTA_PAUSA_MAX } from './inicio/textos';
import { paraEquipo } from './reservas';

// En `inicio/textos.ts` (puro): la hoja que la contesta también lo usa en el navegador.
export { NOTA_PAUSA_MAX };

/** «Contestar pausas» (`pausas.contestar`): ver, contar y contestar las solicitudes. */
const puede = (e: Equipo) => puedeCon(e, 'pausas.contestar');

/** Las solicitudes (por omisión, las que esperan respuesta). El motivo puede traer algo de salud: nunca a la bitácora. */
export async function listarPausas(db: DbOrTx, e: Equipo, now: Date, status?: FreezeStatus[]) {
  puede(e);
  return listFreezeRequests(db, now, status ? { status } : {});
}

/** Lo que enseña la hoja de contestar una pausa: ni su teléfono ni lo demás de la solicitud viajan al navegador. */
export type PausaPorContestar = Pick<FreezeForTeam, 'reason' | 'reasonNote' | 'createdAt' | 'from' | 'to' | 'dias' | 'alAceptar' | 'noSePuede'> & {
  package: Pick<FreezeForTeam['package'], 'name' | 'expiresOn'>;
};

/** Una pausa que espera respuesta, para contestarla; null si ya la contestaron, si ella la quitó o si no existe. */
export async function leerPausa(db: DbOrTx, e: Equipo, id: string, now: Date): Promise<PausaPorContestar | null> {
  puede(e);
  if (!isUuid(id)) return null;
  const [p] = await listFreezeRequests(db, now, { id });
  if (!p) return null;
  const { reason, reasonNote, createdAt, from, to, dias, alAceptar, noSePuede } = p;
  return { reason, reasonNote, createdAt, from, to, dias, alAceptar, noSePuede, package: { name: p.package.name, expiresOn: p.package.expiresOn } };
}

export async function contarPausas(db: DbOrTx, e: Equipo) {
  puede(e);
  return countPendingFreezes(db);
}

/**
 * «Aceptar» revisa otra vez lo que pudo cambiar (`resolveFreeze`); «No» lleva la nota para la alumna. Los errores que
 * le hablan a la alumna («No encontramos tu cuenta.») se le dicen al equipo en tercera persona (`paraEquipo`), sin
 * cambiar su tipo.
 */
export async function contestarPausa(db: Db, e: Equipo, input: { requestId: string; accept: boolean; note?: string }, now: Date) {
  const actor = puede(e);
  // La nota solo va con «No» (`resolveFreeze` la ignora al aceptar): aceptar nunca falla por ella.
  // Cuenta las letras que se ven, como el campo de la hoja (`LimitedField`).
  if (!input.accept && input.note && letterCount(input.note.trim()) > NOTA_PAUSA_MAX) throw new UserFacingError(`Es muy larga. Usa hasta ${NOTA_PAUSA_MAX} letras.`, 'note');
  try {
    return await resolveFreeze(db, actor, input, now);
  } catch (err) {
    if (err instanceof UserFacingError) err.message = paraEquipo(err.message);
    throw err;
  }
}
