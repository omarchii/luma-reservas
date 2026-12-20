import { z } from 'zod';
import type { Db, DbOrTx } from '@/db';
import { logAudit } from '@/lib/audit';
import { inBookingTx } from '@/lib/booking/core';
import { getBookingRules, guardarReglasTx } from '@/lib/booking/rules';
import { FORMAS_EN_LINEA, getReglasDinero, type FormaEnLinea, type ReglasDinero } from '@/lib/dinero/reglas';
import { SIN_PERMISO, puede, type Equipo } from '@/lib/equipo/acceso';
import { UserFacingError } from '@/lib/errors';
import {
  LUGAR_MAX,
  LUGAR_MIN,
  MOTIVO_TEXTO,
  PASO_MINUTOS,
  RENGLON_LUGAR,
  choqueCobro,
  choqueLugar,
  esMotivo,
  noOfrecida,
  yaNoOfrece,
} from '@/lib/panel/ajustes/cobro-en-linea';
import { conductorSeguro, formasDe, guardarCobroEnLineaTx, puedeEncenderCobros, type MotivoNoEnciende } from './encender';

/*
 * Lo que la pantalla «Cobro en línea» de Ajustes › Políticas lee y guarda (H9; dibujo aprobado el 2026-12-20, versión
 * 1797790293-4a3b, `DIBUJO-s.md` §4). Solo suma sobre lo del 3b-1, sin cambiar su conducta: encender, apagar, las formas y
 * los minutos del cobro pasan por `guardarCobroEnLinea` (que revisa con `puedeEncenderCobros`); los minutos del lugar, por
 * `guardarReglasTx` (que revisa que no pasen del cobro). Aquí se toma lo guardado ahora para cambiar un campo a la vez, y
 * las claves de error se vuelven las frases del dibujo (con los minutos de ahora en el choque).
 */

type Env = Record<string, string | undefined>;

export type LecturaCobroEnLinea = {
  activo: boolean;
  /** Las elegidas, como están guardadas. */
  formas: FormaEnLinea[];
  /** Lo que ofrece hoy la pasarela (`capacidades()`); sin pasarela, nada. */
  ofrece: FormaEnLinea[];
  minutosCobro: number;
  minutosApartado: number;
  /** Por qué no se podría encender con lo guardado (`puedeEncenderCobros`); null si se puede. */
  motivo: MotivoNoEnciende | null;
  puedeCambiar: boolean;
};

async function lectura(db: DbOrTx, puedeCambiar: boolean, env: Env): Promise<LecturaCobroEnLinea> {
  const [{ enLinea }, reglas] = await Promise.all([getReglasDinero(db), getBookingRules(db)]);
  const conductor = conductorSeguro(db, env);
  return {
    activo: enLinea.activo,
    formas: enLinea.formas,
    ofrece: conductor ? formasDe(conductor.capacidades()) : [],
    minutosCobro: enLinea.minutosCobro,
    minutosApartado: reglas.minutosApartado,
    motivo: puedeEncenderCobros({
      conductor,
      produccion: env.NODE_ENV === 'production',
      formas: enLinea.formas,
      minutosApartado: reglas.minutosApartado,
      minutosCobro: enLinea.minutosCobro,
    }),
    puedeCambiar,
  };
}

/** Gerencia y Recepción (`ajustes.ver`), o quien cambia las políticas: como `leerPoliticas`. */
export async function leerCobroEnLinea(db: DbOrTx, e: Equipo, opts: { env?: Env } = {}): Promise<LecturaCobroEnLinea> {
  if (!e.permissions.has('ajustes.ver') && !e.permissions.has('politicas.editar')) throw new UserFacingError(SIN_PERMISO);
  return lectura(db, e.permissions.has('politicas.editar'), opts.env ?? process.env);
}

