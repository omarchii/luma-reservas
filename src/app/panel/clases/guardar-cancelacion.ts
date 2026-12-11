import type { AlumnaDeLaClase } from '@/lib/equipo/alumna-clase';
import type { MotivoDevolver } from '@/lib/equipo/saldo';
import { comoQuedo, errorAlCancelar, noSeCancelo, textoListoCancelar, type ComoQuedo } from '@/lib/panel/clases/cancelar-reserva';
import { intentar, sinDetalle } from '@/lib/panel/clases/textos';
import { YA_CANCELADA } from '@/lib/panel/reservar';
import { alumnaDeLaClaseAction, cancelarPorAlumnaAction, cancelarTardeYRegresarAction } from './actions';

/*
 * Guardar «Cancelar su reserva», sin React (se prueba con las acciones de mentira): qué acción va, qué contestó y qué se
 * hace con eso. La pantalla es `CancelarReserva`.
 */

export type PedidoDeCancelar = {
  classId: string;
  studentId: string;
  bookingId: string;
  pila: string;
  ilimitado: boolean;
  /** Lo que se le preguntó a quien cancela: si fue «a tiempo» y ya es tarde, el servidor no cancela. */
  expected: 'a_tiempo' | 'tarde';
  /** Con «Se le regresa», por qué; si no, `null`. */
  motivo: MotivoDevolver | null;
};

export type AlCancelar =
  | { tipo: 'hecho'; como: ComoQuedo; recuperada: boolean }
  /** Se hizo tarde con la hoja abierta: no se canceló y se vuelve a preguntar con lo que se leyó. */
  | { tipo: 'tarde'; datos: AlumnaDeLaClase }
  /** `r`: lo que dijo el servidor; `null`, no llegó respuesta. `perdida`: pudo haberse guardado. */
  | { tipo: 'fallo'; r: { message: string; code?: string } | null; perdida: boolean };

/**
 * Cancela, o cancela tarde y regresa la clase (con `motivo`). No rechaza: sin respuesta, `fallo` con `r: null`, así nada sube
 * al `error.tsx`.
 * `perdida`: un intento anterior de esta hoja se quedó sin respuesta. Si sí se guardó, el reintento dice «Esta reserva ya
 * está cancelada.»: es `hecho`. Con `motivo`, ese texto exacto dice además que la clase volvió a su paquete: si se hubiera
 * cancelado tarde sin regresarla, `cancelarTardeYRegresar` manda `YA_CANCELADA_TARDE`. Sin `motivo` no dice si volvió.
 */
export async function guardarCancelacion(p: PedidoDeCancelar, perdida: boolean): Promise<AlCancelar> {
  const ids = { studentId: p.studentId, bookingId: p.bookingId };
  const { motivo } = p;
  const mandar = (): Promise<Awaited<ReturnType<typeof cancelarPorAlumnaAction>> | null> =>
    intentar(() => (motivo ? cancelarTardeYRegresarAction({ ...ids, motivo }) : cancelarPorAlumnaAction({ ...ids, expected: p.expected })));
  let r = await mandar();
  if (r && !r.ok && r.code === 'ya_es_tarde') {
    // Ahora sí se sabe si puede regresarla.
    const nueva = await intentar(() => alumnaDeLaClaseAction({ classId: p.classId, bookingId: p.bookingId }));
    if (!nueva?.ok) return { tipo: 'fallo', r: nueva, perdida: false };
    if (nueva.data.puede.cancelar === 'tarde') return { tipo: 'tarde', datos: nueva.data };
    // Cambió otra vez mientras se leía (ya empezó, ya llegó, la movieron): el porqué solo lo dice la misma acción, y con
    // «a tiempo» no puede costarle la clase.
    r = await mandar();
    if (r && !r.ok && r.code === 'ya_es_tarde') return { tipo: 'fallo', r: { message: '' }, perdida: false };
  }
  if (r?.ok) return { tipo: 'hecho', como: comoQuedo({ kind: r.data.kind, regresa: motivo !== null, ilimitado: p.ilimitado }), recuperada: false };
  if (r && perdida && r.message === YA_CANCELADA) return { tipo: 'hecho', como: motivo ? 'ya-regresada' : 'ya-cancelada', recuperada: true };
  return { tipo: 'fallo', r, perdida: r === null };
}

/** Lo que la pantalla sabe hacer, y lo que recuerda entre toques. */
export type PantallaDeCancelar = {
  /** Se toca una vez: se suelta solo si no salió (mientras la hoja baja, el botón sigue ahí). */
  ocupada: { current: boolean };
  perdida: { current: boolean };
  /** ¿La hoja sigue abierta? Si no, el resultado va en un aviso y no se cierra otra vez. */
  aLaVista: () => boolean;
  conInternet: () => boolean;
  listo: (texto: string) => void;
  aviso: (texto: string) => void;
  error: (texto: string) => void;
  preguntar: (datos: AlumnaDeLaClase) => void;
  refrescar: () => void;
  cerrar: () => void;
};

/** Todo lo que pasa al tocar el botón principal. */
export async function alConfirmarCancelacion(p: PedidoDeCancelar, v: PantallaDeCancelar): Promise<void> {
  if (v.ocupada.current) return;
  v.ocupada.current = true;
  const g = await guardarCancelacion(p, v.perdida.current);
  if (g.tipo === 'hecho') {
    v.perdida.current = false;
    v.listo(textoListoCancelar(p.pila, g.como));
    // La respuesta que traía la lista nueva no llegó.
    if (g.recuperada) v.refrescar();
    if (v.aLaVista()) v.cerrar();
    return;
  }
  v.ocupada.current = false;
  if (g.tipo === 'tarde') {
    if (v.aLaVista()) v.preguntar(g.datos);
    else v.aviso(noSeCancelo(p.pila, 'ya-es-tarde', p.ilimitado));
    return;
  }
  if (g.perdida) v.perdida.current = true;
  // El servidor dijo qué pasó (ya estaba cancelada, ya empezó, ya llegó): la lista de atrás quedó vieja.
  if (g.r && !sinDetalle(g.r.message)) v.refrescar();
  if (v.aLaVista()) v.error(errorAlCancelar(g.r));
  else {
    // Pudo haberse guardado: que la lista lo diga. Sin internet no: Next cambiaría la página por la del navegador.
    if (g.perdida && v.conInternet()) v.refrescar();
    v.aviso(noSeCancelo(p.pila, g.r, p.ilimitado));
  }
}
