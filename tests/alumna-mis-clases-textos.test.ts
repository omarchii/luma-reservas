import { describe, expect, it } from 'vitest';
import {
  CANCEL_YA_TARDE,
  MOTIVOS,
  OTRO_TEXTO,
  RETIRADA_TOAST,
  cambioErrorTexto,
  cambioGanadoTexto,
  cambioLlenaTexto,
  cambioPaqueteTexto,
  cambioToast,
  caminoFaltaTexto,
  cancelDialog,
  cancelToast,
  cancelToastCelular,
  celebracionTexto,
  diasPausaTexto,
  enLetras,
  filaTexto,
  horarioTexto,
  lugarToast,
  pausaAceptadaTexto,
  pausaRenglon,
  pausaResumen,
  pausaTextos,
  porVencerTexto,
  quitarFechaCambio,
  quitarTextos,
  quitarToast,
  regresanTexto,
  selloTexto,
  topePausaTexto,
  usadaTexto,
  venceriaTexto,
  vencePausaTexto,
  vencioTexto,
} from '@/lib/alumna/mis-clases-textos';

describe('cancelar (H9)', () => {
  const HOY = '2026-12-02';

  it('a tiempo: con paquete y con Ilimitado; primero el botón que cancela', () => {
    expect(cancelDialog('a_tiempo', false, true, 6, HOY, '2026-11-30')).toEqual({
      eyebrow: 'Estás a tiempo',
      title: '¿Cancelar tu clase?',
      renglon: 'La clase regresa a tu paquete.',
      icono: 'boleto',
      tono: 'normal',
      confirm: 'Sí, cancelar',
      keep: 'Mejor me quedo',
      primero: 'confirm',
    });
    expect(cancelDialog('a_tiempo', true, true, 6, HOY, '2026-11-30')).toMatchObject({ renglon: 'Puedes reservar otra clase ese día.', icono: 'cal' });
  });

  it('tarde: sin línea arriba, en tierra, y primero «Mejor sí voy»', () => {
    expect(cancelDialog('tarde', false, true, 6, HOY, HOY)).toEqual({
      eyebrow: null,
      title: '¿Quieres cancelarla?',
      renglon: 'Faltan menos de 6 horas: sí se usa de tu paquete.',
      icono: 'reloj',
      tono: 'tierra',
      confirm: 'Sí, cancelarla',
      keep: 'Mejor sí voy',
      primero: 'keep',
    });
    expect(cancelDialog('tarde', true, true, 6, HOY, HOY)).toMatchObject({ renglon: 'Faltan menos de 6 horas: cuenta como tu clase de hoy.', tono: 'tierra' });
    expect(cancelDialog('tarde', true, false, 6, HOY, HOY)).toMatchObject({ renglon: 'Puedes reservar otra clase para hoy.', icono: 'cal', tono: 'normal', primero: 'keep' });
    // Una clase de mañana temprano también puede ser tarde.
    expect(cancelDialog('tarde', true, true, 6, '2026-12-03', HOY).renglon).toBe('Faltan menos de 6 horas: cuenta como tu clase de mañana.');
    expect(cancelDialog('tarde', false, true, 1, HOY, HOY).renglon).toBe('Faltan menos de 1 hora: sí se usa de tu paquete.');
    expect(CANCEL_YA_TARDE).toBe('Mientras lo pensabas pasó la hora límite: sí se usa de tu paquete.');
  });

  it('los cinco avisos de después (H17)', () => {
    expect(cancelToast('a_tiempo', HOY, '2026-11-30', false, true)).toBe('Cancelaste tu clase del mié 2 dic. La clase regresó a tu paquete.');
    expect(cancelToast('a_tiempo', HOY, '2026-11-30', true, true)).toBe('Cancelaste tu clase del mié 2 dic. Puedes reservar otra ese día.');
    // 4c, sexta página, grupo 10 (`i-tar-*`): en computadora, tarde con paquete de clases, el corto de celular en un renglón.
    expect(cancelToast('tarde', HOY, HOY, false, true)).toBe('Cancelaste tarde. Sí se usó tu clase.');
    expect(cancelToast('tarde', '2026-12-03', HOY, false, true)).toBe('Cancelaste tarde. Sí se usó tu clase.');
    expect(cancelToast('tarde', HOY, HOY, true, true)).toBe('Cancelaste tu clase de hoy y tu lugar quedó libre. Cuenta como tu clase de hoy.');
    expect(cancelToast('tarde', HOY, HOY, true, false)).toBe('Cancelaste tu clase de hoy y tu lugar quedó libre. Puedes reservar otra para hoy.');
  });

  // 4c (e-av-mis-390, aprobado el 2026-12-11, y la quinta página, grupo 5, `h-av-can-*`): en celular y tableta los avisos de
  // cancelar van cortos y sin la fecha (los de siempre necesitaban tres o cuatro renglones y tapaban el título).
  it('los avisos de cancelar, cortos en celular y tableta', () => {
    expect(cancelToastCelular('a_tiempo', HOY, HOY, false, true)).toBe('Cancelaste tu clase. Regresó a tu paquete.');
    expect(cancelToastCelular('a_tiempo', HOY, HOY, true, true)).toBe('Cancelaste tu clase. Reserva otra ese día.');
    expect(cancelToastCelular('tarde', HOY, HOY, false, true)).toBe('Cancelaste tarde. Sí se usó tu clase.');
    expect(cancelToastCelular('tarde', HOY, HOY, true, true)).toBe('Cancelaste tarde. Cuenta como la de hoy.');
    expect(cancelToastCelular('tarde', HOY, HOY, true, false)).toBe('Cancelaste tu clase. Reserva otra para hoy.');
    // Tarde con Ilimitado para una clase de otro día (de noche, la de mañana temprano): «ese día», que sirve para cualquier
    // día (4c, sexta página, grupo 12, `i-otr-*`).
    const manana = '2026-12-03';
    expect(cancelToastCelular('tarde', manana, HOY, true, true)).toBe('Cancelaste tarde. Cuenta para ese día.');
    expect(cancelToastCelular('tarde', manana, HOY, true, false)).toBe('Cancelaste tu clase. Reserva otra ese día.');
    expect(cancelToastCelular('tarde', '2026-12-05', HOY, true, true)).toBe('Cancelaste tarde. Cuenta para ese día.');
    expect(cancelToastCelular('tarde', manana, HOY, false, true)).toBe('Cancelaste tarde. Sí se usó tu clase.');
  });

  it('el aviso de cambiar de lugar', () => {
    expect(lugarToast(4)).toBe('Listo: ahora tienes el lugar 4.');
  });
});

