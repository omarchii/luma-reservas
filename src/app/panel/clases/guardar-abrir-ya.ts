import { YA_LO_VEN } from '@/lib/booking/textos-abrir';
import { noSeAbrio, noSeAbrioEl, textoListoAbrirYa } from '@/lib/panel/clases/abrir-ya';
import { hrefClases } from '@/lib/panel/clases/direccion';
import { dejaVieja, intentar } from '@/lib/panel/clases/textos';
import { abrirDiaAction } from './actions';

/*
 * Guardar «Abrir ya», sin React (se prueba con la acción de mentira): qué se hace con lo que contestó el servidor. La
 * pantalla es `HojaAbrirYa`.
 */

/** Lo que la hoja sabe hacer, y lo que recuerda entre toques. */
export type PantallaDeAbrirYa = {
  /** Se toca una vez: se suelta solo si no salió (mientras la hoja baja, el botón sigue ahí). */
  ocupada: { current: boolean };
  /**
   * Con qué elección (`conIntermedios`) hubo intentos de esta hoja que se quedaron sin respuesta: pudieron haberse guardado.
   * Vacío, ninguno.
   */
  perdidas: { current: Set<boolean> };
  /** ¿La hoja sigue abierta? Si no, el resultado va en un aviso y no se cierra otra vez. */
  aLaVista: () => boolean;
  listo: (texto: string) => void;
  aviso: (texto: string) => void;
  error: (texto: string) => void;
  /** Lo de atrás quedó viejo: se vuelve a leer al irse la hoja, en cuanto haya red (`useLoDeAtras`). */
  refrescar: () => void;
  cerrar: () => void;
};

/**
 * Abre el día y, con «Desde», los de antes. No rechaza: sin respuesta, `null`, así nada sube al `error.tsx`. Si un intento se quedó sin
 * respuesta y el siguiente contesta que ya lo ven, es que sí abrió: «Listo», no un error. Solo si todos los perdidos fueron con la
 * misma elección que este: uno con «Solo» abre ese día y no los de antes, y entonces que ya lo vean no dice que «Desde» se guardó.
 */
export async function alConfirmarAbrirYa(dia: string, conIntermedios: boolean, v: PantallaDeAbrirYa): Promise<void> {
  if (v.ocupada.current) return;
  v.ocupada.current = true;
  const r = await intentar(() => abrirDiaAction({ fecha: dia, conIntermedios }));
  const soloConEsta = v.perdidas.current.size === 1 && v.perdidas.current.has(conIntermedios);
  const recuperada = !!r && !r.ok && soloConEsta && r.message === YA_LO_VEN;
  if (r?.ok || recuperada) {
    v.listo(textoListoAbrirYa(dia, conIntermedios));
    // La respuesta que traía la pantalla nueva no llegó.
    if (recuperada) v.refrescar();
    if (v.aLaVista()) v.cerrar();
    return;
  }
  v.ocupada.current = false;
  if (!r) v.perdidas.current.add(conIntermedios);
  // Sin respuesta pudo haberse abierto; con el porqué del servidor, la pantalla de atrás quedó vieja.
  if (dejaVieja(r)) v.refrescar();
  if (v.aLaVista()) v.error(noSeAbrio(r));
  else v.aviso(noSeAbrioEl(dia, r));
}

const ligaQueSeVe = (doc: Pick<Document, 'querySelectorAll'>, href: string) =>
  [...doc.querySelectorAll<HTMLElement>(`a[href="${href}"]`)].find((el) => el.getClientRects().length > 0);
/** La liga de ese día que se ve: en la tira de celular, en los días de computadora o en la semana. */
export const ligaDelDia = (doc: Pick<Document, 'querySelectorAll'>, dia: string) => ligaQueSeVe(doc, hrefClases({ dia }));
/** La de esa clase, en el día o en la semana. */
export const ligaDeClase = (doc: Pick<Document, 'querySelectorAll'>, dia: string, clase: string) => ligaQueSeVe(doc, hrefClases({ dia, clase }));

/** Lo que tenía el foco se fue de la pantalla: nadie lo tiene. */
export const focoPerdido = (doc: Pick<Document, 'activeElement' | 'body'>) => !doc.activeElement || doc.activeElement === doc.body;

/** «Abrir ya» se fue de la pantalla con la hoja ya cerrada: si el foco se perdió con él, va al día. Con el documento por fuera, para probarlo. */
export function llevarFocoAlDia(doc: Pick<Document, 'activeElement' | 'body' | 'querySelectorAll'>, dia: string): void {
  if (!focoPerdido(doc)) return;
  ligaDelDia(doc, dia)?.focus({ preventScroll: true });
}
