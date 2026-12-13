import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ClasesHoy } from '@/app/panel/inicio/clases-hoy';
import { Saludo } from '@/app/panel/inicio/saludo';
import { CASOS_CIERRE, CASOS_CIERRE_FGH, DIA, HORAS_CIERRE, HOY, JOSE, MARY_TERE, a, claseDeHoy, diaConCierre, horasDe, type CasoCierre } from '@/app/panel/muestrario/inicio/datos-clases';
import type { ClaseEquipo } from '@/lib/equipo/dia';
import { cierreDeHoy, type Cierre } from '@/lib/equipo/inicio/cierre';
import { resumenDelDia, saludoBase, type Quien } from '@/lib/equipo/inicio/saludo';

const TEMPRANO = a('08:48');
const delDibujo = (ahora: Date) => DIA.map(([hora, n, coach]) => claseDeHoy(hora, n, ahora, { coach }));
const html = (datos: ClaseEquipo[], ahora = TEMPRANO, quien: Quien = 'estudio', cierre: Cierre | null = null) =>
  renderToStaticMarkup(<ClasesHoy datos={{ clases: datos, cierre }} quien={quien} permisos={[]} ahora={ahora} />);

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

  it('los dos títulos y las ligas: el día junto al título en celular y abajo, al centro, en tableta; la semana en computadora', () => {
    const h = html(delDibujo(TEMPRANO));
    expect(h).toMatch(/lg:hidden">Las clases que siguen</);
    expect(h).toMatch(/max-lg:hidden">Las clases de hoy</);
    const dia = [...h.matchAll(new RegExp(`<a[^>]*class="([^"]*)"[^>]*href="/panel/clases\\?dia=${HOY}"[^>]*>Ver todo el día<`, 'g'))];
    expect(dia).toHaveLength(2);
    // En celular, junto al título; desde 600, no.
    expect(dia[0][1]).toMatch(/(^| )min-\[600px\]:hidden( |$)/);
    // En tableta, después de las tarjetas (vuelta 4 del bloque 9): su renglón solo sale de 600 a 1023, al centro.
    expect(h.indexOf(dia[1][0])).toBeGreaterThan(h.lastIndexOf('</li>'));
    expect(h).toMatch(/<p class="(?=[^"]*(^| )hidden( |$))(?=[^"]*min-\[600px\]:max-lg:flex)(?=[^"]*justify-center)[^"]*"><a[^>]*>Ver todo el día</);
    expect(h).toMatch(/<a[^>]*max-lg:hidden[^>]*href="\/panel\/clases\?vista=semana"[^>]*>Ver la semana</);
  });

  it('en tableta, de dos en dos con 12 entre ellas; si sobra una, va al centro con el mismo ancho', () => {
    const centrada = (h: string) => lista(h).map((c) => /min-\[600px\]:max-lg:col-span-2/.test(c.html) && /min-\[600px\]:max-lg:w-\[calc\(50%-6px\)\]/.test(c.html));
    const h = html(delDibujo(TEMPRANO));
    expect(h).toMatch(/<ul class="(?=[^"]*min-\[600px\]:max-lg:grid )(?=[^"]*min-\[600px\]:max-lg:grid-cols-2)(?=[^"]*min-\[600px\]:max-lg:gap-3)/);
    // Seis: ninguna sola.
    expect(centrada(h)).toEqual([false, false, false, false, false, false]);
    // A las 9:30 ya terminó la de las 8: quedan cinco a la vista y la última va al centro.
    const ahora = a('09:30');
    expect(centrada(html(delDibujo(ahora), ahora))).toEqual([false, false, false, false, false, true]);
    // Cuenta solo las que se ven: con dos a la vista, ninguna sola.
    const tarde = a('18:55');
    expect(centrada(html(delDibujo(tarde), tarde))).toEqual([false, false, false, false, false, false]);
  });

  it('en la tableta angosta (la lista de menos de 604, en rem para que crezca con la letra), la tarjeta va sin la foto de la coach y con 20 a la izquierda', () => {
    const [c] = lista(html(delDibujo(TEMPRANO)));
    expect(c.html).toContain('min-[600px]:max-lg:@max-[37.75rem]/clases:pl-5');
    expect(c.html).toContain('min-[600px]:max-lg:@max-[37.75rem]/clases:[&amp;_[data-foto]]:hidden');
    expect(c.html).not.toContain('604px');
  });

  it('en tableta, las dos tarjetas de un renglón con el mismo alto', () => {
    const [c] = lista(html(delDibujo(TEMPRANO)));
    expect(c.html).toMatch(/<a [^>]*class="[^"]*min-\[600px\]:max-lg:h-full[^"]*"[^>]*><span class="[^"]*min-\[600px\]:max-lg:h-full[^"]*"/);
  });

  it('en computadora siempre el renglón; con la lista a 470 o menos, sin foto ni flecha y la hora a 22', () => {
    const h = html(delDibujo(TEMPRANO));
    expect(h).toMatch(/<ul class="[^"]*lg:@container\/fila/);
    const [c] = lista(h);
    // La forma de tarjeta, solo en celular y tableta; el renglón, en toda la computadora.
    expect(c.html).toMatch(/<span class="(?=[^"]*min-h-20)(?=[^"]*(^| )lg:hidden( |$))/);
    expect(c.html).toMatch(/<span class="(?=(?:[^"]* )?hidden )(?=[^"]* lg:flex )(?=[^"]*@max-\[29\.4375rem\]\/fila:gap-2\.5)(?=[^"]*@max-\[29\.4375rem\]\/fila:px-2\.5)/);
    for (const hora of ['@max-[29.4375rem]/fila:w-auto', '@max-[29.4375rem]/fila:min-w-[5.125rem]', '@max-[29.4375rem]/fila:text-[1.375rem]']) expect(c.html).toContain(hora);
    expect(c.html).toMatch(/<span data-foto="" class="[^"]*@max-\[29\.4375rem\]\/fila:hidden/);
    expect(c.html).toMatch(/<svg[^>]*class="[^"]*@max-\[29\.4375rem\]\/fila:hidden/);
    // Un nombre que no cabe parte en dos: no se corta con «…».
    expect(c.html).toMatch(/<b class="(?=[^"]*max-w-full)(?=[^"]*\[overflow-wrap:anywhere\])(?![^"]*truncate)[^"]*">con José<\/b>/);
  });

  it('«Ya terminó» va en gris, sin punto y sin peso: el punto en tierra queda para «En clase» y «Sigue en…»', () => {
    const tarde = a('21:00');
    const [c] = lista(html([claseDeHoy('08:00', 4, tarde)], tarde));
    const ya = /<span class="([^"]*)">Ya terminó<\/span>/.exec(c.html)!;
    expect(ya[1]).toContain('text-muted-ink');
    expect(ya[1]).not.toMatch(/text-em|font-medium/);
    expect(c.html).not.toContain('<i');
    const [vivo] = lista(html([claseDeHoy('08:00', 4, a('08:20'))], a('08:20')));
    expect(vivo.html).toMatch(/<span class="[^"]*text-em[^"]*"><i[^>]*><\/i>En clase<\/span>/);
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
    // La hora tachada (p9-inicio.css:23, `.d-h` con su `i`), en la tarjeta y en el renglón: el número apagado a .55 y no a .5,
    // por contraste; «AM» en su gris entero (a .55 daba 2.4:1; decisión del usuario del 2026-12-12). Una raya por pieza, cada
    // una a la altura de su letra, de 1.5 y en carbón.
    const horas = [...c.html.matchAll(/<b class="([^"]*)"><span class="([^"]*)">9:00<\/span><span class="([^"]*)">AM<\/span><\/b>/g)];
    expect(horas).toHaveLength(2);
    for (const [, hora, numeros, ap] of horas) {
      expect(hora).not.toMatch(/opacity-/);
      expect(numeros).toMatch(/(^| )text-ink\/55( |$)/);
      expect(ap).toMatch(/(^| )text-muted-ink( |$)/);
      expect(ap).not.toMatch(/opacity-|text-ink\//);
      for (const pieza of [numeros, ap]) expect(pieza).toMatch(/(?=.*(^| )line-through( |$))(?=.*decoration-\[1\.5px\])(?=.*(^| )decoration-ink( |$))/);
    }
    // La que no se canceló, sin raya ni apagada.
    const enPie = lista(html([claseDeHoy('09:00', 3, TEMPRANO, { status: 'cancelada' }), claseDeHoy('10:00', 3, TEMPRANO)]))[1].html;
    expect(enPie).not.toMatch(/line-through|opacity-55|text-ink\/55/);
    // La que sigue es la primera en pie: la cancelada no le quita su lugar.
    expect(lista(html([claseDeHoy('09:00', 3, TEMPRANO, { status: 'cancelada' }), claseDeHoy('09:30', 3, TEMPRANO)]))[1].nombre).toContain('Sigue en 42 min');
  });

  it('la que se canceló al cerrar el día, la mañana o la tarde no sale; la que se canceló sola sí, tachada (clasesALaVista, spec 6.2)', () => {
    const cerro = (hora: string, origen: 'dia' | 'manana' | 'tarde') => claseDeHoy(hora, 2, TEMPRANO, { status: 'cancelada', cancelada: { origen, por: null } });
    const nombres = lista(html([claseDeHoy('09:00', 3, TEMPRANO, { status: 'cancelada' }), claseDeHoy('10:00', 3, TEMPRANO), cerro('18:00', 'tarde'), cerro('19:00', 'tarde')])).map((c) => c.nombre);
    expect(nombres).toEqual(['9:00 AM, con José, Cancelada', '10:00 AM, con José, 3 de 5']);
    // Si el cierre se las llevó todas, ninguna sale: lo dice el renglón de «sin clases», con candado (2B, abajo).
    for (const origen of ['dia', 'manana', 'tarde'] as const) {
      const todas = [cerro('08:00', origen), cerro('19:00', origen)];
      const h = html(todas, TEMPRANO, 'estudio', cierreDeHoy(todas, todas, TEMPRANO));
      expect(h).not.toContain('<li');
      expect(h).not.toContain('Hoy no hay clases.');
      expect(h).toContain('lucide-lock');
    }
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
  it('terminada y con lista: «5 alumnas» en el nombre, «Ya terminó» debajo y «Llegaron 5» a la derecha (bloque 9)', () => {
    const tarde = a('21:00');
    const [c] = lista(html([claseDeHoy('08:00', 5, tarde)], tarde, 'coach'));
    expect(c.nombre).toBe('8:00 AM, 5 alumnas, Llegaron 5, Ya terminó');
    expect(c.html).toMatch(/<b class="[^"]*">5 alumnas<\/b><span[^>]*>Ya terminó<\/span><\/span><b class="[^"]*whitespace-nowrap[^"]*">Llegaron 5<\/b>/);
    expect(lista(html([claseDeHoy('08:00', 4, tarde, { faltaron: 1 })], tarde, 'coach'))[0].nombre).toBe('8:00 AM, 4 alumnas, Llegaron 3, Ya terminó');
  });
  it('cancelada, conserva sus alumnas: bajo la hora en celular y tableta, arriba de «Cancelada» en computadora (bloque 9)', () => {
    const [c] = lista(html([claseDeHoy('10:00', 3, TEMPRANO, { status: 'cancelada' }), claseDeHoy('11:00', 3, TEMPRANO)], TEMPRANO, 'coach'));
    expect(c.nombre).toBe('10:00 AM, 3 alumnas, Cancelada');
    // La tarjeta: la hora y debajo «3 alumnas»; el renglón: «3 alumnas» y debajo «Cancelada».
    expect(c.html).toMatch(/line-through[^"]*">10:00<\/span>.*?<\/b><span class="[^"]*">3 alumnas<\/span><\/span>/);
    expect(c.html).toMatch(/<b class="[^"]*">3 alumnas<\/b><span[^>]*><svg[^>]*lucide-circle-x[^>]*>.*?<\/svg> Cancelada<\/span>/);
    expect(c.html).not.toMatch(/de 5|Queda|Sigue/);
    // Si nadie había reservado, no hay a quién contar.
    expect(lista(html([claseDeHoy('10:00', 0, TEMPRANO, { status: 'cancelada' }), claseDeHoy('11:00', 3, TEMPRANO)], TEMPRANO, 'coach'))[0].nombre).toBe('10:00 AM, Cancelada');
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
  it('ya terminaron todas: en celular lo dice, sin «Ver todo el día»; en computadora siguen saliendo', () => {
    const h = html(delDibujo(a('21:00')), a('21:00'));
    expect(h).toMatch(/class="[^"]*\blg:hidden\b[^"]*"[^>]*>(?:(?!<\/div>).)*Ya terminaron las clases de hoy\./);
    expect(h).toMatch(/<ul class="[^"]*max-lg:hidden/);
    // La rejilla de la tableta le ganaría a `hidden`.
    expect(h).not.toMatch(/<ul class="[^"]*max-lg:grid/);
    expect(lista(h)).toHaveLength(6);
    expect(h).not.toContain('Ver todo el día');
    expect(h).toContain('Ver la semana');
  });
  it('si se canceló todo, «Hoy no hay clases.» una sola vez y en los dos anchos, antes o después de su hora, sin «Ver todo el día»', () => {
    for (const ahora of [a('07:00'), a('21:00')]) {
      const h = html(DIA.map(([hora, n, coach]) => claseDeHoy(hora, n, ahora, { coach, status: 'cancelada' })), ahora);
      expect(h.match(/Hoy no hay clases\./g)).toHaveLength(1);
      expect(h).not.toMatch(/lg:hidden[^>]*>(?:(?!<\/div>).)*Hoy no hay clases/);
      expect(h).not.toContain('<li');
      expect(h).not.toContain('Ya terminaron');
      expect(h).not.toContain('Ver todo el día');
    }
  });
  it('el renglón solo: en celular su tarjeta con 14 arriba y abajo y 18 a los lados; en tableta, al centro', () => {
    for (const h of [html([]), html(delDibujo(a('21:00')), a('21:00'))]) {
      const vacio = /<div data-vacio="" class="([^"]*)"/.exec(h)![1].split(' ');
      expect(vacio).toEqual(expect.arrayContaining(['max-lg:py-3.5', 'max-lg:px-4.5', 'min-[600px]:max-lg:justify-center']));
      expect(vacio).not.toContain('max-lg:p-4');
      // Su ícono en gris, como la frase (carbón al 75 %).
      expect(h).toMatch(/<div data-vacio="" class="[^"]*"><span aria-hidden="true" class="[^"]*text-muted-ink[^"]*"><svg/);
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

/*
 * El Inicio con algo cerrado (ELECCIONES-P9, 2B, con los estados F, G y H del 2026-12-12). La regla, escrita aparte como en la
 * prueba del dibujo (prueba-p9-2b.cjs, `espera`, con lo elegido en el grupo G: la a)): el miércoles del dibujo, José da 8, 9 y 10
 * de la mañana y Mary Tere 6, 7 y 8 de la tarde. `coach` es José; `coachT`, Mary Tere. F es `solatarde` (y, para Mary Tere, el
 * caso B); G, el caso D visto por Mary Tere; H, `turnos` y `turnos2`; I (2026-12-12), `dos`: la mañana y la tarde cerradas,
 * cada una con la suya en pie, dicen lo mismo que `turnos2`.
 */
type Rol = 'ger' | 'coach' | 'coachT';
const COACH_DE: Record<Exclude<Rol, 'ger'>, typeof JOSE> = { coach: JOSE, coachT: MARY_TERE };
describe('con algo cerrado (2B): cada caso, con Gerencia y con las dos coaches, a las horas del dibujo', () => {
  const N: Record<number, number> = { 8: 4, 9: 5, 10: 3, 18: 5, 19: 4, 20: 1 };
  const DE: Record<number, 'jo' | 'mt'> = { 8: 'jo', 9: 'jo', 10: 'jo', 18: 'mt', 19: 'mt', 20: 'mt' };
  function espera(que: CasoCierre, rol: Rol, hora: keyof typeof HORAS_CIERRE) {
    // F es la tarde cerrada en un día que solo tiene clases en la tarde (`solo` en la prueba del dibujo).
    const solo = que === 'solatarde';
    const q = solo ? 'tarde' : que;
    const co = rol !== 'ger', yo = rol === 'coachT' ? 'mt' : 'jo', suTurno = yo === 'mt' ? 'tarde' : 'manana';
    const cerrada = (h: number) =>
      q === 'manana' ? h < 12 : q === 'tarde' ? h > 12 : q === 'dia' || q === 'canceladas' ? true : q === 'desde' || q === 'turnos' ? h !== 8 : q === 'turnos2' ? h !== 18 : q === 'dos' ? h !== 8 && h !== 18 : false;
    const terminada = (h: number) => hora === 'noche' || (hora === 'pm' && h < 12);
    const P = [8, 9, 10, 18, 19, 20].filter((h) => !(solo && h < 12) && !cerrada(h) && (!co || DE[h] === yo));
    const vivas = P.filter((h) => !terminada(h));
    const lug = P.reduce((a, h) => a + N[h], 0);
    let txt = '';
    if (q === 'dia') txt = 'Hoy el estudio está cerrado.';
    else if (q === 'desde' || q === 'turnos') txt = 'Hoy quedó cerrado desde las 9:00 AM.';
    else if (q === 'turnos2' || q === 'dos') txt = co && suTurno === 'manana' ? 'La mañana está cerrada.' : 'Hoy quedó cerrado desde las 7:00 PM.';
    else if (q === 'manana' || q === 'tarde') txt = !co || suTurno === q ? (q === 'manana' ? 'La mañana está cerrada.' : 'La tarde está cerrada.') : '';
    const nada = co ? 'Hoy no das clases.' : 'Hoy no hay clases.';
    const hh = (h: number) => `${String(h).padStart(2, '0')}:00`;
    return {
      clases: P.map((h) => `c-${hh(h)}`),
      cel: !P.length ? (q === 'dia' ? 'Hoy el estudio está cerrado.' : nada) : `${P.length === 1 ? '1 clase' : `${P.length} clases`} · van ${lug} de ${P.length * 5} lugares`,
      renglon: P.length && txt ? txt : null,
      arriba: txt === 'La mañana está cerrada.',
      sola: !P.length ? txt || nada : null,
      conCandado: !P.length && !!txt,
      terminaron: P.length > 0 && !vivas.length,
      verDia: !co && vivas.length > 0,
    };
  }
  /** Lo que lee el Inicio: todas para saber lo cerrado; a la coach le llegan solo las suyas (hoy.ts). */
  function armar(que: CasoCierre, rol: Rol, ahora: Date) {
    const todas = diaConCierre(que, ahora);
    const clases = todas.filter((c) => rol === 'ger' || c.coach.id === COACH_DE[rol].id);
    return { clases, cierre: cierreDeHoy(todas, clases, ahora) };
  }
  const texto = (h: string) => h.replace(/<svg[\s\S]*?<\/svg>/g, '').replace(/<[^>]+>/g, '').trim();

  for (const que of [...CASOS_CIERRE, ...CASOS_CIERRE_FGH]) {
    for (const rol of ['ger', 'coach', 'coachT'] as const) {
      for (const hora of horasDe(que)) {
        it(`${que} · ${{ ger: 'Gerencia', coach: 'José', coachT: 'Mary Tere' }[rol]} · ${HORAS_CIERRE[hora]}`, () => {
          const ahora = a(HORAS_CIERRE[hora]);
          const e = espera(que, rol, hora);
          const { clases, cierre } = armar(que, rol, ahora);
          const quien: Quien = rol === 'ger' ? 'estudio' : 'coach';
          const h = html(clases, ahora, quien, cierre);
          // Las clases en pie, y ninguna cerrada (ni tachada).
          expect([...h.matchAll(/href="[^"]*clase=([^"&]*)"/g)].map(([, id]) => id)).toEqual(e.clases);
          expect(h).not.toContain('line-through');
          // El renglón del candado junto a las clases: su texto, su candado y dónde va.
          const renglon = /<p data-cierre="(arriba|abajo)"[^>]*>(.*?)<\/p>/.exec(h);
          expect(renglon ? texto(renglon[2]) : null, 'renglón del candado').toBe(e.renglon);
          if (renglon) {
            expect(renglon[2]).toMatch(/^<svg(?=[^>]*aria-hidden="true")(?=[^>]*lucide-lock)/);
            expect(renglon[1]).toBe(e.arriba ? 'arriba' : 'abajo');
            const i = h.indexOf('data-cierre');
            const piezas = [h.indexOf('<ul'), h.indexOf('Ya terminaron')].filter((x) => x >= 0);
            expect(piezas.length).toBeGreaterThan(0);
            for (const p of piezas) expect(e.arriba ? i < p : i > p).toBe(true);
          }
          // El renglón solo, sin clases en pie: con candado si lo cerraron; con el calendario tachado si no.
          const vacios = [...h.matchAll(/<div data-vacio="" class="([^"]*)">(.*?)<\/div>/g)];
          const sola = vacios.find(([, cls]) => !cls.includes('lg:hidden'));
          expect(sola ? texto(sola[2]).replaceAll('\u00a0', ' ') : null, 'renglón solo').toBe(e.sola);
          if (sola) expect(sola[2]).toContain(e.conCandado ? 'lucide-lock' : 'lucide-calendar-x');
          // En celular y tableta, ya terminadas: «Ya terminaron las clases de hoy.» y el renglón, debajo o arriba.
          expect(h.includes('Ya terminaron las clases de hoy.')).toBe(e.terminaron);
          expect(h.includes('Ver todo el día')).toBe(e.verDia);
          // La frase del saludo, en los dos anchos: lo cerrado no cuenta; sin clases, la frase sola.
          const saludo = renderToStaticMarkup(<Saludo saludo={{ ...saludoBase('Ximena', ahora), quien, dia: resumenDelDia(clases, ahora, cierre) }} />);
          expect(saludo).toContain(e.cel);
          expect(saludo).toContain({ am: 'Buenos días', pm: 'Buenas tardes', noche: 'Buenas noches' }[hora]);
          expect(saludo).not.toContain('lucide-lock');
        });
      }
    }
  }

  it('en celular, el renglón de arriba con 2 sobre él (14 del título) y 12 a la primera tarjeta; el de abajo, a 22; 4 a los lados', () => {
    const ahora = a('08:52');
    const clase = (h: string) => /<p data-cierre="[^"]*" class="([^"]*)"/.exec(h)![1].split(' ');
    const manana = armar('manana', 'ger', ahora);
    const arriba = clase(html(manana.clases, ahora, 'estudio', manana.cierre));
    expect(arriba).toEqual(expect.arrayContaining(['mt-0.5', 'mb-3', 'px-1', 'text-[0.875rem]', 'leading-[1.35]', 'text-muted-ink', 'min-[600px]:max-lg:justify-center']));
    const tarde = armar('tarde', 'ger', ahora);
    expect(clase(html(tarde.clases, ahora, 'estudio', tarde.cierre))).toEqual(expect.arrayContaining(['mt-[1.375rem]', 'px-1']));
    // En computadora: arriba, la línea abajo y 6/16/12; abajo, la línea arriba y 12/16/10.
    expect(arriba).toEqual(expect.arrayContaining(['lg:border-b', 'lg:pt-1.5', 'lg:px-4', 'lg:pb-3', 'lg:-mx-4']));
    expect(clase(html(tarde.clases, ahora, 'estudio', tarde.cierre))).toEqual(expect.arrayContaining(['lg:border-t', 'lg:pt-3', 'lg:px-4', 'lg:pb-2.5', 'lg:-mb-4']));
    // La lista ya no lleva su orilla de abajo: la pone el renglón.
    expect(html(tarde.clases, ahora, 'estudio', tarde.cierre)).not.toMatch(/<ul class="[^"]*lg:-mb-4/);
  });

  it('G y H: el renglón solo largo va en dos parejas si no cabe, sin separar «las 9:00 AM» (p9b-2r); los demás, como siempre', () => {
    const ahora = a('08:48');
    const g = armar('desde', 'coachT', ahora);
    const h = html(g.clases, ahora, 'coach', g.cierre);
    expect(h).toMatch(/<div data-vacio=""[^>]*>.*?<p class="[^"]*text-balance[^"]*">Hoy quedó cerrado desde las\u00a09:00\u00a0AM\.<\/p>/);
    const c = armar('dia', 'coachT', ahora);
    expect(html(c.clases, ahora, 'coach', c.cierre)).not.toContain('text-balance');
  });

  it('el renglón entra con las tarjetas: baja 4 px y aparece en .25 s; con «reducir movimiento», quieto', () => {
    const ahora = a('08:52');
    const { clases, cierre } = armar('manana', 'ger', ahora);
    const cls = /<p data-cierre="[^"]*" class="([^"]*)"/.exec(html(clases, ahora, 'estudio', cierre))![1].split(' ');
    expect(cls).toEqual(expect.arrayContaining(['starting:opacity-0', 'starting:-translate-y-1', 'duration-250', 'motion-reduce:transition-none']));
  });
});
