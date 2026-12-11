import { describe, expect, it } from 'vitest';
import { studioInstant } from '@/lib/booking/time';
import type { ClaseEquipo } from '@/lib/equipo/dia';
import { SERVER_ERROR } from '@/lib/messages';
import {
  alCambiarCoach,
  alMover,
  avisoCoach,
  cambioMientras,
  coachesPorRenglon,
  etiquetaCambio,
  loQuitaDeLaLista,
  pasaLaHora,
  quedaLibre,
  seSigueMoviendo,
  soloEstaVez,
  subCoach,
  subMover,
  tachaParaMover,
  textoListoCoach,
  textoListoMover,
  tiraParaMover,
} from '@/lib/panel/clases/mover';

const DIA = '2026-12-10';
const clase = (id: string, time: string, status: 'programada' | 'cancelada' = 'programada', durationMinutes = 50): Pick<ClaseEquipo, 'id' | 'localDate' | 'time' | 'startsAt' | 'durationMinutes' | 'status'> => ({
  id,
  localDate: DIA,
  time,
  startsAt: studioInstant(DIA, time),
  durationMinutes,
  status,
});
const seis = clase('seis', '18:00');
const NADA: ReadonlySet<string> = new Set();
const no = (message: string) => ({ ok: false as const, message });
const si = (notified: number) => ({ ok: true as const, data: { notified } });

