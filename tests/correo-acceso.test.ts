import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Db } from '@/db';
import { DE_FONDO, ESPERANDO, mandarAcceso, turnoDeCodigo } from '@/lib/email/acceso';
import { anotarRespuesta, salidaDeCorreo } from '@/lib/email/cupo';
import { AlreadySentError, type EmailMessage } from '@/lib/email/drivers';
import { ResendError } from '@/lib/email/fallas';
import { createTestDb } from './helpers/db';

const emailSpy = vi.hoisted(() => vi.fn(async (msg: EmailMessage) => { void msg; }));
vi.mock('@/lib/email', () => ({ sendEmail: emailSpy }));

const MSG: EmailMessage = { to: 'sofia@prueba.mx', subject: 'Tu código', text: '123456', html: '<p>123456</p>' };
const caido = () => new ResendError(503, 'internal_server_error', 'caído');
const sinCupo = () => new ResendError(429, 'daily_quota_exceeded', 'cupo');

let db: Db;
let dormir: ReturnType<typeof vi.fn<(ms: number) => Promise<void>>>;
beforeEach(async () => {
  db = await createTestDb();
  dormir = vi.fn(async (ms: number) => { void ms; });
  emailSpy.mockReset();
  emailSpy.mockImplementation(async () => undefined);
});
const mandar = (opts: Parameters<typeof mandarAcceso>[2] = {}) => mandarAcceso(db, MSG, { dormir, ...opts });
const llaves = () => emailSpy.mock.calls.map(([m]) => m.idempotencyKey);

