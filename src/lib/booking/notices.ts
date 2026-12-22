import { AVISOS_COMPRA } from '@/lib/alumna/compra-textos';
import { diaConNumero } from '@/lib/fechas-es';
import { addDays, dayMonth, laHora, studioTime } from './time';

export type NoticeKind =
  | 'reserva_hecha'
  | 'reserva_cambiada'
  | 'recordatorio'
  | 'lugar_liberado'
  | 'lugar_para_todas'
  | 'tiempo_acabado'
  | 'clase_cancelada'
  | 'reserva_cancelada'
  | 'clase_movida'
  | 'coach_cambiada'
  | 'lugar_cambiado'
  | 'espera_movida'
  | 'espera_anotada'
  | 'pausa_aceptada'
  | 'pausa_no_aceptada'
  | 'paquete_vence'
  | 'pocas_clases'
  | 'meta'
  | 'textos_cambiaron'
  | 'regla_cambia'
  // La compra en línea (spec 3b §6.7): `notices.compraLista`, `compraSinLugar` y `compraSinEntregar` (T7b).
  | 'compra_lista'
  | 'compra_sin_lugar'
  | 'compra_sin_entregar';

/** Un aviso listo para la bandeja. `dedupeKey` impide que el mismo aviso entre dos veces. */
export type Notice = { kind: NoticeKind; title: string; body: string; href: string; dedupeKey: string };

/** Cómo se nombra una clase en un aviso: "Lun 23 nov · 6:00 PM", "6:00 PM" y el nombre de la coach. */
export type ClassLabel = { when: string; time: string; coach: string };

/**
 * «jueves 3 a las 8:00 AM», «a la 1:00 PM». Sin el mes: una clase que canceló tarde es de las próximas horas. `time` es
 * la hora de Cancún, «08:00».
 */
const diaYHora = (date: string, time: string) => `${diaConNumero(date)} a ${laHora(time)}`;

/**
 * Lo que el equipo escribió en «Qué les decimos» al cancelar una clase o cerrar un día, en un solo renglón: los saltos de
 * línea y demás caracteres de control quedan en un espacio, para que se lea igual en la campana, en el push y en el correo
 * (que lo escapa). null si no escribió nada. Lo usan el aviso y sus datos para el correo (`class-cancel.ts`).
 */
export const mensajeDelEstudio = (mensaje?: string): string | null => mensaje?.replace(/[\s\p{Cc}]+/gu, ' ').trim() || null;

/** Al final del aviso: «… Mensaje del estudio: …». Sin mensaje, el aviso queda como siempre. */
const conMensaje = (body: string, mensaje?: string) => {
  const m = mensajeDelEstudio(mensaje);
  return m ? `${body} Mensaje del estudio: ${m}` : body;
};

/** La clave del aviso «Se acabó el tiempo» de una fila de espera. El 2e-espera la busca para saber que se le acabó el tiempo. */
export const tiempoKey = (entryId: string) => `tiempo:${entryId}`;

/** La clave de los avisos de una compra: una por venta (`compra:<venta>`); la pasarela o el reloj que repiten el aviso no mandan otro. La vigencia es la de siempre (24 h). */
const compraKey = (saleId: string) => `compra:${saleId}`;

const horasAntes = (h: number) => `${h} ${h === 1 ? 'hora' : 'horas'} antes`;
/** «hasta 24 horas antes de tu clase», o «hasta que empiece tu clase» con 0. */
const hastaTuClase = (h: number) => (h === 0 ? 'hasta que empiece tu clase' : `hasta ${horasAntes(h)} de tu clase`);
/** «hasta 6 horas antes», o «hasta que empiece» con 0. */
const hastaAntes = (h: number) => (h === 0 ? 'hasta que empiece' : `hasta ${horasAntes(h)}`);

/** Lo que anunció un aviso `regla_cambia`, leído de su clave: la versión de las reglas y, si fue un cambio que viene, su día y lo de antes. */
export type AvisoRegla = { version: number; programado: { desde: string; antes: number } | null };

