import { describe, expect, it } from 'vitest';
import {
  AVISO_LUGAR,
  avisoOferta,
  claseHref,
  delDia,
  duracionTexto,
  filasMisClases,
  frases,
  lineasLista,
  lineasLlena,
  metaEspera,
  momentoLista,
  pantallaEspera,
  relojCorto,
  relojTexto,
  relojVoz,
  relojVozFrase,
  segundosRestantes,
  tituloLista,
  vozLlena,
  YA_TOMADO,
  YA_TOMADO_LISTA,
  SALISTE,
  SALISTE_LISTO,
} from '@/lib/alumna/espera-textos';

describe('los minutos para tomar el lugar, como frase (G21)', () => {
  it.each([
    [30, '30 minutos'],
    [15, '15 minutos'],
    [1, '1 minuto'],
    [60, '1 hora'],
    [120, '2 horas'],
    [90, '1 hora y 30 minutos'],
    [61, '1 hora y 1 minuto'],
    [240, '4 horas'],
  ])('%i → %s', (min, texto) => {
    expect(duracionTexto(min)).toBe(texto);
  });
});

describe('el reloj', () => {
  const vence = '2026-11-30T13:39:00.000Z';
  it('cuenta con la hora del servidor y no baja de cero', () => {
    expect(segundosRestantes(vence, Date.parse('2026-11-30T13:12:19.000Z'))).toBe(1601);
    expect(segundosRestantes(vence, Date.parse('2026-11-30T13:38:59.500Z'))).toBe(1);
    expect(segundosRestantes(vence, Date.parse('2026-11-30T13:40:00.000Z'))).toBe(0);
  });
  it('se lee «26:41» y se dice en palabras', () => {
    expect(relojTexto(1601)).toBe('26:41');
    expect(relojTexto(65)).toBe('1:05');
    expect(relojTexto(0)).toBe('0:00');
    expect(relojVoz(1601)).toBe('27 minutos');
    expect(relojVoz(60)).toBe('1 minuto');
    expect(relojVoz(45)).toBe('45 segundos');
    expect(relojVoz(1)).toBe('1 segundo');
  });
  // Decisión 4 de ELECCIONES-2E §9 (2026-12-05; `relojTxt` y `relojVoz` de mas-2e.js): con 100 minutos o más, horas y
  // minutos, redondeados hacia abajo; con los minutos en cero, solo las horas. Por debajo de 100 minutos, como antes.
  it('con 100 minutos o más se lee «3 h 56 min»', () => {
    expect(relojTexto(14207)).toBe('3 h 56 min');
    expect(relojTexto(6000)).toBe('1 h 40 min');
    expect(relojTexto(7200)).toBe('2 h');
    expect(relojTexto(7259)).toBe('2 h');
    expect(relojTexto(14400)).toBe('4 h');
    expect(relojTexto(5999)).toBe('99:59');
  });
  it('y el lector de pantalla oye «Te quedan 3 horas 56 minutos para tomarlo»', () => {
    expect(relojVoz(14207)).toBe('3 horas 56 minutos');
    expect(relojVoz(6061)).toBe('1 hora 41 minutos');
    expect(relojVoz(7260)).toBe('2 horas 1 minuto');
    expect(relojVoz(7200)).toBe('2 horas');
    expect(relojVozFrase(14207)).toBe('Te quedan 3 horas 56 minutos para tomarlo');
    expect(relojVozFrase(6061)).toBe('Te quedan 1 hora 41 minutos para tomarlo');
    expect(relojVozFrase(1601)).toBe('Te quedan 27 minutos para tomarlo');
    expect(relojVozFrase(60)).toBe('Te queda 1 minuto para tomarlo');
  });
  it('el renglón de arriba del horario en la página de una clase: «27 min», «45 s»; desde 100 minutos, «3 h 56 min»', () => {
    expect(relojCorto(1601)).toBe('27 min');
    expect(relojCorto(60)).toBe('1 min');
    expect(relojCorto(45)).toBe('45 s');
    expect(relojCorto(14207)).toBe('3 h 56 min');
    expect(relojCorto(7200)).toBe('2 h');
    expect(relojCorto(6000)).toBe('1 h 40 min');
    expect(relojCorto(5880)).toBe('98 min');
    // Por debajo de 100 minutos los minutos van hacia arriba, pero no llegan a «100 min».
    expect(relojCorto(5941)).toBe('99 min');
    expect(relojCorto(5999)).toBe('99 min');
  });
  it('por debajo de 100 minutos la voz va hacia arriba, pero no llega a «100 minutos»', () => {
    expect(relojVoz(5941)).toBe('99 minutos');
    expect(relojVoz(5999)).toBe('99 minutos');
  });
});

