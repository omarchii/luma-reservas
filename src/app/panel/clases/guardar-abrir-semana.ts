import { YA_LO_VE_LA_SEMANA } from '@/lib/booking/textos-abrir';
import type { SemanaEquipo } from '@/lib/equipo/semana';
import { NETWORK_ERROR } from '@/lib/messages';
import { noSeAbrio } from '@/lib/panel/clases/abrir-ya';
import { porAbrir, textoListoSemana, type VentanaDelListo } from '@/lib/panel/clases/semana';
import { intentar, sinDetalle } from '@/lib/panel/clases/textos';
import type { VentanaDeDias } from '@/lib/panel/clases/ventana';
import { abrirSemanaAction, deshacerSemanaAction } from './actions';

/*
 * Guardar «Abrir ya toda la semana», sin React (se prueba con la acción de mentira), con las mismas reglas que «Abrir ya»
 * (`guardar-abrir-ya.ts`). La pantalla es `VistaSemana`.
 */

/** Lo que la semana sabe hacer, y lo que recuerda entre toques. */
export type PantallaDeAbrirSemana = {
  /** Se toca una vez mientras guarda. */
  ocupada: { current: boolean };
  /**
   * El intento que se quedó sin respuesta (pudo haberse guardado): de qué semana y qué días pedía. `error`: lo que contestó
   * el servidor al volver a intentar, mientras la lectura nueva dice si el de antes sí había abierto.
   */
  perdida: { current: { lunes: string; dias: string[]; error?: string } | null };
  conInternet: () => boolean;
  /** Con `lote`, el aviso lleva «Deshacer». Con la respuesta perdida no hay lote: va sin él y no lo menciona. */
  listo: (texto: string, lote?: string) => void;
  error: (texto: string) => void;
  refrescar: () => void;
};

type Semana = Pick<SemanaEquipo, 'lunes' | 'dias'>;

/** Abre los días de esa semana que aún no ven. No rechaza: sin respuesta lo dice, y nada sube al `error.tsx`. */
export async function alAbrirSemana(semana: Semana, ventana: VentanaDelListo & Pick<VentanaDeDias, 'armadoHasta'>, v: PantallaDeAbrirSemana): Promise<void> {
  if (v.ocupada.current) return;
  v.ocupada.current = true;
  const { lunes } = semana;
  const pedidos = porAbrir(semana.dias, ventana).map((d) => d.fecha);
  const r = await intentar(() => abrirSemanaAction({ lunes }));
  v.ocupada.current = false;
  if (r?.ok) {
    v.perdida.current = null;
    v.listo(textoListoSemana(semana.dias, r.data.dias, ventana), r.data.lote);
    return;
  }
  const perdida = v.perdida.current?.lunes === lunes ? v.perdida.current : null;
  if (perdida && r?.message === YA_LO_VE_LA_SEMANA) {
    // El intento de antes sí abrió.
    v.perdida.current = null;
    v.listo(textoListoSemana(semana.dias, pedidos, ventana));
    v.refrescar();
    return;
  }
  if (perdida && r && !sinDetalle(r.message)) {
    // Puede que el de antes sí abriera: con la semana armada a medias, el servidor habla de los días que faltan («aún no tiene
    // clases»). Primero se vuelve a leer; `siSeAbrio` dice «Listo» o este error.
    v.perdida.current = { ...perdida, error: r.message };
    v.refrescar();
    return;
  }
  if (!r) v.perdida.current = { lunes, dias: pedidos };
  // Sin respuesta pudo haberse abierto; con el porqué del servidor, la pantalla quedó vieja. Sin internet no se vuelve a leer:
  // Next cambiaría la página por la del navegador.
  if (r ? !sinDetalle(r.message) : v.conInternet()) v.refrescar();
  v.error(noSeAbrio(r));
}

/**
 * Al llegar una lectura nueva: si el intento sin respuesta sí había abierto sus días, es «Listo» y no el error que se dijo. Si
 * no, sale el error que esperaba a esta lectura, una vez y solo en su semana.
 */
export function siSeAbrio(semana: Semana, ventana: VentanaDelListo, v: Pick<PantallaDeAbrirSemana, 'perdida' | 'listo' | 'error'>): void {
  const p = v.perdida.current;
  if (!p) return;
  const suya = p.lunes === semana.lunes;
  const abiertos = new Set(semana.dias.filter((d) => d.abierto).map((d) => d.fecha));
  if (suya && p.dias.every((f) => abiertos.has(f))) {
    v.perdida.current = null;
    v.listo(textoListoSemana(semana.dias, p.dias, ventana));
    return;
  }
  if (p.error === undefined) return;
  v.perdida.current = { lunes: p.lunes, dias: p.dias };
  if (suya) v.error(p.error);
}

type Deshecho = Awaited<ReturnType<typeof deshacerSemanaAction>>;

/**
 * «Deshacer» la semana. No rechaza. Sin respuesta pudo haberse deshecho, y con el porqué del servidor («Eso ya se deshizo.») la
 * pantalla quedó vieja: en los dos casos se vuelve a leer (sin internet, no: ver `alAbrirSemana`).
 */
export async function alDeshacerSemana(lote: string, v: Pick<PantallaDeAbrirSemana, 'conInternet' | 'refrescar'>): Promise<Deshecho> {
  const r = await intentar(() => deshacerSemanaAction({ lote }));
  if (r ? !r.ok && !sinDetalle(r.message) : v.conInternet()) v.refrescar();
  return r ?? { ok: false, message: NETWORK_ERROR };
}
