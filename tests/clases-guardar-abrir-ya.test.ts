import { beforeEach, describe, expect, it, vi } from 'vitest';
import { YA_LO_VEN } from '@/lib/booking/textos-abrir';
import { GENERIC_ERROR } from '@/lib/messages';

const abrirDiaAction = vi.hoisted(() => vi.fn());
vi.mock('@/app/panel/clases/actions', () => ({ abrirDiaAction }));
const { alConfirmarAbrirYa, focoPerdido, ligaDeClase, llevarFocoAlDia } = await import('@/app/panel/clases/guardar-abrir-ya');

const DIA = '2026-12-17';
const LISTO = 'Listo. Las alumnas ya pueden reservar hasta el jueves 17.';
const ARMADO = 'Ese día aún no tiene clases: se arman hasta el 14 dic.';
const ok = { ok: true, data: { dias: [DIA] } };
const no = (message: string) => ({ ok: false, message });
const sinRespuesta = () => Promise.reject(new TypeError('Failed to fetch'));

/** La pantalla de mentira: lo que hizo, en orden. */
function pantalla() {
  const pasos: string[] = [];
  const estado = { aLaVista: true };
  return {
    pasos,
    estado,
    v: {
      ocupada: { current: false },
      perdidas: { current: new Set<boolean>() },
      aLaVista: () => estado.aLaVista,
      listo: (t: string) => pasos.push(`listo: ${t}`),
      aviso: (t: string) => pasos.push(`aviso: ${t}`),
      error: (t: string) => pasos.push(`error: ${t}`),
      refrescar: () => pasos.push('refrescar'),
      cerrar: () => pasos.push('cerrar'),
    },
  };
}
beforeEach(() => void abrirDiaAction.mockReset());

describe('guardar «Abrir ya»', () => {
  it('abre el día con los de antes, lo dice y cierra; el botón ya no se suelta', async () => {
    const { v, pasos } = pantalla();
    abrirDiaAction.mockResolvedValue(ok);
    await alConfirmarAbrirYa(DIA, true, v);
    expect(abrirDiaAction).toHaveBeenCalledWith({ fecha: DIA, conIntermedios: true });
    expect(pasos).toEqual([`listo: ${LISTO}`, 'cerrar']);
    await alConfirmarAbrirYa(DIA, true, v);
    expect(abrirDiaAction).toHaveBeenCalledTimes(1);
  });
  it('dos toques piden una vez', async () => {
    const { v } = pantalla();
    abrirDiaAction.mockResolvedValue(ok);
    await Promise.all([alConfirmarAbrirYa(DIA, true, v), alConfirmarAbrirYa(DIA, true, v)]);
    expect(abrirDiaAction).toHaveBeenCalledTimes(1);
  });
  it('se perdió la respuesta y sí abrió: al reintentar con la misma elección es «Listo», no un error', async () => {
    const { v, pasos } = pantalla();
    abrirDiaAction.mockImplementationOnce(sinRespuesta).mockResolvedValueOnce(no(YA_LO_VEN));
    await alConfirmarAbrirYa(DIA, true, v);
    expect(pasos.splice(0)).toEqual(['refrescar', 'error: No se pudo abrir. Revisa tu internet y vuelve a intentar.']);
    await alConfirmarAbrirYa(DIA, true, v);
    expect(pasos).toEqual([`listo: ${LISTO}`, 'refrescar', 'cerrar']);
  });
  it('perdido con «Solo», reintento con «Solo»: «Listo» de ese día', async () => {
    const { v, pasos } = pantalla();
    abrirDiaAction.mockImplementationOnce(sinRespuesta).mockResolvedValueOnce(no(YA_LO_VEN));
    await alConfirmarAbrirYa(DIA, false, v);
    pasos.length = 0;
    await alConfirmarAbrirYa(DIA, false, v);
    expect(pasos).toEqual(['listo: Listo. Las alumnas ya pueden reservar el jueves 17.', 'refrescar', 'cerrar']);
  });
  it('perdido con «Solo» y luego «Desde»: que ya lo vean no quiere decir que se abrieron los de antes', async () => {
    const { v, pasos } = pantalla();
    abrirDiaAction.mockImplementationOnce(sinRespuesta).mockResolvedValueOnce(no(YA_LO_VEN));
    await alConfirmarAbrirYa(DIA, false, v);
    pasos.length = 0;
    await alConfirmarAbrirYa(DIA, true, v);
    expect(pasos).toEqual(['refrescar', `error: ${YA_LO_VEN}`]);
    expect(v.ocupada.current).toBe(false);
  });
  it('perdidos con las dos elecciones: ninguna respuesta de que ya lo ven se toma por suya', async () => {
    const { v, pasos } = pantalla();
    abrirDiaAction.mockImplementationOnce(sinRespuesta).mockImplementationOnce(sinRespuesta).mockResolvedValueOnce(no(YA_LO_VEN));
    await alConfirmarAbrirYa(DIA, true, v);
    await alConfirmarAbrirYa(DIA, false, v);
    pasos.length = 0;
    await alConfirmarAbrirYa(DIA, true, v);
    expect(pasos).toEqual(['refrescar', `error: ${YA_LO_VEN}`]);
  });
  it('sin un intento perdido, que ya lo vean es de alguien más: se dice y la pantalla de atrás se pone al día', async () => {
    const { v, pasos } = pantalla();
    abrirDiaAction.mockResolvedValue(no(YA_LO_VEN));
    await alConfirmarAbrirYa(DIA, true, v);
    expect(pasos).toEqual(['refrescar', `error: ${YA_LO_VEN}`]);
    expect(v.ocupada.current).toBe(false);
  });
  it('un intento perdido no tapa otro rechazo: sale lo que dice el servidor', async () => {
    const { v, pasos } = pantalla();
    abrirDiaAction.mockImplementationOnce(sinRespuesta).mockResolvedValueOnce(no(ARMADO));
    await alConfirmarAbrirYa(DIA, true, v);
    pasos.length = 0;
    await alConfirmarAbrirYa(DIA, true, v);
    expect(pasos).toEqual(['refrescar', `error: ${ARMADO}`]);
  });
  it('una falla del servidor que no dice qué pasó, con la frase de la hoja', async () => {
    const { v, pasos } = pantalla();
    abrirDiaAction.mockResolvedValue(no(GENERIC_ERROR));
    await alConfirmarAbrirYa(DIA, true, v);
    expect(pasos).toEqual(['error: No se pudo abrir. Revisa tu internet y vuelve a intentar.']);
  });
  it('si la cerraron mientras guardaba, cómo le fue sale en un aviso y no se cierra otra vez', async () => {
    const { v, pasos, estado } = pantalla();
    estado.aLaVista = false;
    abrirDiaAction.mockResolvedValueOnce(no(ARMADO)).mockImplementationOnce(sinRespuesta).mockResolvedValueOnce(no(YA_LO_VEN));
    await alConfirmarAbrirYa(DIA, true, v);
    expect(pasos.splice(0)).toEqual(['refrescar', `aviso: No se pudo abrir el jueves 17. ${ARMADO}`]);
    await alConfirmarAbrirYa(DIA, true, v);
    expect(pasos.splice(0)).toEqual(['refrescar', 'aviso: No se pudo abrir el jueves 17. Revisa tu internet y vuelve a intentar.']);
    await alConfirmarAbrirYa(DIA, true, v);
    expect(pasos).toEqual([`listo: ${LISTO}`, 'refrescar']);
  });
  it('«Solo»: no manda los de antes y el «Listo» dice solo ese día', async () => {
    const { v, pasos } = pantalla();
    abrirDiaAction.mockResolvedValue(ok);
    await alConfirmarAbrirYa(DIA, false, v);
    expect(abrirDiaAction).toHaveBeenCalledWith({ fecha: DIA, conIntermedios: false });
    expect(pasos).toEqual(['listo: Listo. Las alumnas ya pueden reservar el jueves 17.', 'cerrar']);
  });
});

