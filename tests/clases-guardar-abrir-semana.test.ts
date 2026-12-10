import { beforeEach, describe, expect, it, vi } from 'vitest';
import { YA_LO_VE_LA_SEMANA } from '@/lib/booking/textos-abrir';
import type { DiaDeLaSemana } from '@/lib/equipo/semana';
import { GENERIC_ERROR } from '@/lib/messages';

const acciones = vi.hoisted(() => ({ abrirSemanaAction: vi.fn(), deshacerSemanaAction: vi.fn() }));
vi.mock('@/app/panel/clases/actions', () => acciones);
const { alAbrirSemana, siSeAbrio } = await import('@/app/panel/clases/guardar-abrir-semana');

const LUNES = '2026-12-14';
const V = { armadoHasta: '2026-12-20' };
const d = (fecha: string, abierto: boolean): DiaDeLaSemana => ({ fecha, pasado: false, abierto, abreEl: abierto ? null : '2026-12-10', abiertoAntes: false, clases: [] });
/** De lunes a sábado (el domingo no sale): las alumnas ven hasta el martes. */
const CERRADA = { lunes: LUNES, dias: [d('2026-12-14', true), d('2026-12-15', true), d('2026-12-16', false), d('2026-12-17', false), d('2026-12-18', false), d('2026-12-19', false)] };
const ABIERTA = { lunes: LUNES, dias: CERRADA.dias.map((x) => ({ ...x, abierto: true, abreEl: null })) };
const CON_DOMINGO = { lunes: LUNES, dias: [...CERRADA.dias, d('2026-12-20', false)] };
const ok = { ok: true, data: { lote: 'L', dias: ['2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20'] } };
const no = (message: string) => ({ ok: false, message });
const sinRespuesta = () => Promise.reject(new TypeError('Failed to fetch'));
const LISTO = 'Listo. Las alumnas ya pueden reservar hasta el sábado 19.';
const SIN_RED = 'No se pudo abrir. Revisa tu internet y vuelve a intentar.';

/** La pantalla de mentira: lo que hizo, en orden. */
function pantalla() {
  const pasos: string[] = [];
  const estado = { internet: true, deshacer: null as null | (() => unknown) };
  return {
    pasos,
    estado,
    v: {
      ocupada: { current: false },
      perdida: { current: null as null | { lunes: string; dias: string[] } },
      conInternet: () => estado.internet,
      listo: (t: string, lote?: string) => pasos.push(`listo${lote ? ` (deshacer ${lote})` : ''}: ${t}`),
      error: (t: string) => pasos.push(`error: ${t}`),
      refrescar: () => pasos.push('refrescar'),
    },
  };
}
beforeEach(() => void acciones.abrirSemanaAction.mockReset());

