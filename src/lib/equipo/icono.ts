import { eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { Db, DbOrTx } from '@/db';
import { setting } from '@/db/schema';
import { CambioMientrasError, marcaDe } from '@/lib/ajustes/marca';
import { ICONOS_APP, ICONO_APP_KEY, ICONO_DE_INICIO, NOMBRE_ICONO, archivosIcono, esIconoApp, leerIconoApp, type IconoApp } from '@/lib/ajustes/icono';
import { logAudit } from '@/lib/audit';
import { inBookingTx } from '@/lib/booking/core';
import { parseInput } from '@/lib/validation';
import { puede, type Equipo } from './acceso';

/* Ajustes › Ícono de la app. Leer y guardar piden `textos.editar` (decisión 11). */

const REVISA = 'Revisa los datos.';
export type LecturaIcono = { icono: IconoApp; opciones: { icono: IconoApp; nombre: string; vista: string }[]; marca: string };
export type IconoGuardado = LecturaIcono & { cambio: boolean };

const lecturaDe = (icono: IconoApp): LecturaIcono => ({
  icono,
  opciones: ICONOS_APP.map((i) => ({ icono: i, nombre: NOMBRE_ICONO[i], vista: archivosIcono(i).i192 })),
  marca: marcaDe(icono),
});

export async function leerIcono(db: DbOrTx, e: Equipo): Promise<LecturaIcono> {
  puede(e, 'textos.editar');
  return lecturaDe(await leerIconoApp(db));
}

const guardarIconoSchema = z.object({
  icono: z.enum(ICONOS_APP, { error: REVISA }),
  marca: z.string({ error: REVISA }).min(1, REVISA).max(200, REVISA),
});

export async function guardarIcono(db: Db, e: Equipo, raw: { icono: IconoApp; marca: string }, now: Date): Promise<IconoGuardado> {
  puede(e, 'textos.editar');
  const d = parseInput(guardarIconoSchema, raw);
  return inBookingTx(db, async (tx) => {
    await tx.insert(setting).values({ key: ICONO_APP_KEY, value: ICONO_DE_INICIO }).onConflictDoNothing({ target: setting.key });
    const [row] = await tx.select({ value: setting.value }).from(setting).where(eq(setting.key, ICONO_APP_KEY)).for('update');
    const antes = esIconoApp(row.value) ? row.value : ICONO_DE_INICIO;
    if (marcaDe(antes) !== d.marca) throw new CambioMientrasError(lecturaDe(antes));
    if (antes === d.icono) return { ...lecturaDe(antes), cambio: false };
    await tx.update(setting).set({ value: d.icono, version: sql`${setting.version} + 1`, updatedBy: e.id, updatedAt: now }).where(eq(setting.key, ICONO_APP_KEY));
    await logAudit(tx, { actorId: e.id, action: 'icono.cambiar', entity: 'icono', entityId: d.icono, summary: `Cambió el ícono de la app: ${NOMBRE_ICONO[d.icono]}` });
    return { ...lecturaDe(d.icono), cambio: true };
  });
}
