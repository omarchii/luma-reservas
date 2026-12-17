import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ALGUIEN_RESERVO_NO_SE_CIERRA, YA_EMPEZO_LA_CLASE, YA_LO_VEN } from '@/lib/booking/textos-abrir';
import { GENERIC_ERROR } from '@/lib/messages';
import { alTocarLaClase, noSeGuardoClaseSola, noSeGuardoClaseSolaEl, seAbreSola, textoListoClaseSola } from '@/lib/panel/clases/clase-sola';

const abrirClaseSolaAction = vi.hoisted(() => vi.fn());
const cerrarClaseSolaAction = vi.hoisted(() => vi.fn());
vi.mock('@/app/panel/clases/actions', () => ({ abrirClaseSolaAction, cerrarClaseSolaAction }));
const { alConfirmarClaseSola } = await import('@/app/panel/clases/guardar-clase-sola');

/* Abrir y volver a cerrar una sola clase desde Clases (crítica 1, F1; dibujo, vuelta 2). */

const n = (s: string) => s.replaceAll('\u00a0', ' ');
const C = { id: 'k1', dia: '2026-12-17', time: '18:00' };
const enPie = { status: 'programada', abiertaSola: false, cerrable: false };

describe('qué hace tocar la clase', () => {
  it('quien abre días, en un día sin abrir: abrir o cerrar; si no, entra como siempre', () => {
    expect(alTocarLaClase(enPie, true, true)).toBe('abrir');
    expect(alTocarLaClase({ ...enPie, abiertaSola: true, cerrable: true }, true, true)).toBe('cerrar');
    // Abierta sola y con alguien: entra, y ahí se cancela como siempre (vuelta 2, punto 4).
    expect(alTocarLaClase({ ...enPie, abiertaSola: true, cerrable: false }, true, true)).toBe('entrar');
    expect(alTocarLaClase(enPie, false, true)).toBe('entrar');
    expect(alTocarLaClase(enPie, true, false)).toBe('entrar');
    expect(alTocarLaClase({ ...enPie, status: 'cancelada' }, true, true)).toBe('entrar');
  });
});

describe('lo que dice', () => {
  it('el «Listo», sin partir la hora', () => {
    expect(n(textoListoClaseSola('abrir-clase', C))).toBe('Listo. Ya pueden reservar el jueves 17 a las 6:00 PM.');
    expect(n(textoListoClaseSola('cerrar-clase', C))).toBe('Listo. Se cerró la clase del jueves 17 a las 6:00 PM.');
    expect(textoListoClaseSola('abrir-clase', C)).toContain('las\u00a06:00\u00a0PM');
  });
  it('cuándo se abre con su día', () => {
    expect(seAbreSola('2026-12-17', { hoy: '2026-12-09', vistaHasta: '2026-12-16' })).toBe('Se abre sola el jueves 10.');
  });
  it('el error: lo del servidor; sin red o sin detalle, el del dibujo; en un aviso, de qué clase era', () => {
    expect(noSeGuardoClaseSola('abrir-clase', null)).toBe('No se pudo abrir. Revisa tu internet y vuelve a intentar.');
    expect(noSeGuardoClaseSola('cerrar-clase', { message: GENERIC_ERROR })).toBe('No se pudo cerrar. Revisa tu internet y vuelve a intentar.');
    expect(noSeGuardoClaseSola('cerrar-clase', { message: ALGUIEN_RESERVO_NO_SE_CIERRA })).toBe(ALGUIEN_RESERVO_NO_SE_CIERRA);
    expect(n(noSeGuardoClaseSolaEl('cerrar-clase', C, null))).toBe('No se pudo cerrar la clase del jueves 17 a las 6:00 PM. Revisa tu internet y vuelve a intentar.');
  });
});

function pantalla() {
  const pasos: string[] = [];
  const estado = { aLaVista: true };
  return {
    pasos,
    estado,
    v: {
      ocupada: { current: false },
      aLaVista: () => estado.aLaVista,
      listo: (t: string) => pasos.push(`listo: ${n(t)}`),
      aviso: (t: string) => pasos.push(`aviso: ${n(t)}`),
      error: (t: string) => pasos.push(`error: ${t}`),
      gano: () => pasos.push('gano'),
      refrescar: () => pasos.push('refrescar'),
      cerrar: () => pasos.push('cerrar'),
    },
  };
}
const ok = { ok: true, data: { yaEstaba: false } };
beforeEach(() => {
  abrirClaseSolaAction.mockReset();
  cerrarClaseSolaAction.mockReset();
});

