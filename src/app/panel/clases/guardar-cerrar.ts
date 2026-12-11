import { EL_DIA_CAMBIO, NO_SE_ABRIO, errorAlCerrar, errorAlReabrir, noSeCerro, noSeReabrio, seCierran, textoListoCerrar, textoListoReabrir, yaSeCerraron, yaSeReabrio, type Parte } from '@/lib/panel/clases/cerrar';
import { hrefClases } from '@/lib/panel/clases/direccion';
import { intentar, sinDetalle } from '@/lib/panel/clases/textos';
import type { ClaseEquipo } from '@/lib/equipo/dia';
import { cerrarDiaAction, diaAction, reabrirAction } from './actions';

/*
 * Guardar «Cerrar este día» y «Volver a abrir», sin React (se prueba con las acciones de mentira): qué se hace con lo que
 * contestó el servidor. Las pantallas son las de `hoja-cerrar-dia.tsx`.
 */

/** Lo que la hoja sabe hacer, y lo que recuerda entre toques. */
export type PantallaDeCerrar = {
  /** Se toca una vez: se suelta solo si no salió (mientras la hoja baja, el botón sigue ahí). */
  ocupada: { current: boolean };
  /** Un intento de esta hoja se quedó sin respuesta: pudo haberse guardado. */
  perdida: { current: boolean };
  /** ¿La hoja sigue abierta? Si no, el resultado va en un aviso y no se cierra otra vez. */
  aLaVista: () => boolean;
  ahora: () => Date;
  listo: (texto: string) => void;
  aviso: (texto: string) => void;
  error: (texto: string) => void;
  /** El día como está ahora, para que la hoja lo enseñe. Solo la de cerrar. */
  releida?: (clases: ClaseEquipo[]) => void;
  refrescar: () => void;
  /** Igual, cuando haya internet: lo que se quedó sin respuesta pudo guardarse. */
  refrescarConRed: () => void;
  cerrar: () => void;
};

type Cual = { parte: Parte; dia: string; hoy: string };

/** Salió bien. `avisadas`, del servidor. */
function salio(v: PantallaDeCerrar, texto: string) {
  v.listo(texto);
  if (v.aLaVista()) v.cerrar();
}

/**
 * Cierra las clases que se enseñaron (`ids`), y solo si siguen siendo todas. No rechaza: sin respuesta, `null`, así nada sube al
 * `error.tsx`. Si el servidor frena, se vuelve a leer el día: o el intento que se quedó sin respuesta sí lo había cerrado, o
 * cambió mientras se veía y la hoja enseña lo de ahora para que se confirme otra vez.
 */
export async function alConfirmarCerrar(q: Cual & { ids: string[]; reason?: string }, v: PantallaDeCerrar): Promise<void> {
  if (v.ocupada.current) return;
  v.ocupada.current = true;
  const r = await intentar(() => cerrarDiaAction({ date: q.dia, parte: q.parte, classIds: q.ids, todas: true, reason: q.reason }));
  if (r?.ok) return salio(v, textoListoCerrar({ ...q, avisadas: r.data.avisadas }));
  let cambio = false;
  const perdido = v.perdida.current;
  if (!r) {
    v.perdida.current = true;
    v.refrescarConRed();
  } else if (!sinDetalle(r.message)) {
    const l = await intentar(() => diaAction(q.dia));
    v.refrescar();
    if (l?.ok) {
      // No se sabe a cuántas avisó ese intento: solo se dice que se cerró.
      if (perdido && yaSeCerraron(l.data, q.ids)) return salio(v, textoListoCerrar({ ...q, avisadas: 0 }));
      v.perdida.current = false;
      v.releida?.(l.data);
      const ahora = seCierran(l.data, q.parte, v.ahora()).map((c) => c.id);
      cambio = ahora.length !== q.ids.length || ahora.some((id) => !q.ids.includes(id));
    }
  }
  v.ocupada.current = false;
  if (!v.aLaVista()) v.aviso(noSeCerro(r, q, perdido));
  else v.error(cambio ? EL_DIA_CAMBIO : errorAlCerrar(r, perdido));
}

/** Vuelve a abrir lo cerrado de esa parte. Igual: si un intento sin respuesta sí abrió, el siguiente lo reconoce. */
export async function alConfirmarReabrir(q: Cual, v: PantallaDeCerrar): Promise<void> {
  if (v.ocupada.current) return;
  v.ocupada.current = true;
  const r = await intentar(() => reabrirAction({ date: q.dia, parte: q.parte }));
  if (r?.ok && r.data.reabiertas > 0) return salio(v, textoListoReabrir({ ...q, ...r.data }));
  const falla = r?.ok ? { message: NO_SE_ABRIO } : r;
  if (!falla) {
    v.perdida.current = true;
    v.refrescarConRed();
  } else if (!sinDetalle(falla.message)) {
    const l = v.perdida.current ? await intentar(() => diaAction(q.dia)) : null;
    v.refrescar();
    if (l?.ok && yaSeReabrio(l.data, q.parte, v.ahora())) return salio(v, textoListoReabrir({ ...q, ocupadas: 0, sinCoach: 0 }));
  }
  v.ocupada.current = false;
  if (v.aLaVista()) v.error(errorAlReabrir(falla));
  else v.aviso(noSeReabrio(falla, q));
}

/** La liga de ese día que se ve: en la tira de celular o en los días de computadora. */
export const ligaDelDia = (doc: Pick<Document, 'querySelectorAll'>, dia: string) =>
  [...doc.querySelectorAll<HTMLElement>(`a[href="${hrefClases({ dia })}"]`)].find((el) => el.getClientRects().length > 0);