/**
 * La clave de un aviso `regla_cambia`: `regla:cancelarHoras:<versión>` y, si anunció un cambio que viene,
 * `:<día>:<horas de antes>`. Así «Quitar el cambio» sabe, sin migración, si a las alumnas se les dijo que venía.
 * «Cambió…» (`cancelarCambia` sin cambio que venga) y «Ya no cambia…» (`cancelarYaNoCambia`) comparten la forma corta a
 * propósito: los dos dicen «no viene nada», que es lo único que se lee de ella (`yaNoLlega`, politicas.ts), y en una
 * versión de las reglas la decisión es siempre una sola, así que nunca chocan. Un aviso nuevo con otro sentido lleva
 * otra forma de clave.
 */
const reglaKey = (version: number, programado: { desde: string; antes: number } | null) =>
  `regla:cancelarHoras:${version}${programado ? `:${programado.desde}:${programado.antes}` : ''}`;

/** La clave de un aviso `regla_cambia`, leída (`reglaKey`); null si no es una. */
export function avisoReglaDe(key: string): AvisoRegla | null {
  const m = /^regla:cancelarHoras:(\d+)(?::(\d{4}-\d{2}-\d{2}):(\d+))?$/.exec(key);
  if (!m) return null;
  return { version: Number(m[1]), programado: m[2] ? { desde: m[2], antes: Number(m[3]) } : null };
}

