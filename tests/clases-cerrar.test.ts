import { describe, expect, it } from 'vitest';
import { studioInstant } from '@/lib/booking/time';
import type { ClaseEquipo } from '@/lib/equipo/dia';
import { NETWORK_ERROR, SERVER_ERROR } from '@/lib/messages';
import {
  NO_SE_PUDO_CERRAR, OPCIONES_PARTE, botonCerrar, botonReabrir, empezadas, errorAlCerrar, errorAlReabrir, noSeCerro, noSeReabrio, partesParaCerrar, quePasa, seCierran,
  textoListoCerrar, textoListoReabrir, tituloCerrar, tituloReabrir, yaEmpezo, yaSeCerraron, yaSeReabrio,
} from '@/lib/panel/clases/cerrar';

const DIA = '2026-12-09';
/** Una clase con esas alumnas con lugar; `tarde`, las que cancelaron tarde y les costó; `devueltas`, a cuántas ya se les regresó. */
const clase = (time: string, con: string[] = [], { tarde = [] as string[], devueltas = 0, origen = null as string | null } = {}) =>
  ({
    id: time, localDate: DIA, time, startsAt: studioInstant(DIA, time), durationMinutes: 50, status: origen ? 'cancelada' : 'programada', cancelada: origen ? { origen, por: 'Ximena' } : null,
    lugares: [1, 2, 3, 4, 5].map((n) => ({ reserva: con[n - 1] ? { alumna: { id: con[n - 1] } } : null })),
    siSeCancela: origen ? null : { avisadas: [...new Set([...con, ...tarde])], regresan: con.length + tarde.length - devueltas },
  }) as unknown as ClaseEquipo;
const dia = [clase('08:00', ['ana', 'eva']), clase('09:00'), clase('10:00', [], { origen: 'clase' }), clase('18:00', ['eva']), clase('19:00')];
const a = (t: string) => studioInstant(DIA, t);
const horas = (cs: { time: string }[]) => cs.map((c) => c.time);

describe('qué se cierra', () => {
  it('las que no han empezado, de esa parte; a su hora en punto ya empezó', () => {
    expect(horas(seCierran(dia, 'dia', a('07:00')))).toEqual(['08:00', '09:00', '18:00', '19:00']);
    expect(horas(seCierran(dia, 'dia', a('08:00')))).toEqual(['09:00', '18:00', '19:00']);
    expect(horas(seCierran(dia, 'manana', a('07:00')))).toEqual(['08:00', '09:00']);
    expect(horas(seCierran(dia, 'tarde', a('07:00')))).toEqual(['18:00', '19:00']);
    expect(horas(empezadas(dia, 'dia', a('08:10')))).toEqual(['08:00']);
    expect(empezadas(dia, 'tarde', a('08:10'))).toEqual([]);
  });

  it('la que tiene dos clases ese día cuenta una vez', () => {
    expect(quePasa(dia, 'dia', a('07:00'))).toEqual({ clases: 4, avisadas: 2, recuperan: 2, tarde: null });
    expect(quePasa(dia, 'tarde', a('07:00'))).toEqual({ clases: 2, avisadas: 1, recuperan: 1, tarde: null });
    expect(quePasa(dia, 'manana', a('08:10'))).toEqual({ clases: 1, avisadas: 0, recuperan: 0, tarde: null });
  });

  it('también avisa a la que canceló tarde; si en otra clase sí tiene lugar, ya está contada', () => {
    expect(quePasa([clase('08:00', ['ana', 'eva'], { tarde: ['ivi'] })], 'dia', a('07:00'))).toMatchObject({ recuperan: 3, tarde: 'Les avisamos a las 3; una canceló tarde.' });
    expect(quePasa([clase('08:00', [], { tarde: ['ivi'] })], 'dia', a('07:00'))).toMatchObject({ recuperan: 1, tarde: 'Le avisamos a la que canceló tarde.' });
    expect(quePasa([clase('08:00', ['ana']), clase('18:00', [], { tarde: ['ana'] })], 'dia', a('07:00'))).toMatchObject({ avisadas: 1, recuperan: 1, tarde: null });
    // Ya se la había devuelto el equipo: se le avisa, pero no recupera otra.
    expect(quePasa([clase('08:00', [], { tarde: ['ivi'], devueltas: 1 })], 'dia', a('07:00'))).toMatchObject({ avisadas: 1, recuperan: 0, tarde: 'Le avisamos a la que canceló tarde.' });
  });

  it('la pista solo si hay qué cerrar en la mañana y en la tarde', () => {
    expect(partesParaCerrar(dia, a('07:00'))).toEqual(['dia', 'manana', 'tarde']);
    expect(partesParaCerrar(dia, a('12:00'))).toEqual(['dia']);
    expect(partesParaCerrar([clase('08:00', [], { origen: 'manana' }), clase('18:00')], a('07:00'))).toEqual(['dia']);
    expect(OPCIONES_PARTE.map((o) => o.label)).toEqual(['Todo el día', 'La mañana', 'La tarde']);
  });
});

