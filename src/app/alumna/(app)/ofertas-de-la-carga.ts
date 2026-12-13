import { cache } from 'react';
import { db } from '@/db';
import { loadOfertasAviso, type OfertaVista } from '@/lib/alumna/espera';
import { errorSummary } from '@/lib/alumna/safe-log';

/**
 * Sus lugares liberados en pie, leídos una sola vez por carga: los piden el layout (la ventana «Se liberó tu lugar» y si la
 * meta espera) y el horario con cuenta (el aviso que flota en `/` y los renglones de arriba en `/clase/[id]`). `cache` de React recuerda por
 * argumento durante la carga, así que la clave es solo la alumna: la hora es la de la primera lectura (la del layout).
 * Si la lectura falla, sale sin ofertas: la página no se cae por la lista de espera.
 */
export const ofertasDeLaCarga = cache(async (studentId: string): Promise<OfertaVista[]> => {
  try {
    return await loadOfertasAviso(db, studentId, new Date());
  } catch (err) {
    console.error('[alumna] no se pudieron leer sus ofertas de la lista de espera:', errorSummary(err));
    return [];
  }
});
