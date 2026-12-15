import type { BookingRules } from '@/lib/booking/rules';
import { GENERIC_ERROR, SERVER_ERROR } from '@/lib/messages';
import { addDays, dayMonth, daysBetween, laHora, weekdayOf } from '@/lib/booking/time';
import { diaConNumero } from '@/lib/fechas-es';
import type { Pausa } from './congelar';
import { DIAS_TITULO } from './fechas';
import type { MiClase, MiPaquete, MisClases } from './mis-clases';
import { CANCEL_YA_TARDE, cancelDialog, faltanMenos, filaTexto, hastaAntes, nombrePaquete, pausaRenglon, pausaTextos, porVencerTexto, vencioTexto, type CancelDialog } from './mis-clases-textos';

/*
 * Lo que pintan Mis clases y «Tu clase» (2d: `PdoU52…` v5, grupos A y B; `fuente\mas-2d.js`, `paqD`, `vacioD`,
 * `estD`, `PINTA.tucl`), sacado de `loadMisClases`. Puro: lo usan el servidor y el navegador.
 */

/**
 * «Hoy, lunes 30», «Mañana, martes 1» o «Miércoles 2». Hoy, como el dibujo (`dl` de mas-2d.js) y el horario del 2c
 * (`dayParts().title`); mañana, igual pero con «Mañana» (el dibujo no la pinta).
 */
export function diaLargo(date: string, today: string): string {
  const dia = diaConNumero(date);
  if (date === today) return `Hoy, ${dia}`;
  if (date === addDays(today, 1)) return `Mañana, ${dia}`;
  return `${DIAS_TITULO[weekdayOf(date)]} ${Number(date.slice(8))}`;
}

/** Para el lector, de cuál clase se habla: «tu clase de hoy, martes 8 a las 7:00 AM», «… de mañana, …» o «tu clase del jueves 10 a la 1:00 PM». */
export function claseDe(date: string, today: string, time: string): string {
  const dia = diaLargo(date, today).toLowerCase();
  return `tu clase ${date === today || date === addDays(today, 1) ? 'de' : 'del'} ${dia} a ${laHora(time)}`;
}

/** «Hoy 30» o «Mié 2», como el dibujo (`dc`) y el horario del 2c (`dayParts().short`). */
export function diaCorto(date: string, today: string): string {
  if (date === today) return `Hoy ${Number(date.slice(8))}`;
  return `${DIAS_TITULO[weekdayOf(date)].slice(0, 3)} ${Number(date.slice(8))}`;
}

/** La pastilla de una clase (`estD`): «Faltan menos de 6 horas» en tierra, o «Ya empezó». null si no lleva. */
export function claseEstado(c: Pick<MiClase, 'puede'>, cancelarHoras: number): { texto: string; tierra: boolean } | null {
  if (!c.puede.cambiarLugar) return { texto: 'Ya empezó', tierra: false };
  if (c.puede.cancelar === 'tarde') return { texto: faltanMenos(cancelarHoras), tierra: true };
  return null;
}

/** H8: la nota de «Tu clase» cuando ya es tarde. */
export const tuClaseTarde = (cancelarHoras: number) => `${faltanMenos(cancelarHoras)}. Ya no se puede cambiar a otra clase, pero sí de lugar.`;
/**
 * La nota de «Tu clase»: marcada como que llegó, ese porqué (no las horas; decisión del 2026-12-08: ya no se cancela y
 * solo se cambia si el estudio movió la clase); si no, la de tarde cuando ya no se cambia de clase; a tiempo, ninguna.
 */
export function notaTuClase(c: Pick<MiClase, 'llego' | 'puede'>, cancelarHoras: number): string | null {
  if (c.llego) {
    return c.puede.cambiarClase
      ? 'Ya te marcaron como que llegaste: esta clase ya no se puede cancelar.'
      : 'Ya te marcaron como que llegaste: esta clase ya no se puede cancelar ni cambiar a otra, pero sí de lugar.';
  }
  return c.puede.cambiarClase ? null : tuClaseTarde(cancelarHoras);
}
/**
 * La liga de «Tu próxima clase» en celular. Marcada como que llegó (`cancelar` null) no ofrece cancelar; si tampoco
 * se cambia de clase, solo de lugar (re-revisión de la tarea 10, 2026-12-08).
 */
