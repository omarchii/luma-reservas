'use server';

import { db } from '@/db';
import { runEquipoRead } from '@/lib/equipo/sesion';
import { enVerComo } from '@/lib/panel/reportes/acceso';
import { getPhotoStorage } from '@/lib/photos/storage';
import { ultimasBajadas, type Bajada } from '@/lib/reportes/bajadas';
import { requirePanelSession } from '@/lib/session';

/**
 * «Las últimas veces», para la hoja «Bajar todo», con la dirección de cada foto en vez de su llave. Con los permisos de quien
 * entró: con «Ver como» no se lee. null si no se pudo leer; la hoja se queda con lo que tenía y se puede bajar igual.
 */
export async function leerBajadas(): Promise<Bajada[] | null> {
  if (enVerComo(await requirePanelSession())) return null;
  const r = await runEquipoRead((e) => ultimasBajadas(db, e, new Date()), 'ultimasBajadas');
  return r.ok ? r.data.map((b) => ({ ...b, foto: b.foto && getPhotoStorage().url(b.foto) })) : null;
}