describe('un intento sin respuesta: ¿sí se guardó?', () => {
  it('cerró si todas las que mandó están canceladas con un cierre', () => {
    const cerradas = [clase('08:00', [], { origen: 'dia' }), clase('18:00', [], { origen: 'dia' }), clase('20:00')];
    expect(yaSeCerraron(cerradas, ['08:00', '18:00'])).toBe(true);
    expect(yaSeCerraron(cerradas, ['08:00', '20:00'])).toBe(false);
    expect(yaSeCerraron([clase('08:00', [], { origen: 'clase' })], ['08:00'])).toBe(false);
    expect(yaSeCerraron([], ['08:00'])).toBe(false);
  });
  it('volvió a abrir si alguna de las que iba a abrir ya está en pie, aunque otra se haya quedado', () => {
    expect(yaSeReabrio([clase('08:00'), clase('18:00', [], { origen: 'dia' })], ['08:00', '18:00'])).toBe(true);
    // En pie hay otra, que no es de las que se iban a abrir: esa no lo prueba.
    expect(yaSeReabrio([clase('08:00', [], { origen: 'dia' }), clase('09:00')], ['08:00'])).toBe(false);
    expect(yaSeReabrio([], ['08:00'])).toBe(false);
  });
});

describe('los textos', () => {
  it('título, botón y el renglón de las que ya empezaron', () => {
    expect(tituloCerrar(DIA, DIA)).toBe('¿Cerrar hoy, miércoles 9?');
    expect(tituloCerrar('2026-12-10', DIA)).toBe('¿Cerrar el jueves 10?');
    expect([botonCerrar('dia'), botonCerrar('manana')]).toEqual(['Sí, cerrar el día', 'Sí, cerrar la mañana']);
    expect(yaEmpezo([{ time: '08:00' }])).toBe('La de las 8:00 AM ya empezó: se queda.');
    expect(yaEmpezo([{ time: '08:00' }, { time: '09:00' }])).toBe('Las que ya empezaron se quedan.');
    expect(yaEmpezo([])).toBeNull();
  });

  it('el «Listo» de cerrar', () => {
    expect(textoListoCerrar({ parte: 'dia', dia: DIA, hoy: DIA, avisadas: 3 })).toBe('Listo. Hoy quedó cerrado y les avisamos a las 3 alumnas.');
    expect(textoListoCerrar({ parte: 'dia', dia: '2026-12-10', hoy: DIA, avisadas: 0 })).toBe('Listo. El jueves 10 quedó cerrado.');
    expect(textoListoCerrar({ parte: 'manana', dia: DIA, hoy: DIA, avisadas: 1 })).toBe('Listo. La mañana de hoy quedó cerrada y le avisamos a una alumna.');
    expect(textoListoCerrar({ parte: 'tarde', dia: '2026-12-10', hoy: DIA, avisadas: 0 })).toBe('Listo. La tarde del jueves 10 quedó cerrada.');
  });

  it('volver a abrir, con lo que no se pudo', () => {
    expect(tituloReabrir({ parte: 'dia', dia: DIA, hoy: DIA })).toBe('¿Volver a abrir hoy?');
    expect(tituloReabrir({ parte: 'dia', dia: '2026-12-10', hoy: DIA })).toBe('¿Volver a abrir el jueves 10?');
    expect(tituloReabrir({ parte: 'manana', dia: '2026-12-10', hoy: DIA })).toBe('¿Volver a abrir la mañana del jueves 10?');
    expect(botonReabrir('tarde')).toBe('Sí, volver a abrir la tarde');
    const listo = (parte: 'dia' | 'tarde', d: string, ocupadas = 0, sinCoach = 0) => textoListoReabrir({ parte, dia: d, hoy: DIA, ocupadas, sinCoach });
    expect(listo('dia', '2026-12-10')).toBe('Listo. El jueves 10 vuelve a estar abierto.');
    expect(listo('tarde', DIA, 1)).toBe('Listo. La tarde de hoy vuelve a estar abierta. Una clase no se abrió: a esa hora ya hay otra.');
    expect(listo('dia', DIA, 2)).toBe('Listo. Hoy vuelve a estar abierto. 2 clases no se abrieron: a esa hora ya hay otra.');
    expect(listo('dia', DIA, 0, 1)).toBe('Listo. Hoy vuelve a estar abierto. Una clase no se abrió: su coach ya no da clases.');
  });

  it('los errores en la hoja: al cerrar, que nadie recibió aviso si se sabe; al volver a abrir, un renglón corto', () => {
    const r = (message: string) => ({ message });
    // Decisión del usuario del 2026-12-11: el error al cerrar vuelve a decir que nadie recibió aviso; el de abrir, corto.
    expect(errorAlCerrar(r('Ese día ya pasó.'))).toBe('Ese día ya pasó.');
    expect(errorAlCerrar(r(SERVER_ERROR))).toBe(NO_SE_PUDO_CERRAR);
    expect(NO_SE_PUDO_CERRAR).toBe('No se pudo cerrar y nadie recibió aviso. Vuelve a intentar.');
    expect(errorAlCerrar(r(SERVER_ERROR), true)).toBe('No se pudo cerrar. Vuelve a intentar.');
    expect(errorAlCerrar(null)).toBe('No se pudo cerrar. Revisa tu internet y vuelve a intentar.');
    expect(errorAlReabrir(r(NETWORK_ERROR))).toBe('No se pudo abrir. Vuelve a intentar.');
    expect(errorAlReabrir(null)).toBe('No se pudo abrir. Vuelve a intentar.');
    expect(errorAlReabrir(r('Ese día ya pasó.'))).toBe('Ese día ya pasó.');
    // Con la hoja ya cerrada, el aviso dice de qué día habla, como estaba.
    const q = { parte: 'manana', dia: '2026-12-10', hoy: DIA } as const;
    expect(noSeCerro(null, q)).toBe('No se pudo cerrar la mañana del jueves 10. Revisa tu internet y vuelve a intentar.');
    expect(noSeCerro(r(SERVER_ERROR), q)).toBe('No se pudo cerrar la mañana del jueves 10 y nadie recibió aviso. Vuelve a intentar.');
    expect(noSeCerro(r(SERVER_ERROR), q, true)).toBe('No se pudo cerrar la mañana del jueves 10. Vuelve a intentar.');
    expect(noSeReabrio(r(SERVER_ERROR), { ...q, parte: 'dia', dia: DIA })).toBe('No se pudo volver a abrir hoy. Vuelve a intentar.');
    expect(noSeReabrio(r('Ese día ya pasó.'), q)).toBe('No se pudo volver a abrir la mañana del jueves 10. Ese día ya pasó.');
  });
});