describe('«Abrir ya toda la semana»', () => {
  it('abre y lo dice, con «Deshacer»; nombra el último día que se ve, no el domingo que no sale', async () => {
    const { v, pasos } = pantalla();
    acciones.abrirSemanaAction.mockResolvedValue(ok);
    await alAbrirSemana(CERRADA, V, v);
    expect(acciones.abrirSemanaAction).toHaveBeenCalledWith({ lunes: LUNES });
    expect(pasos).toEqual([`listo (deshacer L): ${LISTO}`]);
    expect(v.ocupada.current).toBe(false);
  });
  it('con el domingo a la vista, hasta el domingo', async () => {
    const { v, pasos } = pantalla();
    acciones.abrirSemanaAction.mockResolvedValue(ok);
    await alAbrirSemana(CON_DOMINGO, V, v);
    expect(pasos).toEqual(['listo (deshacer L): Listo. Las alumnas ya pueden reservar hasta el domingo 20.']);
  });
  it('si lo armado llega a media semana, hasta ahí; si el sábado ya lo veían, hasta el sábado', async () => {
    const { v, pasos } = pantalla();
    acciones.abrirSemanaAction.mockResolvedValue({ ok: true, data: { lote: 'L', dias: ['2026-12-16', '2026-12-17'] } });
    await alAbrirSemana(CERRADA, { armadoHasta: '2026-12-17' }, v);
    const sabado = { lunes: LUNES, dias: CERRADA.dias.map((x) => (x.fecha === '2026-12-19' ? d(x.fecha, true) : x)) };
    acciones.abrirSemanaAction.mockResolvedValue({ ok: true, data: { lote: 'L', dias: ['2026-12-16', '2026-12-17', '2026-12-18', '2026-12-20'] } });
    await alAbrirSemana(sabado, V, v);
    expect(pasos).toEqual(['listo (deshacer L): Listo. Las alumnas ya pueden reservar hasta el jueves 17.', `listo (deshacer L): ${LISTO}`]);
  });
  it('dos toques piden una vez', async () => {
    const { v } = pantalla();
    acciones.abrirSemanaAction.mockResolvedValue(ok);
    await Promise.all([alAbrirSemana(CERRADA, V, v), alAbrirSemana(CERRADA, V, v)]);
    expect(acciones.abrirSemanaAction).toHaveBeenCalledTimes(1);
  });
  it('se perdió la respuesta: con internet vuelve a leer y, si la semana ya salió abierta, es «Listo», sin «Deshacer»', async () => {
    const { v, pasos } = pantalla();
    acciones.abrirSemanaAction.mockImplementation(sinRespuesta);
    await alAbrirSemana(CERRADA, V, v);
    expect(pasos.splice(0)).toEqual(['refrescar', `error: ${SIN_RED}`]);
    siSeAbrio(CERRADA, v); // la lectura todavía la trae cerrada: no se abrió, o no ha llegado
    expect(pasos).toEqual([]);
    siSeAbrio(ABIERTA, v);
    siSeAbrio(ABIERTA, v); // una sola vez
    expect(pasos).toEqual([`listo: ${LISTO}`]);
  });
  it('sin internet no vuelve a leer; al reintentar y ya estar abierta, es «Listo», sin «Deshacer», y vuelve a leer', async () => {
    const { v, pasos, estado } = pantalla();
    estado.internet = false;
    acciones.abrirSemanaAction.mockImplementationOnce(sinRespuesta).mockResolvedValueOnce(no(YA_LO_VE_LA_SEMANA));
    await alAbrirSemana(CERRADA, V, v);
    expect(pasos.splice(0)).toEqual([`error: ${SIN_RED}`]);
    estado.internet = true;
    await alAbrirSemana(CERRADA, V, v);
    expect(pasos).toEqual([`listo: ${LISTO}`, 'refrescar']);
    siSeAbrio(ABIERTA, v);
    expect(pasos).toHaveLength(2);
  });
  it('un intento perdido en una semana no vale en otra', async () => {
    const { v, pasos } = pantalla();
    v.perdida.current = { lunes: '2026-12-21', dias: ['2026-12-21'] };
    siSeAbrio(ABIERTA, v);
    acciones.abrirSemanaAction.mockResolvedValue(no(YA_LO_VE_LA_SEMANA));
    await alAbrirSemana(CERRADA, V, v);
    expect(pasos).toEqual(['refrescar', `error: ${YA_LO_VE_LA_SEMANA}`]);
  });
  it('el servidor dice por qué no: tal cual, y vuelve a leer; si no dice nada útil, la frase de la pantalla', async () => {
    const { v, pasos } = pantalla();
    acciones.abrirSemanaAction.mockResolvedValueOnce(no('Esa semana aún no tiene clases.')).mockResolvedValueOnce(no(GENERIC_ERROR));
    await alAbrirSemana(CERRADA, V, v);
    await alAbrirSemana(CERRADA, V, v);
    expect(pasos).toEqual(['refrescar', 'error: Esa semana aún no tiene clases.', `error: ${SIN_RED}`]);
  });
});