describe('qué enseña la clase (lectura 20)', () => {
  const base = { mine: false, razon: 'llena', hayLugar: false } as const;
  it.each([
    ['ya tiene lugar: lo del 2c', 'nada', { ...base, mine: true, razon: 'mia' }, null],
    ['la clase se quitó, empezó o aún no abre: lo del 2c', 'ofrecida', { ...base, razon: 'empezo' }, null],
    ['con su oferta en pie, la oferta', 'ofrecida', base, 'ofrecida'],
    ['con su oferta, aunque la reserva ya cerró', 'ofrecida', { ...base, razon: 'cerro' }, 'ofrecida'],
    ['con lugar libre, Elegir lugar aunque esté anotada', 'en_lista', { ...base, razon: null, hayLugar: true }, null],
    ['la reserva cerró y no tiene oferta: lo del 2c', 'en_lista', { ...base, razon: 'cerro' }, null],
    ['anotada', 'en_lista', base, 'en_lista'],
    ['se le acabó el tiempo', 'tiempo', base, 'tiempo'],
    ['llena', 'nada', base, 'llena'],
  ] as const)('%s', (_, estado, c, pantalla) => {
    expect(pantallaEspera(estado, c)).toBe(pantalla);
  });
});

describe('«Estás en la lista»: el título según el momento (G6)', () => {
  it('recién anotada, llegó tarde al aviso o volvió a abrir la clase', () => {
    expect(momentoLista({ anotada: '1' })).toBe('recien');
    expect(momentoLista({ aviso: AVISO_LUGAR })).toBe('tarde');
    expect(momentoLista({ anotada: '1', aviso: AVISO_LUGAR })).toBe('recien');
    expect(momentoLista({})).toBe('vuelve');
  });
  it('los tres títulos del dibujo', () => {
    expect(tituloLista('recien')).toEqual({ antes: 'Ya estás en la', enfasis: 'lista.', lead: [], palomita: true });
    expect(tituloLista('vuelve')).toEqual({ antes: 'Sigues en la', enfasis: 'lista.', lead: ['Aún no hay lugar.', 'Te avisamos en cuanto se libere uno.'], palomita: false });
    expect(tituloLista('tarde')).toEqual({ antes: 'Ese lugar ya lo', enfasis: 'tomaron.', lead: ['Sigues en la lista.', 'Te avisamos si se libera otro.'], palomita: false });
  });
});

describe('los renglones', () => {
  it('«Esta clase está llena», por turnos y para todas', () => {
    expect(lineasLlena('turnos', '2 horas')).toEqual([
      { icono: 'campana', antes: 'Te avisamos si alguien cancela', fuerte: '', despues: '' },
      { icono: 'reloj', antes: 'Tendrás ', fuerte: '2 horas', despues: ' para tomar el lugar' },
    ]);
    expect(lineasLlena('todas', '30 minutos')[1]).toEqual({ icono: 'gente', antes: 'El lugar es de ', fuerte: 'quien lo reserve primero', despues: '' });
  });
  it('«Estás en la lista»: su lugar solo si viene, y para todas si llegó tarde', () => {
    expect(lineasLista('turnos', '30 minutos', null, 'vuelve')).toEqual([
      { icono: 'reloj', antes: 'Tendrás ', fuerte: '30 minutos', despues: ' para tomarlo' },
      { icono: 'boleto', antes: 'No usas clases hasta tomar el lugar', fuerte: '', despues: '' },
    ]);
    expect(lineasLista('turnos', '30 minutos', 2, 'tarde')).toEqual([
      { icono: 'gente', antes: 'Vas en el ', fuerte: 'lugar 2', despues: ' de la lista' },
      { icono: 'gente', antes: 'Será de ', fuerte: 'quien lo reserve primero', despues: '' },
      { icono: 'boleto', antes: 'No usas clases hasta tomar el lugar', fuerte: '', despues: '' },
    ]);
  });
  it('«Ya tomaste este lugar»: corto en la ventana (D-60); al tocar «Salir de la lista» en la clase, el texto de antes', () => {
    expect(YA_TOMADO).toBe('Ya tomaste este lugar.');
    expect(YA_TOMADO_LISTA).toBe('Ya tomaste este lugar. Si no puedes ir, cancélalo en Mis clases.');
  });
  // 4c, quinta página, grupo 5 (`h-av-lis-*`): al salir de la lista desde Mis clases, el aviso de «Listo». Con «No lo quiero»
  // (sin dibujo) solo lo oye el lector, como antes.
  it('salir de la lista en Mis clases', () => {
    expect(SALISTE_LISTO).toBe('Listo: saliste de la lista.');
    expect(SALISTE).toBe('Saliste de la lista.');
  });
  it('una frase por renglón', () => {
    expect(frases('Ese lugar pasó a quien seguía en la lista. No se usó ninguna clase de tu paquete.')).toEqual(['Ese lugar pasó a quien seguía en la lista.', 'No se usó ninguna clase de tu paquete.']);
  });
});

