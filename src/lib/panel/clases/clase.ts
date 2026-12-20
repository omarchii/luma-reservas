import { turnoDe } from '@/lib/booking/turno';
import type { ClaseEquipo, ReservaEquipo, SaludParaEquipo } from '@/lib/equipo/dia';
import type { PermissionKey } from '@/lib/permissions/catalog';

/**
 * Arriba de la hora (`d-kh-e`). Computadora (libre-d.js:469): «Empieza en 48 min» (hasta una hora antes), «Empezó hace
 * 5 min», «Ya terminó» o el turno. Celular (`cuando`, libre-d.js:33; `punto`, :19): «Sigue en 8 min», «En clase» o
 * «Ya terminó», con el punto tierra; si no, el turno sin punto. «Ya terminó» lleva su punto en los dos. Si el servidor ya la
 * dio por terminada, eso manda, aunque el reloj del aparato vaya atrás.
 */
export function cuandoEmpieza(
  c: Pick<ClaseEquipo, 'time' | 'startsAt' | 'durationMinutes'> & Partial<Pick<ClaseEquipo, 'terminada'>>,
  ahora: Date,
  en: 'computadora' | 'celular',
): { texto: string; punto: boolean } {
  if (c.terminada) return { texto: 'Ya terminó', punto: true };
  const turno = { texto: turnoDe(c.time) === 'manana' ? 'En la mañana' : 'En la tarde', punto: false };
  const cel = en === 'celular';
  const min = Math.round((c.startsAt.getTime() - ahora.getTime()) / 60_000);
  if (min > 0 && min <= 60) return { texto: cel ? `Sigue en ${min} min` : `Empieza en ${min} min`, punto: cel };
  if (min <= 0 && -min < c.durationMinutes) return { texto: cel ? 'En clase' : min === 0 ? 'Empieza ahora' : `Empezó hace ${-min} min`, punto: cel };
  return min <= 0 ? { texto: 'Ya terminó', punto: true } : turno;
}

/**
 * Junto a los círculos de una clase que aún no tiene ninguna marca, cuántas vienen (`lugaresFila`, libre-d.js:461; bloque 8,
 * `espera8` y `coach8`). Sin reservas ni apartados mientras pagan no hay círculos: va «Nadie ha reservado esta clase.».
 */
export const vienenAlumnas = (n: number) => (n === 1 ? 'Viene 1 alumna.' : `Vienen ${n} alumnas.`);

/** «Clara C.»: como el equipo nombra a una alumna en la lista. */
export const nombreCorto = (a: { name: string; lastName: string }) => (a.lastName ? `${a.name} ${a.lastName.charAt(0)}.` : a.name);

/**
 * Bajo una clase cancelada, quién no se ha enterado (p1-linea.js:128): «Natalia no se ha enterado: está en Inicio.». Con más
 * de dos, la primera y cuántas más; dos que se llaman igual, con su inicial. Quien recibe los nombres las tiene también en
 * «Te esperan» (es la misma lectura, `sinEnterarse`), por eso siempre puede decir dónde está. Sin nadie, nada.
 */
export function quienNoSeEntero(quienes: { name: string; lastName: string }[]): string | null {
  if (quienes.length === 0) return null;
  const [una, otra] = quienes;
  if (quienes.length === 1) return `${una.name} no se ha enterado: está en Inicio.`;
  const iguales = una.name === otra.name;
  const quien = quienes.length > 2 ? `${una.name} y ${quienes.length - 1} más` : iguales ? `${nombreCorto(una)} y ${nombreCorto(otra)}` : `${una.name} y ${otra.name}`;
  return `${quien} no se han enterado: están en Inicio.`;
}

/**
 * La marca de la lista: la que se puso o, ya cerrada por el reloj, la que quedó. Con la clase `terminada`, sin falta es
 * «llegó» (decisión 10, como `llegaron` en lugares.ts): así es desde que termina, aunque el reloj la cierre un minuto después.
 * Con `sinLista` (una de hoy con alguna sin marcar), solo lo marcado: que el reloj la cierre no marca a nadie.
 */
export function marcaDe(r: Pick<ReservaEquipo, 'status' | 'attendance'>, terminada = false, sinLista = false): 'llego' | 'falta' | null {
  return r.attendance ?? (r.status === 'falta' ? 'falta' : !sinLista && (r.status === 'tomada' || terminada) ? 'llego' : null);
}

/** Lo de su paquete, en palabras (`MKC`, libre-d.js:8). En una clase de otro día, «hoy» no sería cierto. */
export const senasDe = (r: Pick<ReservaEquipo, 'marcas'>, esHoy: boolean): string[] => [
  ...(r.marcas.venceEseDia ? [`Su paquete vence ${esHoy ? 'hoy' : 'ese día'}`] : []),
  ...(r.marcas.sinClases ? ['Es su última clase'] : []),
];

/** Lo de salud de la alumna, igual en su hoja (A7) y en su ficha; en la lista solo se dice que hay («Algo que cuidar»): la lesión y, si aplica, «Embarazo» (el dibujo: «Embarazo, semana 14.», libre-base.js:57). */
export function textoDeSalud(s: Pick<SaludParaEquipo, 'lesion' | 'embarazo'> | null | undefined): string | null {
  const partes = [s?.lesion, s?.embarazo ? 'Embarazo' : null].filter(Boolean);
  return partes.length > 0 ? partes.join(' · ') : null;
}

/** La nota se cuenta en letras, como el servidor (`[...note].length`), no en unidades de `maxLength`. */
export const largoDeNota = (texto: string) => [...texto].length;

/** La nota cortada a `max` letras (el campo no usa `maxLength`, que cuenta distinto). */
export const cortarNota = (texto: string, max: number) => [...texto].slice(0, max).join('');

/** Si lo escrito en la nota se perdería al salir: dice algo distinto de lo guardado (se guarda sin los espacios de las orillas). */
export const notaCambiada = (escrito: string, guardada: string | null) => escrito.trim() !== (guardada ?? '').trim();

/**
 * «Llegó sin reserva» no tiene botón propio: va en «Reservar por una alumna» (p2-linea-conf.js:46-48, p2-linea.js:309),
 * hasta que termina y solo en clases de hoy (spec, parte 1, sección 7), si Alumnas ya puso su entrada (`hayEntrada`).
 * Si no, el reservar de siempre (cambio aceptado 25).
 */
export function abreLlegoSinReserva(
  c: Pick<ClaseEquipo, 'localDate' | 'terminada' | 'status'>,
  hoy: string,
  permisos: ReadonlySet<PermissionKey>,
  hayEntrada: boolean,
): boolean {
  return hayEntrada && c.status !== 'cancelada' && !c.terminada && c.localDate === hoy && permisos.has('reservas.alumnas');
}