export function tocaPara(puede: MiClase['puede']): string {
  if (puede.cancelar !== null) return 'Toca para cambiarla o cancelarla';
  return puede.cambiarClase ? 'Toca para cambiarla' : 'Toca para cambiar de lugar';
}
/** La nota de abajo de la columna en computadora (`NOTAS_PC`). */
export const notaCambia = (cancelarHoras: number) => `Cambia o cancela sin costo ${hastaAntes(cancelarHoras)}.`;
/** H8: le ganaron el lugar que pidió. */
export const lugarGanado = (pedido: number, suyo: number) => `Alguien acaba de tomar el lugar ${pedido}. Sigues en el ${suyo}; puedes elegir otro.`;
/** H8: falló el cambio. */
export const lugarFalla = (suyo: number) => `No pudimos cambiar tu lugar. Sigues en el ${suyo}. Inténtalo de nuevo.`;

/** H9: falló cancelar y el servidor no dijo por qué (el de sin internet es el de siempre). */
export const CANCELAR_FALLA = 'No pudimos cancelar tu clase. Inténtalo de nuevo.';

/**
 * Lo que ve la alumna cuando el servidor dice que no (decidido por el usuario el 2026-12-05): su mensaje, como «Esta
 * clase ya empezó.»; si no trae uno propio (vacío, o el genérico de `runAlumnaAction`), el de la pantalla
 * (`CANCELAR_FALLA`, o el de Quitar la pausa).
 */
export function fallaDelServidor(mensaje: string | undefined, porOmision: string): string {
  const m = mensaje?.trim();
  return !m || m === GENERIC_ERROR || m === SERVER_ERROR ? porOmision : m;
}

/** Lo que pinta la ventana de cancelar: los textos de `cancelDialog` con el renglón en tierra o no. */
export type CancelarVista = Omit<CancelDialog, 'tono'> & { tierra: boolean };

/**
 * La ventana de cancelar (H9, `CAN` de mas-2d.js). `kind` es lo que se le pregunta: el `puede.cancelar` que leyó el
 * servidor, o `tarde` si al confirmar contestó `ya_es_tarde` (`yaTarde`, lectura 1). Entonces, con un paquete de clases,
 * el renglón es `CANCEL_YA_TARDE`; con Ilimitado se queda el de tarde de siempre, porque ese habla de «tu paquete»
 * (duda B1 del fragmento B, decidida; Fable lo mira en la fidelidad de la tarea 17).
 */
export function cancelarVista(
  c: Pick<MiClase, 'ilimitado' | 'date'>,
  kind: 'a_tiempo' | 'tarde',
  yaTarde: boolean,
  tardeGasta: boolean,
  cancelarHoras: number,
  today: string,
): CancelarVista {
  const { tono, ...d } = cancelDialog(kind, c.ilimitado, tardeGasta, cancelarHoras, c.date, today);
  if (yaTarde && kind === 'tarde' && !c.ilimitado) return { ...d, renglon: CANCEL_YA_TARDE, icono: 'reloj', tierra: true };
  return { ...d, tierra: tono === 'tierra' };
}

export type PausaAccion =
  | { id: 'solicitud'; label: 'Ver mi solicitud'; href: string }
  | { id: 'retirar'; label: 'Retirar solicitud'; requestId: string }
  | { id: 'quitar'; label: 'Quitar la pausa'; href: string }
  | { id: 'entendido'; label: 'Entendido'; requestId: string }
  | { id: 'escribenos'; label: 'Escríbenos'; href: '/cuenta/escribenos' };

