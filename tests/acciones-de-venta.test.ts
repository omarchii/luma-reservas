import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ACCIONES_DE_VENTA, toActionError } from '@/lib/action-result';
import { GENERIC_ERROR } from '@/lib/messages';
import { UserFacingError } from '@/lib/errors';

vi.mock('server-only', () => ({}));
vi.mock('@/lib/session', () => ({}));

/* Una venta que falla en el panel cuenta como importante en los avisos por correo (decidido por el usuario, 2026-12-22). */

const PANEL = join(process.cwd(), 'src/app/panel');
/** Lo que vende o cobra (los últimos tres, de la Caja del 3c): la acción que lo llame tiene que estar en la lista. */
const VENDE = /\b(venderPaquete|darDeAltaConPaquete|recibirAlumna|anularVenta|cambiarVenta|corregirPago)\b/;

/** Cada acción que guarda: su nombre y lo que corre. */
function acciones(): { nombre: string; cuerpo: string }[] {
  return readdirSync(PANEL, { recursive: true, encoding: 'utf8' })
    .filter((f) => /\.tsx?$/.test(f))
    .flatMap((f) => readFileSync(join(PANEL, f), 'utf8').split(/(?=runEquipoAction\()/).slice(1))
    .flatMap((t) => {
      const m = /,\s*'(\w+Action)',?\s*\)/.exec(t);
      return m ? [{ nombre: m[1], cuerpo: t.slice(0, m.index) }] : [];
    });
}

afterEach(() => vi.restoreAllMocks());

describe('las acciones que venden', () => {
  it('toda acción del panel que vende está en la lista, y la lista no trae de más', () => {
    const venden = acciones().filter((a) => VENDE.test(a.cuerpo)).map((a) => a.nombre);
    expect(venden.length).toBeGreaterThan(0);
    expect(venden.sort()).toEqual([...ACCIONES_DE_VENTA].sort());
  });
  it('si fallan, el registro dice que era una venta; lo que ve la persona es lo mismo de siempre', () => {
    const registro = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(toActionError(new Error('Ana López'), 'venderPaqueteAction')).toEqual({ ok: false, message: GENERIC_ERROR });
    expect(toActionError(new Error('x'), 'corregirDatosAction')).toEqual({ ok: false, message: GENERIC_ERROR });
    expect(toActionError(new Error('x'))).toEqual({ ok: false, message: GENERIC_ERROR });
    expect(registro.mock.calls).toEqual([
      ['Error en una acción de venta', { error: 'Error' }],
      ['Error en una acción', { error: 'Error' }],
      ['Error en una acción', { error: 'Error' }],
    ]);
  });
  it('un «no se puede» que se le explica a la persona no se anota, tampoco en una venta', () => {
    const registro = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(toActionError(new UserFacingError('Ya la tomó.'), 'venderPaqueteAction')).toMatchObject({ message: 'Ya la tomó.' });
    expect(registro).not.toHaveBeenCalled();
  });
});
