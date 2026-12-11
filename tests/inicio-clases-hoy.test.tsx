import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { VistaClases } from '@/app/panel/inicio/clases-hoy';
import { DIA, HOY, MARY_TERE, a, claseDeHoy } from '@/app/panel/muestrario/inicio/datos-clases';
import type { ClaseEquipo } from '@/lib/equipo/dia';
import type { Quien } from '@/lib/equipo/inicio/saludo';

const TEMPRANO = a('08:48');
const delDibujo = (ahora: Date) => DIA.map(([hora, n, coach]) => claseDeHoy(hora, n, ahora, { coach }));
const html = (datos: ClaseEquipo[], ahora = TEMPRANO, quien: Quien = 'estudio') => renderToStaticMarkup(<VistaClases datos={datos} quien={quien} permisos={[]} ahora={ahora} />);

/** Cada clase de la lista: su nombre para el lector, su dirección y si en celular no sale. */
const lista = (h: string) =>
  [...h.matchAll(/<li([^>]*)>.*?<\/li>/g)].map(([li, atributos]) => ({
    nombre: /aria-label="([^"]*)"/.exec(li)![1],
    href: /href="([^"]*)"/.exec(li)![1].replaceAll('&amp;', '&'),
    soloPc: atributos.includes('max-lg:hidden'),
    html: li,
  }));

