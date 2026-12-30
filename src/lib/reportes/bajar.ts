import 'server-only';
import { z } from 'zod';
import type { Db } from '@/db';
import { errorParaElRegistro } from '@/lib/action-result';
import { conTope } from '@/lib/alertas/cuenta';
import { conOrigen } from '@/lib/alertas/origen';
import { laHora, studioDate, studioTime } from '@/lib/booking/time';
import { SIN_PERMISO, comoEquipo, type Equipo } from '@/lib/equipo/acceso';
import type { Member } from '@/lib/member';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { createRateLimiter, type Lugar } from '@/lib/rate-limit';
import { medir } from '@/lib/tiempos';
import { anotarBajada } from './bajadas';
import { PIDE, armarExcel, type Archivo, type Pedido } from './exportar';
import { periodoDe } from './periodo-fechas';

/*
 * «Bajar a Excel» (spec de reportes, §10.3), sin la petición: permisos, qué se pide, tope, armar y bitácora, en ese orden.
 * Quién entró y «Ver como» los revisa la ruta.
 */

export type PorQueNo = 'sesion' | 'permiso' | 'tope' | 'datos' | 'fallo';
/** Lo que contesta la ruta cuando no hay archivo. */
export type NoBajo = { error: PorQueNo; message: string };
type Resultado = { ok: true; nombre: string; contenido: Buffer } | ({ ok: false } & NoBajo);

const no = (error: PorQueNo, message: string) => ({ ok: false, error, message }) as const;
const FALLO = no('fallo', 'No se pudo bajar. Intenta de nuevo en un momento.');

/**
 * Del error, solo su tipo, su código y su consulta sin los valores: el mensaje de la librería puede traer el de una celda, y
 * el de la base, los parámetros.
 */
export function fallo(archivo: Archivo | null, err: unknown) {
  console.error('[reportes] no se pudo bajar a Excel', conOrigen({ archivo, ...errorParaElRegistro(err) }, err));
  return FALLO;
}

// ——— Qué se pide ———

const dia = z.string();
const seleccion = z.discriminatedUnion('tipo', [
  z.strictObject({ tipo: z.enum(['semana', 'mes']), dia }),
  z.strictObject({ tipo: z.literal('fechas'), desde: dia, hasta: dia }),
]);
const cuerpo = z.discriminatedUnion('archivo', [
  z.strictObject({ archivo: z.enum(['clases', 'paquetes']), periodo: seleccion }),
  z.strictObject({ archivo: z.enum(['alumnas', 'todo']) }),
]);
/** Lo que manda la pantalla. */
export type CuerpoDeBajar = z.input<typeof cuerpo>;

/** null si algo falta, sobra o no se entiende; también si el periodo no existe o empieza después de hoy. */
function leerPedido(crudo: unknown, hoy: string): Pedido | null {
  const r = cuerpo.safeParse(crudo);
  if (!r.success) return null;
  if (!('periodo' in r.data)) return { archivo: r.data.archivo };
  const periodo = periodoDe(r.data.periodo, hoy);
  return periodo && { archivo: r.data.archivo, periodo };
}

// ——— El tope y la fila ———

export const POR_HORA = 20;
const MINUTO = 60_000;
const tope = createRateLimiter(POR_HORA, 60 * MINUTO);

/** El minuto se redondea hacia arriba: a la hora que dice, ya hay lugar. */
const yaBajaste = (libre: number) =>
  `Ya bajaste ${POR_HORA} archivos en esta hora. Podrás bajar otro a ${laHora(studioTime(new Date(Math.ceil(libre / MINUTO) * MINUTO)))}.`;

/** Lo más que un «Bajar todo» puede tener la fila: si no contesta, falla y pasa el que sigue. */
const TOPE_DEL_TURNO = 2 * MINUTO;
let ultimo: Promise<void> = Promise.resolve();
/** De uno en uno en todo el proceso: el que llega espera a que acabe el de antes, le haya salido o no. */
function enFila<T>(fn: () => Promise<T>): Promise<T> {
  const turno = ultimo.then(fn);
  const listo = () => {};
  ultimo = turno.then(listo, listo);
  return turno;
}

// ——— Bajar ———

const puedeTodo = (e: Equipo, permisos: readonly PermissionKey[]) => permisos.every((p) => e.permissions.has(p));

/**
 * `quien`: la cuenta real (`assertWritable`). `leerCuerpo` se llama solo si puede exportar. `seFue`: la señal de la petición;
 * si se desconectó, ni se arma ni se anota. Nunca lanza.
 */
export async function bajarExcel(db: Db, quien: Member, leerCuerpo: () => Promise<unknown>, seFue: AbortSignal): Promise<Resultado> {
  let archivo: Archivo | null = null;
  let lugar: Lugar | undefined;
  try {
    const e = await comoEquipo(db, quien);
    if (!puedeTodo(e, ['reportes.ver', 'reportes.exportar'])) return no('permiso', SIN_PERMISO);
    const pedido = leerPedido(await leerCuerpo(), studioDate(new Date()));
    if (!pedido) return no('datos', 'Revisa los datos.');
    archivo = pedido.archivo;
    if (!puedeTodo(e, PIDE[archivo])) return no('permiso', SIN_PERMISO);
    lugar = tope.apartar(e.id);
    if (!lugar.ok) return no('tope', yaBajaste(lugar.libre));
    // La hora se toma al armarlo, no al pedirlo: «Bajar todo» pudo esperar su turno.
    const armar = () => armarExcel(db, e, pedido, new Date());
    const turno = async () => {
      seFue.throwIfAborted();
      return medir('excel.todo', () => conTope(armar(), TOPE_DEL_TURNO));
    };
    const { alumnas, ...excel } = await (archivo === 'todo' ? enFila(turno) : medir(`excel.${archivo}`, armar));
    seFue.throwIfAborted();
    await anotarBajada(db, e.id, pedido, alumnas);
    return { ok: true, ...excel };
  } catch (err) {
    if (lugar?.ok) lugar.devolver();
    // Nadie espera la respuesta, y no es una falla.
    if (seFue.aborted && err === seFue.reason) return FALLO;
    return fallo(archivo, err);
  }
}
