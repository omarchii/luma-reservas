import type { Db, DbOrTx } from '@/db';
import { resolveFreeze } from '@/lib/booking/freeze';
import { countPendingFreezes, listFreezeRequests, type FreezeStatus } from '@/lib/booking/freeze-list';
import { UserFacingError } from '@/lib/errors';
import { SIN_PERMISO, type Equipo } from './acceso';
import { paraEquipo } from './reservas';

/** Lo más largo de la nota para la alumna al contestar «No» (decisión 13). `teamNote` no tenía tope. */
export const NOTA_PAUSA_MAX = 280;

/** «Contestar pausas» (`pausas.contestar`): ver, contar y contestar las solicitudes. */
const puede = (e: Equipo) => {
  if (!e.permissions.has('pausas.contestar')) throw new UserFacingError(SIN_PERMISO);
  return { kind: 'equipo', id: e.id } as const;
};

/** Las solicitudes (por omisión, las que esperan respuesta). El motivo puede traer algo de salud: nunca a la bitácora. */
export async function listarPausas(db: DbOrTx, e: Equipo, now: Date, status?: FreezeStatus[]) {
  puede(e);
  return listFreezeRequests(db, now, status ? { status } : {});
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
  if (!input.accept && input.note && [...input.note.trim()].length > NOTA_PAUSA_MAX) throw new UserFacingError(`Es muy larga. Usa hasta ${NOTA_PAUSA_MAX} letras.`, 'note');
  try {
    return await resolveFreeze(db, actor, input, now);
  } catch (err) {
    if (err instanceof UserFacingError) err.message = paraEquipo(err.message);
    throw err;
  }
}
