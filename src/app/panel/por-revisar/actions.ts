'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { db } from '@/db';
import type { ActionResult } from '@/lib/action-result';
import { porRevisar, yaLoRevise, yaRevisadas, type CosaPorRevisar, type CosaRevisada } from '@/lib/dinero/revisar';
import { entrada, id, runEquipoAction, runEquipoRead, texto } from '@/lib/equipo/sesion';

/*
 * «Por revisar» (H7, T4). Leer usa a la persona que se ve («Ver como», con `permisosParaLeer`); guardar, la cuenta real
 * (`runEquipoAction`, que en «Ver como» no deja guardar). Los permisos los revisa el servicio: ver pide `caja.ingresos`;
 * «Ya lo revisé», `caja.reembolsar`.
 */

/** Cuánto de lo ya revisado se trae (plan, T2: `yaRevisadas(db, e, { limite: 50 })`). */
const REVISADAS = 50;

export async function porRevisarAction(): Promise<ActionResult<{ cosas: CosaPorRevisar[]; revisadas: CosaRevisada[] }>> {
  return runEquipoRead(async (e) => {
    // Una después de otra: cada una es su transacción de solo lectura (con PGlite, una sola conexión).
    const cosas = await porRevisar(db, e);
    const revisadas = await yaRevisadas(db, e, { limite: REVISADAS });
    return { cosas, revisadas };
  }, 'porRevisarAction');
}

const yaLoReviseSchema = z.object({ id, nota: texto });

/**
 * «Ya lo revisé» con su nota. Devuelve `{ ok: true }` o `{ ok: false, message, field?, code? }`: con `code: 'conflict'`
 * otra persona ya la revisó («Ximena ya lo revisó.») y la hoja quita la tarjeta.
 */
export async function yaLoReviseAccion(input: { id: string; nota: string }): Promise<ActionResult> {
  const r = await runEquipoAction(async (e) => {
    await yaLoRevise(db, e, entrada(yaLoReviseSchema, input), new Date());
    return undefined;
  }, 'yaLoReviseAccion');
  // Guardado, o ya la revisó otra persona (`conflict`): la página vuelve a pedir sus datos y la cosa aparece en «Ya revisado».
  if (r.ok || r.code === 'conflict') {
    revalidatePath('/panel/por-revisar');
    revalidatePath('/panel');
  }
  return r;
}
