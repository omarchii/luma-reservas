'use client';

import { ArrowRightLeft } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { cambiarPorAlumnaAction, claseAction } from '@/app/panel/clases/actions';
import { showAviso, UNDO_MS } from '@/components/kit/undo-toast';
import { PasosReservar, type CambioHecho } from '@/components/panel/hoja-reservar';
import { addDays, dayLabelShort, laHora, studioDate, timeLabel } from '@/lib/booking/time';
import type { ClaseEquipo } from '@/lib/equipo/dia';
import { GENERIC_ERROR } from '@/lib/messages';
import type { CambiarlaProps, EntradasDeAlumnas } from '@/lib/panel/entradas-alumnas';
import { YA_CANCELADA, queDijo, textoCambio } from '@/lib/panel/reservar';
import type { AlumnaElegida } from '@/lib/panel/ultimas-alumnas';
import type { PermissionKey } from '@/lib/permissions/catalog';
import { siRedirige } from '@/lib/panel/sin-sesion';

/*
 * «Cambiarla de clase» (spec parte 1, sección 7; D-37; dibujo `cambiarP`, p2-linea.js:334-352). Va sobre `PasosReservar`
 * con `cambiar` (A8): primero la clase y luego el lugar, con sus textos (los del bloque 2 y el «Listo» los pone A8, como la
 * red caída al cambiarla, cambio aceptado 26). Aquí solo se suma el «Deshacer» del «Listo» (b1toast con «Deshacer»,
 * p2-linea.js:339), que es volver a cambiarla a su clase y su lugar de antes (`alCambiar`), y a dónde lleva «No, dejarla
 * donde está» (`alDejarla`). `PasosCambiarla` y `Cambiarla` van como `export function`: el ciclo hoja-reservar →
 * entradas-alumnas → pasos-cambiarla → hoja-reservar solo funciona con funciones declaradas (marco).
 *
 * Los textos de después de «Deshacer» son los del dibujo de lo apartado de Alumnas (I, aprobado el 2026-12-12; `avisarCambio`).
 */

/** Al cambiarla no se vende ni se da de alta: reservar no ofrece esas ramas aquí. Exportada para su prueba. */
export const SIN_ENTRADAS: EntradasDeAlumnas = { suFicha: null, Cambiarla: null, VenderYReservar: null, AlumnaNueva: null, LlegoSinReserva: null };

/** `reformerNumber`: el número de su lugar, para decir dónde está («lugar 1»); null si no se sabe. */
export type DeClase = { classId: string; localDate: string; time: string; reformerId: string | null; reformerNumber: number | null };

/**
 * Bajo su nombre, en el primer paso: su clase de ahora. Hoy, «Hoy a las 9:00 AM · lugar 1» (p2-linea.js:340); otro día, corta
 * y siempre con el mes, «Sáb 2 ene, 6:00 PM · lugar 1» (dibujo de lo apartado, I, `i-mes`: `su`; decidido por el usuario el
 * 2026-12-12). El renglón de los días y el boleto siguen con `diaConMes` (punto 15).
 */
export function textoSuClase(c: Pick<DeClase, 'localDate' | 'time' | 'reformerNumber'>, hoy: string): string {
  const cuando = c.localDate === hoy ? `Hoy a ${laHora(c.time)}` : `${dayLabelShort(c.localDate)}, ${timeLabel(c.time)}`;
  return c.reformerNumber === null ? cuando : `${cuando} · lugar ${c.reformerNumber}`;
}

const ICONO_CAMBIA = <ArrowRightLeft />;

/** Siete días desde hoy (la semana de la alumna); si su clase es después, también ese día, para empezar en él. */
export function diasParaCambiar(hoy: string, suDia: string): string[] {
  const dias = Array.from({ length: 7 }, (_, i) => addDays(hoy, i));
  return dias.includes(suDia) || suDia < hoy ? dias : [...dias, suDia];
}

/**
 * «Deshacer»: la reserva nueva de vuelta a su clase y su lugar de antes. El servidor revisa todo otra vez (las horas, que
 * el lugar siga libre, el tope). Si la red falla, la promesa se rechaza y A1 enseña el genérico.
 */