describe('congelar', () => {
  it('los motivos, en el orden del diseño', () => {
    expect(MOTIVOS.map((m) => m.label)).toEqual(['Viaje', 'Enfermedad', 'Otro']);
  });

  it('el campo de «Otro»', () => {
    expect(OTRO_TEXTO).toEqual({ pide: 'Cuéntanos en pocas palabras', ayuda: 'No hace falta que nos des detalles de salud.', max: 140 });
  });

  it('el resumen de la pausa', () => {
    expect(pausaResumen({ dias: 7, venceria: '2026-12-30', regresan: [] })).toBe('7 días. Vencería el 30 dic.');
    expect(pausaResumen({ dias: 1, venceria: '2026-12-24', regresan: [] })).toBe('1 día. Vencería el 24 dic.');
    expect(pausaResumen({ dias: 7, venceria: '2026-12-30', regresan: [{ bookingId: 'a', date: '2026-11-26', time: '19:00' }] })).toBe(
      '7 días. Vencería el 30 dic y tu clase del jueves 26 regresa.',
    );
    expect(
      pausaResumen({
        dias: 7,
        venceria: '2026-12-30',
        regresan: [
          { bookingId: 'a', date: '2026-11-26', time: '19:00' },
          { bookingId: 'b', date: '2026-11-28', time: '09:00' },
          { bookingId: 'c', date: '2026-11-30', time: '19:00' },
        ],
      }),
    ).toBe('7 días. Vencería el 30 dic y tus clases del jueves 26, sábado 28 y lunes 30 regresan.');
  });
});

describe('Tu camino', () => {
  it('su horario, como lo dice el tablero', () => {
    expect(horarioTexto({ time: '19:00', dias: [1, 3] })).toBe('Martes y jueves, 7:00 PM');
    expect(horarioTexto({ time: '09:00', dias: [5] })).toBe('Sábado, 9:00 AM');
    expect(horarioTexto({ time: '19:00', dias: [] })).toBe('7:00 PM');
  });
});

