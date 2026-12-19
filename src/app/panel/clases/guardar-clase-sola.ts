import { ALGUIEN_RESERVO_NO_SE_CIERRA, YA_EMPEZO_LA_CLASE, YA_LO_VEN } from '@/lib/booking/textos-abrir';
import { noSeGuardoClaseSola, noSeGuardoClaseSolaEl, textoListoClaseSola, type ClaseSola, type TipoClaseSola } from '@/lib/panel/clases/clase-sola';
import { dejaVieja, intentar } from '@/lib/panel/clases/textos';
import { abrirClaseSolaAction, cerrarClaseSolaAction } from './actions';

/*
 * Guardar «¿Abrir solo esta clase?» y «¿Cerrar esta clase?», sin React (se prueba con la acción de mentira). La pantalla es
 * `HojaClaseSola`. El servidor contesta bien (`yaEstaba`) si ya estaba así: un intento sin respuesta que se repite es «Listo».
 */

/** Por qué ya no se puede abrir (su día ya lo ven, ya empezó) o cerrar (además, alguien reservó): reintentar da lo mismo. */
const YA_NO_SE_PUEDE: Record<TipoClaseSola, readonly string[]> = {
  'abrir-clase': [YA_LO_VEN, YA_EMPEZO_LA_CLASE],
  'cerrar-clase': [ALGUIEN_RESERVO_NO_SE_CIERRA, YA_LO_VEN, YA_EMPEZO_LA_CLASE],
};

export type PantallaDeClaseSola = {
  /** Se toca una vez: se suelta solo si no salió. */
  ocupada: { current: boolean };
  /** ¿La hoja sigue abierta? Si no, el resultado va en un aviso. */
  aLaVista: () => boolean;
  listo: (texto: string) => void;
  aviso: (texto: string) => void;
  error: (texto: string) => void;
  /** Ya no se puede abrir o cerrar (`YA_NO_SE_PUEDE`): el botón pasa a «Ver la clase» (vuelta 2). */
  gano: () => void;
  /** Lo de atrás quedó viejo: se vuelve a leer al irse la hoja (`useLoDeAtras`). */
  refrescar: () => void;
  cerrar: () => void;
};

/** Abre o cierra la clase. No rechaza: sin respuesta, `null`, así nada sube al `error.tsx`. */
export async function alConfirmarClaseSola(tipo: TipoClaseSola, c: Pick<ClaseSola, 'id' | 'dia' | 'time'>, v: PantallaDeClaseSola): Promise<void> {
  if (v.ocupada.current) return;
  v.ocupada.current = true;
  const accion = tipo === 'abrir-clase' ? abrirClaseSolaAction : cerrarClaseSolaAction;
  const r = await intentar(() => accion({ classId: c.id }));
  if (r?.ok) {
    v.listo(textoListoClaseSola(tipo, c));
    if (v.aLaVista()) v.cerrar();
    return;
  }
  v.ocupada.current = false;
  // Sin respuesta pudo haberse guardado; con el porqué del servidor, la pantalla de atrás quedó vieja.
  if (dejaVieja(r)) v.refrescar();
  if (!v.aLaVista()) {
    v.aviso(noSeGuardoClaseSolaEl(tipo, c, r));
    return;
  }
  if (r !== null && YA_NO_SE_PUEDE[tipo].includes(r.message)) v.gano();
  v.error(noSeGuardoClaseSola(tipo, r));
}
