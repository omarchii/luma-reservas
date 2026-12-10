import { YA_LO_VE_LA_SEMANA } from '@/lib/booking/textos-abrir';
import type { SemanaEquipo } from '@/lib/equipo/semana';
import { noSeAbrio, textoListoAbrirYa } from '@/lib/panel/clases/abrir-ya';
import { porAbrir, ultimoAbierto } from '@/lib/panel/clases/semana';
import { intentar, sinDetalle } from '@/lib/panel/clases/textos';
import type { VentanaDeDias } from '@/lib/panel/clases/ventana';
import { abrirSemanaAction } from './actions';

/*
 * Guardar «Abrir ya toda la semana», sin React (se prueba con la acción de mentira), con las mismas reglas que «Abrir ya»
 * (`guardar-abrir-ya.ts`). La pantalla es `VistaSemana`.
 */

/** Lo que la semana sabe hacer, y lo que recuerda entre toques. */
export type PantallaDeAbrirSemana = {
  /** Se toca una vez mientras guarda. */
  ocupada: { current: boolean };
  /** El intento que se quedó sin respuesta (pudo haberse guardado): de qué semana y qué días pedía. */
  perdida: { current: { lunes: string; dias: string[] } | null };
  conInternet: () => boolean;
  /** Con `lote`, el aviso lleva «Deshacer». Con la respuesta perdida no hay lote: va sin él y no lo menciona. */
  listo: (texto: string, lote?: string) => void;
  error: (texto: string) => void;
  refrescar: () => void;
};

type Semana = Pick<SemanaEquipo, 'lunes' | 'dias'>;

/** Abre los días de esa semana que aún no ven. No rechaza: sin respuesta lo dice, y nada sube al `error.tsx`. */
export async function alAbrirSemana(semana: Semana, ventana: Pick<VentanaDeDias, 'armadoHasta'>, v: PantallaDeAbrirSemana): Promise<void> {
  if (v.ocupada.current) return;
  v.ocupada.current = true;
  const { lunes } = semana;
  const pedidos = porAbrir(semana.dias, ventana).map((d) => d.fecha);
  const r = await intentar(() => abrirSemanaAction({ lunes }));
  v.ocupada.current = false;
  if (r?.ok) {
    v.perdida.current = null;
    v.listo(textoListoAbrirYa(ultimoAbierto(semana.dias, r.data.dias)), r.data.lote);
    return;
  }
  if (r?.message === YA_LO_VE_LA_SEMANA && v.perdida.current?.lunes === lunes) {
    // El intento de antes sí abrió.
    v.perdida.current = null;
    v.listo(textoListoAbrirYa(ultimoAbierto(semana.dias, pedidos)));
    v.refrescar();
    return;
  }
  if (!r) v.perdida.current = { lunes, dias: pedidos };
  // Sin respuesta pudo haberse abierto; con el porqué del servidor, la pantalla quedó vieja. Sin internet no se vuelve a leer:
  // Next cambiaría la página por la del navegador.
  if (r ? !sinDetalle(r.message) : v.conInternet()) v.refrescar();
  v.error(noSeAbrio(r));
}

/** Al llegar una lectura nueva: si el intento sin respuesta sí había abierto sus días, es «Listo» y no el error que se dijo. */
export function siSeAbrio(semana: Semana, v: Pick<PantallaDeAbrirSemana, 'perdida' | 'listo'>): void {
  const p = v.perdida.current;
  if (p?.lunes !== semana.lunes) return;
  const abiertos = new Set(semana.dias.filter((d) => d.abierto).map((d) => d.fecha));
  if (!p.dias.every((f) => abiertos.has(f))) return;
  v.perdida.current = null;
  v.listo(textoListoAbrirYa(ultimoAbierto(semana.dias, p.dias)));
}