describe('la meta lograda', () => {
  it('los números en letra', () => {
    expect([1, 10, 21, 25, 31, 50, 75, 100].map(enLetras)).toEqual(['una', 'diez', 'veintiuna', 'veinticinco', 'treinta y una', 'cincuenta', 'setenta y cinco', 'cien']);
    expect(enLetras(150)).toBe('150');
  });

  it('como en el diseño (H12), con el mismo molde para 10, 25, 50 y 75', () => {
    const base = { desde: '2026-08-20', nombre: 'Sofía', clase: null };
    expect(celebracionTexto({ ...base, n: 25, siguiente: 50 })).toEqual({
      big: '25',
      eyebrow: 'Meta lograda',
      title: 'Llegaste a 25 clases, Sofía.',
      body: 'Desde el 20 de agosto, veinticinco veces en el reformer. La que sigue: 50.',
    });
    expect(celebracionTexto({ ...base, n: 10, siguiente: 25 }).body).toBe('Desde el 20 de agosto, diez veces en el reformer. La que sigue: 25.');
    expect(celebracionTexto({ ...base, n: 50, siguiente: 75 }).body).toBe('Desde el 20 de agosto, cincuenta veces en el reformer. La que sigue: 75.');
    expect(celebracionTexto({ ...base, n: 75, siguiente: 100 })).toMatchObject({
      title: 'Llegaste a 75 clases, Sofía.',
      body: 'Desde el 20 de agosto, setenta y cinco veces en el reformer. La que sigue: 100.',
    });
  });

  it('la primera clase', () => {
    expect(celebracionTexto({ n: 1, siguiente: 10, desde: '2026-11-23', nombre: 'Sofía', clase: null })).toEqual({
      big: '1',
      eyebrow: 'Meta lograda',
      title: 'Tomaste tu primera clase, Sofía.',
      body: 'Aquí empieza tu camino. La que sigue: 10.',
    });
  });

  it('la última meta da las gracias; el año, si no es el de la clase', () => {
    const clase = { date: '2026-09-01', coachId: 'c', coachName: 'Valeria' };
    expect(celebracionTexto({ n: 100, siguiente: null, desde: '2025-08-20', nombre: 'Sofía', clase }).body).toBe(
      'Cien veces en el reformer desde el 20 de agosto de 2025. Gracias por hacerlo aquí.',
    );
    expect(celebracionTexto({ n: 25, siguiente: 50, desde: '2025-08-20', nombre: 'Sofía', clase }).body).toBe(
      'Desde el 20 de agosto de 2025, veinticinco veces en el reformer. La que sigue: 50.',
    );
    expect(celebracionTexto({ n: 100, siguiente: null, desde: null, nombre: 'Sofía', clase: null }).body).toBe('Cien veces en el reformer. Gracias por hacerlo aquí.');
  });

  it('lo que guarda el sello', () => {
    expect(selloTexto('2026-11-28', 'Valeria')).toBe('Sábado 28 de noviembre · con Valeria');
  });
});

describe('cambiar de clase', () => {
  it('el aviso de abajo', () => {
    expect(cambioToast({ date: '2026-11-23', time: '18:00', reformer: 3 }, '2026-11-23')).toBe('Listo: tu clase ahora es hoy a las 6:00 PM, lugar 3.');
    expect(cambioToast({ date: '2026-11-24', time: '07:00', reformer: 2 }, '2026-11-23')).toBe('Listo: tu clase ahora es mañana a las 7:00 AM, lugar 2.');
    // Como el dibujo: «el jueves 3», también si cae en otro mes.
    expect(cambioToast({ date: '2026-11-26', time: '07:00', reformer: 2 }, '2026-11-23')).toBe('Listo: tu clase ahora es el jueves 26 a las 7:00 AM, lugar 2.');
    expect(cambioToast({ date: '2026-12-03', time: '18:00', reformer: 5 }, '2026-11-30')).toBe('Listo: tu clase ahora es el jueves 3 a las 6:00 PM, lugar 5.');
  });

  it('«a la 1:00», en la mañana y en la tarde', () => {
    expect(cambioToast({ date: '2026-11-23', time: '13:00', reformer: 3 }, '2026-11-23')).toBe('Listo: tu clase ahora es hoy a la 1:00 PM, lugar 3.');
    expect(cambioToast({ date: '2026-11-24', time: '01:15', reformer: 2 }, '2026-11-23')).toBe('Listo: tu clase ahora es mañana a la 1:15 AM, lugar 2.');
  });
});

