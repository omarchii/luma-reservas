import { beforeEach, describe, expect, it, vi } from 'vitest';

/*
 * Caso 15, la carrera (T17-4): al pedir el correo nuevo, el servidor dijo que falta el código de hoy (`falta_codigo`), pero
 * cuando la hoja lo pide, otra pestaña ya lo probó (`pedido: false`). La hoja no tiene un estado para eso: pide otra vez el
 * correo nuevo, una vez, y sigue como si no faltara el código.
 */
const acc = vi.hoisted(() => ({ pedir: vi.fn(), deHoy: vi.fn() }));
vi.mock('server-only', () => ({}));
vi.mock('@/app/alumna/_acciones/correo', () => ({
  requestEmailChangeAction: acc.pedir,
  pedirCodigoDeHoyAction: acc.deHoy,
  confirmEmailChangeAction: vi.fn(),
  confirmarCodigoDeHoyAction: vi.fn(),
}));

const { pedirCorreoNuevo } = await import('@/app/alumna/(app)/cuenta/datos/hoja-correo');

const FALTA = { ok: false, message: 'Primero, tu código.', code: 'falta_codigo' } as const;

beforeEach(() => {
  acc.pedir.mockReset();
  acc.deHoy.mockReset();
});

describe('pedir el correo nuevo cuando falta el código de hoy', () => {
  it('otra pestaña ya lo probó: pide el correo nuevo otra vez y sigue al código', async () => {
    acc.pedir.mockResolvedValueOnce(FALTA).mockResolvedValueOnce({ ok: true, data: undefined });
    acc.deHoy.mockResolvedValueOnce({ ok: true, data: { pedido: false } });
    expect(await pedirCorreoNuevo('sofia.nueva@prueba.mx')).toEqual({ result: { ok: true, data: undefined } });
    expect(acc.pedir).toHaveBeenCalledTimes(2);
    expect(acc.pedir).toHaveBeenLastCalledWith({ newEmail: 'sofia.nueva@prueba.mx' });
  });

  it('solo reintenta una vez', async () => {
    acc.pedir.mockResolvedValue(FALTA);
    acc.deHoy.mockResolvedValue({ ok: true, data: { pedido: false } });
    expect(await pedirCorreoNuevo('sofia.nueva@prueba.mx')).toEqual({ result: FALTA });
    expect(acc.pedir).toHaveBeenCalledTimes(2);
    expect(acc.deHoy).toHaveBeenCalledTimes(1);
  });

  it('se pidió el código de hoy: la hoja va a «Primero, tu código.»; si no salió, con su error', async () => {
    acc.pedir.mockResolvedValue(FALTA);
    acc.deHoy.mockResolvedValueOnce({ ok: true, data: { pedido: true } });
    expect(await pedirCorreoNuevo('a@prueba.mx')).toEqual({ falta: 'enviado' });
    acc.deHoy.mockResolvedValueOnce({ ok: false, message: 'Pediste muchos códigos.' });
    expect(await pedirCorreoNuevo('a@prueba.mx')).toEqual({ falta: { falla: 'Pediste muchos códigos.' } });
    expect(acc.pedir).toHaveBeenCalledTimes(2);
  });

  it('sin falta: lo de siempre; sin respuesta, null', async () => {
    acc.pedir.mockResolvedValueOnce({ ok: true, data: undefined });
    expect(await pedirCorreoNuevo('a@prueba.mx')).toEqual({ result: { ok: true, data: undefined } });
    acc.pedir.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    expect(await pedirCorreoNuevo('a@prueba.mx')).toEqual({ result: null });
    expect(acc.deHoy).not.toHaveBeenCalled();
  });
});