describe('mover una clase (spec 6.2; moverP)', () => {
  const horas = (delDia = [seis, clase('siete', '19:00'), clase('diez', '10:00', 'cancelada')], ahora = studioInstant(DIA, '09:30'), tomadas = NADA, pasadas = NADA) =>
    tiraParaMover(seis, delDia, ahora, 0, { tomadas, pasadas });
  const tachadasDe = (h: ReturnType<typeof horas>) => h.filter((x) => !x.libre).map((x) => x.time);

  it('la elegida sigue libre solo si se puede: ni la que choca, ni la que ya pasó, ni la que tiene hoy', () => {
    const h = horas();
    expect(quedaLibre(h, '17:00')).toBe(true);
    expect(quedaLibre(h, '19:00')).toBe(false);
    expect(quedaLibre(h, '09:00')).toBe(false); // ya pasó
    expect(quedaLibre(h, '18:00')).toBe(false); // la que tiene hoy
    expect(quedaLibre(h, null)).toBe(false);
  });

  it('un solo salón: una clase a la media hora tapa las dos que toca, y la propia no se estorba', () => {
    const h = horas([seis, clase('media', '15:30')]);
    expect(tachadasDe(h).filter((t) => t >= '10:00' && t !== '18:00')).toEqual(['15:00', '16:00']);
    const media = clase('media', '18:30');
    expect(tiraParaMover(media, [media], studioInstant(DIA, '09:30'), 0, { tomadas: NADA, pasadas: NADA }).find((x) => x.time === '18:00')).toMatchObject({ libre: true });
  });

  it('lo que dice el servidor al guardar: otra clase se tacha; ya pasó o ya cerró, se suelta', () => {
    expect(tachaParaMover(no('A esa hora ya hay otra clase.'))).toBe(true);
    expect(tachaParaMover(no('Esa hora ya pasó.'))).toBe(false);
    expect(tachaParaMover(null)).toBe(false);
    expect(pasaLaHora(no('Esa hora ya pasó.'))).toBe(true);
    // Ya cerró su reserva (el servidor lo rechaza desde el bloque 8, como «Agregar una clase»): también se suelta.
    expect(pasaLaHora(no('A esa hora ya no se puede reservar: las reservas cierran 60 minutos antes de la clase.'))).toBe(true);
    expect(pasaLaHora(si(0))).toBe(false);
  });

  describe('la tira (bloque 8, punto 10): las 16 horas, tachadas con su motivo', () => {
    const tira = (ahora = studioInstant(DIA, '09:30'), cierraMinutos = 0, tomadas = NADA, pasadas = NADA) =>
      tiraParaMover(seis, [seis, clase('siete', '19:00'), clase('diez', '10:00', 'cancelada')], ahora, cierraMinutos, { tomadas, pasadas });
    const tachadas = (h: ReturnType<typeof tira>) => Object.fromEntries(h.filter((x) => !x.libre).map((x) => [x.time, x.porque]));

    it('salen las 16; tachadas la que tiene hoy, las que ya pasaron y las que chocan con otra en pie (la cancelada no estorba)', () => {
      const h = tira();
      expect(h).toHaveLength(16);
      expect(tachadas(h)).toEqual({ '06:00': 'paso', '07:00': 'paso', '08:00': 'paso', '09:00': 'paso', '18:00': 'la_de_hoy', '19:00': 'hay_clase' });
      expect(quedaLibre(h, '10:00')).toBe(true);
    });

    it('las que ya cerraron su reserva también van tachadas, como en «Agregar una clase»', () => {
      expect(tachadas(tira(studioInstant(DIA, '09:30'), 60))['10:00']).toBe('paso');
      expect(tachadas(tira(studioInstant(DIA, '09:30'), 60))['11:00']).toBeUndefined();
    });

    it('las que el servidor rechazó mientras tanto: tomada, «ya hay clase»; pasada, «ya pasó»', () => {
      const h = tira(undefined, 0, new Set(['12:00']), new Set(['13:00']));
      expect(tachadas(h)).toMatchObject({ '12:00': 'hay_clase', '13:00': 'paso' });
    });

    it('otro día: solo la que tiene hoy y la que choca', () => {
      expect(tachadas(tira(studioInstant('2026-12-09', '23:00')))).toEqual({ '18:00': 'la_de_hoy', '19:00': 'hay_clase' });
    });
  });

  it('si al abrir ya no se puede mover, dice por qué; si sigue en pie, nada', () => {
    const antes = studioInstant(DIA, '17:59');
    expect(seSigueMoviendo(seis, antes)).toBeNull();
    expect(seSigueMoviendo(undefined, antes)).toBe('No encontramos esa clase.');
    expect(seSigueMoviendo(clase('seis', '18:00', 'cancelada'), antes)).toBe('Esta clase ya estaba cancelada.');
    expect(seSigueMoviendo(seis, studioInstant(DIA, '18:00'))).toBe('Esta clase ya empezó.');
  });

  it('la pantalla de atrás quedó vieja si al leerla está a otra hora, con otra coach, cancelada o ya no la ve', () => {
    const pintada = { time: '18:00', coach: { id: 'a' }, status: 'programada' };
    const ahora = { time: '18:00', coachId: 'a', status: 'programada' };
    expect(cambioMientras(pintada, ahora)).toBe(false);
    for (const otra of [{ time: '12:00' }, { coachId: 'b' }, { status: 'cancelada' }]) expect(cambioMientras(pintada, { ...ahora, ...otra })).toBe(true);
    expect(cambioMientras(pintada, undefined)).toBe(true);
  });

  it('renglones y «Listo», con a cuántas avisó el servidor', () => {
    expect(subMover('Andrea', 4)).toBe('con Andrea · 4 alumnas');
    expect(subMover('Andrea', 1)).toBe('con Andrea · 1 alumna');
    expect(subMover('Andrea', 0)).toBe('con Andrea');
    // «Listo» dice a cuántas avisó el servidor: las que tienen lugar y las de la fila de espera (4 y 2).
    expect(textoListoMover('13:00', 6)).toBe('Listo. La clase pasó a la 1:00 PM y les avisamos a las 6 alumnas.');
    expect(textoListoMover('12:00', 0)).toBe('Listo. La clase pasó a las 12:00 PM.');
    expect(textoListoMover('13:00', 4)).toBe('Listo. La clase pasó a la 1:00 PM y les avisamos a las 4 alumnas.');
    expect(etiquetaCambio('18:00', '13:00')).toBe('De las 6:00 PM a la 1:00 PM');
    expect(etiquetaCambio('18:00', null)).toBe('Ahora es a las 6:00 PM');
  });

  it('qué dice al terminar: lo del servidor, o la frase de la hoja; sin respuesta, el internet', () => {
    const p = { de: '18:00', a: '12:00', perdida: false };
    expect(alMover(si(2), p)).toEqual({ listo: 'Listo. La clase pasó a las 12:00 PM y les avisamos a las 2 alumnas.' });
    expect(alMover(null, p)).toEqual({
      error: 'No se pudo mover. Revisa tu internet y vuelve a intentar.',
      aviso: 'No se pudo mover la clase de las 6:00 PM. Revisa tu internet y vuelve a intentar.',
    });
    expect(alMover(no(SERVER_ERROR), p)).toEqual({ error: 'No se pudo mover. Vuelve a intentar.', aviso: 'No se pudo mover la clase de las 6:00 PM. Vuelve a intentar.' });
    expect(alMover(no('A esa hora ya hay otra clase.'), p)).toEqual({
      error: 'A esa hora ya hay otra clase.',
      aviso: 'No se pudo mover la clase de las 6:00 PM. A esa hora ya hay otra clase.',
    });
  });

  it('un intento sin respuesta que sí se guardó: al repetir, es «Listo» (sin decir a cuántas); si fue otra persona, se dice dónde está', () => {
    const p = { de: '18:00', a: '12:00', perdida: true };
    expect(alMover(no('Elige una hora distinta.'), p)).toEqual({ listo: 'Listo. La clase pasó a las 12:00 PM.' });
    expect(alMover(no('Elige una hora distinta.'), { ...p, perdida: false })).toEqual({ error: 'La clase ya está a las 12:00 PM.', aviso: 'La clase ya está a las 12:00 PM.' });
    expect(alMover(no('A esa hora ya hay otra clase.'), p)).toMatchObject({ error: 'A esa hora ya hay otra clase.' });
  });
});