describe('los estados de la pausa en Mis clases (H5) y quitarla (H6)', () => {
  const HOY = '2026-11-30';

  it('cada estado con su texto; en pausa y en revisión, el estado va en el lugar de la fecha (D-63)', () => {
    expect(pausaTextos({ estado: 'revision', requestId: 'r', from: '2026-12-02', to: '2026-12-08', dias: 7, motivo: 'viaje', motivoTexto: null, venceria: '2027-01-06', reservas: [] }, HOY)).toEqual({ fecha: 'En revisión', estado: null, texto: null });
    // Empieza hoy: ya está en pausa.
    expect(pausaTextos({ estado: 'pausa', requestId: 'r', from: '2026-11-30', to: '2026-12-05', vence: '2027-01-05', sigue: '2026-12-06', venceSiQuita: '2027-01-03', reservas: [] }, HOY)).toEqual({
      fecha: 'En pausa',
      estado: null,
      texto: 'Sigue el domingo 6 de diciembre.',
    });
    expect(pausaTextos({ estado: 'no', requestId: 'r', from: '2026-12-02', to: '2026-12-08', nota: 'Esas fechas ya están muy cerca. Pide otras y con gusto.' }, HOY)).toEqual({
      fecha: null,
      estado: 'No se pudo congelar tu paquete',
      texto: 'El equipo te escribió: «Esas fechas ya están muy cerca. Pide otras y con gusto.»',
    });
    expect(pausaTextos({ estado: 'no', requestId: 'r', from: '2026-12-02', to: '2026-12-08', nota: null }, HOY).texto).toBe('El equipo no pudo aceptar tu solicitud. Tu paquete sigue igual.');
    expect(pausaTextos({ estado: 'usada', requestId: 'r', from: '2026-11-10', to: '2026-11-16', quitada: false }, HOY)).toEqual({ fecha: null, estado: null, texto: 'Ya usaste la pausa de este paquete.' });
  });

  it('una pausa aceptada que todavía no empieza: «Pausa aceptada» con sus fechas (decidido por el usuario el 2026-12-04, revisión C3)', () => {
    expect(pausaTextos({ estado: 'pausa', requestId: 'r', from: '2026-12-08', to: '2026-12-12', vence: '2027-01-04', sigue: '2026-12-13', venceSiQuita: '2026-12-30', reservas: [] }, HOY)).toEqual({
      fecha: null,
      estado: 'Pausa aceptada',
      texto: 'Del 8 al 12 de diciembre.',
    });
    // De un solo día.
    expect(pausaTextos({ estado: 'pausa', requestId: 'r', from: '2026-12-08', to: '2026-12-08', vence: '2027-01-04', sigue: '2026-12-09', venceSiQuita: '2026-12-30', reservas: [] }, HOY).texto).toBe('El 8 de diciembre.');
    // En Congelar y en el boleto de Paquetes, también solo las fechas (2026-12-11).
    expect(pausaAceptadaTexto('2026-11-28', '2026-12-03')).toBe('Del 28 de noviembre al 3 de diciembre.');
    expect(pausaAceptadaTexto('2026-12-08', '2026-12-08')).toBe('El 8 de diciembre.');
  });

  it('Congelar con la pausa ya usada: sus fechas, o que la quitó antes de que empezara (revisión C10)', () => {
    expect(usadaTexto({ from: '2026-11-10', to: '2026-11-16', quitada: false })).toBe('Cada paquete se congela una sola vez. Este lo congelaste del 10 al 16 de noviembre.');
    expect(usadaTexto({ from: '2026-12-03', to: '2026-12-07', quitada: true })).toBe('Cada paquete se congela una sola vez. Quitaste su pausa antes de que empezara.');
  });

  it('quitar la pausa: la ventana y el aviso', () => {
    // 4c, quinta página (grupos 16 a 18): lo mismo en todos los anchos, la fecha nueva en la etiqueta y un solo renglón de
    // apoyo, más corto (a 360 el de antes bajaba a dos renglones). Ya no cambia si la pausa todavía no empieza.
    expect(quitarTextos('2027-01-03')).toEqual({
      eyebrow: 'Vencerá el 3 de enero',
      title: '¿Quitamos la pausa?',
      nota: 'Ya no podrás congelarlo otra vez.',
      tarjeta: null,
      confirm: 'Quitar la pausa',
      ocupado: 'Quitando la pausa…',
      // Crítica 1 (respuesta al choque 4, 2026-12-15): también la que ya corre dice «No, dejarla».
      keep: 'No, dejarla',
      error: 'No pudimos quitar la pausa. Inténtalo de nuevo.',
    });
    expect(quitarTextos('2026-12-30')).toMatchObject({ eyebrow: 'Vencerá el 30 de diciembre' });
    expect(quitarToast('2027-01-03')).toBe('Listo: quitaste la pausa. Tu paquete vence el 3 de enero.');
    // La fecha cambió desde que abrió la ventana (reservó en otra pestaña): la ventana sigue abierta con la nueva.
    expect(quitarFechaCambio('2026-12-14')).toBe('La fecha cambió: tu paquete vencerá el 14 de diciembre.');
    expect(RETIRADA_TOAST).toBe('Retiraste tu solicitud. Tu paquete sigue igual.');
  });

  it('C9 (crítica 1): la pausa aceptada en un renglón de celular, con fechas cortas', () => {
    const p = { from: '2026-12-21', to: '2026-12-25', sigue: '2026-12-26' };
    expect(pausaRenglon(p, '2026-12-15')).toEqual({ antes: 'Pausa ', fechas: 'del 21 al 25 dic' });
    expect(pausaRenglon({ ...p, from: '2026-12-15', to: '2026-12-18', sigue: '2026-12-19' }, '2026-12-15')).toEqual({ antes: 'En pausa. ', fechas: 'Sigue el 19 dic' });
    // Sin dibujo, con el estilo que ya tenemos (aprobado por texto el 2026-12-15): un solo día y cruce de mes.
    expect(pausaRenglon({ from: '2026-12-21', to: '2026-12-21', sigue: '2026-12-22' }, '2026-12-15')).toEqual({ antes: 'Pausa ', fechas: 'el 21 dic' });
    expect(pausaRenglon({ from: '2026-12-30', to: '2027-01-03', sigue: '2027-01-04' }, '2026-12-15')).toEqual({ antes: 'Pausa ', fechas: 'del 30 dic al 3 ene' });
  });

  it('quitar una pausa que todavía no empieza: «Se pausa el…», su tarjeta y «No, dejarla» (crítica 1)', () => {
    expect(quitarTextos('2027-01-15', '2026-12-21')).toEqual({
      eyebrow: 'Se pausa el 21 dic',
      title: '¿Quitamos la pausa?',
      nota: null,
      tarjeta: { antes: 'Tu paquete sigue como está y vence el ', fecha: '15 de enero' },
      confirm: 'Quitar la pausa',
      ocupado: 'Quitando la pausa…',
      keep: 'No, dejarla',
      error: 'No pudimos quitar la pausa. Inténtalo de nuevo.',
    });
  });
});

