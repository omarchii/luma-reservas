import { describe, expect, it } from 'vitest';
import { compararTurno, resumirCambios, type CambioDeClase, type ClaseDelTurno, type HoraNueva } from '@/lib/booking/horario-cambio';

/** Una clase del turno: por omisión de José, de 50 minutos, en pie, del horario (ni extra ni ajustada) y sin alumnas. */
const clase = (time: string, o: Partial<ClaseDelTurno> = {}): ClaseDelTurno => ({
  id: `c${time}`, time, coachId: 'jose', durationMinutes: 50, status: 'programada', extra: false, ajustada: false, conAlumnas: false, cancelOrigen: null, ...o,
});
const hora = (time: string, coachId = 'jose', durationMinutes = 50): HoraNueva => ({ slotId: `s${time}`, time, coachId, durationMinutes });

/** Cada cambio en una línea corta, en orden, para comparar sin depender del orden en que salen. */
const ver = (cambios: CambioDeClase[]) =>
  cambios
    .map((c) => {
      switch (c.tipo) {
        case 'mano':
          return `mano ${c.classId}${c.ocupa ? ` ocupa ${c.ocupa.time}` : ''}`;
        case 'conAlumnas':
          return `conAlumnas ${c.classId}${c.ocupa ? ` ocupa ${c.ocupa.time}` : ''}`;
        case 'queda':
          return `queda ${c.classId}`;
        case 'cambia':
          return `cambia ${c.classId} a ${c.nueva.time} ${c.nueva.coachId} ${c.nueva.durationMinutes}${c.mover ? ' mover' : ''}${c.coach ? ' coach' : ''}${c.duracion ? ' duracion' : ''}`;
        case 'cancelar':
          return `cancelar ${c.classId}`;
        case 'crear':
          return `crear ${c.nueva.time} ${c.nueva.coachId}`;
        case 'cerrada':
          return `cerrada ${c.classId}${c.queda ? ` queda ${c.queda.time}` : ''}${c.reemplaza ? ` reemplaza ${c.reemplaza.time} ${c.reemplaza.coachId}` : ''}`;
      }
    })
    .sort();

