import { describe, expect, it } from 'vitest';
import { at } from './helpers/booking';
import { acceso, termino, type Equipo } from '@/lib/equipo/acceso';
import type { PermissionKey } from '@/lib/permissions/catalog';

const RULES = { listaAbreMinutos: 30, saludDiasAtras: 2, cierraMinutos: 0 };
const cls = { coachId: 'jose', localDate: '2026-12-09', startsAt: at('2026-12-09', '08:00'), durationMinutes: 50, status: 'programada', closedAt: null };
const quien = (perms: PermissionKey[], coachId: string | null = null): Equipo => ({ id: 'u', name: 'X', permissions: new Set(perms), coachId, role: null });
const GERENCIA = quien(['clases.ver_todas', 'lista.pasar', 'lista.corregir', 'salud.ver_todas', 'clases.nota', 'clases.nota_todas', 'reservas.alumnas', 'pausas.contestar', 'clases.cancelar', 'clases.mover', 'clases.coach']);
const RECEPCION = quien(['clases.ver_todas', 'clases.nota', 'clases.nota_todas', 'reservas.alumnas', 'pausas.contestar']);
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
    // Terminada: cancelar sí, hasta que acaba ese día (decisión del usuario, 2026-12-06; casos de Fable del panel, 1).
    expect(acceso(GERENCIA, cls, at('2026-12-09', '08:50'), RULES)).toMatchObject({ cancelar: true, mover: false, cambiarCoach: false, reservar: false });
    expect(acceso(GERENCIA, cls, at('2026-12-09', '23:59'), RULES).cancelar).toBe(true);
    expect(acceso(GERENCIA, cls, at('2026-12-10', '00:00'), RULES).cancelar).toBe(false);
    expect(acceso(GERENCIA, { ...cls, status: 'cancelada' }, at('2026-12-09', '07:00'), RULES)).toMatchObject({
      ver: true, cancelar: false, mover: false, cambiarCoach: false, reservar: false, nota: false, pasarLista: false,
    });
  });

  it('mover y reservar valen hasta que empieza, como en los servicios; reservar, hasta que se cierra la reserva, también en días que las alumnas aún no ven', () => {
    // A media clase: cancelar sí (el estudio la puede cancelar ya empezada), mover y reservar no.
    expect(acceso(GERENCIA, cls, at('2026-12-09', '08:10'), RULES)).toMatchObject({ cancelar: true, mover: false, reservar: false });
    expect(acceso(GERENCIA, cls, at('2026-12-09', '07:59'), RULES)).toMatchObject({ mover: true, reservar: true });
    // El equipo reserva también un día que las alumnas todavía no ven (regla 6 del usuario, 2026-12-07): a 10 días, sí.
    expect(acceso(GERENCIA, cls, at('2026-11-29', '10:00'), RULES)).toMatchObject({ mover: true, reservar: true });
    expect(acceso(GERENCIA, cls, at('2026-12-02', '10:00'), RULES).reservar).toBe(true);
    // Con `cierraMinutos`, la reserva se cierra antes de que empiece.
    const cierra = { ...RULES, cierraMinutos: 60 };
    expect(acceso(GERENCIA, cls, at('2026-12-09', '07:01'), cierra)).toMatchObject({ mover: true, reservar: false });
    expect(acceso(GERENCIA, cls, at('2026-12-09', '06:59'), cierra).reservar).toBe(true);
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

  it('Soporte sin ficha: no pasa lista antes de que termine; ya terminada, corrige', () => {
    const soporte = quien(['clases.ver_todas', 'clases.ver_propias', 'lista.pasar', 'lista.corregir', 'clases.nota', 'reservas.alumnas', 'pausas.contestar', 'clases.cancelar', 'clases.mover', 'clases.coach']);
    expect(acceso(soporte, cls, at('2026-12-09', '08:10'), RULES)).toMatchObject({ ver: true, esSuya: false, pasarLista: false, corregirLista: false, salud: false });
    expect(acceso(soporte, cls, at('2026-12-09', '09:00'), RULES)).toMatchObject({ pasarLista: false, corregirLista: true });
  });

  it('una coach con su ficha pero sin «Ver sus clases» no recibe nada', () => {
    const sinVer = quien(['lista.pasar', 'salud.ver_propias', 'clases.nota'], 'jose');
    expect(acceso(sinVer, cls, at('2026-12-09', '07:45'), RULES)).toEqual({
      ver: false, esSuya: false, pasarLista: false, corregirLista: false, salud: false, nota: false,
      cancelar: false, mover: false, cambiarCoach: false, reservar: false, entrega: false,
    });
  });

  it('salud en todas y cancelar, sin ningún «Ver … clases»: nada', () => {
    expect(acceso(quien(['salud.ver_todas', 'clases.cancelar']), cls, at('2026-12-09', '07:00'), RULES)).toMatchObject({ ver: false, salud: false, entrega: false, cancelar: false });
  });

  it('clase cancelada: la coach no pasa lista y Gerencia no corrige', () => {
    const cancelada = { ...cls, status: 'cancelada' };
    expect(acceso(JOSE, cancelada, at('2026-12-09', '07:45'), RULES).pasarLista).toBe(false);
    expect(acceso(GERENCIA, cancelada, at('2026-12-09', '09:00'), RULES).corregirLista).toBe(false);
  });

  it('cerrada antes del fin teórico: cuenta como terminada', () => {
    const cerrada = { ...cls, closedAt: at('2026-12-09', '08:30') };
    const now = at('2026-12-09', '08:31');
    expect(termino(cerrada, now)).toBe(true);
    expect(acceso(GERENCIA, cerrada, now, RULES)).toMatchObject({ corregirLista: true, cancelar: true, mover: false, cambiarCoach: false, reservar: false });
  });

  it('una clase a las 00:15 abre su lista a las 23:45 del día anterior (hora de Cancún)', () => {
    const temprano = { ...cls, localDate: '2026-12-10', startsAt: at('2026-12-10', '00:15') };
    expect(acceso(JOSE, temprano, at('2026-12-09', '23:44'), RULES).pasarLista).toBe(false);
    expect(acceso(JOSE, temprano, at('2026-12-09', '23:45'), RULES).pasarLista).toBe(true);
    expect(acceso(JOSE, temprano, at('2026-12-10', '23:59'), RULES).pasarLista).toBe(true);
    expect(acceso(JOSE, temprano, at('2026-12-11', '00:00'), RULES).pasarLista).toBe(false);
  });

  it('Recepción a la que se le dio «Pasar lista», sin ficha, no pasa lista', () => {
    const recepcion = quien(['clases.ver_todas', 'clases.nota', 'reservas.alumnas', 'pausas.contestar', 'lista.pasar']);
    expect(acceso(recepcion, cls, at('2026-12-09', '08:00'), RULES).pasarLista).toBe(false);
  });

  it('con «Ver todas las clases» y solo la nota de las que da: ve una ajena, pero no escribe su nota ni ve su salud (decisión del usuario, 2026-12-06)', () => {
    const mary = quien(['clases.ver_todas', 'clases.ver_propias', 'clases.nota', 'salud.ver_propias'], 'mary');
    expect(acceso(mary, cls, at('2026-12-09', '07:00'), RULES)).toMatchObject({ ver: true, esSuya: false, nota: false, salud: false, pasarLista: false });
    // En la suya sí.
    expect(acceso(mary, { ...cls, coachId: 'mary' }, at('2026-12-09', '07:00'), RULES)).toMatchObject({ ver: true, esSuya: true, nota: true });
  });

  it('la nota es por permiso, no por puesto (decisión 12): «en todas», en cualquiera que vea; «de las que da», solo en las suyas', () => {
    const now = at('2026-12-09', '07:00');
    expect(acceso(RECEPCION, cls, now, RULES).nota).toBe(true);
    // Una Gerencia que da clases, también en las que no da.
    expect(acceso({ ...GERENCIA, coachId: 'ross' }, cls, now, RULES).nota).toBe(true);
    // Recepción a la que se le quitó «en todas»: solo en las que da, y no da ninguna.
    expect(acceso(quien(['clases.ver_todas', 'clases.nota']), cls, now, RULES).nota).toBe(false);
    // El puesto ya no cuenta: con la clave de Coach y «en todas», escribe en cualquiera.
    expect(acceso({ ...quien(['clases.ver_todas', 'clases.nota_todas'], 'mary'), role: 'coach' }, cls, now, RULES).nota).toBe(true);
    // Con «en todas» y solo «Ver sus clases»: solo ve las suyas, así que solo en esas.
    expect(acceso(quien(['clases.ver_propias', 'clases.nota_todas'], 'jose'), cls, now, RULES).nota).toBe(true);
    expect(acceso(quien(['clases.ver_propias', 'clases.nota_todas'], 'mary'), cls, now, RULES).nota).toBe(false);
  });
});

