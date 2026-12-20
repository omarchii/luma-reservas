import { z } from 'zod';

/*
 * Los datos de un aviso para su correo (`student_notification.datos`, migración 0029; spec de la crítica del panel,
 * §11.3). Los llena quien crea el aviso, con lo que sabe en ese momento, y solo en los cuatro que van por correo. Al
 * mandarlo, `entrega.ts` los lee con `leerDatosAviso` y arma la plantilla; sin datos (avisos de antes), o con otra versión,
 * sale la versión sencilla con el título y el texto del aviso. Sin `db`: se puede importar desde cualquier lado.
 */

/** Sube si cambia la forma. Los avisos con otra versión salen con la versión sencilla (y se borran a los 180 días). */
export const VERSION_DATOS = 1 as const;

/** La coach de la clase: su nombre como lo ve la alumna (`coachShortName`) y el id de su foto (`team_member.photo_id`),
 * con `z.guid` como `isUuid` de la dirección: un id fuera de RFC no rompe los datos. */
const coachSchema = z.object({ nombre: z.string().min(1), fotoId: z.guid().nullable() });
/** La clase: cuándo empieza (instante ISO) y su coach. */
const claseSchema = z.object({ inicio: z.iso.datetime(), coach: coachSchema });
const comun = { v: z.literal(VERSION_DATOS), clase: claseSchema };

const datosSchema = z.discriminatedUnion('tipo', [
  z.object({ ...comun, tipo: z.literal('recordatorio'), reformer: z.number().int().positive() }),
  /** `antes`: cuándo empezaba antes de este cambio. */
  z.object({ ...comun, tipo: z.literal('clase_movida'), antes: z.iso.datetime(), reformer: z.number().int().positive() }),
  /** `tarde`: ella ya la había cancelado tarde y se le devolvió (`claseCanceladaTarde`). `mensaje`: el del estudio, en un renglón. */
  z.object({ ...comun, tipo: z.literal('clase_cancelada'), tarde: z.boolean(), ilimitado: z.boolean(), mensaje: z.string().nullable() }),
  /**
   * `version`: la canceló el equipo (`reservaCancelada`) o un reformer dejó de usarse (`reservaSinLugar`). `tarde`: se canceló
   * tarde y no se le regresó. `tardeGasta`: el ajuste `ilimitadoTardeGastaDia` en ese momento.
   */
  z.object({ ...comun, tipo: z.literal('reserva_cancelada'), version: z.enum(['equipo', 'sin_lugar']), tarde: z.boolean(), ilimitado: z.boolean(), tardeGasta: z.boolean() }),
]);

export type DatosAviso = z.infer<typeof datosSchema>;
export type ClaseDelAviso = z.infer<typeof claseSchema>;

/** Los datos guardados, o null si no hay, no son de esta versión o algo no cuadra. Nunca lanza. */
export function leerDatosAviso(x: unknown): DatosAviso | null {
  const r = datosSchema.safeParse(x);
  return r.success ? r.data : null;
}