export type PaqueteVista = {
  id: string;
  /** null = ∞ (Ilimitado). */
  num: number | null;
  /** Junto al número: «clases te quedan», «clase te queda», «clases te esperan» (todavía no empieza) o «una clase por día». */
  a: string;
  /** Celular, bajo `a`, antes de `fecha`: «de 8» (Ilimitado: null). */
  de: string | null;
  /** Computadora, bajo `a`: «Paquete 8 clases» o, si el nombre no dice cuántas son, «de 8 · Verano» (B3). */
  nombre: string;
  /** «Vence el 30 dic», «Empieza el lunes 7» o, con el copo, «En pausa» y «En revisión» (D-63). */
  fecha: string;
  /** El copo junto a `fecha`. Es de adorno: el estado lo dice `fecha`, también para el lector de pantalla. */
  copo: boolean;
  /** «Vence en 2 días», con el reloj en tierra, en su propio renglón. */
  urge: string | null;
  /** Sin «Renovar»: «Ver paquetes» solo si se le acabaron o está por vencer. */
  verPaquetes: boolean;
  /** Computadora: una ficha por clase, llenas las que le quedan. null en Ilimitado. */
  fichas: { de: number; llenas: number } | null;
  /** H5, abajo. `icono` null: en pausa, solo «Sigue el…» (el copo va arriba, con `fecha`). null: no hay nada que decir abajo. */
  pausa: { icono: 'copo' | 'info' | null; estado: string | null; texto: string } | null;
  /** C9 (crítica 1): la pausa aceptada, empiece o no, en un renglón de celular y tableta. null sin pausa aceptada. */
  renglon: { antes: string; fechas: string } | null;
  /**
   * La fecha del paquete sin el estado de la pausa («Vence el 15 ene» o «Empieza…»). Con `renglon`, la cabeza de celular
   * y tableta la dice en vez de «En pausa»: la pausa ya va en su renglón (crítica 1, respuesta al choque 3).
   */
  vence: string;
  acciones: PausaAccion[];
  /** El botón redondo del copo (celular) o «Congelar» en el pie (computadora). */
  congelar: boolean;
  /** A dónde llevan «Congelar» y «Ver mi solicitud»: Congelar con este paquete (con dos que corren, cada tarjeta el suyo). */
  congelarHref: string;
  /** Los que esperan en fila detrás de este (H2): «Después: Paquete 12 clases» y su frase (`filaTexto`, tarea 24). */
  despues: { titulo: string; detalle: string }[];
};

/** Su pausa a la vista; si no hay ninguna pero ya la usó, «ya la usó». */
function pausaDe(p: MiPaquete): Pausa | null {
  if (p.pausa) return p.pausa;
  return p.pausaUsada ? { estado: 'usada', requestId: '', from: p.pausaUsada.from, to: p.pausaUsada.to, quitada: p.pausaUsada.quitada } : null;
}

/** Congelar con ese paquete (`?paquete=`): sin él, Congelar abre el primero. */
const congelarDe = (packageId: string) => `/congelar?paquete=${packageId}`;

/**
 * «Quitar la pausa» de ese paquete: abre «¿Quitamos la pausa?» en Mis clases con la pausa de ese paquete (con dos en
 * pausa, la suya y no la primera; casos de Fable del 2d, 2026-12-05). La usan las tarjetas, Congelar y Elegir lugar.
 */
export const quitarPausaDe = (packageId: string) => `/mis-clases?quitar=pausa&paquete=${encodeURIComponent(packageId)}`;

type PausaAceptada = Extract<Pausa, { estado: 'pausa' }>;

/**
 * La pausa que abre `?quitar=pausa&paquete=<id>`: la aceptada de ese paquete, o null si ese paquete no tiene una (no se
 * abre la de otro: quitarla no se deshace). Sin `paquete` (una dirección de antes), la primera, como siempre.
 */
export function pausaAQuitar(paquetes: Pick<MiPaquete, 'id' | 'pausa'>[], quitar: unknown, paquete: unknown): PausaAceptada | null {
  if (quitar !== 'pausa') return null;
  const aceptada = (p: Pick<MiPaquete, 'pausa'>) => (p.pausa?.estado === 'pausa' ? p.pausa : null);
  if (paquete === undefined) return paquetes.map(aceptada).find((p) => p !== null) ?? null;
  const suyo = typeof paquete === 'string' ? paquetes.find((p) => p.id === paquete) : undefined;
  return suyo ? aceptada(suyo) : null;
}

function accionesDe(p: Pausa, packageId: string): PausaAccion[] {
  switch (p.estado) {
    case 'revision':
      return [
        { id: 'solicitud', label: 'Ver mi solicitud', href: congelarDe(packageId) },
        { id: 'retirar', label: 'Retirar solicitud', requestId: p.requestId },
      ];
    case 'pausa':
      return [{ id: 'quitar', label: 'Quitar la pausa', href: quitarPausaDe(packageId) }];
    case 'no':
      return [
        { id: 'entendido', label: 'Entendido', requestId: p.requestId },
        { id: 'escribenos', label: 'Escríbenos', href: '/cuenta/escribenos' },
      ];
    case 'usada':
      return [];
  }
}

