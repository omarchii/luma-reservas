import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/session', () => ({ requireMember: vi.fn(), requirePanelSession: vi.fn() }));
vi.mock('@/lib/view-as', () => ({ assertWritable: vi.fn() }));

import { toActionError } from '@/lib/action-result';
import { ConflictError, UserFacingError } from '@/lib/errors';

describe('toActionError con choque de varios grupos', () => {
  it('lleva las claves que chocaron', () => {
    const r = toActionError(Object.assign(new ConflictError(), { keys: ['redes'] }));
    expect(r).toMatchObject({ ok: false, code: 'conflict', conflictKeys: ['redes'] });
  });
  it('sin claves no agrega el campo', () => {
    expect(toActionError(new ConflictError())).not.toHaveProperty('conflictKeys');
  });
});

describe('toActionError con «ya es tarde» (revisión de la tarea 14)', () => {
  it('lleva el código para que la pantalla vuelva a preguntar con «tarde»', async () => {
    const { CancelChangedError } = await import('@/lib/booking/cancel');
    const r = toActionError(new CancelChangedError(6));
    expect(r).toMatchObject({ ok: false, code: 'ya_es_tarde' });
    expect(r.message).toContain('6 horas');
  });
  it('un error común no lleva código', () => {
    expect(toActionError(new UserFacingError('Revisa los datos.'))).toEqual({ ok: false, message: 'Revisa los datos.', field: undefined, code: undefined });
  });
});

describe('toActionError no manda al registro los parámetros de la consulta (casos de Fable del panel, 17)', () => {
  it('solo el nombre, el código y el mensaje, sin params, de cada error de la cadena', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      const pg = Object.assign(new Error('invalid byte sequence for encoding "UTF8": 0x00'), { code: '22021' });
      const drizzle = Object.assign(new Error('Failed query: update "class_session" set "staff_note" = $1\nparams: Ana embarazada,cuidar abdomen'), {
        name: 'DrizzleQueryError',
        query: 'update "class_session" set "staff_note" = $1',
        params: ['Ana embarazada', 'cuidar abdomen'],
        cause: pg,
      });
      expect(toActionError(drizzle)).toMatchObject({ ok: false });
      const logged = JSON.stringify(log.mock.calls);
      expect(logged).not.toContain('embarazada');
      expect(logged).toContain('DrizzleQueryError');
      expect(logged).toContain('22021');
      // El SQL de Drizzle sí, sin sus parámetros: sus valores van como $1.
      expect(logged).toContain('update \\"class_session\\" set \\"staff_note\\" = $1');
    } finally {
      log.mockRestore();
    }
  });

  it('ni el valor que Postgres pone en su mensaje ni lo que lanza algo que no es un Error (revisión de los arreglos)', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      const pg = Object.assign(new Error('invalid input syntax for type uuid: "Ana Pérez 998 123 4567"'), { code: '22P02' });
      toActionError(Object.assign(new Error('Failed query: select 1'), { name: 'DrizzleQueryError', query: 'select 1', cause: pg }));
      toActionError('Rodilla operada, Ana Pérez');
      toActionError({ message: 'embarazada', name: 'raro' });
      const logged = JSON.stringify(log.mock.calls);
      expect(logged).not.toContain('Ana');
      expect(logged).not.toContain('Rodilla');
      expect(logged).not.toContain('embarazada');
      expect(logged).toContain('22P02');
      expect(logged).toContain('string');
    } finally {
      log.mockRestore();
    }
  });
});