export const notices = {
  /**
   * Cuando reserva el estudio por ella (panel, llegada con aviso) y cuando la compra que pagó reserva su clase (R21,
   * 2026-12-20; también si se confirmó a tiempo). Lo que reserva ella misma ya está en Mis clases y no va a la campana (G4 de
   * la crítica 1, aprobado el 2026-12-15). Sale también como aviso emergente, sin correo (R23).
   */
  reservaHecha: (bookingId: string, c: ClassLabel, reformerNumber: number): Notice => ({
    kind: 'reserva_hecha',
    title: 'Reserva confirmada',
    body: `${c.when} con ${c.coach} · Reformer ${reformerNumber}`,
    href: '/mis-clases',
    dedupeKey: `reserva:${bookingId}`,
  }),
  /**
   * Cuando el estudio le cambia la reserva (otra clase u otro reformer). «Cambiaste tu reserva», lo que cambiaba ella, ya no
   * existe (G4): ya está en Mis clases. La `0028` borra los viejos. Sale también como aviso emergente, sin correo (R23).
   */
  reservaCambiada: (bookingId: string, c: ClassLabel, reformerNumber: number, now: Date): Notice => ({
    kind: 'reserva_cambiada',
    title: 'El estudio cambió tu reserva',
    body: `Ahora es el ${c.when.charAt(0).toLowerCase()}${c.when.slice(1)} con ${c.coach}, en el reformer ${reformerNumber}.`,
    href: '/mis-clases',
    dedupeKey: `cambio:${bookingId}:${now.getTime()}`,
  }),
  /**
   * Con un recordatorio de varias horas la clase puede ser mañana o pasado (la regla llega a 48 horas):
   * `classDate` y `today` son días de Cancún, el de la clase y el de la hora en que sale el aviso.
   */
  recordatorio: (bookingId: string, c: ClassLabel, reformerNumber: number, classDate: string, today: string): Notice => ({
    kind: 'recordatorio',
    title: classDate === today ? 'Tu clase es hoy' : classDate === addDays(today, 1) ? 'Tu clase es mañana' : `Tu clase es el ${dayMonth(classDate)}`,
    body: `${c.time} con ${c.coach} · Reformer ${reformerNumber}`,
    href: '/mis-clases',
    dedupeKey: `recordatorio:${bookingId}`,
  }),
  /**
   * La oferta de la lista de espera. Dice hasta qué hora puede tomarla: si lee el aviso tarde, ya sabe que se le pasó
   * (lectura 18 del plan del 2e). «Se acabó el tiempo» sigue solo en la app. A la 1, «hasta la 1:15 PM» (`laOLas`).
   */
  lugarLiberado: (entryId: string, classId: string, c: ClassLabel, expiresAt: Date, offeredAt: Date): Notice => ({
    kind: 'lugar_liberado',
    title: 'Se liberó tu lugar',
    body: `${c.when} con ${c.coach}. Tienes hasta ${laHora(studioTime(expiresAt))} para tomarlo.`,
    href: `/clase/${classId}`,
    // Con la hora en que se ofreció (`offeredAt`): si vuelve a esperar (G18) y se le ofrece otro lugar, ese aviso también
    // sale, aunque las dos ofertas venzan a la misma hora (la de la clase). `vigencia.ts` y `canales.ts` leen la fila con
    // `split(':')[1]`; `vigencia.ts`, la hora con `split(':')[2]`.
    dedupeKey: `liberado:${entryId}:${offeredAt.getTime()}`,
  }),
  /**
   * Para todas (2e-espera, lectura 17): el lugar no se aparta, es de quien lo reserve primero. Uno por cada vez que se
   * libera un lugar (la clave lleva la hora). La clave empieza con la fila, como las de la oferta: la lee `vigencia.ts`.
   * El que manda la vuelta del reloj a quien le faltaba (`reaviso`) termina en «:r»: no cuenta como un lugar nuevo.
   */
  lugarParaTodas: (entryId: string, classId: string, c: ClassLabel, now: Date, reaviso = false): Notice => ({
    kind: 'lugar_para_todas',
    title: 'Se liberó un lugar',
    body: `${c.when} con ${c.coach}. Es de quien lo reserve primero.`,
    // La marca le dice a la clase que llegó por este aviso: si ya lo tomaron, «Ese lugar ya lo tomaron.» (G15,
    // `AVISO_LUGAR` de `src/lib/alumna/espera-textos.ts`; aquí va escrita para no traer código de pantallas).
    href: `/clase/${classId}?aviso=lugar`,
    dedupeKey: `todas:${entryId}:${now.getTime()}${reaviso ? ':r' : ''}`,
  }),
  tiempoAcabado: (entryId: string, classId: string, c: ClassLabel): Notice => ({
    kind: 'tiempo_acabado',
    title: 'Se acabó el tiempo',
    body: `${c.when} con ${c.coach}`,
    href: `/clase/${classId}`,
    dedupeKey: tiempoKey(entryId),
  }),
  /**
   * El estudio movió la clase a otra hora del mismo día (panel). `antes` es la hora de Cancún de antes, «08:00». La clave
   * lleva la reserva en su segundo pedazo (`entrega.ts`, `vigencia.ts`) y la hora del cambio, por si se mueve otra vez.
   */
  claseMovida: (bookingId: string, c: ClassLabel, antes: string, now: Date): Notice => ({
    kind: 'clase_movida',
    title: 'Tu clase cambió de hora',
    body: `Ahora es el ${c.when} con ${c.coach}; antes era a ${laHora(antes)}. Si no te queda, cancélala sin costo.`,
    href: '/mis-clases',
    dedupeKey: `movida:${bookingId}:${now.getTime()}`,
  }),
  /** El estudio cambió la coach de esa clase (panel, tarea 11). */
  coachCambiada: (bookingId: string, c: ClassLabel, now: Date): Notice => ({
    kind: 'coach_cambiada',
    title: 'Cambió tu coach',
    body: `${c.when}: ahora te da la clase ${c.coach}.`,
    href: '/mis-clases',
    dedupeKey: `coach:${bookingId}:${now.getTime()}`,
  }),
  /**
   * Un reformer salió de uso y su reserva pasó a otro de su clase (decisión 12 del plan de la 2b). La liga lleva a su clase,
   * donde puede elegir otro. La clave lleva la reserva en su segundo pedazo (`vigencia.ts`), la hora del cambio y el
   * reformer nuevo (`lugar:<reserva>:<ms>:<reformer>`): si ese también sale de uso, el segundo aviso entra aunque sea en
   * el mismo milisegundo, y solo sale el que nombra el reformer que la reserva tiene ahora (revisión de calidad, M1).
   */
  lugarCambiado: (bookingId: string, classId: string, c: ClassLabel, nuevo: { id: string; number: number }, now: Date): Notice => ({
    kind: 'lugar_cambiado',
    title: 'Cambiamos tu lugar',
    body: `${c.when} con ${c.coach}. Ahora tienes el reformer ${nuevo.number}; si prefieres otro, puedes cambiarlo.`,
    href: `/clase/${classId}`,
    dedupeKey: `lugar:${bookingId}:${now.getTime()}:${nuevo.id}`,
  }),
  /** A quien espera en la fila de una clase que el estudio movió (decisión 15). */
  esperaMovida: (entryId: string, classId: string, c: ClassLabel, now: Date): Notice => ({
    kind: 'espera_movida',
    title: 'Cambió la hora de la clase',
    body: `La clase en la que esperas lugar ahora es el ${c.when} con ${c.coach}. Sigues en la lista.`,
    href: `/clase/${classId}`,
    dedupeKey: `espera-movida:${entryId}:${now.getTime()}`,
  }),
  /** El equipo la anotó en una lista de espera (3c, S9): «Jueves 10, 8:00 AM con Gaby · lugar 2». Dice el día, no «mañana»: se queda escrito en la campana. */
  esperaAnotada: (entryId: string, classId: string, cuando: string, coach: string, lugar: number): Notice => ({
    kind: 'espera_anotada',
    title: 'Te anotamos en la lista de espera',
    body: `${cuando} con ${coach} · lugar ${lugar}`,
    href: `/clase/${classId}`,
    dedupeKey: `anotada:${entryId}`,
  }),
  /** `mensaje`: solo lo que el equipo escribió para ellas, nunca un motivo interno. */
  claseCancelada: (bookingId: string, c: ClassLabel, mensaje?: string): Notice => ({
    kind: 'clase_cancelada',
    title: 'El estudio canceló tu clase',
    body: conMensaje(`${c.when} con ${c.coach}. La clase regresó a tu paquete.`, mensaje),
    href: '/mis-clases',
    dedupeKey: `cancelada:${bookingId}`,
  }),
  /**
   * El equipo canceló su reserva desde el panel («Reservar por una alumna»; casos de Fable del panel, 2). Dice si la clase
   * regresó a su paquete o si, por ser tarde, sí se usó; con Ilimitado, lo de su día (`tardeGasta`: el ajuste
   * `ilimitadoTardeGastaDia`). Una reserva se cancela una vez: la clave es la reserva, aparte de la de «El estudio canceló
   * tu clase» (que puede llegar después, si el estudio cancela la clase y le regresa lo que le costó).
   */
  reservaCancelada: (bookingId: string, c: ClassLabel, kind: 'a_tiempo' | 'tarde', ilimitado: boolean, tardeGasta: boolean): Notice => ({
    kind: 'reserva_cancelada',
    title: 'El estudio canceló tu reserva',
    body: `${c.when} con ${c.coach}. ${
      kind === 'a_tiempo'
        ? ilimitado
          ? 'Puedes reservar otra clase ese día.'
          : 'La clase regresó a tu paquete.'
        : !ilimitado
          ? 'Ya era tarde para cancelarla, así que la clase sí se usó de tu paquete.'
          : tardeGasta
            ? 'Ya era tarde para cancelarla, así que cuenta como tu clase de ese día.'
            : 'Puedes reservar otra clase ese día.'
    }`,
    href: '/mis-clases',
    dedupeKey: `reserva-cancelada:${bookingId}`,
  }),
  /**
   * Un reformer salió de uso y su clase ya no tenía otro libre: se canceló su reserva y se le regresó la clase (decisión 12
   * del plan de la 2b). El tipo, el título, el destino y la clave de «El estudio canceló tu reserva» (`reservaCancelada`):
   * sale por los mismos canales y hasta la misma hora. Con Ilimitado no hay clase que regresar: se le dice lo de su día.
   */
  reservaSinLugar: (bookingId: string, c: ClassLabel, ilimitado: boolean): Notice => ({
    kind: 'reserva_cancelada',
    title: 'El estudio canceló tu reserva',
    body: `${c.when} con ${c.coach}. Uno de los reformers dejó de usarse y ya no quedó lugar para ti en esa clase. ${
      ilimitado ? 'Puedes reservar otra clase ese día.' : 'La clase regresó a tu paquete.'
    }`,
    href: '/mis-clases',
    dedupeKey: `reserva-cancelada:${bookingId}`,
  }),
  /**
   * El estudio canceló una clase que ella ya había cancelado tarde y se le regresó lo que le costó (regla 10, duda 3 de
   * Fable, decidido por el usuario el 2026-12-04). El mismo tipo, título, destino y clave que `claseCancelada`: sale por
   * los mismos canales y hasta la misma hora (`canales.ts`, `vigencia.ts`). Los textos los decidió el usuario. `mensaje`,
   * como en `claseCancelada`.
   */
  claseCanceladaTarde: (bookingId: string, date: string, time: string, ilimitado: boolean, mensaje?: string): Notice => ({
    kind: 'clase_cancelada',
    title: 'El estudio canceló tu clase',
    body: conMensaje(
      `El estudio canceló la clase del ${diaYHora(date, time)} que cancelaste tarde. ${ilimitado ? 'Te devolvimos tu día: puedes reservar otra.' : 'Te devolvimos la clase a tu paquete.'}`,
      mensaje,
    ),
    href: '/mis-clases',
    dedupeKey: `cancelada:${bookingId}`,
  }),
  pausaAceptada: (requestId: string, from: string, to: string, newExpiry: string): Notice => ({
    kind: 'pausa_aceptada',
    title: 'Tu paquete está en pausa',
    body: `Del ${dayMonth(from)} al ${dayMonth(to)}. Ahora vence el ${dayMonth(newExpiry)}.`,
    href: '/mis-clases',
    dedupeKey: `pausa:${requestId}`,
  }),
  pausaNoAceptada: (requestId: string): Notice => ({
    kind: 'pausa_no_aceptada',
    title: 'No se pudo pausar tu paquete',
    body: 'Tu paquete sigue igual.',
    href: '/mis-clases',
    dedupeKey: `pausa:${requestId}`,
  }),
  /** `left` vacío = Ilimitado. La clave lleva la fecha: si una pausa recorre el vencimiento, vuelve a avisar. */
  paqueteVence: (packageId: string, expiresOn: string, left: number | null, total: number | null): Notice => ({
    kind: 'paquete_vence',
    title: `Tu paquete vence el ${dayMonth(expiresOn)}`,
    body: left === null ? 'Aprovecha tus clases.' : `${left === 1 ? 'Te queda' : 'Te quedan'} ${left} de ${total} ${total === 1 ? 'clase' : 'clases'}`,
    href: '/paquetes',
    dedupeKey: `vence:${packageId}:${expiresOn}`,
  }),
  pocasClases: (packageId: string, left: number): Notice => ({
    kind: 'pocas_clases',
    title: left === 1 ? 'Te queda 1 clase' : `Te quedan ${left} clases`,
    body: 'Renueva cuando quieras.',
    href: '/paquetes',
    dedupeKey: `pocas:${packageId}`,
  }),
  meta: (n: number, next: number | null): Notice => ({
    kind: 'meta',
    title: n === 1 ? 'Tomaste tu primera clase' : `Llegaste a ${n} clases`,
    body: next ? `Tu siguiente meta: ${next} clases.` : '',
    href: '/mis-clases/camino',
    dedupeKey: `meta:${n}`,
  }),
  /*
   * Los tres avisos de la compra en línea (spec 3b §6.7; P5 del dibujo, T7b), con los textos de `AVISOS_COMPRA`. Los tres
   * llevan a su compra (`/compra/<venta>`, spec 3b §6.7 y §3), que dice cómo quedó. Uno por venta: la clave es la venta
   * (`compra:<venta>`), así un reintento del aviso del cobro o del reloj no deja otro, ni de otro tipo.
   */
  /**
   * Se confirmó tarde o con la compra ya cerrada. «Ya tienes tus 12 clases» solo se dibujó con varias clases: con una clase
   * o el Ilimitado el texto no tiene dibujo (`AVISOS_COMPRA`, null) y el aviso va con su título solo, como `meta` sin la que
   * sigue.
   */
  compraLista: (saleId: string, clases: number | null): Notice => ({
    kind: 'compra_lista',
    title: AVISOS_COMPRA.compra_lista.titulo,
    body: AVISOS_COMPRA.compra_lista.cuerpo(clases) ?? '',
    href: `/compra/${saleId}`,
    dedupeKey: compraKey(saleId),
  }),
  /** Pagó a tiempo y su lugar ya no estaba. */
  compraSinLugar: (saleId: string): Notice => ({
    kind: 'compra_sin_lugar',
    title: AVISOS_COMPRA.compra_sin_lugar.titulo,
    body: AVISOS_COMPRA.compra_sin_lugar.cuerpo,
    href: `/compra/${saleId}`,
    dedupeKey: compraKey(saleId),
  }),
  /** Pagó y su paquete quedó sin entregar (`delivery_issue`). */
  compraSinEntregar: (saleId: string): Notice => ({
    kind: 'compra_sin_entregar',
    title: AVISOS_COMPRA.compra_sin_entregar.titulo,
    body: AVISOS_COMPRA.compra_sin_entregar.cuerpo,
    href: `/compra/${saleId}`,
    dedupeKey: compraKey(saleId),
  }),
  /** Cambió de fondo el permiso de salud (Ajustes › Textos legales). En la campana y como aviso emergente (R23), sin correo; no tiene que aceptar nada. */
  textosCambiaron: (version: string): Notice => ({
    kind: 'textos_cambiaron',
    title: 'Actualizamos el permiso de tus datos de salud',
    body: 'Léelo en tu cuenta, en Tu salud. No tienes que hacer nada.',
    href: '/cuenta/salud',
    dedupeKey: `textos:permisoSalud:${version}`,
  }),
  /**
   * Cambió «Cancela sin perder su clase» (Ajustes › Políticas; tarea 2b de venta). En la campana y como aviso emergente (R23), sin correo, si Gerencia lo
   * pide al guardar. Con un cambio que viene, desde cuándo y lo de antes; si ya vale, lo de ahora. Uno por versión de
   * las reglas.
   */
  cancelarCambia: (version: number, horas: number, programado: { desde: string; antes: number } | null): Notice => ({
    kind: 'regla_cambia',
    title: programado ? 'Cambia cuándo puedes cancelar sin costo' : 'Cambió cuándo puedes cancelar sin costo',
    body: programado
      ? `Desde el ${dayMonth(programado.desde)}, ${hastaTuClase(horas)}. Mientras, ${hastaAntes(programado.antes)}.`
      : `Ahora cancelas sin costo ${hastaTuClase(horas)}.`,
    href: '/mis-clases',
    dedupeKey: reglaKey(version, programado),
  }),
  /**
   * Gerencia quitó el cambio que venía («Quitar el cambio») y a ellas se les había avisado: todo sigue como estaba.
   * Solo a las que tenían ese aviso (decisión del usuario, 2026-12-08).
   */
  cancelarYaNoCambia: (version: number): Notice => ({
    kind: 'regla_cambia',
    title: 'Ya no cambia cuándo puedes cancelar sin costo',
    body: 'Cancelar sin costo sigue igual.',
    href: '/mis-clases',
    dedupeKey: reglaKey(version, null),
  }),
};
