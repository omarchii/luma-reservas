import { describe, expect, it } from 'vitest';
import { CASOS_CIERRE, DIA, HORAS_CIERRE, JOSE, MARY_TERE, a, claseDeHoy, diaConCierre, type CasoCierre } from '@/app/panel/muestrario/inicio/datos-clases';
import type { ClaseEquipo } from '@/lib/equipo/dia';
import { cierreDeHoy } from '@/lib/equipo/inicio/cierre';

// ELECCIONES-P9, 2B, «Qué dice cada caso»: lo que se le dice a Gerencia (ve todas) y a José, la coach de la mañana.
const QUE_DICE: Record<CasoCierre, { ger: ReturnType<typeof cierreDeHoy>; coach: ReturnType<typeof cierreDeHoy> }> = {
  manana: { ger: { parte: 'manana', desde: null }, coach: { parte: 'manana', desde: null } },
  tarde: { ger: { parte: 'tarde', desde: null }, coach: null },
  dia: { ger: { parte: 'dia', desde: null }, coach: { parte: 'dia', desde: null } },
  desde: { ger: { parte: 'dia', desde: '09:00' }, coach: { parte: 'dia', desde: '09:00' } },
  canceladas: { ger: null, coach: null },
};
const deJose = (cs: ClaseEquipo[]) => cs.filter((c) => c.coach.id === JOSE.id);

describe('lo que está cerrado hoy (2B, la regla)', () => {
  for (const que of CASOS_CIERRE) {
    for (const [hora, h] of Object.entries(HORAS_CIERRE)) {
      it(`${que}, a las ${h}: Gerencia y la coach de la mañana`, () => {
        const ahora = a(h);
        const todas = diaConCierre(que, ahora);
        expect(cierreDeHoy(todas, todas, ahora), 'Gerencia').toEqual(QUE_DICE[que].ger);
        expect(cierreDeHoy(todas, deJose(todas), ahora), `coach, ${hora}`).toEqual(QUE_DICE[que].coach);
      });
    }
  }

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

  it('si solo se cerró la mañana con una clase ya empezada, es la mañana (el renglón no cambia)', () => {
    const ahora = a('08:52');
    const todas = DIA.map(([hora, n, coach]) => claseDeHoy(hora, n, ahora, { coach, ...(hora === '09:00' || hora === '10:00' ? { status: 'cancelada' as const, cancelada: { origen: 'manana' as const, por: null } } : {}) }));
    expect(cierreDeHoy(todas, todas, ahora)).toEqual({ parte: 'manana', desde: null });
  });
});
