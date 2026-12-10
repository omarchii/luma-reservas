import type { AlumnaDeLaClase } from '@/lib/equipo/alumna-clase';
import type { ClaseEquipo } from '@/lib/equipo/dia';
import type { MotivoDevolver } from '@/lib/equipo/saldo';
import { sinDetalle, sinInternet, textoDeFallo } from './textos';

/*
 * Cancelar la reserva de una alumna desde la clase (spec 6.2; D-52, `regresa6`). Qué puede cada quien lo dice el servidor
 * (`AlumnaDeLaClase.puede`: «a tiempo» o «tarde» con la regla de `cancelBooking`, y si puede regresarla); aquí solo se
 * decide qué preguntar y qué decir.
 */

/** A tiempo; tarde con elección (puede regresarla); tarde sin elección (sin «Devolver una clase»); tarde con Ilimitado. */
export type CasoCancelar = 'a_tiempo' | 'elige' | 'descuenta' | 'ilimitado';

/**
 * Sin caso de paquete vencido (spec 6.2): una clase que no ha empezado está dentro de la vigencia de su paquete, y el
 * servidor no deja acortarla antes de su última clase (`ajustarPaquete` y su deshacer).
 */
export function casoDeCancelar(a: Pick<AlumnaDeLaClase, 'puede' | 'paquete'>): CasoCancelar {
  if (a.puede.cancelar !== 'tarde') return 'a_tiempo';
  if (a.paquete.classes === null) return 'ilimitado';
  return a.puede.regresar ? 'elige' : 'descuenta';
}

/** Los cuatro motivos de D-37, en la pista «¿Por qué?». Sus palabras son las de `MOTIVO_TEXTO` (lo amarra la prueba). */
export const MOTIVOS: readonly { value: MotivoDevolver; label: string }[] = [
  { value: 'se_enfermo', label: 'Se enfermó' },
  { value: 'error_nuestro', label: 'Error nuestro' },
  { value: 'cortesia', label: 'Cortesía' },
  { value: 'otro', label: 'Otro' },
];

export const YA_ES_TARDE = 'Ya es tarde: si la cancelas, la clase sí se usa de su paquete.';
export const LO_DECIDE_GERENCIA = 'Regresarle la clase lo decide Gerencia.';

/**
 * A quién pasa su lugar: la primera que espera (una con lugar ofrecido ya tiene el suyo). Solo si el lugar va por turnos
 * (`ofreceLugar`, del servidor); cerca de la hora, o sin turnos, es para todas. Con nadie esperando, no hay renglón.
 */
export const primeraEnEspera = (c: Pick<ClaseEquipo, 'status' | 'fila' | 'ofreceLugar'>): string | null =>
  c.status === 'programada' && c.ofreceLugar ? (c.fila.find((f) => f.status === 'esperando')?.alumna.name ?? null) : null;

/** «8 minutos», «1 hora», «3 horas», «2 días». */
export function empiezaEn(startsAt: Date, ahora: Date): string {
  const min = Math.max(1, Math.round((startsAt.getTime() - ahora.getTime()) / 60_000));
  if (min < 60) return `${min} ${min === 1 ? 'minuto' : 'minutos'}`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h} ${h === 1 ? 'hora' : 'horas'}`;
  const d = Math.round(h / 24);
  return `${d} ${d === 1 ? 'día' : 'días'}`;
}

/** Bajo el título, solo en computadora (D-52): cuánto falta y, si hay elección, «Tú decides…». A tiempo, nada. */
export function bajoTituloCancelar(caso: CasoCancelar, startsAt: Date, ahora: Date): string | undefined {
  if (caso === 'a_tiempo' || ahora >= startsAt) return undefined;
  const falta = `Su clase empieza en ${empiezaEn(startsAt, ahora)}.`;
  return caso === 'elige' ? `${falta} Tú decides qué pasa con ella.` : falta;
}

/** El botón principal: «Elige por qué» (apagado) hasta elegir el motivo, al regresarla. */
export function botonCancelar(regresa: boolean, motivo: MotivoDevolver | null): { texto: string; listo: boolean } {
  if (!regresa) return { texto: 'Sí, cancelar su reserva', listo: true };
  return motivo ? { texto: 'Sí, cancelar y regresársela', listo: true } : { texto: 'Elige por qué', listo: false };
}

/** Las dos `ya-…`: un intento se quedó sin respuesta y, al repetirlo, ya estaba cancelada (`guardarCancelacion`). */
export type ComoQuedo = 'regresada' | 'descontada' | 'sin-cuenta' | 'ya-regresada' | 'ya-cancelada';
/**
 * Según lo que hizo el servidor (`kind`): a tiempo la clase regresa sola, aunque se preguntara «tarde» (el estudio movió la
 * clase con la hoja abierta); tarde, solo si se mandó regresarla. El Ilimitado no lleva cuenta.
 */
export function comoQuedo(p: { kind: 'a_tiempo' | 'tarde'; regresa: boolean; ilimitado: boolean }): ComoQuedo {
  if (p.ilimitado) return 'sin-cuenta';
  return p.kind === 'a_tiempo' || p.regresa ? 'regresada' : 'descontada';
}

/** «Listo. Se canceló la reserva de Ana y se le regresó su clase.» (`regresa6`, p6-linea.js:314). */
export function textoListoCancelar(pila: string, como: ComoQuedo): string {
  // Solo lo que se sabe.
  if (como === 'ya-cancelada') return `Listo. La reserva de ${pila} ya estaba cancelada.`;
  if (como === 'ya-regresada') return `Listo. La reserva de ${pila} ya estaba cancelada y se le regresó su clase.`;
  const base = `Listo. Se canceló la reserva de ${pila}`;
  return como === 'sin-cuenta' ? `${base}.` : como === 'regresada' ? `${base} y se le regresó su clase.` : `${base} y la clase se le descontó.`;
}

type Fallo = { message: string } | null;
const fallo = (no: string, r: Fallo) => (r ? textoDeFallo(r, `${no}. Vuelve a intentar.`) : sinInternet(no));

/** El error en la hoja: lo que dijo el servidor o, si solo falló, «Vuelve a intentar.»; sin respuesta (`null`), el internet. */
export const errorAlCancelar = (r: Fallo): string => fallo('No se pudo cancelar', r);

/** El aviso si cerraron la hoja mientras guardaba y no salió: ya no hay dónde leer el error, así que dice de quién es. */
export function noSeCancelo(pila: string, r: Fallo | 'ya-es-tarde', ilimitado: boolean): string {
  const no = `No se canceló la reserva de ${pila}.`;
  if (r === 'ya-es-tarde') return `${no} ${ilimitado ? 'Ya es tarde: ábrela otra vez si quieres cancelarla.' : YA_ES_TARDE}`;
  return r && !sinDetalle(r.message) ? `${no} ${r.message}` : fallo(`No se pudo cancelar la reserva de ${pila}`, r);
}