export type CambioCobro = { activo: boolean } | { formas: FormaEnLinea[] } | { minutosCobro: number };
/** Uno solo de los tres; los minutos, de 5 en 5 (sus límites los revisa el esquema de `enLinea`). */
const cambioSchema = z.union([
  z.strictObject({ activo: z.boolean() }),
  z.strictObject({ formas: z.array(z.enum(FORMAS_EN_LINEA)).max(FORMAS_EN_LINEA.length) }),
  z.strictObject({ minutosCobro: z.number().int().multipleOf(PASO_MINUTOS) }),
]);
export type CobroCambiado = { antes: ReglasDinero['enLinea']; lectura: LecturaCobroEnLinea };

/**
 * Un campo a la vez (el interruptor, las formas o los minutos del cobro). La mezcla con lo demás se hace dentro de la
 * transacción, bajo el candado de la fila (`guardarCobroEnLineaTx`): quien cambia las formas no vuelve a encender lo que
 * otra persona apagó mientras tanto, y la bitácora dice solo lo que cambió. Las claves de error salen como la frase del
 * dibujo y, en el campo, la clave del motivo (`sin_pasarela`…), `formas` o `minutosCobro`.
 */
export async function cambiarCobroEnLinea(db: Db, e: Equipo, cambio: CambioCobro, now: Date, opts: { env?: Env } = {}): Promise<CobroCambiado> {
  puede(e, 'politicas.editar');
  if (!cambioSchema.safeParse(cambio).success) throw new UserFacingError('Revisa los datos.');
  const env = opts.env ?? process.env;
  let antes: ReglasDinero['enLinea'];
  try {
    ({ antes } = await inBookingTx(db, (tx) => guardarCobroEnLineaTx(tx, e, (ahora) => ({ ...ahora, ...cambio }), now, env)));
  } catch (err) {
    if (!(err instanceof UserFacingError) || !esMotivo(err.message)) throw err;
    const ahora = await lectura(db, true, env);
    if ('formas' in cambio && err.message === 'sin_formas') {
      const fuera = noOfrecida(ahora.ofrece, cambio.formas);
      if (fuera) throw new UserFacingError(yaNoOfrece(fuera), 'formas');
    }
    if ('minutosCobro' in cambio && err.message === 'minutos' && err.field === 'minutosCobro') {
      throw new UserFacingError(choqueCobro(ahora.minutosApartado), 'minutosCobro');
    }
    throw new UserFacingError(MOTIVO_TEXTO[err.message], err.message);
  }
  return { antes, lectura: await lectura(db, true, env) };
}

const minutosSchema = z.number().int().min(LUGAR_MIN).max(LUGAR_MAX).multipleOf(PASO_MINUTOS);

/**
 * «Tiempo del lugar apartado» (`reglasReservas.minutosApartado`, 5 a 20): por `guardarReglasTx`, que ya revisa que no pase
 * del cobro (y lanza la clave `minutos`). Lo mismo no escribe. La bitácora, como las reglas de Políticas.
 */
export async function guardarMinutosApartado(db: Db, e: Equipo, minutos: number, now: Date): Promise<{ antes: number; despues: number; cambio: boolean }> {
  puede(e, 'politicas.editar');
  if (!minutosSchema.safeParse(minutos).success) throw new UserFacingError('Revisa los datos.', 'minutosApartado');
  try {
    return await inBookingTx(db, async (tx) => {
      const g = await guardarReglasTx(tx, e.id, now, (actuales) => (actuales.minutosApartado === minutos ? null : { minutosApartado: minutos }));
      if (g.cambio) {
        await logAudit(tx, {
          actorId: e.id, action: 'politica.cambiar', entity: 'politica', entityId: 'minutosApartado',
          summary: `Cambió «${RENGLON_LUGAR}»: de ${g.antes.minutosApartado} a ${g.despues.minutosApartado} minutos`,
          horaReal: true,
        });
      }
      return { antes: g.antes.minutosApartado, despues: g.despues.minutosApartado, cambio: g.cambio };
    });
  } catch (err) {
    if (err instanceof UserFacingError && err.message === 'minutos') {
      throw new UserFacingError(choqueLugar((await getReglasDinero(db)).enLinea.minutosCobro), 'minutosApartado');
    }
    throw err;
  }
}
