import { describe, expect, it } from 'vitest';
import { studioInstant } from '@/lib/booking/time';
import type { AlumnaDeLaClase } from '@/lib/equipo/alumna-clase';
import type { ClaseEquipo } from '@/lib/equipo/dia';
import { MOTIVOS_DEVOLVER, MOTIVO_TEXTO } from '@/lib/equipo/saldo';
import { GENERIC_ERROR } from '@/lib/messages';
import {
  MOTIVOS,
  bajoTituloCancelar,
  botonCancelar,
  casoDeCancelar,
  comoQuedo,
  empiezaEn,
  errorAlCancelar,
  noSeCancelo,
  primeraEnEspera,
  textoListoCancelar,
} from '@/lib/panel/clases/cancelar-reserva';

const con = (cancelar: 'a_tiempo' | 'tarde' | null, regresar: boolean, classes: number | null = 8): Pick<AlumnaDeLaClase, 'puede' | 'paquete'> => ({
  puede: { cancelar, regresar, ficha: true },
  paquete: { name: classes === null ? 'Ilimitado' : `${classes} clases`, classes, quedan: classes === null ? null : 3, expiresOn: '2026-12-31', vencido: false },
});
const alumna = (name: string) => ({ id: name, name, lastName: 'Clases' });

describe('cancelar la reserva de una alumna (spec 6.2; D-52, regresa6)', () => {
  it('qué se pregunta', () => {
    expect(casoDeCancelar(con('a_tiempo', false))).toBe('a_tiempo');
    expect(casoDeCancelar(con('a_tiempo', false, null))).toBe('a_tiempo');
    expect(casoDeCancelar(con('tarde', true))).toBe('elige');
    expect(casoDeCancelar(con('tarde', false))).toBe('descuenta');
    expect(casoDeCancelar(con('tarde', false, null))).toBe('ilimitado');
  });

  it('los cuatro motivos son los del servidor, con sus palabras (D-37)', () => {
    expect(MOTIVOS.map((m) => m.value)).toEqual([...MOTIVOS_DEVOLVER]);
    for (const m of MOTIVOS) expect(m.label).toBe(MOTIVO_TEXTO[m.value]);
  });

  it('su lugar pasa a la primera que espera (no a la que ya tiene uno ofrecido), solo si el lugar va por turnos', () => {
    const fila: ClaseEquipo['fila'] = [
      { alumna: alumna('Ana Lucía'), status: 'ofrecida', venceOferta: new Date() },
      { alumna: alumna('Lola'), status: 'esperando', venceOferta: null },
    ];
    const clase = { status: 'programada', ofreceLugar: true } as const;
    expect(primeraEnEspera({ ...clase, fila: [] })).toBeNull();
    expect(primeraEnEspera({ ...clase, fila })).toBe('Lola');
    expect(primeraEnEspera({ ...clase, fila: fila.slice(0, 1) })).toBeNull();
    // En la última hora, con la reserva cerrada o sin turnos el lugar no pasa a nadie en particular.
    expect(primeraEnEspera({ ...clase, fila, ofreceLugar: false })).toBeNull();
    // `ofreceLugar` no mira si la clase se canceló.
    expect(primeraEnEspera({ ...clase, fila, status: 'cancelada' })).toBeNull();
  });

  it('cuánto falta, en palabras, y el renglón bajo el título (solo computadora; a tiempo, nada)', () => {
    const clase = studioInstant('2026-12-09', '10:00');
    expect(empiezaEn(clase, studioInstant('2026-12-09', '09:52'))).toBe('8 minutos');
    expect(empiezaEn(clase, studioInstant('2026-12-09', '09:59'))).toBe('1 minuto');
    expect(empiezaEn(clase, studioInstant('2026-12-09', '08:55'))).toBe('1 hora');
    expect(empiezaEn(clase, studioInstant('2026-12-09', '07:40'))).toBe('2 horas');
    expect(bajoTituloCancelar('elige', clase, studioInstant('2026-12-09', '09:52'))).toBe('Su clase empieza en 8 minutos. Tú decides qué pasa con ella.');
    expect(bajoTituloCancelar('descuenta', clase, studioInstant('2026-12-09', '09:52'))).toBe('Su clase empieza en 8 minutos.');
    expect(bajoTituloCancelar('ilimitado', clase, studioInstant('2026-12-09', '09:52'))).toBe('Su clase empieza en 8 minutos.');
    expect(bajoTituloCancelar('a_tiempo', clase, studioInstant('2026-12-08', '09:00'))).toBeUndefined();
    // Con la hoja abierta llegó la hora: ya no «empieza en».
    expect(bajoTituloCancelar('elige', clase, clase)).toBeUndefined();
  });

  it('el botón: «Elige por qué» apagado hasta elegir el motivo', () => {
    expect(botonCancelar(false, null)).toEqual({ texto: 'Sí, cancelar su reserva', listo: true });
    expect(botonCancelar(true, null)).toEqual({ texto: 'Elige por qué', listo: false });
    expect(botonCancelar(true, 'se_enfermo')).toEqual({ texto: 'Sí, cancelar y regresársela', listo: true });
  });

  it('el «Listo» dice lo que hizo el servidor, sin «Deshacer»', () => {
    const listo = (pila: string, p: Parameters<typeof comoQuedo>[0]) => textoListoCancelar(pila, comoQuedo(p));
    expect(listo('Bety', { kind: 'a_tiempo', regresa: false, ilimitado: false })).toBe('Listo. Se canceló la reserva de Bety y se le regresó su clase.');
    expect(listo('Ana', { kind: 'tarde', regresa: true, ilimitado: false })).toBe('Listo. Se canceló la reserva de Ana y se le regresó su clase.');
    expect(listo('Pía', { kind: 'tarde', regresa: false, ilimitado: false })).toBe('Listo. Se canceló la reserva de Pía y la clase se le descontó.');
    expect(listo('Ilse', { kind: 'tarde', regresa: false, ilimitado: true })).toBe('Listo. Se canceló la reserva de Ilse.');
    expect(listo('Ilse', { kind: 'a_tiempo', regresa: false, ilimitado: true })).toBe('Listo. Se canceló la reserva de Ilse.');
  });

  it('tras un intento sin respuesta que sí se guardó, solo lo que se sabe', () => {
    expect(textoListoCancelar('Ana', 'ya-regresada')).toBe('Listo. La reserva de Ana ya estaba cancelada y se le regresó su clase.');
    expect(textoListoCancelar('Pía', 'ya-cancelada')).toBe('Listo. La reserva de Pía ya estaba cancelada.');
  });

  it('el error: «Revisa tu internet» solo si no hubo respuesta', () => {
    expect(errorAlCancelar(null)).toBe('No se pudo cancelar. Revisa tu internet y vuelve a intentar.');
    expect(errorAlCancelar({ message: GENERIC_ERROR })).toBe('No se pudo cancelar. Vuelve a intentar.');
    expect(errorAlCancelar({ message: 'Esta clase ya empezó.' })).toBe('Esta clase ya empezó.');
  });

  it('si cerraron la hoja mientras guardaba y no salió, el aviso lo dice', () => {
    expect(noSeCancelo('Bety', null, false)).toBe('No se pudo cancelar la reserva de Bety. Revisa tu internet y vuelve a intentar.');
    expect(noSeCancelo('Bety', { message: GENERIC_ERROR }, false)).toBe('No se pudo cancelar la reserva de Bety. Vuelve a intentar.');
    expect(noSeCancelo('Bety', { message: 'Esta clase ya empezó.' }, false)).toBe('No se canceló la reserva de Bety. Esta clase ya empezó.');
    expect(noSeCancelo('Bety', 'ya-es-tarde', false)).toBe('No se canceló la reserva de Bety. Ya es tarde: si la cancelas, la clase sí se usa de su paquete.');
    // Con Ilimitado no se usa ninguna clase: no se dice.
    expect(noSeCancelo('Ilse', 'ya-es-tarde', true)).toBe('No se canceló la reserva de Ilse. Ya es tarde: ábrela otra vez si quieres cancelarla.');
  });
});
