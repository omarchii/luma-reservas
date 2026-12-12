import { EL_DIA_CAMBIO, NO_SE_ABRIO, errorAlCerrar, errorAlReabrir, noSeCerro, noSeReabrio, seCierran, textoListoCerrar, textoListoReabrir, yaSeCerraron, yaSeReabrio, type Parte } from '@/lib/panel/clases/cerrar';
import { dejaVieja, intentar, sinDetalle } from '@/lib/panel/clases/textos';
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
  /** Lo de atrás quedó viejo: se vuelve a leer al irse la hoja, en cuanto haya red (`useLoDeAtras`). */
  refrescar: () => void;
  cerrar: () => void;
};

type Cual = { parte: Parte; dia: string; hoy: string };

/** Salió bien. `recuperada`: lo que quedó fue un intento sin respuesta, y con él no llegó la pantalla nueva. */
function salio(v: PantallaDeCerrar, texto: string, recuperada = false) {
  v.listo(texto);
  if (recuperada) v.refrescar();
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
  } else if (!sinDetalle(r.message)) {
    const l = await intentar(() => diaAction(q.dia));
    if (l?.ok) {
      // No se sabe a cuántas avisó ese intento: solo se dice que se cerró.
      if (perdido && yaSeCerraron(l.data, q.ids)) return salio(v, textoListoCerrar({ ...q, avisadas: 0 }), true);
      v.perdida.current = false;
      v.releida?.(l.data);
      const ahora = seCierran(l.data, q.parte, v.ahora()).map((c) => c.id);
      cambio = ahora.length !== q.ids.length || ahora.some((id) => !q.ids.includes(id));
    }
  }
  v.ocupada.current = false;
  if (dejaVieja(r)) v.refrescar();
  if (!v.aLaVista()) v.aviso(noSeCerro(r, q, perdido));
  else v.error(cambio ? EL_DIA_CAMBIO : errorAlCerrar(r, perdido));
}

/** Vuelve a abrir lo cerrado de esa parte (`ids`, las que se iban a abrir). Igual: si un intento sin respuesta sí abrió, el siguiente lo reconoce. */
export async function alConfirmarReabrir(q: Cual & { ids: string[] }, v: PantallaDeCerrar): Promise<void> {
  if (v.ocupada.current) return;
  v.ocupada.current = true;
  const r = await intentar(() => reabrirAction({ date: q.dia, parte: q.parte }));
  if (r?.ok && r.data.reabiertas > 0) return salio(v, textoListoReabrir({ ...q, ...r.data }));
  const falla = r?.ok ? { message: NO_SE_ABRIO } : r;
  if (!falla) v.perdida.current = true;
  else if (v.perdida.current && !sinDetalle(falla.message)) {
    const l = await intentar(() => diaAction(q.dia));
    if (l?.ok && yaSeReabrio(l.data, q.ids)) return salio(v, textoListoReabrir({ ...q, ocupadas: 0, sinCoach: 0 }), true);
  }
  v.ocupada.current = false;
  if (dejaVieja(r)) v.refrescar();
  if (v.aLaVista()) v.error(errorAlReabrir(falla));
  else v.aviso(noSeReabrio(falla, q));
}