describe('guardar', () => {
  it('abre: «Listo» y cierra; dos toques piden una vez', async () => {
    const { v, pasos } = pantalla();
    abrirClaseSolaAction.mockResolvedValue(ok);
    await Promise.all([alConfirmarClaseSola('abrir-clase', C, v), alConfirmarClaseSola('abrir-clase', C, v)]);
    expect(abrirClaseSolaAction).toHaveBeenCalledTimes(1);
    expect(abrirClaseSolaAction).toHaveBeenCalledWith({ classId: 'k1' });
    expect(pasos).toEqual(['listo: Listo. Ya pueden reservar el jueves 17 a las 6:00 PM.', 'cerrar']);
  });
  it('sin respuesta: el error y se puede volver a intentar; si ya estaba abierta, el servidor contesta bien', async () => {
    const { v, pasos } = pantalla();
    abrirClaseSolaAction.mockRejectedValueOnce(new TypeError('Failed to fetch')).mockResolvedValueOnce({ ok: true, data: { yaEstaba: true } });
    await alConfirmarClaseSola('abrir-clase', C, v);
    expect(pasos.splice(0)).toEqual(['refrescar', 'error: No se pudo abrir. Revisa tu internet y vuelve a intentar.']);
    await alConfirmarClaseSola('abrir-clase', C, v);
    expect(pasos).toEqual(['listo: Listo. Ya pueden reservar el jueves 17 a las 6:00 PM.', 'cerrar']);
  });
  it('alguien reservó mientras tanto: el error y el botón pasa a «Ver la clase»', async () => {
    const { v, pasos } = pantalla();
    cerrarClaseSolaAction.mockResolvedValue({ ok: false, message: ALGUIEN_RESERVO_NO_SE_CIERRA });
    await alConfirmarClaseSola('cerrar-clase', C, v);
    expect(pasos).toEqual(['refrescar', 'gano', `error: ${ALGUIEN_RESERVO_NO_SE_CIERRA}`]);
  });
  it.each([YA_LO_VEN, YA_EMPEZO_LA_CLASE])('ya no se puede cerrar («%s»): el error y el botón pasa a «Ver la clase»', async (message) => {
    const { v, pasos } = pantalla();
    cerrarClaseSolaAction.mockResolvedValue({ ok: false, message });
    await alConfirmarClaseSola('cerrar-clase', C, v);
    expect(pasos).toEqual(['refrescar', 'gano', `error: ${message}`]);
  });
  it.each([YA_LO_VEN, YA_EMPEZO_LA_CLASE])('ya no se puede abrir («%s»): el error y el botón pasa a «Ver la clase»', async (message) => {
    const { v, pasos } = pantalla();
    abrirClaseSolaAction.mockResolvedValue({ ok: false, message });
    await alConfirmarClaseSola('abrir-clase', C, v);
    expect(pasos).toEqual(['refrescar', 'gano', `error: ${message}`]);
  });
  it('ya estaba cancelada al abrir: el error y se queda «Abrir esta clase»', async () => {
    const { v, pasos } = pantalla();
    abrirClaseSolaAction.mockResolvedValue({ ok: false, message: 'Esta clase ya estaba cancelada.' });
    await alConfirmarClaseSola('abrir-clase', C, v);
    expect(pasos).toEqual(['refrescar', 'error: Esta clase ya estaba cancelada.']);
  });
  it('otro error del servidor al cerrar: el error y se queda «Cerrar esta clase»', async () => {
    const { v, pasos } = pantalla();
    cerrarClaseSolaAction.mockResolvedValue({ ok: false, message: 'Esa clase ya no está en el horario.' });
    await alConfirmarClaseSola('cerrar-clase', C, v);
    expect(pasos).toEqual(['refrescar', 'error: Esa clase ya no está en el horario.']);
  });
  it('se cerró la hoja mientras guardaba: el resultado en un aviso', async () => {
    const { v, pasos, estado } = pantalla();
    cerrarClaseSolaAction.mockImplementation(async () => {
      estado.aLaVista = false;
      return { ok: false, message: ALGUIEN_RESERVO_NO_SE_CIERRA };
    });
    await alConfirmarClaseSola('cerrar-clase', C, v);
    expect(pasos).toEqual(['refrescar', `aviso: No se pudo cerrar la clase del jueves 17 a las 6:00 PM. ${ALGUIEN_RESERVO_NO_SE_CIERRA}`]);
  });
});