describe('las clases de hoy (spec 5.5)', () => {
  it('cada una dice su hora, su coach, cómo va y lleva a su clase', () => {
    expect(lista(html(delDibujo(TEMPRANO))).map((c) => c.nombre)).toEqual([
      '8:00 AM, con José, 4 de 5, En clase',
      '9:00 AM, con José, Llena, Sigue en 12 min',
      '10:00 AM, con José, 3 de 5',
      '6:00 PM, con Mary Tere, Llena',
      '7:00 PM, con Mary Tere, 4 de 5',
      '8:00 PM, con Mary Tere, 1 de 5',
    ]);
    expect(lista(html(delDibujo(TEMPRANO)))[2].href).toBe(`/panel/clases?dia=${HOY}&clase=c-10:00`);
  });

  it('los dos títulos y las dos ligas: el día en celular, la semana en computadora', () => {
    const h = html(delDibujo(TEMPRANO));
    expect(h).toMatch(/lg:hidden">Las clases que siguen</);
    expect(h).toMatch(/max-lg:hidden">Las clases de hoy</);
    expect(h).toMatch(new RegExp(`<a[^>]*class="[^"]* lg:hidden[^"]*"[^>]*href="/panel/clases\\?dia=${HOY}"[^>]*>Ver todo el día<`));
    expect(h).toMatch(/<a[^>]*max-lg:hidden[^>]*href="\/panel\/clases\?vista=semana"[^>]*>Ver la semana</);
  });

  it('en celular salen solo las que no han terminado; en computadora, todas', () => {
    const c = lista(html(delDibujo(a('11:00')), a('11:00')));
    expect(c).toHaveLength(6);
    expect(c.map((x) => x.soloPc)).toEqual([true, true, true, false, false, false]);
  });

  it('la que está en curso dice «En clase», y «Sigue en…» solo la primera que falta y desde una hora antes', () => {
    const nombres = (hora: string) => lista(html(delDibujo(a(hora)), a(hora))).map((x) => x.nombre);
    expect(nombres('09:00').filter((n) => /En clase/.test(n))).toEqual(['9:00 AM, con José, Llena, En clase']);
    expect(nombres('09:00').filter((n) => /Sigue/.test(n))).toEqual(['10:00 AM, con José, 3 de 5, Sigue en 60 min']);
    expect(nombres('16:30').some((n) => /Sigue|En clase/.test(n))).toBe(false);
    // Por segundos, nunca «Sigue en 0 min».
    const casi = new Date(a('09:00').getTime() - 5_000);
    expect(lista(html(delDibujo(casi), casi))[1].nombre).toContain('Sigue en 1 min');
  });

  it('la hora es la que llega en `ahora`, no la del aparato', () => {
    const pasada = a('08:20');
    expect(lista(html([claseDeHoy('08:00', 2, pasada)], pasada))[0].nombre).toContain('En clase');
  });

  it('terminada, cuántas llegaron, como en Clases', () => {
    const tarde = a('21:00');
    const nombre = (n: number, faltaron = 0) => lista(html([claseDeHoy('08:00', n, tarde, { faltaron })], tarde))[0].nombre;
    expect(nombre(4, 1)).toBe('8:00 AM, con José, Llegaron 3, Ya terminó');
    expect(nombre(1)).toBe('8:00 AM, con José, Llegó 1, Ya terminó');
    expect(nombre(0)).toBe('8:00 AM, con José, Nadie reservó, Ya terminó');
  });

  it('terminada y con alguien sin marcar: sus lugares, nunca «Llena» ni cuántas llegaron', () => {
    const tarde = a('21:00');
    const nombre = (n: number, quien: Quien, mas = {}) => lista(html([claseDeHoy('08:00', n, tarde, { sinMarcar: 1, ...mas })], tarde, quien))[0];
    for (const quien of ['estudio', 'coach'] as const) {
      const c = nombre(5, quien);
      expect(c.nombre).toBe(`8:00 AM, ${quien === 'coach' ? '5 alumnas' : 'con José'}, 5 de 5, Ya terminó`);
      expect(c.html).not.toMatch(/Llena|Lleg/);
    }
    expect(nombre(4, 'estudio', { sinMarcar: 4 }).nombre).toBe('8:00 AM, con José, 4 de 5, Ya terminó');
    // Sin reservas no hay lista que pasar.
    expect(nombre(0, 'coach').nombre).toBe('8:00 AM, Nadie reservó, Ya terminó');
  });

  it('lo apartado para la lista de espera no es lugar libre, y «Llena» va solo a la derecha', () => {
    for (const clase of [claseDeHoy('18:00', 4, TEMPRANO, { apartados: 1 }), claseDeHoy('18:00', 5, TEMPRANO)]) {
      const [c] = lista(html([clase]));
      expect(c.nombre).toBe('6:00 PM, con José, Llena');
      // Una vez en cada forma (la tarjeta y el renglón), en el lugar de «4 de 5» y no abajo del nombre.
      expect(c.html.match(/<b[^>]*>Llena<\/b>/g)).toHaveLength(2);
      expect(c.html.match(/>Llena</g)).toHaveLength(2);
      expect(c.html).not.toMatch(/de 5/);
    }
  });

  it('cancelada: con su marca, sin lugares ni cómo va', () => {
    const [c] = lista(html([claseDeHoy('09:00', 3, TEMPRANO, { status: 'cancelada', coach: MARY_TERE }), claseDeHoy('10:00', 3, TEMPRANO)]));
    expect(c.nombre).toBe('9:00 AM, con Mary Tere, Cancelada');
    expect(c.html).not.toMatch(/de 5|Queda|Sigue/);
    expect(c.html).toContain('line-through');
    // La que sigue es la primera en pie: la cancelada no le quita su lugar.
    expect(lista(html([claseDeHoy('09:00', 3, TEMPRANO, { status: 'cancelada' }), claseDeHoy('09:30', 3, TEMPRANO)]))[1].nombre).toContain('Sigue en 42 min');
  });
});

describe('a la coach, las suyas', () => {
  const suyas = (ahora: Date) => delDibujo(ahora).slice(0, 3);
  it('un solo título, sin «Ver todo el día» y con sus alumnas en lugar de su nombre', () => {
    const h = html(suyas(TEMPRANO), TEMPRANO, 'coach');
    expect(h).toMatch(/<h2[^>]*>Tus clases de hoy<\/h2>/);
    expect(h).not.toContain('Ver todo el día');
    expect(h).toContain('Ver la semana');
    expect(h).not.toContain('José');
    expect(lista(h).map((c) => c.nombre)).toEqual(['8:00 AM, 4 alumnas, 4 de 5, En clase', '9:00 AM, 5 alumnas, Llena, Sigue en 12 min', '10:00 AM, 3 alumnas, 3 de 5']);
    expect(lista(html([claseDeHoy('10:00', 1, TEMPRANO)], TEMPRANO, 'coach'))[0].nombre).toBe('10:00 AM, 1 alumna, 1 de 5');
  });
});

describe('sin clases que enseñar', () => {
  it('hoy no hay: un renglón, sin lista ni «Ver todo el día»', () => {
    const h = html([]);
    expect(h.match(/Hoy no hay clases\./g)).toHaveLength(1);
    expect(h).not.toContain('<li');
    expect(h).not.toContain('Ver todo el día');
  });
  it('a la coach, «Hoy no das clases.», también si se cancelaron todas las suyas', () => {
    for (const datos of [[], [claseDeHoy('09:00', 3, TEMPRANO, { status: 'cancelada' })]]) {
      const h = html(datos, TEMPRANO, 'coach');
      expect(h.match(/Hoy no das clases\./g)).toHaveLength(1);
      expect(h).not.toContain('Hoy no hay clases');
      expect(h).not.toContain('<li');
    }
    expect(html([claseDeHoy('08:00', 3, a('21:00'))], a('21:00'), 'coach')).toContain('Ya terminaron las clases de hoy.');
  });
  it('ya terminaron todas: en celular lo dice; en computadora siguen saliendo', () => {
    const h = html(delDibujo(a('21:00')), a('21:00'));
    expect(h).toMatch(/class="[^"]*\blg:hidden\b[^"]*"[^>]*>(?:(?!<\/div>).)*Ya terminaron las clases de hoy\./);
    expect(h).toMatch(/<ul class="[^"]*max-lg:hidden/);
    expect(lista(h)).toHaveLength(6);
    expect(h).toContain('Ver todo el día');
  });
  it('si se canceló todo, «Hoy no hay clases.» una sola vez y en los dos anchos, antes o después de su hora', () => {
    for (const ahora of [a('07:00'), a('21:00')]) {
      const h = html(DIA.map(([hora, n, coach]) => claseDeHoy(hora, n, ahora, { coach, status: 'cancelada' })), ahora);
      expect(h.match(/Hoy no hay clases\./g)).toHaveLength(1);
      expect(h).not.toMatch(/lg:hidden[^>]*>(?:(?!<\/div>).)*Hoy no hay clases/);
      expect(h).not.toContain('<li');
      expect(h).not.toContain('Ya terminaron');
      // En Clases se ve qué pasó con ellas.
      expect(h).toContain('Ver todo el día');
    }
  });
  it('terminó la mañana y se canceló la tarde: en celular ya terminaron; en computadora, todas, con la tarde tachada', () => {
    const ahora = a('11:00');
    const h = html(DIA.map(([hora, n, coach]) => claseDeHoy(hora, n, ahora, { coach, status: hora >= '12:00' ? 'cancelada' : 'programada' })), ahora);
    expect(h).toContain('Ya terminaron las clases de hoy.');
    expect(h).toMatch(/<ul class="[^"]*max-lg:hidden/);
    expect(lista(h).map((c) => /Cancelada/.test(c.nombre))).toEqual([false, false, false, true, true, true]);
  });
  it('si falta una, no sale el vacío', () => {
    expect(html(delDibujo(a('19:55')), a('19:55'))).not.toContain('Ya terminaron');
  });
});