describe('compararTurno (decisión 4)', () => {
  it('el ejemplo del usuario: lunes 6, 7 y 8 PM con José pasa a 7 y 8 PM con Andy', () => {
    const cambios = compararTurno([clase('18:00'), clase('19:00'), clase('20:00')], [hora('19:00', 'andy'), hora('20:00', 'andy')]);
    expect(ver(cambios)).toEqual(['cambia c19:00 a 19:00 andy 50 coach', 'cambia c20:00 a 20:00 andy 50 coach', 'cancelar c18:00']);
    expect(resumirCambios(cambios)).toEqual({ mover: 0, coach: 2, cancelar: 1, crear: 0 });
  });

  it('lo que no cambia se queda', () => {
    const cambios = compararTurno([clase('18:00'), clase('19:00')], [hora('18:00'), hora('19:00')]);
    expect(ver(cambios)).toEqual(['queda c18:00', 'queda c19:00']);
    expect(resumirCambios(cambios)).toEqual({ mover: 0, coach: 0, cancelar: 0, crear: 0 });
  });

  it('la duración nueva no cuenta en el resumen', async () => {
    // Decidido por el usuario el 2026-12-07 (revisión del plan, P2-M5). Desde la regla del 2026-12-08 no hay aviso: las
    // clases que cambian no tienen alumnas.
    const cambios = compararTurno([clase('18:00')], [hora('18:00', 'jose', 45)]);
    expect(ver(cambios)).toEqual(['cambia c18:00 a 18:00 jose 45 duracion']);
    expect(resumirCambios(cambios)).toEqual({ mover: 0, coach: 0, cancelar: 0, crear: 0 });
  });

  it('primero misma hora con misma hora; lo que sobra, en orden (la primera con la primera)', () => {
    expect(ver(compararTurno([clase('17:00'), clase('18:00')], [hora('19:00'), hora('20:00')]))).toEqual([
      'cambia c17:00 a 19:00 jose 50 mover',
      'cambia c18:00 a 20:00 jose 50 mover',
    ]);
    const cambios = compararTurno([clase('18:00'), clase('19:00'), clase('20:00')], [hora('17:00', 'andy'), hora('19:00', 'andy'), hora('20:00', 'andy'), hora('21:00', 'andy')]);
    expect(ver(cambios)).toEqual([
      'cambia c18:00 a 17:00 andy 50 mover coach',
      'cambia c19:00 a 19:00 andy 50 coach',
      'cambia c20:00 a 20:00 andy 50 coach',
      'crear 21:00 andy',
    ]);
    expect(resumirCambios(cambios)).toEqual({ mover: 1, coach: 3, cancelar: 0, crear: 1 });
  });

  it('una hora nueva sin clase crea la suya', () => {
    expect(ver(compararTurno([], [hora('18:00'), hora('19:00')]))).toEqual(['crear 18:00 jose', 'crear 19:00 jose']);
  });

  it('una extra solo se empareja con su misma hora y nunca se toca', () => {
    expect(ver(compararTurno([clase('18:00'), clase('21:00', { extra: true, coachId: 'gaby' })], [hora('19:00', 'andy'), hora('21:00', 'andy')]))).toEqual([
      'cambia c18:00 a 19:00 andy 50 mover coach',
      'mano c21:00 ocupa 21:00',
    ]);
    // Con otra hora libre, la extra no la toma: la hora crea su clase y la extra se queda como está.
    expect(ver(compararTurno([clase('21:00', { extra: true, coachId: 'gaby' })], [hora('19:00')]))).toEqual(['crear 19:00 jose', 'mano c21:00']);
  });

  it('una ajustada a mano gana y puede quedarse con una hora nueva distinta al emparejar en orden', () => {
    const cambios = compararTurno([clase('18:30', { ajustada: true }), clase('19:00'), clase('20:00')], [hora('18:00'), hora('19:00'), hora('20:00')]);
    expect(ver(cambios)).toEqual(['mano c18:30 ocupa 18:00', 'queda c19:00', 'queda c20:00']);
  });

  it('una cancelada a mano ocupa su hora: no se crea otra (también las canceladas de antes, sin origen)', () => {
    expect(ver(compararTurno([clase('18:00', { status: 'cancelada', cancelOrigen: 'clase' }), clase('19:00')], [hora('18:00', 'andy'), hora('19:00', 'andy')]))).toEqual([
      'cambia c19:00 a 19:00 andy 50 coach',
      'mano c18:00 ocupa 18:00',
    ]);
    expect(ver(compararTurno([clase('18:00', { status: 'cancelada', cancelOrigen: null })], [hora('18:00')]))).toEqual(['mano c18:00 ocupa 18:00']);
    // Una extra o una ajustada cerrada con el día también es hecha a mano (la del horario cerrada con el día, más abajo).
    expect(ver(compararTurno([clase('18:00', { status: 'cancelada', cancelOrigen: 'tarde', extra: true })], [hora('18:00')]))).toEqual(['mano c18:00 ocupa 18:00']);
    expect(ver(compararTurno([clase('18:00', { status: 'cancelada', cancelOrigen: 'dia', ajustada: true })], [hora('19:00')]))).toEqual(['crear 19:00 jose', 'mano c18:00']);
  });

  it('una cancelada a mano solo ocupa su misma hora: no le quita la hora a una clase con reservas', () => {
    // Revisión del plan, P2-I3 (decidido por el usuario el 2026-12-07). La de las 6 la canceló el equipo y la de las 7 tiene
    // reservas; el horario nuevo es solo 8 PM: la de las 7 pasa a las 8 con sus reservas y nada se cancela (antes, la
    // cancelada se quedaba con las 8 y la de las 7 se cancelaba).
    const cambios = compararTurno([clase('18:00', { status: 'cancelada', cancelOrigen: 'clase' }), clase('19:00')], [hora('20:00')]);
    expect(ver(cambios)).toEqual(['cambia c19:00 a 20:00 jose 50 mover', 'mano c18:00']);
    expect(resumirCambios(cambios)).toEqual({ mover: 1, coach: 0, cancelar: 0, crear: 0 });
    // Sola, una cancelada a mano de otra hora no aparta nada: la hora nueva crea su clase.
    expect(ver(compararTurno([clase('18:00', { status: 'cancelada', cancelOrigen: null })], [hora('20:00')]))).toEqual(['crear 20:00 jose', 'mano c18:00']);
  });

  it('lo que sobra en pie (del horario y ajustadas, juntas) va en orden de hora: no se cruzan', () => {
    // Corregido el 2026-12-07: con las ajustadas al final, la de las 7:30 se iba a las 6:00 y quedaba encimada con la
    // ajustada de las 6:30. En orden, la ajustada se queda en su hora y ocupa las 6:00; la de las 7:30 pasa a las 8:00.
    const cambios = compararTurno([clase('18:30', { ajustada: true }), clase('19:30')], [hora('18:00'), hora('20:00')]);
    expect(ver(cambios)).toEqual(['cambia c19:30 a 20:00 jose 50 mover', 'mano c18:30 ocupa 18:00']);
    expect(resumirCambios(cambios)).toEqual({ mover: 1, coach: 0, cancelar: 0, crear: 0 });
    // Con una sola hora nueva, la primera en orden (la ajustada) la ocupa sin moverse y la del horario que sobra se cancela.
    expect(ver(compararTurno([clase('18:30', { ajustada: true }), clase('19:00')], [hora('20:00')]))).toEqual(['cancelar c19:00', 'mano c18:30 ocupa 20:00']);
    expect(ver(compararTurno([clase('18:30', { ajustada: true }), clase('19:00')], [hora('20:00'), hora('21:00')]))).toEqual([
      'cambia c19:00 a 21:00 jose 50 mover',
      'mano c18:30 ocupa 20:00',
    ]);
  });

  it('las canceladas por un horario anterior no cuentan', () => {
    expect(ver(compararTurno([clase('18:00', { status: 'cancelada', cancelOrigen: 'horario' })], [hora('18:00')]))).toEqual(['crear 18:00 jose']);
    // A la misma hora, una cancelada por horario y una en pie: solo cuenta la en pie.
    expect(
      ver(compararTurno([clase('18:00', { id: 'vieja', status: 'cancelada', cancelOrigen: 'horario' }), clase('18:00', { id: 'nueva' })], [hora('18:00', 'andy')])),
    ).toEqual(['cambia nueva a 18:00 andy 50 coach']);
  });

  it('dos a la misma hora (en pie y cancelada a mano): la en pie se empareja y la otra no se toca', () => {
    expect(
      ver(compararTurno([clase('18:00', { id: 'b', status: 'cancelada', cancelOrigen: 'clase' }), clase('18:00', { id: 'a' })], [hora('18:00', 'andy')])),
    ).toEqual(['cambia a a 18:00 andy 50 coach', 'mano b']);
  });

  it('quitar el turno: las del horario se cancelan; lo hecho a mano se queda', () => {
    const cambios = compararTurno(
      [clase('18:00', { ajustada: true }), clase('19:00'), clase('20:00', { status: 'cancelada', cancelOrigen: 'dia' }), clase('21:00', { extra: true })],
      [],
    );
    expect(ver(cambios)).toEqual(['cancelar c19:00', 'cerrada c20:00', 'mano c18:00', 'mano c21:00']);
    expect(resumirCambios(cambios)).toEqual({ mover: 0, coach: 0, cancelar: 1, crear: 0 });
  });

  it('una del horario con alumnas no se toca y solo ocupa su misma hora (regla del usuario del 2026-12-08)', () => {
    // Sin hora nueva: se queda como está (no se cancela) y las demás se acomodan.
    const cambios = compararTurno([clase('18:00', { conAlumnas: true }), clase('19:00'), clase('20:00')], [hora('19:00', 'andy'), hora('20:00', 'andy')]);
    expect(ver(cambios)).toEqual(['cambia c19:00 a 19:00 andy 50 coach', 'cambia c20:00 a 20:00 andy 50 coach', 'conAlumnas c18:00']);
    expect(resumirCambios(cambios)).toEqual({ mover: 0, coach: 2, cancelar: 0, crear: 0 });
    // A su misma hora con otra coach: no le cambia la coach, pero esa hora no crea otra clase.
    expect(ver(compararTurno([clase('18:00', { conAlumnas: true })], [hora('18:00', 'andy')]))).toEqual(['conAlumnas c18:00 ocupa 18:00']);
    // A su misma hora e igual: se queda (toma el renglón nuevo, nada más).
    expect(ver(compararTurno([clase('18:00', { conAlumnas: true })], [hora('18:00')]))).toEqual(['queda c18:00']);
  });

  it('una del horario con alumnas no aparta otra hora: la que sobra en pie la toma (y si se le encima, lo frena el guardado)', () => {
    // Sin alumnas, la de las 6 iría a las 6:30 y la de las 7 a las 8. Con alumnas, la de las 6 se queda y la de las 7 toma
    // las 6:30: queda encimada con la de las 6 y `planDelDia` lo dice en `choque` (tareas 11 y 12).
    expect(ver(compararTurno([clase('18:00', { conAlumnas: true }), clase('19:00')], [hora('18:30'), hora('20:00')]))).toEqual([
      'cambia c19:00 a 18:30 jose 50 mover',
      'conAlumnas c18:00',
      'crear 20:00 jose',
    ]);
  });

  it('lo hecho a mano con alumnas sigue su regla de siempre', () => {
    // La ajustada se queda en su hora y puede ocupar otra al emparejar en orden; la extra, solo su misma hora.
    expect(ver(compararTurno([clase('18:30', { ajustada: true, conAlumnas: true }), clase('19:00'), clase('20:00')], [hora('18:00'), hora('19:00'), hora('20:00')]))).toEqual([
      'mano c18:30 ocupa 18:00',
      'queda c19:00',
      'queda c20:00',
    ]);
    expect(ver(compararTurno([clase('21:00', { extra: true, conAlumnas: true })], [hora('19:00')]))).toEqual(['crear 19:00 jose', 'mano c21:00']);
  });

  it('una del horario cerrada con «Cerrar este día» (el turno no quedó cerrado entero): volver a abrir trae el horario nuevo', () => {
    // Revisión de calidad de la tarea 12, I1 (b). Igual a su hora nueva: sigue cerrada y toma el renglón nuevo.
    expect(ver(compararTurno([clase('18:00', { status: 'cancelada', cancelOrigen: 'tarde' })], [hora('18:00')]))).toEqual(['cerrada c18:00 queda 18:00']);
    // A su misma hora con otra coach (u otra duración): la vieja pasa a cancelada por el horario y la hora nueva nace cerrada.
    expect(ver(compararTurno([clase('18:00', { status: 'cancelada', cancelOrigen: 'dia' }), clase('19:00')], [hora('18:00', 'andy'), hora('19:00', 'andy')]))).toEqual([
      'cambia c19:00 a 19:00 andy 50 coach',
      'cerrada c18:00 reemplaza 18:00 andy',
    ]);
    expect(ver(compararTurno([clase('18:00', { status: 'cancelada', cancelOrigen: 'manana' })], [hora('18:00', 'jose', 45)]))).toEqual(['cerrada c18:00 reemplaza 18:00 jose']);
    // Sin hora nueva a su hora: pasa a cancelada por el horario y no aparta ninguna hora (la de las 8 se crea en pie).
    const cambios = compararTurno([clase('18:00', { status: 'cancelada', cancelOrigen: 'dia' }), clase('19:00'), clase('20:00')], [hora('19:00', 'andy'), hora('20:00', 'andy'), hora('21:00', 'andy')]);
    expect(ver(cambios)).toEqual(['cambia c19:00 a 19:00 andy 50 coach', 'cambia c20:00 a 20:00 andy 50 coach', 'cerrada c18:00', 'crear 21:00 andy']);
    // Nada de esto lo verían las alumnas: no cuenta en el resumen.
    expect(resumirCambios(cambios)).toEqual({ mover: 0, coach: 2, cancelar: 0, crear: 1 });
    // A su hora hay una en pie (una extra abierta en su hueco): la extra ocupa la hora y la cerrada pasa al horario.
    expect(
      ver(compararTurno([clase('18:00', { id: 'b', status: 'cancelada', cancelOrigen: 'dia' }), clase('18:00', { id: 'a', extra: true, coachId: 'gaby' })], [hora('18:00')])),
    ).toEqual(['cerrada b', 'mano a ocupa 18:00']);
  });
});