describe('cambiar de coach (spec 6.2; moverP)', () => {
  const martes = { dia: '2026-12-10', hoy: '2026-12-09', time: '19:00' };
  const hoy = { ...martes, dia: '2026-12-09' };

  it('renglones: quién la da, quién sigue después y a quiénes se les avisa', () => {
    expect(subCoach({ ...hoy, coach: 'Mary Tere' })).toBe('Hoy a las 7:00 PM · la da Mary Tere');
    expect(subCoach({ ...martes, coach: 'Andrea' })).toBe('El jueves 10 a las 7:00 PM · la da Andrea');
    expect(soloEstaVez({ ...hoy, deSiempre: 'Mary Tere' })).toBe('Solo por hoy; después sigue Mary Tere.');
    expect(soloEstaVez({ ...martes, deSiempre: 'Andrea' })).toBe('Solo esta clase; después sigue Andrea.');
    // Una clase extra: nadie «sigue después».
    expect(soloEstaVez({ ...martes, deSiempre: null })).toBe('Es solo esta vez; el horario fijo va en Ajustes.');
    expect(avisoCoach(4, false)).toBe('Les avisamos a las 4 alumnas; su lugar no cambia.');
    expect(avisoCoach(1, false)).toBe('Le avisamos a su alumna; su lugar no cambia.');
    expect(avisoCoach(0, false)).toBeNull();
    expect(avisoCoach(4, true)).toBeNull(); // ya empezó: el servidor no les avisa
  });

  it('el «Listo»: solo dice que avisó si el servidor avisó', () => {
    expect(textoListoCoach({ ...hoy, coach: 'Vero', avisadas: 4 })).toBe('Listo. Hoy a las 7:00 PM da la clase Vero. Ya les avisamos.');
    expect(textoListoCoach({ ...hoy, coach: 'Vero', avisadas: 1 })).toBe('Listo. Hoy a las 7:00 PM da la clase Vero. Ya le avisamos a su alumna.');
    expect(textoListoCoach({ ...martes, coach: 'Vero', avisadas: 0 })).toBe('Listo. El jueves 10 a las 7:00 PM da la clase Vero.');
  });

  it('qué dice al terminar; un intento sin respuesta que sí se guardó es «Listo»', () => {
    const p = { ...martes, coach: 'Vero', perdida: false };
    expect(alCambiarCoach(si(4), p)).toEqual({ listo: 'Listo. El jueves 10 a las 7:00 PM da la clase Vero. Ya les avisamos.' });
    expect(alCambiarCoach(null, p)).toEqual({
      error: 'No se pudo guardar. Revisa tu internet y vuelve a intentar.',
      aviso: 'No se pudo cambiar de coach la clase de las 7:00 PM. Revisa tu internet y vuelve a intentar.',
    });
    expect(alCambiarCoach(no(SERVER_ERROR), p)).toEqual({ error: 'No se pudo guardar. Vuelve a intentar.', aviso: 'No se pudo cambiar de coach la clase de las 7:00 PM. Vuelve a intentar.' });
    expect(alCambiarCoach(no('Esta clase ya terminó.'), p)).toMatchObject({ error: 'Esta clase ya terminó.' });
    expect(alCambiarCoach(no('Ya es su coach.'), { ...p, perdida: true })).toEqual({ listo: 'Listo. El jueves 10 a las 7:00 PM da la clase Vero.' });
    expect(alCambiarCoach(no('Ya es su coach.'), p)).toEqual({ error: 'Vero ya da esta clase.', aviso: 'Vero ya da esta clase.' });
  });

  it('la que ya no puede darla sale de la lista', () => {
    expect(loQuitaDeLaLista(no('Vero ya da otra clase a esa hora.'))).toBe(true);
    expect(loQuitaDeLaLista(no('No encontramos a esa coach.'))).toBe(true);
    expect(loQuitaDeLaLista(no('Esta clase ya terminó.'))).toBe(false);
    expect(loQuitaDeLaLista(null)).toBe(false);
  });

  it('cuántas por renglón: en celular hasta cuatro, sin dejar una sola abajo; en computadora hasta cinco', () => {
    expect([1, 2, 4, 5, 6, 7].map((n) => coachesPorRenglon(n).celular)).toEqual([1, 2, 4, 3, 3, 4]);
    // Seis: tres y tres, no cinco y una sola abajo.
    expect([1, 4, 5, 6, 7, 8, 10, 11].map((n) => coachesPorRenglon(n).computadora)).toEqual([1, 4, 5, 3, 4, 4, 5, 4]);
  });
});