describe('el foco, cuando «Abrir ya» ya no está', () => {
  const liga = (seVe: boolean) => ({ focus: vi.fn(), getClientRects: () => ({ length: seVe ? 1 : 0 }) });
  const doc = (activo: unknown, ligas: unknown[]) => {
    const body = {};
    return { body, activeElement: activo === 'body' ? body : activo, querySelectorAll: vi.fn(() => ligas) } as unknown as Document;
  };
  it('perdido en la página, va a la liga de ese día que se ve', () => {
    const [oculta, vista] = [liga(false), liga(true)];
    const d = doc('body', [oculta, vista]);
    llevarFocoAlDia(d, DIA);
    expect(d.querySelectorAll).toHaveBeenCalledWith(`a[href="/panel/clases?dia=${DIA}"]`);
    expect(vista.focus).toHaveBeenCalledWith({ preventScroll: true });
    expect(oculta.focus).not.toHaveBeenCalled();
  });
  it('si la persona está en otro control, ahí se queda', () => {
    const l = liga(true);
    llevarFocoAlDia(doc({}, [l]), DIA);
    expect(l.focus).not.toHaveBeenCalled();
  });
  it('la liga de una clase que se ve, por su dirección; si aún no llega, ninguna', () => {
    const [oculta, vista] = [liga(false), liga(true)];
    const d = doc('body', [oculta, vista]);
    expect(ligaDeClase(d, DIA, 'abc')).toBe(vista);
    expect(d.querySelectorAll).toHaveBeenCalledWith(`a[href="/panel/clases?dia=${DIA}&clase=abc"]`);
    expect(ligaDeClase(doc('body', [oculta]), DIA, 'abc')).toBeUndefined();
  });
  it('el foco está perdido en la página o sin nadie; en un control, no', () => {
    expect([doc('body', []), doc(null, []), doc({}, [])].map(focoPerdido)).toEqual([true, true, false]);
  });
  it('sin ninguna a la vista, no truena', () => {
    expect(() => llevarFocoAlDia(doc(null, []), DIA)).not.toThrow();
  });
});