describe('congelar: el calendario y el resumen (H14)', () => {
  it('los avisos al tocar un día que no se puede', () => {
    expect(topePausaTexto('2026-12-02', 15)).toBe('Una pausa dura 15 días como máximo. Puedes elegir hasta el miércoles 16 de diciembre.');
    expect(vencePausaTexto('2026-12-30')).toBe('Tu paquete vence el miércoles 30 de diciembre. La pausa tiene que empezar ese día o antes.');
  });

  it('el resumen vivo', () => {
    expect(diasPausaTexto(1, 15)).toBe('día');
    expect(diasPausaTexto(7, 15)).toBe('días');
    expect(diasPausaTexto(15, 15)).toBe('días · el máximo');
    expect(venceriaTexto('2027-01-06')).toBe('Tu paquete vencería el 6 de enero.');
    const HOY = '2026-11-30';
    expect(regresanTexto([], HOY)).toBeNull();
    expect(regresanTexto([{ bookingId: 'a', date: '2026-12-02', time: '18:00' }], HOY)).toBe('Tu clase del miércoles 2 regresa a tu paquete.');
    expect(regresanTexto([{ bookingId: 'a', date: HOY, time: '18:00' }], HOY)).toBe('Tu clase de hoy regresa a tu paquete.');
    // Como el dibujo: «de hoy y del miércoles 2».
    expect(regresanTexto([{ bookingId: 'b', date: '2026-12-02', time: '07:00' }, { bookingId: 'a', date: HOY, time: '18:00' }], HOY)).toBe('Tus clases de hoy y del miércoles 2 regresan a tu paquete.');
    expect(regresanTexto([{ bookingId: 'a', date: '2026-12-02', time: '18:00' }, { bookingId: 'b', date: '2026-12-04', time: '07:00' }], HOY)).toBe('Tus clases del miércoles 2 y del viernes 4 regresan a tu paquete.');
    // Dos clases el mismo día son dos clases.
    expect(regresanTexto([{ bookingId: 'a', date: '2026-12-02', time: '07:00' }, { bookingId: 'b', date: '2026-12-02', time: '18:00' }], HOY)).toBe('Tus clases del miércoles 2 regresan a tu paquete.');
  });
});

