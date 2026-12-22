import { DrizzleQueryError } from 'drizzle-orm';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/session', () => ({ requireMember: vi.fn(), requirePanelSession: vi.fn() }));
vi.mock('@/lib/view-as', () => ({ assertWritable: vi.fn() }));

import { toActionError } from '@/lib/action-result';
import { CambioMientrasError, MIENTRAS_LO_VEIAS } from '@/lib/ajustes/marca';
import { CajaError, TEXTO_CAJA } from '@/lib/caja/errores';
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

describe('toActionError con un error de Caja (3c)', () => {
  it('lleva el código y, si viene, cómo está la venta ahora; sin ella no agrega el campo', () => {
    const actual = { saleId: 'v1', estado: 'corregida' };
    expect(toActionError(new CajaError('CAMBIO', { actual }))).toEqual({ ok: false, message: TEXTO_CAJA.CAMBIO, field: undefined, code: 'CAMBIO', actual });
    const usado = toActionError(new CajaError('YA_USADO', { mensaje: 'Ya usó 3 clases.' }));
    expect(usado).toMatchObject({ ok: false, message: 'Ya usó 3 clases.', code: 'YA_USADO' });
    expect(usado).not.toHaveProperty('actual');
  });
});

describe('toActionError no manda al registro los parámetros de la consulta (casos de Fable del panel, 17)', () => {
  it('solo el tipo, el código y el SQL sin parámetros', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      const pg = Object.assign(new Error('invalid byte sequence for encoding "UTF8": 0x00'), { code: '22021' });
      // Uno de verdad: en drizzle-orm 0.45 su `name` es «Error» y solo el constructor dice qué es.
      const drizzle = new DrizzleQueryError('update "class_session" set "staff_note" = $1', ['Ana embarazada', 'cuidar abdomen'], pg);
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
      toActionError(new DrizzleQueryError('select 1', ['Ana Pérez'], pg));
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

describe('toActionError con «Alguien cambió esto mientras lo veías.» (plan de la 2b, decisión 13)', () => {
  it('lleva lo nuevo en `actual`, para que la pantalla vuelva a pintar la pieza', () => {
    const r = toActionError(new CambioMientrasError({ abreDias: 9, marca: 'm2' }));
    expect(r).toMatchObject({ ok: false, code: 'conflict', message: MIENTRAS_LO_VEIAS });
    expect(r.actual).toEqual({ abreDias: 9, marca: 'm2' });
  });
  it('los demás choques y errores no lo traen', () => {
    expect(toActionError(new ConflictError())).not.toHaveProperty('actual');
    expect(toActionError(new UserFacingError('Revisa los datos.'))).not.toHaveProperty('actual');
  });
});