describe('salud solo en clases recientes (decisión del usuario, 2026-12-06)', () => {
  const dia = (n: number) => at(`2026-12-${String(9 + n).padStart(2, '0')}`, '10:00');

  it('la coach la ve hoy, en las que vienen y en las de los últimos 2 días; en una de hace 3, no', () => {
    expect(acceso(JOSE, cls, at('2026-12-01', '10:00'), RULES).salud).toBe(true); // falta una semana
    expect(acceso(JOSE, cls, at('2026-12-09', '07:00'), RULES).salud).toBe(true); // hoy
    expect(acceso(JOSE, cls, dia(1), RULES).salud).toBe(true);
    expect(acceso(JOSE, cls, at('2026-12-11', '23:59'), RULES).salud).toBe(true); // hace 2 días
    expect(acceso(JOSE, cls, at('2026-12-12', '00:00'), RULES)).toMatchObject({ ver: true, salud: false }); // hace 3: la clase sí, la salud no
  });

  it('Gerencia («en todas las clases») no tiene ventana', () => {
    expect(acceso(GERENCIA, cls, dia(20), RULES).salud).toBe(true);
  });

  it('la ventana sale del ajuste', () => {
    expect(acceso(JOSE, cls, dia(1), { ...RULES, saludDiasAtras: 0 }).salud).toBe(false);
    expect(acceso(JOSE, cls, dia(0), { ...RULES, saludDiasAtras: 0 }).salud).toBe(true);
    expect(acceso(JOSE, cls, dia(5), { ...RULES, saludDiasAtras: 5 }).salud).toBe(true);
    expect(acceso(JOSE, cls, dia(6), { ...RULES, saludDiasAtras: 5 }).salud).toBe(false);
  });
});