describe('cambiar de clase (H10)', () => {
  it('le ganaron el lugar, se llenó o falló', () => {
    // 4c (tercera página): el aviso en un renglón, sin «puedes elegir otro»; si cambiar de lugar falla, sin «Inténtalo de nuevo».
    expect(cambioGanadoTexto(3, 5)).toEqual({ aviso: 'Alguien tomó el lugar 3. Te pasamos al 5.', boton: 'Me quedo con el 5', falla: 'No pudimos cambiar tu lugar. Sigues en el 5.' });
    // Se llenó: el título lo dice («Se llenó la clase.»); el renglón, en gris, lo que conserva.
    expect(cambioLlenaTexto('2026-12-02')).toBe('Sigues en tu clase del miércoles 2.');
    expect(cambioErrorTexto('2026-12-02')).toBe('No pudimos cambiar tu clase. Sigues en la del miércoles 2. Inténtalo de nuevo.');
  });

  it('si la clase nueva sale de otro paquete, el aviso lo dice (regla 5, cambiada el 2026-12-04)', () => {
    expect(cambioPaqueteTexto('mismo')).toBeNull();
    expect(cambioPaqueteTexto('siguiente')).toBe('Se toma de tu siguiente paquete.');
    expect(cambioPaqueteTexto('otro')).toBe('Se toma de tu otro paquete.');
    expect(cambioToast({ date: '2026-11-24', time: '07:00', reformer: 2 }, '2026-11-23', 'siguiente')).toBe('Listo: tu clase ahora es mañana a las 7:00 AM, lugar 2. Se toma de tu siguiente paquete.');
    expect(cambioToast({ date: '2026-11-24', time: '07:00', reformer: 2 }, '2026-11-23')).toBe('Listo: tu clase ahora es mañana a las 7:00 AM, lugar 2.');
  });
});

describe('el paquete y el camino en Mis clases (H4, H7)', () => {
  it('el que sigue en fila', () => {
    expect(filaTexto('12 clases')).toEqual({ titulo: 'Después: Paquete 12 clases', detalle: 'Empieza cuando se acabe este. Sus días cuentan desde entonces.' });
    expect(filaTexto('Ilimitado').titulo).toBe('Después: Ilimitado');
  });

  it('por vencer y vencido', () => {
    expect(porVencerTexto(2)).toBe('Vence en 2 días');
    expect(porVencerTexto(1)).toBe('Vence mañana');
    expect(porVencerTexto(0)).toBe('Vence hoy');
    expect(vencioTexto('2026-11-30')).toBe('Tu paquete venció el 30 de noviembre.');
  });

  it('cuánto le falta para la siguiente meta', () => {
    expect(caminoFaltaTexto(23, 50, 100)).toBe('Te faltan 23 para llegar a 50.');
    expect(caminoFaltaTexto(1, 50, 100)).toBe('Te falta 1 para llegar a 50.');
    expect(caminoFaltaTexto(1, 1, 100)).toBe('Te falta 1 para llegar a tu primera meta.');
    expect(caminoFaltaTexto(0, null, 100)).toBe('Más de 100 clases. ¡Qué constancia!');
  });
});
