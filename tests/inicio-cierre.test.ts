import { describe, expect, it } from 'vitest';
import { CASOS_CIERRE, CASOS_CIERRE_FGH, DIA, HORAS_CIERRE, JOSE, MARY_TERE, a, claseDeHoy, diaConCierre, horasDe, type CasoCierre } from '@/app/panel/muestrario/inicio/datos-clases';
import type { ClaseEquipo } from '@/lib/equipo/dia';
import { cierreDeHoy, desdeLaQueQuedo } from '@/lib/equipo/inicio/cierre';

// ELECCIONES-P9, 2B, «Qué dice cada caso» (A a E, y F, G y H del 2026-12-12): lo que se le dice a Gerencia (ve todas), a José (la
// coach de la mañana) y a Mary Tere (la de la tarde). G es el caso D visto por Mary Tere, con la a): desde qué hora.
type Dice = ReturnType<typeof cierreDeHoy>;
const dia = (desde: string | null = null): Dice => ({ parte: 'dia', desde });
const turno = (parte: 'manana' | 'tarde'): Dice => ({ parte, desde: null });
const QUE_DICE: Record<CasoCierre, { ger: Dice; coach: Dice; coachT: Dice }> = {
  manana: { ger: turno('manana'), coach: turno('manana'), coachT: null },
  tarde: { ger: turno('tarde'), coach: null, coachT: turno('tarde') },
  dia: { ger: dia(), coach: dia(), coachT: dia() },
  desde: { ger: dia('09:00'), coach: dia('09:00'), coachT: dia('09:00') },
  canceladas: { ger: null, coach: null, coachT: null },
  solatarde: { ger: turno('tarde'), coach: null, coachT: turno('tarde') },
  turnos: { ger: dia('09:00'), coach: dia('09:00'), coachT: dia('09:00') },
  // Regla 8: a José, sin clases y con su turno cerrado antes de la que quedó, su turno.
  turnos2: { ger: dia('19:00'), coach: turno('manana'), coachT: dia('19:00') },
  // Grupo I (2026-12-12): desde la primera que ya no va después de la última en pie; a José, con la suya en pie, su turno.
  dos: { ger: dia('19:00'), coach: turno('manana'), coachT: dia('19:00') },
};
const deJose = (cs: ClaseEquipo[]) => cs.filter((c) => c.coach.id === JOSE.id);
const deMaryTere = (cs: ClaseEquipo[]) => cs.filter((c) => c.coach.id === MARY_TERE.id);

describe('lo que está cerrado hoy (2B, la regla)', () => {
  for (const que of [...CASOS_CIERRE, ...CASOS_CIERRE_FGH]) {
    for (const hora of horasDe(que)) {
      const h = HORAS_CIERRE[hora];
      it(`${que}, a las ${h}: Gerencia y las dos coaches`, () => {
        const ahora = a(h);
        const todas = diaConCierre(que, ahora);
        expect(cierreDeHoy(todas, todas, ahora), 'Gerencia').toEqual(QUE_DICE[que].ger);
        expect(cierreDeHoy(todas, deJose(todas), ahora), `José, ${hora}`).toEqual(QUE_DICE[que].coach);
        expect(cierreDeHoy(todas, deMaryTere(todas), ahora), `Mary Tere, ${hora}`).toEqual(QUE_DICE[que].coachT);
      });
    }
  }

  it('regla 7: desde la primera que ya no va después de la que quedó (no la primera cerrada del día)', () => {
    const ahora = a('18:48');
    const todas = diaConCierre('turnos2', ahora);
    expect(desdeLaQueQuedo(todas)).toBe('19:00');
    expect(desdeLaQueQuedo(diaConCierre('dos', ahora)), 'grupo I: después de la última en pie, no de la primera').toBe('19:00');
    // Una en pie después de la última cerrada: sin hora (y Clases, igual: `cerradoDesde`).
    expect(desdeLaQueQuedo(diaConCierre('dos', ahora).filter((c) => c.time < '19:00'))).toBeNull();
    expect(desdeLaQueQuedo(diaConCierre('desde', ahora))).toBe('09:00');
    expect(desdeLaQueQuedo(diaConCierre('dia', ahora))).toBeNull();
    expect(desdeLaQueQuedo(diaConCierre('canceladas', ahora))).toBeNull();
  });

  it('la mañana y la tarde cerradas cada una por su lado son el día, también para la coach de la mañana', () => {
    const ahora = a('08:52');
    const todas = DIA.map(([hora, n, coach]) => claseDeHoy(hora, n, ahora, { coach, status: 'cancelada', cancelada: { origen: hora < '14:00' ? 'manana' : 'tarde', por: null } }));
    expect(cierreDeHoy(todas, todas, ahora)).toEqual({ parte: 'dia', desde: null });
    expect(cierreDeHoy(todas, deJose(todas), ahora)).toEqual({ parte: 'dia', desde: null });
  });

  it('regla 4: el cierre de la tarde no le dice nada a la coach de la mañana; a la de la tarde, sí', () => {
    const ahora = a('08:52');
    const todas = diaConCierre('tarde', ahora);
    expect(cierreDeHoy(todas, deJose(todas), ahora)).toBeNull();
    expect(cierreDeHoy(todas, todas.filter((c) => c.coach.id === MARY_TERE.id), ahora)).toEqual({ parte: 'tarde', desde: null });
    // Y una coach que hoy no da clases: solo el día entero.
    expect(cierreDeHoy(todas, [], ahora)).toBeNull();
    expect(cierreDeHoy(diaConCierre('dia', ahora), [], ahora)).toEqual({ parte: 'dia', desde: null });
  });

  it('regla 8 con las suyas canceladas una por una: no es su turno cerrado, es el día desde la hora (regla 3: sin candado de turno)', () => {
    const ahora = a('18:48');
    // `turnos2`, pero la mañana de José no se cerró: él canceló sus clases una por una; la tarde, con el día, a las 6:52 PM.
    const todas = diaConCierre('turnos2', ahora).map((c) => (c.cancelada ? { ...c, cancelada: { origen: c.time < '14:00' ? ('clase' as const) : ('dia' as const), por: null } } : c));
    expect(cierreDeHoy(todas, todas, ahora)).toEqual({ parte: 'dia', desde: '19:00' });
    expect(cierreDeHoy(todas, deJose(todas), ahora)).not.toEqual({ parte: 'manana', desde: null });
    expect(cierreDeHoy(todas, deJose(todas), ahora)).toEqual({ parte: 'dia', desde: '19:00' });
  });

  it('si solo se cerró la mañana con una clase ya empezada, es la mañana (el renglón no cambia)', () => {
    const ahora = a('08:52');
    const todas = DIA.map(([hora, n, coach]) => claseDeHoy(hora, n, ahora, { coach, ...(hora === '09:00' || hora === '10:00' ? { status: 'cancelada' as const, cancelada: { origen: 'manana' as const, por: null } } : {}) }));
    expect(cierreDeHoy(todas, todas, ahora)).toEqual({ parte: 'manana', desde: null });
  });
});