describe('la dirección de la clase conserva el filtro de coach (lectura 33)', () => {
  it('con y sin marca, con y sin coach', () => {
    expect(claseHref('c1', { anotada: true, coach: 'k9' })).toBe('/clase/c1?anotada=1&coach=k9');
    expect(claseHref('c1', { anotada: true, coach: null })).toBe('/clase/c1?anotada=1');
    expect(claseHref('c1', { coach: 'k9' })).toBe('/clase/c1?coach=k9');
    expect(claseHref('c1', {})).toBe('/clase/c1');
  });
});

describe('vozLlena', () => {
  it('dice si su lugar la espera, si está en la lista o que la clase llena abre la lista', () => {
    expect(vozLlena('ofrecida')).toBe('tu lugar te espera');
    expect(vozLlena('esperando')).toBe('estás en la lista de espera');
    expect(vozLlena(null)).toBe('llena. Abre la lista de espera');
  });
});

describe('Mis clases (tarea 12)', () => {
  it('«de hoy» o «del jueves 3», para los nombres de los botones', () => {
    expect(delDia('2026-11-30', '2026-11-30')).toBe('de hoy');
    expect(delDia('2026-12-03', '2026-11-30')).toBe('del jueves 3');
    expect(delDia('2026-12-01', '2026-11-30')).toBe('del martes 1');
  });

  it('las que esperan van al bloque; las ofertas, arriba, primero la que vence antes (G14)', () => {
    const fila = (entryId: string, estado: 'esperando' | 'ofrecida', expiresAt?: string) => ({ entryId, estado, oferta: expiresAt ? { expiresAt } : null });
    const { esperando, ofertas } = filasMisClases([
      fila('a', 'esperando'),
      fila('b', 'ofrecida', '2026-11-30T15:00:00.000Z'),
      fila('c', 'esperando'),
      fila('d', 'ofrecida', '2026-11-30T14:00:00.000Z'),
      // Sin su oferta (no debería pasar): no va arriba ni en el bloque.
      fila('e', 'ofrecida'),
    ]);
    expect(esperando.map((f) => f.entryId)).toEqual(['a', 'c']);
    expect(ofertas.map((f) => f.entryId)).toEqual(['d', 'b']);
  });

  it('sin filas, nada', () => {
    expect(filasMisClases([])).toEqual({ esperando: [], ofertas: [] });
  });
});

describe('avisoOferta: el aviso que flota al llegar al horario (D-63)', () => {
  const hoy = { classId: 'a', time: '19:00', day: { tag: 'HOY', short: 'Hoy 30', title: 'Hoy, lunes 30' } };
  const martes = { classId: 'b', time: '08:00', day: { tag: 'MAR', short: 'Mar 1', title: 'Martes 1' } };
  it('con uno: cuándo es, sin reloj, y «Verlo» va a esa clase con el filtro de coach que traía', () => {
    expect(avisoOferta([hoy], null)).toEqual({ titulo: 'Se liberó tu lugar', cuando: 'Hoy 7:00 PM', accion: 'Verlo', voz: 'Verlo: tu lugar de hoy a las 7:00 PM', href: '/clase/a' });
    expect(avisoOferta([martes], 'c1')).toEqual({ titulo: 'Se liberó tu lugar', cuando: 'Mar 1 8:00 AM', accion: 'Verlo', voz: 'Verlo: tu lugar del martes 1 a las 8:00 AM', href: '/clase/b?coach=c1' });
  });
  it('a la una: «a la 1:00 PM»', () => {
    expect(avisoOferta([{ ...hoy, time: '13:00' }], null)?.voz).toBe('Verlo: tu lugar de hoy a la 1:00 PM');
  });
  it('con dos o más, uno solo que dice cuántos y lleva a Mis clases', () => {
    expect(avisoOferta([hoy, martes], 'c1')).toEqual({ titulo: 'Te esperan 2 lugares', cuando: null, accion: 'Verlos', voz: 'Verlos: tus 2 lugares, en Mis clases', href: '/mis-clases' });
    expect(avisoOferta([hoy, martes, martes], null)?.titulo).toBe('Te esperan 3 lugares');
  });
  it('sin ninguno, nada', () => {
    expect(avisoOferta([], null)).toBeNull();
  });
});

describe('metaEspera: primero el lugar, después la meta (2026-12-05)', () => {
  const ahora = Date.parse('2026-12-05T18:00:00Z');
  const oferta = (expiresAt: string) => ({ oferta: { expiresAt } });
  it('sin ofertas, la meta sale', () => {
    expect(metaEspera([], ahora)).toBe(false);
  });
  it('con un lugar liberado y su reloj corriendo, la meta espera', () => {
    expect(metaEspera([oferta('2026-12-05T18:25:00Z')], ahora)).toBe(true);
  });
  it('con todas vencidas (o venciendo justo ahora), la meta sale', () => {
    expect(metaEspera([oferta('2026-12-05T17:59:00Z'), oferta('2026-12-05T18:00:00Z')], ahora)).toBe(false);
  });
  it('basta con una en pie entre varias', () => {
    expect(metaEspera([oferta('2026-12-05T17:00:00Z'), oferta('2026-12-05T18:00:01Z')], ahora)).toBe(true);
  });
});
