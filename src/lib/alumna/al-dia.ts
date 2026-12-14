import { addDays, studioDate, studioInstant } from '@/lib/booking/time';
import { hayConexion, releerConRed } from '@/lib/panel/releer-con-red';

/*
 * La app de la alumna se pone al día sola (5a, F12; decidido por el usuario el 2026-12-14: «sí, solita»). Lo que se ve lo
 * pintó el servidor al abrir: «Hoy», los lugares, Mis clases. Si la app se queda abierta (la pestaña de fondo, la app
 * instalada que regresa) o pasa la medianoche de Cancún, se vuelve a leer, sin nada nuevo que se vea:
 *
 * - **Al volver** tras `FUERA_MINIMO` o más fuera (no en cada cambio de pestaña), o si mientras tanto cambió el día.
 * - **A la medianoche de Cancún** (UTC-5 fijo), si se está viendo; escondida, lo toma al volver (cambió el día).
 * - **Sin perder lo que tiene abierto:** `leer` es `router.refresh()`, que conserva lo de la pantalla (el día elegido va en
 *   la dirección; si ese día ya no está, el horario enseña el primero). Con una hoja abierta, espera a que se cierre. Sin
 *   red no lee (Next cambiaría la página entera): `releerConRed` espera a que el servidor conteste.
 * - Solo en las pantallas que lo necesitan (`RUTAS_AL_DIA`): donde se escribe algo (Mis datos, Tu salud) volver a leer
 *   volvería a montar el formulario.
 */

/** Lo mínimo fuera para volver a leer al regresar: un cambio de pestaña de unos segundos no pide nada. */
export const FUERA_MINIMO = 60_000;
/** Cada cuánto se mira si ya se cerró la hoja (solo el DOM, sin pedir nada). */
const MIRAR_HOJA = 5_000;
/** Un respiro tras las 00:00: que el servidor ya vea el día nuevo. */
const TRAS_MEDIANOCHE = 1_000;

/** Reservar (el horario, con «Hoy») y Mis clases. */
export const RUTAS_AL_DIA = ['/', '/mis-clases'] as const;
/** Solo esas, no sus hijas (cambiar una clase es un paso a paso: no se le mueve nada). */
export const tocaPonerseAlDia = (pathname: string) => (RUTAS_AL_DIA as readonly string[]).includes(pathname);

/** Milisegundos de `ahora` a la siguiente medianoche de Cancún. */
export function hastaMedianoche(ahora: number): number {
  return studioInstant(addDays(studioDate(new Date(ahora)), 1), '00:00').getTime() - ahora;
}

/** Una hoja o una pregunta a la vista (la que ya se va lleva `data-closed`, Base UI), como en el panel (`use-reloj.ts`). */
const HOJA_ABIERTA = '[role="dialog"]:not([data-closed]), [role="alertdialog"]:not([data-closed])';
export const hayHojaAbierta = () => document.querySelector(HOJA_ABIERTA) !== null;

type Opciones = {
  leer: () => void;
  doc: Pick<Document, 'visibilityState' | 'addEventListener' | 'removeEventListener'> | (EventTarget & { visibilityState: DocumentVisibilityState });
  win: Pick<EventTarget, 'addEventListener' | 'removeEventListener'>;
  hay?: () => Promise<boolean>;
  hayHojaAbierta: () => boolean;
};

/** Empieza a cuidar que la pantalla esté al día. Devuelve con qué dejarlo (al salir de la pantalla). */
export function ponerseAlDia({ leer, doc, win, hay = hayConexion, hayHojaAbierta }: Opciones): () => void {
  const hoy = () => studioDate(new Date());
  let dia = hoy();
  let fuera: number | null = doc.visibilityState === 'hidden' ? Date.now() : null;
  let medianoche: ReturnType<typeof setTimeout> | undefined;
  let hoja: ReturnType<typeof setTimeout> | undefined;
  let dejarRed = () => {};

  const releer = () => {
    clearTimeout(hoja);
    if (doc.visibilityState !== 'visible') return; // al volver se decide otra vez
    if (hayHojaAbierta()) {
      hoja = setTimeout(releer, MIRAR_HOJA);
      return;
    }
    dejarRed(); // varias a la vez, una sola lectura
    dejarRed = releerConRed({
      hay,
      win,
      leer: () => {
        dia = hoy();
        leer();
      },
    });
  };

  const programar = () => {
    clearTimeout(medianoche);
    medianoche = setTimeout(() => {
      releer();
      programar();
    }, hastaMedianoche(Date.now()) + TRAS_MEDIANOCHE);
  };

  const alCambiar = () => {
    if (doc.visibilityState !== 'visible') {
      fuera ??= Date.now();
      clearTimeout(hoja);
      return;
    }
    const lejos = fuera !== null && Date.now() - fuera >= FUERA_MINIMO;
    fuera = null;
    if (lejos || hoy() !== dia) releer();
    programar(); // dormida, el reloj del temporizador pudo atrasarse
  };

  doc.addEventListener('visibilitychange', alCambiar);
  programar();
  return () => {
    doc.removeEventListener('visibilitychange', alCambiar);
    clearTimeout(medianoche);
    clearTimeout(hoja);
    dejarRed();
  };
}