/**
 * El nombre del paquete en computadora (B3): como lo escribió el estudio, con «Paquete» delante si empieza con número.
 * «de 8 ·» solo si el nombre no dice ya cuántas clases son («8 clases», «Paquete 8 clases»); otro número, aunque vaya al
 * principio, no las dice («2x1 Navidad»).
 */
function nombreConClases(p: Pick<MiPaquete, 'name' | 'classes'>): string {
  const nombre = nombrePaquete(p.name);
  const loDice = p.name.split(/\D+/).includes(String(p.classes));
  return p.classes === null || loDice ? nombre : `de ${p.classes} · ${nombre}`;
}

/** Un paquete que todavía no empieza: «Empieza mañana», «Empieza el lunes 7» o, a más de dos semanas, «Empieza el 7 ene». */
function empiezaTexto(date: string, today: string): string {
  const faltan = daysBetween(today, date);
  if (faltan === 1) return 'Empieza mañana';
  return `Empieza el ${faltan <= 14 ? diaConNumero(date) : dayMonth(date)}`;
}

function paqueteVista(p: MiPaquete, fila: Pick<MiPaquete, 'name'>[], reglas: Pick<BookingRules, 'ilimitadoPorDia'>, today: string): PaqueteVista {
  // Por vencer, con el día de la semana, como el dibujo («Vence el miércoles 2»); si no, «Vence el 30 dic».
  const vence = p.porVencer === null ? `Vence el ${dayMonth(p.expiresOn)}` : `Vence el ${diaConNumero(p.expiresOn)}`;
  const pz = pausaDe(p);
  const t = pz ? pausaTextos(pz, today) : null;
  // Los de la fila no: empiezan cuando se acabe el de adelante, no en una fecha fija.
  const porEmpezar = !p.enFila && p.startsOn > today;
  const esperan = porEmpezar && p.quedan > 0;
  const suFecha = porEmpezar ? empiezaTexto(p.startsOn, today) : vence;
  return {
    id: p.id,
    num: p.classes === null ? null : p.quedan,
    a: p.classes === null ? (reglas.ilimitadoPorDia === 1 ? 'una clase por día' : `${reglas.ilimitadoPorDia} clases por día`) : p.quedan === 1 ? (esperan ? 'clase te espera' : 'clase te queda') : esperan ? 'clases te esperan' : 'clases te quedan',
    de: p.classes === null ? null : `de ${p.classes}`,
    nombre: nombreConClases(p),
    fecha: t?.fecha ?? suFecha,
    copo: !!t?.fecha,
    urge: p.porVencer === null ? null : porVencerTexto(p.porVencer),
    verPaquetes: (p.classes !== null && p.quedan === 0) || p.porVencer !== null,
    fichas: p.classes === null ? null : { de: p.classes, llenas: p.quedan },
    pausa: pz && t?.texto ? { icono: t.fecha ? null : pz.estado === 'no' ? 'info' : 'copo', estado: t.estado, texto: t.texto } : null,
    renglon: pz?.estado === 'pausa' ? pausaRenglon(pz, today) : null,
    vence: suFecha,
    acciones: pz ? accionesDe(pz, p.id) : [],
    // «No se pudo»: sin «Congelar» ni el copo hasta que toque «Entendido», como el dibujo (`q.cong` de mas-2d.js).
    congelar: p.puedeCongelar && pz?.estado !== 'no',
    congelarHref: congelarDe(p.id),
    despues: fila.map((f) => filaTexto(f.name)),
  };
}

const conClases = (p: Pick<MiPaquete, 'classes' | 'quedan'>) => p.classes === null || p.quedan > 0;

/**
 * Una tarjeta por paquete que ya corre; los de la fila van como «Después: …» dentro de la tarjeta del paquete al que
 * esperan (`followsId`; si esperan a otro de la fila, al primero de adelante que corre), en el orden en que empiezan.
 * Los de la fila que ya no tienen clases no se dicen (como el boleto). Uno cuyo paquete no está entre las tarjetas va
 * con la primera. `today` es el día de Cancún (del servidor): una pausa aceptada que todavía no empieza dice «Pausa
 * aceptada» (`pausaTextos`).
 */