describe('mandar un código o un enlace', () => {
  it('si sale a la primera, una vez y sin esperar', async () => {
    await mandar();
    expect(emailSpy).toHaveBeenCalledTimes(1);
    expect(emailSpy.mock.calls[0][0]).toMatchObject(MSG);
    expect(dormir).not.toHaveBeenCalled();
  });

  it('una falla pasajera se reintenta con la misma llave y el mismo cuerpo; otro correo lleva otra llave', async () => {
    emailSpy.mockRejectedValueOnce(caido()).mockRejectedValueOnce(caido());
    await mandar();
    expect(dormir.mock.calls.flat()).toEqual([2_000, 8_000]);
    expect(llaves()[0]).toMatch(/^acceso-[0-9a-f-]{36}$/);
    expect(emailSpy.mock.calls[1]).toEqual(emailSpy.mock.calls[0]);
    expect(emailSpy.mock.calls[2]).toEqual(emailSpy.mock.calls[0]);
    await mandar();
    expect(new Set(llaves()).size).toBe(2);
    expect(await salidaDeCorreo(db, new Date())).toEqual({ sale: true });
  });

  it('las demás fallas se lanzan de una vez y no se anotan aquí (lo hace sendEmail)', async () => {
    for (const err of [sinCupo(), new ResendError(403, 'validation_error', 'dominio'), new ResendError(422, 'validation_error', 'mal escrito'), new Error('otra')]) {
      emailSpy.mockClear();
      emailSpy.mockRejectedValueOnce(err);
      await expect(mandar()).rejects.toBe(err);
      expect(emailSpy).toHaveBeenCalledTimes(1);
    }
    expect(await salidaDeCorreo(db, new Date())).toEqual({ sale: true });
  });

  it('si esa llave ya salió, cuenta como mandado', async () => {
    emailSpy.mockRejectedValueOnce(caido()).mockRejectedValueOnce(new AlreadySentError());
    await expect(mandar()).resolves.toBeUndefined();
    expect(emailSpy).toHaveBeenCalledTimes(2);
  });

  it('si ningún intento sale, lanza el último error y queda anotado que los correos no están saliendo', async () => {
    const errores = [caido(), caido(), caido(), caido()];
    for (const e of errores) emailSpy.mockRejectedValueOnce(e);
    await expect(mandar()).rejects.toBe(errores[3]);
    expect(dormir.mock.calls.flat()).toEqual([...DE_FONDO.esperas]);
    expect(await salidaDeCorreo(db, new Date())).toMatchObject({ sale: false, motivo: 'falla' });
  });

  it('si mientras tanto salió otro correo, no se anota: los demás sí están saliendo', async () => {
    emailSpy.mockRejectedValue(caido());
    dormir.mockImplementationOnce(async () => anotarRespuesta(db, { a: new Date(Date.now() + 1), usados: 5, falla: null }));
    await expect(mandar()).rejects.toThrow();
    expect(emailSpy).toHaveBeenCalledTimes(4);
    expect(await salidaDeCorreo(db, new Date())).toEqual({ sale: true });
  });

  it.each([
    ['Resend no contestó', () => new DOMException('tardó', 'TimeoutError'), true],
    ['no se pudo conectar a tiempo', () => new TypeError('fetch failed', { cause: { code: 'UND_ERR_CONNECT_TIMEOUT' } }), true],
    ['Resend contestó que no', caido, false],
  ])('con la persona esperando y un solo intento: %s', async (_que, err, sale) => {
    emailSpy.mockRejectedValue(err());
    const ahora = Date.now();
    const reloj = vi.spyOn(Date, 'now').mockReturnValueOnce(ahora).mockReturnValue(ahora + 15_000);
    await expect(mandar(ESPERANDO)).rejects.toThrow();
    reloj.mockRestore();
    expect(emailSpy).toHaveBeenCalledTimes(1);
    expect((await salidaDeCorreo(db, new Date())).sale).toBe(sale);
  });

  it('con la persona esperando y dos intentos sin respuesta, sí se anota', async () => {
    emailSpy.mockRejectedValue(new DOMException('tardó', 'TimeoutError'));
    await expect(mandar(ESPERANDO)).rejects.toThrow();
    expect(await salidaDeCorreo(db, new Date())).toMatchObject({ sale: false, motivo: 'falla' });
  });

  it('un error de la base al anotarlo no tapa el del correo, y al registro no va el mensaje', async () => {
    const err = new ResendError(503, null, 'no salió a sofia@prueba.mx');
    emailSpy.mockRejectedValue(err);
    const rota = { insert: () => { throw new Error('la base: sofia@prueba.mx'); } } as unknown as Db;
    const registro = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await expect(mandarAcceso(rota, MSG, { dormir })).rejects.toBe(err);
    const escrito = registro.mock.calls.flat().map(String).join(' ');
    registro.mockRestore();
    expect(escrito).toContain('[correo]');
    expect(escrito).not.toContain('sofia@prueba.mx');
  });

  it('si ya no hace falta, deja de intentar sin error y sin anotar la falla', async () => {
    emailSpy.mockRejectedValue(caido());
    await expect(mandar({ sigue: () => emailSpy.mock.calls.length < 2 })).resolves.toBeUndefined();
    expect(emailSpy).toHaveBeenCalledTimes(2);
    expect(await salidaDeCorreo(db, new Date())).toEqual({ sale: true });
  });

  describe('avisa solo cuando es seguro que no salió', () => {
    const siNoSalio = vi.fn(async () => undefined);
    const sinRespuesta = () => Object.assign(new Error('timeout'), { name: 'TimeoutError' });
    beforeEach(() => void siNoSalio.mockReset());

    it('Resend contestó que no, a la primera o a cada reintento: una vez', async () => {
      emailSpy.mockRejectedValueOnce(sinCupo());
      await expect(mandar({ siNoSalio })).rejects.toBeInstanceOf(ResendError);
      expect(siNoSalio).toHaveBeenCalledTimes(1);
      emailSpy.mockRejectedValue(caido());
      await expect(mandar({ siNoSalio })).rejects.toBeInstanceOf(ResendError);
      expect(siNoSalio).toHaveBeenCalledTimes(2);
    });

    it('si salió, ya había salido o algún intento se quedó sin respuesta, no', async () => {
      await mandar({ siNoSalio });
      emailSpy.mockRejectedValueOnce(new AlreadySentError());
      await mandar({ siNoSalio });
      emailSpy.mockRejectedValueOnce(sinRespuesta()).mockRejectedValueOnce(sinCupo());
      await expect(mandar({ siNoSalio })).rejects.toBeInstanceOf(ResendError);
      // Contestó un intermediario, no Resend.
      for (const estado of [500, 504, 522]) {
        emailSpy.mockRejectedValue(new ResendError(estado, null, '<html>'));
        await expect(mandar({ siNoSalio })).rejects.toBeInstanceOf(ResendError);
      }
      expect(siNoSalio).not.toHaveBeenCalled();
    });

    it('si se detuvo sin mandarlo, también; y si lo que se hace entonces falla, se lanza el error del correo', async () => {
      await mandar({ siNoSalio, sigue: () => false });
      expect(siNoSalio).toHaveBeenCalledTimes(1);
      expect(emailSpy).not.toHaveBeenCalled();
      const registro = vi.spyOn(console, 'error').mockImplementation(() => undefined);
      emailSpy.mockRejectedValueOnce(sinCupo());
      await expect(mandar({ siNoSalio: () => Promise.reject(new Error('base')) })).rejects.toBeInstanceOf(ResendError);
      expect(registro).toHaveBeenCalledTimes(1);
      registro.mockRestore();
    });
  });

  it('con la persona esperando: un reintento, y ninguno si ya pasaron 5 segundos', async () => {
    emailSpy.mockRejectedValue(caido());
    await expect(mandar(ESPERANDO)).rejects.toThrow();
    expect(dormir.mock.calls.flat()).toEqual([1_500]);
    expect(emailSpy).toHaveBeenCalledTimes(2);

    emailSpy.mockClear();
    const ahora = Date.now();
    const reloj = vi.spyOn(Date, 'now').mockReturnValueOnce(ahora).mockReturnValue(ahora + 5_000);
    await expect(mandar(ESPERANDO)).rejects.toThrow();
    reloj.mockRestore();
    expect(emailSpy).toHaveBeenCalledTimes(1);
  });

  it('el de fondo cabe entero en su presupuesto aunque Resend no conteste', () => {
    const peor = DE_FONDO.esperas.reduce((a, b) => a + b, 0) + DE_FONDO.esperas.length * 15_000;
    expect(peor).toBeLessThan(DE_FONDO.presupuestoMs);
  });
});

describe('el turno de un código', () => {
  it('pedir otro para el mismo correo y tipo detiene al anterior; otro correo u otro tipo, no', () => {
    const uno = turnoDeCodigo('sign-in', 'Sofia@Prueba.mx');
    const deOtra = turnoDeCodigo('sign-in', 'ana@prueba.mx');
    const otroTipo = turnoDeCodigo('forget-password', 'sofia@prueba.mx');
    expect(uno.sigue()).toBe(true);
    const dos = turnoDeCodigo('sign-in', 'sofia@prueba.mx');
    expect([uno, dos, deOtra, otroTipo].map((t) => t.sigue())).toEqual([false, true, true, true]);
    // El viejo termina después: no se lleva el turno del nuevo.
    uno.termina();
    expect(dos.sigue()).toBe(true);
    dos.termina();
    expect(dos.sigue()).toBe(false);
    deOtra.termina();
    otroTipo.termina();
  });
});