export function regresarla(p: { studentId: string; bookingId: string; deClase: DeClase }) {
  return () => cambiarPorAlumnaAction({ studentId: p.studentId, bookingId: p.bookingId, toClassId: p.deClase.classId, reformerId: p.deClase.reformerId ?? undefined });
}

/** Tras «Deshacer» (dibujo de lo apartado, I): a dónde volvió, ya sin «Deshacer». */
export const textoDeshecho = (nombre: string, time: string, n: number) => `Listo. ${nombre} volvió a ${laHora(time)}, lugar ${n}.`;
/** «Deshacer» y su lugar de antes ya lo tomó alguien (o su clase de antes se llenó): lo dice y dónde se queda. */
export const textoYaTomaron = (nombre: string, antes: string, ahora: string) => `Ya tomaron su lugar de ${laHora(antes)}. ${nombre} se queda a ${laHora(ahora)}.`;
/** «Deshacer» sin internet: el error de siempre, y «Deshacer» sigue ahí para volver a intentar. */
export const DESHACER_SIN_RED = 'No se pudo deshacer. Revisa tu internet y vuelve a intentar.';
/**
 * Lo que contesta el servidor al volver a pedir el deshacer cuando el primero sí se guardó (solo se cortó la respuesta): la
 * reserva nueva ya se canceló al regresarla (`lockOwnBooking`), o ya tiene lugar en su clase de antes (`assertNotBooked`).
 */
const YA_DESHECHO = [YA_CANCELADA, 'Ya tiene lugar en esta clase.'];

/** Su lugar en su clase de antes, vuelta a leer; null si no está ahí o no se pudo leer. */
async function suLugarEn(leer: typeof claseAction, classId: string, studentId: string): Promise<number | null> {
  try {
    const c = await leer(classId);
    return c.ok ? (c.data.lugares.find((l) => l.reserva?.alumna.id === studentId)?.reformer.number ?? null) : null;
  } catch (e) {
    await siRedirige(e); // la sesión vencida no es falta de red (bloque 12)
    return null;
  }
}

/**
 * El «Listo» de cambiarla (`textoCambio`) con «Deshacer» (D-37) y lo que se dice después (I, 2026-12-12): deshecho, «Listo.
 * Sofía volvió a las 9:00 AM, lugar 1.»; si ya tomaron su lugar (o se llenó su clase), «Ya tomaron su lugar de…» sin
 * «Deshacer»; sin red, «No se pudo deshacer…» con «Deshacer» otra vez. Otro error del servidor, su texto. Si el reintento
 * (tras quedarse sin respuesta) contesta que ya se había regresado (`YA_DESHECHO`) y en su clase de antes está, es el mismo
 * «Listo. … volvió…» de un deshacer que salió bien, con el lugar que tiene. `deshacer` y `leerClase`: se inyectan en la prueba. El de sin red usa `toast.error` con la acción (`showAviso` solo sabe «Listo» y el normal, y el
 * dibujo lo trae como error): sonner lo pausa con el ratón, no con el foco del teclado.
 */
export function avisarCambio(
  p: { nombre: string; studentId: string; deClase: DeClase; hecho: CambioHecho },
  deshacer = regresarla({ studentId: p.studentId, bookingId: p.hecho.bookingId, deClase: p.deClase }),
  leerClase: typeof claseAction = claseAction,
) {
  const intentar = (reintento = false) => {
    void deshacer().then(
      async (r) => {
        if (r.ok) return void toast.success(textoDeshecho(p.nombre, p.deClase.time, r.data.reformerNumber));
        const lugar = reintento && YA_DESHECHO.includes(r.message) ? await suLugarEn(leerClase, p.deClase.classId, p.studentId) : null;
        if (lugar !== null) return void toast.success(textoDeshecho(p.nombre, p.deClase.time, lugar));
        const q = queDijo(r.message);
        toast.error(q === 'ganado' || q === 'llena' ? textoYaTomaron(p.nombre, p.deClase.time, p.hecho.time) : r.message || GENERIC_ERROR);
      },
      () => {
        let corrio = false;
        toast.error(DESHACER_SIN_RED, {
          duration: UNDO_MS,
          action: {
            label: 'Deshacer',
            onClick: () => {
              if (corrio) return;
              corrio = true;
              intentar(true);
            },
          },
        });
      },
    );
  };
  return showAviso(textoCambio(p.nombre, p.hecho.reformerNumber, p.hecho.time), { label: 'Deshacer', onClick: () => intentar() }, 'listo');
}