export function paquetesVista(mis: { paquetes: MiPaquete[]; reglas: Pick<BookingRules, 'ilimitadoPorDia'> }, today: string): PaqueteVista[] {
  const corren = mis.paquetes.filter((p) => !p.enFila);
  if (corren.length === 0) return mis.paquetes.map((p) => paqueteVista(p, [], mis.reglas, today));
  const porId = new Map(mis.paquetes.map((p) => [p.id, p]));
  /** La tarjeta de la que cuelga: el primero de adelante que no está en fila. */
  const cabeza = (p: MiPaquete): string | null => {
    const vistos = new Set<string>();
    let x: MiPaquete | undefined = p;
    while (x?.enFila && !vistos.has(x.id)) {
      vistos.add(x.id);
      x = x.followsId ? porId.get(x.followsId) : undefined;
    }
    return x && !x.enFila ? x.id : null;
  };
  const fila = mis.paquetes.filter((p) => p.enFila && conClases(p)).sort((a, b) => a.startsOn.localeCompare(b.startsOn));
  const deCada = new Map<string, MiPaquete[]>(corren.map((p) => [p.id, []]));
  for (const f of fila) (deCada.get(cabeza(f) ?? '') ?? deCada.get(corren[0].id)!).push(f);
  return corren.map((p) => paqueteVista(p, deCada.get(p.id)!, mis.reglas, today));
}

const enPausaEl = (p: Pick<MiPaquete, 'pausa'>, today: string) => p.pausa?.estado === 'pausa' && p.pausa.from <= today && today <= p.pausa.to;

/**
 * ¿Hoy no puede reservar por una pausa? Solo si todos los paquetes que le sirven hoy (ya empezaron, no esperan en fila y
 * tienen clases) están en pausa: con uno en pausa y otro que corre, hoy reserva con el otro (casos de Fable del 2d). Si
 * ninguno tiene clases, cuenta cualquiera de los que ya empezaron. Sin clases, entonces no se ofrece reservar.
 */
export function enPausaHoy(paquetes: Pick<MiPaquete, 'pausa' | 'enFila' | 'startsOn' | 'classes' | 'quedan'>[], today: string): boolean {
  const empezados = paquetes.filter((p) => !p.enFila && p.startsOn <= today);
  const sirven = empezados.filter(conClases);
  const grupo = sirven.length > 0 ? sirven : empezados;
  return grupo.length > 0 && grupo.every((p) => enPausaEl(p, today));
}

/**
 * En pausa hoy (`enPausaHoy`) y con clases: el día en que vuelve a poder reservar con uno, el siguiente al último de la
 * pausa que termina primero entre los que le sirven, o el día en que empieza uno con fecha de inicio por venir (sin fila),
 * si es antes: la misma fecha que el boleto y el menú (`sigueTodos` de tu-paquete; revisión del 2026-12-05). Sin clases
 * en ninguno, o sin pausa hoy, null.
 */
export function reservaDesde(paquetes: Pick<MiPaquete, 'pausa' | 'enFila' | 'startsOn' | 'classes' | 'quedan'>[], today: string): string | null {
  if (!enPausaHoy(paquetes, today)) return null;
  const sirven = paquetes.filter((p) => !p.enFila && p.startsOn <= today && conClases(p));
  const dias = sirven.map((p) => (p.pausa?.estado === 'pausa' ? p.pausa.sigue : null)).filter((d): d is string => d !== null);
  if (dias.length === 0) return null;
  for (const p of paquetes) if (!p.enFila && p.startsOn > today && conClases(p)) dias.push(p.startsOn);
  return dias.sort()[0];
}

/** «mañana, martes 8» o «el martes 8», con el formato de las fechas de la spec 2A (2026-12-05). */
const desdeTexto = (date: string, today: string) => `${date === addDays(today, 1) ? 'mañana, ' : 'el '}${diaConNumero(date)}`;

/**
 * Paquetes abierta desde Mis clases (B9 del 3e): la misma página, con la flecha que regresa a Mis clases en celular.
 * La dirección lo dice, para que se vea igual desde que llega del servidor.
 */
