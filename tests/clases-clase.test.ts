import { describe, expect, it } from 'vitest';
import { studioInstant } from '@/lib/booking/time';
import { abreLlegoSinReserva, cortarNota, cuandoEmpieza, largoDeNota, marcaDe, nombreCorto, notaCambiada, quienNoSeEntero, senasDe, textoDeSalud, vienenAlumnas } from '@/lib/panel/clases/clase';

const a = (hora: string) => studioInstant('2026-12-09', hora);

describe('la cabecera y la lista de una clase', () => {
  it('junto a los círculos, antes de la primera marca: cuántas vienen (`lugaresFila`, libre-d.js:461; espera8, coach8)', () => {
    expect(vienenAlumnas(5)).toBe('Vienen 5 alumnas.');
    expect(vienenAlumnas(4)).toBe('Vienen 4 alumnas.');
    expect(vienenAlumnas(1)).toBe('Viene 1 alumna.');
  });
  it('quién no se ha enterado de que se canceló: una, dos (con su inicial si se llaman igual), más, nadie', () => {
    const a = (name: string, lastName = 'Burgos') => ({ name, lastName });
    expect(quienNoSeEntero([a('Natalia')])).toBe('Natalia no se ha enterado: está en Inicio.');
    expect(quienNoSeEntero([a('Natalia'), a('Ana')])).toBe('Natalia y Ana no se han enterado: están en Inicio.');
    expect(quienNoSeEntero([a('Ana'), a('Ana', 'Ruiz')])).toBe('Ana B. y Ana R. no se han enterado: están en Inicio.');
    expect(quienNoSeEntero([a('Natalia'), a('Ana'), a('Sofía'), a('Eva')])).toBe('Natalia y 3 más no se han enterado: están en Inicio.');
    expect(quienNoSeEntero([])).toBeNull();
  });

  const c = { time: '08:00', startsAt: a('08:00'), durationMinutes: 50 };
  it('cuándo empieza, en computadora (`d-kh-e`, libre-d.js:469)', () => {
    expect(cuandoEmpieza(c, a('06:00'), 'computadora')).toEqual({ texto: 'En la mañana', punto: false });
    expect(cuandoEmpieza(c, a('07:12'), 'computadora')).toEqual({ texto: 'Empieza en 48 min', punto: false });
    expect(cuandoEmpieza(c, a('08:05'), 'computadora')).toEqual({ texto: 'Empezó hace 5 min', punto: false });
    expect(cuandoEmpieza(c, a('08:00'), 'computadora')).toEqual({ texto: 'Empieza ahora', punto: false });
    // Terminada, también lleva su punto (`punto(cu)` cuando `f === 'fin'`, libre-d.js:469).
    expect(cuandoEmpieza(c, a('09:00'), 'computadora')).toEqual({ texto: 'Ya terminó', punto: true });
    expect(cuandoEmpieza({ ...c, time: '18:00', startsAt: a('18:00') }, a('07:00'), 'computadora').texto).toBe('En la tarde');
  });
  it('en celular, con su punto tierra (`punto` y `cuando`, libre-d.js:19 y 33)', () => {
    expect(cuandoEmpieza(c, a('07:52'), 'celular')).toEqual({ texto: 'Sigue en 8 min', punto: true });
    expect(cuandoEmpieza(c, a('08:05'), 'celular')).toEqual({ texto: 'En clase', punto: true });
    expect(cuandoEmpieza(c, a('09:00'), 'celular')).toEqual({ texto: 'Ya terminó', punto: true });
    expect(cuandoEmpieza(c, a('06:00'), 'celular')).toEqual({ texto: 'En la mañana', punto: false });
  });
  it('si el servidor ya la dio por terminada, eso manda sobre el reloj del aparato (que puede ir atrás)', () => {
    for (const en of ['celular', 'computadora'] as const) expect(cuandoEmpieza({ ...c, terminada: true }, a('08:45'), en)).toEqual({ texto: 'Ya terminó', punto: true });
  });
  it('con la clase terminada, sin falta es «Llegó», como la cuenta el día (decisión 10), aunque el reloj aún no la cierre', () => {
    expect(marcaDe({ status: 'reservada', attendance: null }, true)).toBe('llego');
    expect(marcaDe({ status: 'reservada', attendance: 'falta' }, true)).toBe('falta');
    expect(marcaDe({ status: 'falta', attendance: null }, true)).toBe('falta');
    // Una de hoy a la que le falta la lista: solo lo marcado, también ya cerrada por el reloj.
    expect(marcaDe({ status: 'reservada', attendance: null }, true, true)).toBeNull();
    expect(marcaDe({ status: 'tomada', attendance: null }, true, true)).toBeNull();
    expect(marcaDe({ status: 'tomada', attendance: 'llego' }, true, true)).toBe('llego');
  });
  it('la nota cambió si dice otra cosa, no por un espacio de más', () => {
    expect(notaCambiada('Clara llega tarde', 'Clara llega tarde')).toBe(false);
    expect(notaCambiada('Clara llega tarde ', 'Clara llega tarde')).toBe(false);
    expect(notaCambiada('  ', null)).toBe(false);
    expect(notaCambiada('Clara', null)).toBe(true);
    expect(notaCambiada('', 'Clara llega tarde')).toBe(true);
  });
  it('el nombre corto y la marca de la lista', () => {
    expect(nombreCorto({ name: 'Clara', lastName: 'Clases' })).toBe('Clara C.');
    expect(nombreCorto({ name: 'Ana', lastName: '' })).toBe('Ana');
    expect(marcaDe({ status: 'reservada', attendance: null })).toBeNull();
    expect(marcaDe({ status: 'reservada', attendance: 'llego' })).toBe('llego');
    expect(marcaDe({ status: 'falta', attendance: null })).toBe('falta');
    expect(marcaDe({ status: 'tomada', attendance: null })).toBe('llego');
  });
  it('las señas de su paquete: «vence hoy» solo si la clase es de hoy', () => {
    const r = (sinClases: boolean, venceEseDia: boolean) => ({ marcas: { sinClases, venceEseDia } });
    expect(senasDe(r(false, false), true)).toEqual([]);
    expect(senasDe(r(true, true), true)).toEqual(['Su paquete vence hoy', 'Es su última clase']);
    expect(senasDe(r(false, true), false)).toEqual(['Su paquete vence ese día']);
  });
  it('la salud: la lesión y el embarazo (`SaludParaEquipo`, reservas-2:src/lib/equipo/dia.ts:22)', () => {
    expect(textoDeSalud(null)).toBeNull();
    expect(textoDeSalud({ lesion: 'Rodilla derecha', embarazo: false })).toBe('Rodilla derecha');
    expect(textoDeSalud({ lesion: null, embarazo: true })).toBe('Embarazo');
    expect(textoDeSalud({ lesion: 'Rodilla derecha', embarazo: true })).toBe('Rodilla derecha · Embarazo');
    expect(textoDeSalud({ lesion: null, embarazo: false })).toBeNull();
  });
  it('el largo de la nota se cuenta en letras, como el servidor (`[...note].length`, reservas-2:src/lib/equipo/nota.ts:19-20)', () => {
    expect(largoDeNota('Bien 💪')).toBe(6);
    expect(cortarNota('Bien 💪 hoy', 6)).toBe('Bien 💪');
  });
  it('«Reservar por una alumna» abre «Llegó sin reserva» solo en una clase de hoy sin terminar, con su entrada y `reservas.alumnas` (cambio aceptado 25)', () => {
    const hoy = '2026-12-09';
    const puede = new Set(['reservas.alumnas'] as const);
    const c = { localDate: hoy, terminada: false, status: 'programada' as const };
    expect(abreLlegoSinReserva(c, hoy, puede, true)).toBe(true);
    // Sin la entrada (Alumnas aún apagado): el reservar de siempre, igual que antes.
    expect(abreLlegoSinReserva(c, hoy, puede, false)).toBe(false);
    expect(abreLlegoSinReserva({ ...c, terminada: true }, hoy, puede, true)).toBe(false);
    expect(abreLlegoSinReserva({ ...c, status: 'cancelada' }, hoy, puede, true)).toBe(false);
    expect(abreLlegoSinReserva({ ...c, localDate: '2026-12-10' }, hoy, puede, true)).toBe(false);
    expect(abreLlegoSinReserva(c, hoy, new Set(['clases.ver_todas'] as const), true)).toBe(false);
  });
});