/** De dónde sale en Clases: la clase y el reformer de su reserva en la figura (`ReservaEquipo` no lo trae). */
export function deClaseDe(clase: ClaseEquipo, reservaId: string): DeClase {
  const suyo = clase.lugares.find((l) => l.reserva?.id === reservaId)?.reformer;
  return { classId: clase.id, localDate: clase.localDate, time: clase.time, reformerId: suyo?.id ?? null, reformerNumber: suyo?.number ?? null };
}

export type PasosCambiarlaProps = {
  alumna: AlumnaElegida;
  bookingId: string;
  deClase: DeClase;
  permisos: ReadonlySet<PermissionKey>;
  /**
   * El día de Cancún con que se leyó la ficha (`Ficha.hoy`): de él salen los días, no del reloj del navegador. En Clases
   * (`Cambiarla`) no llega y se toma el reloj, como A8 (que por dentro usa el suyo para «Hoy» y el nombre del día).
   */
  hoy?: string;
  /**
   * «No, dejarla donde está» (A8 lo llama por `cambiar.alDejarla`): en Clases regresa a la hoja de la alumna; desde la
   * ficha, cierra la hoja. Sin él, A8 cierra.
   */
  volver?: () => void;
  cerrar: () => void;
};

export function PasosCambiarla({ alumna, bookingId, deClase, permisos, hoy, volver, cerrar }: PasosCambiarlaProps) {
  const [hoyFijo] = useState(() => hoy ?? studioDate(new Date()));
  const [dias] = useState(() => diasParaCambiar(hoyFijo, deClase.localDate));
  // El «Listo» de ida es el de A8 (`textoCambio`), con la reserva nueva que hace falta para «Deshacer» (D-37).
  const alCambiar = (r: CambioHecho) => void avisarCambio({ nombre: alumna.name, studentId: alumna.id, deClase, hecho: r });
  return (
    <PasosReservar
      dia={deClase.localDate}
      dias={dias}
      alumna={alumna}
      cambiar={{ bookingId, studentId: alumna.id, alCambiar, alDejarla: volver, icono: ICONO_CAMBIA, suClase: textoSuClase(deClase, hoyFijo) }}
      permisos={permisos}
      cerrar={cerrar}
      entradas={SIN_ENTRADAS}
    />
  );
}

/**
 * La entrada «Cambiarla» dentro de la hoja de la alumna en Clases (A6, A7). Solo sale con `reservas.alumnas` (A7,
 * `accionesDeAlumna`); `CambiarlaProps` no trae los permisos de la persona y al cambiarla no hacen falta más (sin
 * entradas de vender ni de alta): se le pasa ese solo. Se registra en `ENTRADAS_ALUMNAS` en la tarea 15.
 */
const PARA_CAMBIAR: ReadonlySet<PermissionKey> = new Set<PermissionKey>(['reservas.alumnas']);
export function Cambiarla({ clase, reserva, volver, cerrar }: CambiarlaProps) {
  // Se fija al montarse: si la clase se vuelve a leer detrás, su reserva vieja ya no está en ella y `deClaseDe` perdería el
  // lugar de antes, el de «Deshacer».
  const [fija] = useState(() => ({
    alumna: { id: reserva.alumna.id, name: reserva.alumna.name, lastName: reserva.alumna.lastName },
    bookingId: reserva.id,
    deClase: deClaseDe(clase, reserva.id),
  }));
  return <PasosCambiarla {...fija} permisos={PARA_CAMBIAR} volver={volver} cerrar={cerrar} />;
}