export const PAQUETES_DESDE_MIS = '/paquetes?de=mis-clases';
/** `?de=` de Paquetes: solo un valor, y solo «mis-clases». */
export const vieneDeMisClases = (de: string | string[] | undefined) => de === 'mis-clases';

const VER_PAQUETES = { label: 'Ver paquetes', href: PAQUETES_DESDE_MIS };
const VER_HORARIO = { label: 'Ver el horario', href: '/' };

type ConReglas = Pick<MisClases, 'sinPaquete' | 'vencio' | 'paquetes'> & { reglas?: Pick<MisClases['reglas'], 'abreDias'>; abiertos?: readonly string[] };

/**
 * El primer día que ya ve en el horario desde `desde`: el mismo si cae en hoy + `abreDias`; si no, el primero de los que el
 * equipo abrió antes (D-35) que no es anterior. null si no ve ninguno o no hay reglas.
 */
function primerDiaQueVe(mis: ConReglas, desde: string, today: string): string | null {
  const abreDias = mis.reglas?.abreDias;
  if (abreDias === undefined) return null;
  if (desde <= addDays(today, abreDias)) return desde;
  return [...(mis.abiertos ?? [])].sort().find((d) => d >= desde) ?? null;
}

/**
 * En pausa, el día «desde» (`reservaDesde`) cae más allá de los días que ve en el horario (hoy + `abreDias` y los abiertos
 * antes): todavía no hay nada que pueda reservar, así que ni «Ver el horario» ni «Reservar otra clase» (decidido por el
 * usuario el 2026-12-05, I2 opción a). Sin las reglas (`abreDias`), no se sabe: false.
 */
export function reservaFuera(mis: ConReglas, today: string): boolean {
  const desde = reservaDesde(mis.paquetes, today);
  return !!desde && mis.reglas?.abreDias !== undefined && primerDiaQueVe(mis, desde, today) === null;
}

/**
 * «Ver el horario» en pausa: abre en el primer día que ya ve desde «desde» (revisión del 2026-12-05, M1; con los abiertos
 * antes, plan de la 2b); si no ve ninguno, sin botón (`reservaFuera`).
 */
function horarioDesde(mis: ConReglas, desde: string, today: string) {
  if (reservaFuera(mis, today)) return null;
  const dia = primerDiaQueVe(mis, desde, today);
  return dia ? { ...VER_HORARIO, href: `/?dia=${dia}` } : VER_HORARIO;
}

/**
 * Sin clases reservadas (`vacioD`). En pausa ya puede reservar los días de después: «Puedes reservar desde el martes 8.»
 * con «Ver el horario» (decidido por el usuario el 2026-12-05; el dibujo decía «Cuando termine tu pausa podrás reservar.»
 * sin botón).
 */
export function vacio(mis: ConReglas, today: string): { texto: string; icono: 'boleto' | 'cal'; accion: { label: string; href: string } | null } {
  if (mis.sinPaquete === 'vencido' && mis.vencio) return { texto: vencioTexto(mis.vencio), icono: 'boleto', accion: VER_PAQUETES };
  if (mis.sinPaquete) return { texto: 'Todavía no tienes paquete ni clases reservadas.', icono: 'boleto', accion: VER_PAQUETES };
  const desde = reservaDesde(mis.paquetes, today);
  if (desde) return { texto: `No tienes clases reservadas. Puedes reservar desde ${desdeTexto(desde, today)}.`, icono: 'cal', accion: horarioDesde(mis, desde, today) };
  return { texto: 'Aún no tienes clases reservadas.', icono: 'cal', accion: VER_HORARIO };
}

/**
 * Cambiar de clase, si le ganaron el lugar (4c, quinta página, grupo 3, `h-tom-*`): el lugar libre que sigue al que perdió,
 * en el orden de sus números y dando la vuelta, como el sugerido al reservar. Null si ya no hay libres.
 */
export function siguienteLibre(seats: { id: string; number: number; free: boolean }[], perdido: string): string | null {
  const orden = [...seats].sort((a, b) => a.number - b.number);
  const desde = orden.find((x) => x.id === perdido)?.number ?? 0;
  const libres = orden.filter((x) => x.free && x.id !== perdido);
  return (libres.find((x) => x.number > desde) ?? libres[0])?.id ?? null;
}
