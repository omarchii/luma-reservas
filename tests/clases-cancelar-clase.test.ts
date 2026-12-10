import { describe, expect, it } from 'vitest';
import type { ClaseEquipo, LugarEquipo } from '@/lib/equipo/dia';
import { SERVER_ERROR } from '@/lib/messages';
import { MAX_MENSAJE, alumnasConLugar, contador, cortarMensaje, errorAlCancelarClase, noSeCancelo, textoAvisamos, textoListoCancelarClase, yaEstabaCancelada } from '@/lib/panel/clases/cancelar-clase';

const lugar = (status: 'reservada' | 'tomada' | 'falta' | null, apartado = false): LugarEquipo => ({
  reformer: { id: crypto.randomUUID(), number: 1, label: '1' },
  apartado,
  reserva: status
    ? { id: crypto.randomUUID(), alumna: { id: 'a', name: 'Ana', lastName: 'Clases' }, status, attendance: null, marcas: { sinClases: false, venceEseDia: false }, salud: null, notaAlumna: null }
    : null,
});

const YA_ESTABA = { message: 'Esta clase ya estaba cancelada.' };
const YA_TERMINO = { message: 'Esta clase ya terminó.' };
const FALLO = { message: SERVER_ERROR };

describe('cancelar una clase (spec 6.2; cancelarP)', () => {
  it('cuántas alumnas tienen lugar: reservada, tomada o falta; lo apartado para la espera no cuenta', () => {
    const c: Pick<ClaseEquipo, 'lugares'> = { lugares: [lugar('reservada'), lugar('tomada'), lugar(null), lugar('falta'), lugar(null, true)] };
    expect(alumnasConLugar(c)).toBe(3);
    expect(alumnasConLugar({ lugares: [lugar(null)] })).toBe(0);
  });

  it('a quiénes se les avisa: el total, y si alguna de ellas había cancelado tarde, se dice', () => {
    expect(textoAvisamos(0, 0)).toBeNull();
    expect(textoAvisamos(4, 4)).toBe('Les avisamos en su app y por correo.');
    expect(textoAvisamos(1, 1)).toBe('Le avisamos en su app y por correo.');
    expect(textoAvisamos(2, 3)).toBe('Les avisamos a las 3, también a la que canceló tarde.');
    expect(textoAvisamos(2, 4)).toBe('Les avisamos a las 4, también a las que cancelaron tarde.');
    expect(textoAvisamos(0, 1)).toBe('Le avisamos a la que canceló tarde.');
    expect(textoAvisamos(0, 2)).toBe('Les avisamos a las 2 que cancelaron tarde.');
  });

  it('el «Listo», con a cuántas se les avisó', () => {
    expect(textoListoCancelarClase('08:00', 2)).toBe('Listo. Se canceló la clase de las 8:00 AM y les avisamos a las 2 alumnas.');
    expect(textoListoCancelarClase('13:00', 1)).toBe('Listo. Se canceló la clase de la 1:00 PM y le avisamos a una alumna.');
    expect(textoListoCancelarClase('19:00', 0)).toBe('Listo. Se canceló la clase de las 7:00 PM.');
  });

  it('el mensaje: hasta 140 letras, contadas como el servidor', () => {
    expect(MAX_MENSAJE).toBe(140);
    expect(contador('')).toBe('0 de 140');
    expect(contador('Una disculpa.')).toBe('13 de 140');
    expect(contador('👋')).toBe('1 de 140');
    expect(cortarMensaje('Una disculpa.')).toBe('Una disculpa.');
    expect([...cortarMensaje('👋'.repeat(141))]).toHaveLength(140);
  });

  it('el error: lo que dijo el servidor; si falló, que nadie recibió aviso; sin respuesta no se promete eso', () => {
    expect(errorAlCancelarClase(YA_TERMINO)).toBe('Esta clase ya terminó.');
    expect(errorAlCancelarClase(FALLO)).toBe('No se pudo cancelar y nadie recibió aviso. Vuelve a intentar.');
    expect(errorAlCancelarClase(null)).toBe('No se pudo cancelar. Revisa tu internet y vuelve a intentar.');
    // Un intento anterior se quedó sin respuesta: pudo haberse guardado y avisado.
    expect(errorAlCancelarClase(FALLO, true)).toBe('No se pudo cancelar. Vuelve a intentar.');
    expect(errorAlCancelarClase(YA_TERMINO, true)).toBe('Esta clase ya terminó.');
  });

  it('si cerraron la hoja mientras guardaba, el aviso dice de qué clase habla', () => {
    expect(noSeCancelo(null, '08:00')).toBe('No se pudo cancelar la clase de las 8:00 AM. Revisa tu internet y vuelve a intentar.');
    expect(noSeCancelo(FALLO, '08:00')).toBe('No se pudo cancelar la clase de las 8:00 AM y nadie recibió aviso. Vuelve a intentar.');
    expect(noSeCancelo(FALLO, '08:00', true)).toBe('No se pudo cancelar la clase de las 8:00 AM. Vuelve a intentar.');
    expect(noSeCancelo(YA_TERMINO, '08:00')).toBe('No se pudo cancelar la clase de las 8:00 AM. Esta clase ya terminó.');
    expect(noSeCancelo(YA_ESTABA, '13:00')).toBe('La clase de la 1:00 PM ya estaba cancelada.');
  });

  it('reconoce que ya estaba cancelada (otra persona, o un intento sin respuesta que sí quedó)', () => {
    expect(yaEstabaCancelada(YA_ESTABA)).toBe(true);
    expect(yaEstabaCancelada(YA_TERMINO)).toBe(false);
    expect(yaEstabaCancelada(null)).toBe(false);
  });
});
