import { describe, expect, it } from 'vitest';
import { at } from './helpers/booking';
import { acceso, type Equipo } from '@/lib/equipo/acceso';
import type { PermissionKey } from '@/lib/permissions/catalog';

const RULES = { listaAbreMinutos: 30 };
const cls = { coachId: 'jose', localDate: '2026-12-09', startsAt: at('2026-12-09', '08:00'), durationMinutes: 50, status: 'programada', closedAt: null };
const quien = (perms: PermissionKey[], coachId: string | null = null): Equipo => ({ id: 'u', name: 'X', permissions: new Set(perms), coachId });
const GERENCIA = quien(['clases.ver_todas', 'lista.pasar', 'lista.corregir', 'salud.ver_todas', 'clases.nota', 'reservas.alumnas', 'pausas.contestar', 'clases.cancelar', 'clases.mover', 'clases.coach']);
const RECEPCION = quien(['clases.ver_todas', 'clases.nota', 'reservas.alumnas', 'pausas.contestar']);
const JOSE = quien(['clases.ver_propias', 'lista.pasar', 'salud.ver_propias', 'clases.nota'], 'jose');
const OTRA = quien(['clases.ver_propias', 'lista.pasar', 'salud.ver_propias', 'clases.nota'], 'mary');

describe('acceso a una clase', () => {
  it('la coach ve solo las suyas; Recepción y Gerencia, todas', () => {
    const now = at('2026-12-09', '07:00');
    expect(acceso(JOSE, cls, now, RULES).ver).toBe(true);
    expect(acceso(OTRA, cls, now, RULES)).toMatchObject({ ver: false, pasarLista: false, salud: false, nota: false });
    expect(acceso(RECEPCION, cls, now, RULES).ver).toBe(true);
    expect(acceso(GERENCIA, cls, now, RULES).ver).toBe(true);
  });

  it('la coach pasa lista desde 30 minutos antes y hasta que acaba el día; Recepción nunca', () => {
    expect(acceso(JOSE, cls, at('2026-12-09', '07:29'), RULES).pasarLista).toBe(false);
    expect(acceso(JOSE, cls, at('2026-12-09', '07:30'), RULES).pasarLista).toBe(true);
    expect(acceso(JOSE, cls, at('2026-12-09', '23:59'), RULES).pasarLista).toBe(true);
    expect(acceso(JOSE, cls, at('2026-12-10', '00:00'), RULES).pasarLista).toBe(false);
    expect(acceso(RECEPCION, cls, at('2026-12-09', '08:10'), RULES)).toMatchObject({ pasarLista: false, corregirLista: false });
  });

  it('Gerencia corrige solo cuando la clase terminó; en la clase de otra no pasa lista', () => {
    expect(acceso(GERENCIA, cls, at('2026-12-09', '08:49'), RULES).corregirLista).toBe(false);
    expect(acceso(GERENCIA, cls, at('2026-12-09', '08:50'), RULES).corregirLista).toBe(true);
    expect(acceso(GERENCIA, cls, at('2026-12-20', '10:00'), RULES).corregirLista).toBe(true);
    expect(acceso(GERENCIA, cls, at('2026-12-09', '08:00'), RULES).pasarLista).toBe(false);
  });

  it('una Gerencia que da la clase pasa lista en ella (decisión 12)', () => {
    const ross = { ...GERENCIA, coachId: 'jose' };
    expect(acceso(ross, cls, at('2026-12-09', '07:30'), RULES).pasarLista).toBe(true);
  });

  it('salud: Gerencia en todas, la coach solo en las suyas; Recepción no', () => {
    const now = at('2026-12-09', '07:00');
    expect(acceso(GERENCIA, cls, now, RULES).salud).toBe(true);
    expect(acceso(JOSE, cls, now, RULES).salud).toBe(true);
    expect(acceso(RECEPCION, cls, now, RULES).salud).toBe(false);
  });

  it('salud: una coach a la que se le dio «Ver todas las clases» no ve la salud de las que no da', () => {
    const mary = quien(['clases.ver_todas', 'clases.ver_propias', 'salud.ver_propias'], 'mary');
    expect(acceso(mary, cls, at('2026-12-09', '07:00'), RULES)).toMatchObject({ ver: true, esSuya: false, salud: false });
  });

  it('cancelar, mover, cambiar la coach y reservar: cada uno con su permiso, antes de que termine y si sigue en pie', () => {
    expect(acceso(GERENCIA, cls, at('2026-12-09', '07:00'), RULES)).toMatchObject({ cancelar: true, mover: true, cambiarCoach: true, reservar: true });
    expect(acceso(RECEPCION, cls, at('2026-12-09', '07:00'), RULES)).toMatchObject({ cancelar: false, mover: false, cambiarCoach: false, reservar: true });
    expect(acceso(quien(['clases.ver_todas', 'clases.coach']), cls, at('2026-12-09', '07:00'), RULES)).toMatchObject({ cancelar: false, mover: false, cambiarCoach: true });
    expect(acceso(GERENCIA, cls, at('2026-12-09', '08:50'), RULES)).toMatchObject({ cancelar: false, mover: false, cambiarCoach: false, reservar: false });
    expect(acceso(GERENCIA, { ...cls, status: 'cancelada' }, at('2026-12-09', '07:00'), RULES)).toMatchObject({
      ver: true, cancelar: false, mover: false, cambiarCoach: false, reservar: false, nota: false, pasarLista: false,
    });
  });

  it('a quién no le llegó: Gerencia y Recepción; la coach no', () => {
    const now = at('2026-12-09', '07:00');
    expect(acceso(GERENCIA, cls, now, RULES).entrega).toBe(true);
    expect(acceso(RECEPCION, cls, now, RULES).entrega).toBe(true);
    expect(acceso(JOSE, cls, now, RULES).entrega).toBe(false);
  });

  it('sin ficha ligada, «Ver sus clases» no enseña nada', () => {
    expect(acceso(quien(['clases.ver_propias', 'lista.pasar']), cls, at('2026-12-09', '08:00'), RULES).ver).toBe(false);
  });
});
