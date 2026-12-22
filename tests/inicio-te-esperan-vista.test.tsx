import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Tarjeta } from '@/lib/equipo/inicio/te-esperan';

// La vista toma de `usePublish` cuántos cambios faltan por publicar y si falló la última; aquí se le pone a mano.
type Vista = { canPublish: boolean; readOnly: boolean; count: number; lastFailed: { numero: number } | null; running: { numero: number; startedAt: string } | null };
const SIN: Vista = { canPublish: false, readOnly: false, count: 0, lastFailed: null, running: null };
const pub = vi.hoisted(() => ({ view: {} as Vista }));
vi.mock('@/components/publish/publish-provider', () => ({ usePublish: () => ({ view: pub.view, openReview: () => {} }) }));
vi.mock('server-only', () => ({}));
vi.mock('@/app/panel/inicio/actions', () => ({ enteradaAction: vi.fn(), noSeEnteroAction: vi.fn(), yaSeEnteroAction: vi.fn() }));
vi.mock('@/app/panel/pausas/actions', () => ({ pausaAction: vi.fn(), contestarPausaAction: vi.fn() }));
vi.mock('@/components/panel/listo', () => ({ avisarListo: vi.fn() }));

const { NadaTeEspera, TeEsperan, sinTarjetas } = await import('@/app/panel/inicio/te-esperan');
const { claveDe, deLaPublicacion, errorDeTarjeta, textoDeTarjeta } = await import('@/app/panel/inicio/te-esperan-textos');
const { ErrorDeSeccion } = await import('@/app/panel/inicio/seccion');
const { NETWORK_ERROR } = await import('@/lib/messages');

const AHORA = new Date('2026-12-09T13:52:00Z'); // 8:52 del miércoles 9 en Cancún
const html = (e: ReactElement) => renderToStaticMarkup(e);
const vista = (datos: Tarjeta[]) => html(<TeEsperan datos={datos} quien="estudio" permisos={[]} ahora={AHORA} />);

const pausa: Tarjeta = { tipo: 'pausa', id: 'p1', createdAt: AHORA, alumna: { name: 'Mariana', lastName: 'Prueba' }, desde: '2026-12-14', hasta: '2026-12-21', reason: 'viaje' };
const perfil = (...changes: string[]): Tarjeta => ({ tipo: 'perfil', id: 'r1', createdAt: AHORA, nombre: 'Mary Tere', teamMemberId: 'm1', changes });
const lista = (vienen = 5, time = '09:00'): Tarjeta => ({ tipo: 'pasa_lista', classId: 'c1', localDate: '2026-12-09', time, startsAt: AHORA, vienen });
const sinEnterarse = (que: Extract<Tarjeta, { tipo: 'no_se_entero' }>['que'], localDate = '2026-12-09'): Tarjeta => ({
  tipo: 'no_se_entero', avisoId: 'a1', que, startsAt: AHORA, alumna: { id: 'n', name: 'Natalia', lastName: 'Prueba' }, clase: { id: 'c2', localDate, time: '19:00' },
});
const suClase = (localDate = '2026-12-10'): Tarjeta => ({ tipo: 'su_clase', classId: 'c3', localDate, startsAt: AHORA, message: 'Tu clase de las 4:00 PM del jueves 10 pasó a las 5:00 PM.', notificationIds: ['n2', 'n1'] });
const texto = (t: Tarjeta) => textoDeTarjeta(t, AHORA);
const pagos = (cuantas: number): Tarjeta => ({ tipo: 'pagos', cuantas });

describe('lo que dice cada tarjeta (spec 5.2)', () => {
  it('pagos por revisar: cuántos, en singular con uno (DIBUJO-q §4.1)', () => {
    expect(texto(pagos(5))).toEqual({ que: 'Hay 5 pagos por revisar', renglon: 'Llegaron de la app y no cuadran', boton: 'Revisar' });
    expect(texto(pagos(1))).toEqual({ que: 'Hay 1 pago por revisar', renglon: 'Llegaron de la app y no cuadran', boton: 'Revisar' });
    expect(claveDe(pagos(5))).toBe('pagos');
  });
  it('una pausa: quién, de qué día a qué día y si es de viaje', () => {
    expect(texto(pausa)).toEqual({ que: 'Mariana pide congelar su paquete', renglon: 'Del 14 al 21 de diciembre, por viaje', boton: 'Revisar' });
    expect(texto({ ...pausa, desde: '2026-12-28', hasta: '2027-01-04' } as Tarjeta).renglon).toBe('Del 28 de diciembre al 4 de enero, por viaje');
    expect(texto({ ...pausa, hasta: '2026-12-14' } as Tarjeta).renglon).toBe('El 14 de diciembre, por viaje');
    expect(texto({ ...pausa, reason: null } as Tarjeta).renglon).toBe('Del 14 al 21 de diciembre'); // no es de viaje: solo las fechas
  });
  it('un cambio de perfil: la foto, el texto o los dos', () => {
    expect(texto(perfil('la presentación', 'la foto'))).toEqual({ que: 'Mary Tere propuso un cambio a su perfil', renglon: 'Foto y texto nuevos para tu página', boton: 'Revisar' });
    expect(texto(perfil('la foto')).renglon).toBe('Foto nueva para tu página');
    expect(texto(perfil('la presentación', 'la certificación')).renglon).toBe('Texto nuevo para tu página');
  });
  it('cambios sin publicar, en singular con uno', () => {
    expect(texto({ tipo: 'publicar', cuantos: 3, createdAt: null })).toEqual({ que: 'Hay 3 cambios sin publicar en tu página', renglon: 'Estudio, Equipo o Galería', boton: 'Revisar' });
    expect(texto({ tipo: 'publicar', cuantos: 1, createdAt: null }).que).toBe('Hay 1 cambio sin publicar en tu página');
  });
  it('la última publicación falló: con cambios, el aviso toma el lugar del renglón', () => {
    expect(texto({ tipo: 'publicar', cuantos: 3, fallo: true, createdAt: null })).toEqual({
      que: 'Hay 3 cambios sin publicar en tu página', renglon: 'Estudio, Equipo o Galería', aviso: 'La última vez no se pudo publicar', boton: 'Revisar',
    });
    expect(texto({ tipo: 'publicar', cuantos: 3, createdAt: null }).aviso).toBeUndefined();
  });
  it('no se ha enterado: de qué, y cuándo es la clase (el día solo si no es hoy)', () => {
    expect(texto(sinEnterarse('clase_cancelada'))).toEqual({ que: 'Natalia no se ha enterado de la cancelación', renglon: 'Clase de las 7:00 PM · llámale o escríbele', boton: 'Llamarle' });
    expect(texto(sinEnterarse('clase_movida')).que).toBe('Natalia no se ha enterado del cambio de hora');
    expect(texto(sinEnterarse('espera_movida')).que).toBe('Natalia no se ha enterado del cambio de hora');
    expect(texto(sinEnterarse('coach_cambiada')).que).toBe('Natalia no se ha enterado del cambio de coach');
    expect(texto(sinEnterarse('lugar_cambiado')).que).toBe('Natalia no se ha enterado del cambio de lugar');
    expect(texto(sinEnterarse('reserva_cancelada')).que).toBe('Natalia no se ha enterado de que se canceló su reserva');
    expect(texto(sinEnterarse('clase_cancelada', '2026-12-10')).renglon).toBe('Clase de mañana a las 7:00 PM · llámale o escríbele');
    expect(texto(sinEnterarse('clase_cancelada', '2026-12-12')).renglon).toBe('Clase del sábado 12 a las 7:00 PM · llámale o escríbele');
  });
  it('pasa lista: la hora completa y cuántas vienen', () => {
    expect(texto(lista())).toEqual({ que: 'Pasa lista de las 9:00 AM', renglon: 'Vienen 5 alumnas', boton: 'Pasar lista' });
    expect(texto(lista(1, '13:00'))).toMatchObject({ que: 'Pasa lista de la 1:00 PM', renglon: 'Viene 1 alumna' });
  });
  it('su clase cambió: lo que dice el aviso y qué día es', () => {
    expect(texto(suClase())).toEqual({ que: 'Tu clase de las 4:00 PM del jueves 10 pasó a las 5:00 PM', renglon: 'Mañana, jueves 10', boton: 'Ya lo vi' });
    expect(texto(suClase('2026-12-09')).renglon).toBe('Hoy');
  });
  it('con apellido, cuando se pide', () => {
    const otra = { ...pausa, id: 'p2', alumna: { name: 'Mariana', lastName: 'Ríos' } } as Tarjeta;
    const suya = { ...sinEnterarse('clase_cancelada'), alumna: { id: 'm', name: 'Mariana', lastName: 'Prueba' } } as Tarjeta;
    expect(textoDeTarjeta(otra, AHORA, true).que).toBe('Mariana Ríos pide congelar su paquete');
    expect(textoDeTarjeta(suya, AHORA, true).que).toBe('Mariana Prueba no se ha enterado de la cancelación');
  });
  it('cada tarjeta tiene su clave; otro aviso de la misma clase es otra tarjeta', () => {
    const claves = [pausa, perfil(), lista(), sinEnterarse('clase_cancelada'), suClase(), { tipo: 'publicar', cuantos: 1, createdAt: null } as Tarjeta].map(claveDe);
    expect(new Set(claves).size).toBe(claves.length);
    expect(claveDe({ ...suClase(), notificationIds: ['n3', 'n2', 'n1'] } as Tarjeta)).not.toBe(claveDe(suClase()));
  });
});

describe('la tarjeta de publicar (elección 1 del bloque 9)', () => {
  const v = (x: Partial<Vista>) => deLaPublicacion({ ...SIN, canPublish: true, ...x });
  it('solo a quien publica', () => {
    expect(deLaPublicacion({ ...SIN, count: 3, lastFailed: { numero: 4 } })).toBeNull();
  });
  it('con cambios, y si la última falló lo dice', () => {
    expect(v({ count: 3 })).toEqual({ tipo: 'publicar', cuantos: 3, createdAt: null });
    expect(v({ count: 3, lastFailed: { numero: 4 } })).toEqual({ tipo: 'publicar', cuantos: 3, fallo: true, createdAt: null });
  });
  it('falló y ya no quedan cambios: ninguna, como sin falla ni cambios (decisión del usuario en el J3)', () => {
    expect(v({ lastFailed: { numero: 4 } })).toBeNull();
    expect(v({})).toBeNull();
  });
  it('mientras se publica otra vez, la falla de antes no se dice', () => {
    const running = { numero: 5, startedAt: '2026-12-09T13:50:00Z' };
    expect(v({ count: 3, lastFailed: { numero: 4 }, running })).toEqual({ tipo: 'publicar', cuantos: 3, createdAt: null });
    expect(v({ lastFailed: { numero: 4 }, running })).toBeNull();
  });
});

describe('el error dentro de una tarjeta', () => {
  it('sin red: en celular y tableta, corto; en computadora, el de siempre', () => {
    expect(errorDeTarjeta({ de: 'red' }, false)).toBe('No se guardó. Intenta de nuevo.');
    expect(errorDeTarjeta({ de: 'red' }, true)).toBe(NETWORK_ERROR);
  });
  it('si lo manda el servidor (como en «Ver como»), su texto en todos los anchos', () => {
    const mensaje = 'Estás usando "Ver como". Vuelve a tu cuenta para hacer cambios.';
    expect(errorDeTarjeta({ de: 'servidor', mensaje }, false)).toBe(mensaje);
    expect(errorDeTarjeta({ de: 'servidor', mensaje }, true)).toBe(mensaje);
  });
});

describe('una sección que no cargó', () => {
  const error = (seccion: 'ultimo' | 'clases', quien: 'estudio' | 'coach' = 'estudio') =>
    html(<ErrorDeSeccion seccion={seccion} titulo={seccion === 'clases' ? 'Las clases de hoy' : 'Lo último'} quien={quien} permisos={[]} />);
  it('siempre «Esta parte no cargó.» y «Intentar de nuevo»', () => {
    const h = error('ultimo');
    expect(h).toContain('Esta parte no cargó.');
    expect(h).toContain('Intentar de nuevo');
    expect(h).toContain('role="alert"');
    expect(h).not.toContain('Ver la semana');
  });
  it('las clases de hoy dejan «Ver la semana» junto al título, también a la coach', () => {
    expect(error('clases')).toContain('href="/panel/clases?vista=semana"');
    expect(error('clases', 'coach')).toContain('Ver la semana');
  });
});

describe('«Te esperan»', () => {
  beforeEach(() => void (pub.view = SIN));

  it('al día: «Nada te espera», sin número en el título', () => {
    const h = vista([]);
    expect(h).toContain('Nada te espera');
    expect(h).toContain('Cuando alguien pida algo, aparece aquí.');
    expect(h).not.toContain(' · ');
    expect(h).not.toContain('<li');
  });
  it('un puesto sin clases ni alumnas (5.3): sin tarjetas no se pinta; con alguna, sí', () => {
    const redes = ['estudio.ver', 'equipo.editar', 'galeria.editar', 'perfil.aprobar'] as const;
    // La misma raíz con y sin tarjetas: al contestar la última, React no desmonta la caja ni la hoja (que baja entera).
    // Sin el marco la caja queda vacía (las hojas van en un portal) y el Inicio del puesto la esconde.
    expect(html(<TeEsperan datos={[]} quien="otro" permisos={[...redes]} ahora={AHORA} />)).toBe('<div data-te-esperan=""></div>');
    const h = html(<TeEsperan datos={[perfil('la foto')]} quien="otro" permisos={[...redes]} ahora={AHORA} />);
    expect(h.startsWith('<div data-te-esperan=""><section')).toBe(true);
    expect(h).toContain('Te esperan');
    expect(h).toContain('Mary Tere propuso un cambio a su perfil');
    // Los demás, con su «Nada te espera», en la misma caja.
    expect(vista([]).startsWith('<div data-te-esperan=""><section')).toBe(true);
  });
  it('«Nada te espera» se presta con otro título y otro renglón; el Inicio dice lo de siempre', () => {
    const h = html(<NadaTeEspera titulo="Nada por revisar" renglon="Si un pago no cuadra, aparece aquí." />);
    expect(h).toContain('>Nada por revisar</p>');
    expect(h).toContain('>Si un pago no cuadra, aparece aquí.</p>');
    expect(h).not.toContain('Nada te espera');
    const inicio = vista([]);
    expect(inicio).toContain(html(<NadaTeEspera titulo="Nada te espera" renglon="Cuando alguien pida algo, aparece aquí." />));
  });
  it('sin ninguna tarjeta, el foco va al título de «Te esperan»; si se fue entera, al de «Hacer algo»; si no, al contenido', () => {
    const busca = (hay: Record<string, string>) => ({ querySelector: (s: string) => hay[s] ?? null }) as unknown as Pick<ParentNode, 'querySelector'>;
    expect(sinTarjetas(busca({ h2: 'te-esperan' }), busca({ '#ini-hacer-algo': 'hacer-algo', '#contenido': 'main' }))).toBe('te-esperan');
    expect(sinTarjetas(busca({}), busca({ '#ini-hacer-algo': 'hacer-algo', '#contenido': 'main' }))).toBe('hacer-algo');
    expect(sinTarjetas(busca({}), busca({ '#contenido': 'main' }))).toBe('main');
  });
  it('una tarjeta por cosa, en el orden que llega, y cuántas son', () => {
    const h = vista([lista(), suClase(), pausa]);
    expect(h).toContain(' · 3');
    expect(h.match(/<li/g)).toHaveLength(3);
    expect(h.indexOf('Pasa lista')).toBeLessThan(h.indexOf('Tu clase'));
    expect(h.indexOf('Tu clase')).toBeLessThan(h.indexOf('Mariana pide'));
  });
  it('pagos por revisar: la primera, con el billete, «Revisar» lleva a «Por revisar» y suma 1 al número (no 5)', () => {
    const h = vista([pagos(5), sinEnterarse('clase_cancelada'), pausa, perfil('la presentación', 'la foto')]);
    expect(h).toContain(' · 4');
    expect(h.match(/<li/g)).toHaveLength(4);
    expect(h.indexOf('Hay 5 pagos por revisar')).toBeLessThan(h.indexOf('Natalia no se ha enterado'));
    const li = h.slice(h.indexOf('<li'), h.indexOf('</li>'));
    expect(li).toContain('lucide-banknote');
    expect(li).toContain('href="/panel/por-revisar"');
    expect(li).toContain('>Revisar</a>');
    // El renglón, como en las demás: solo en computadora (en celular la tarjeta va sin él).
    expect(li).toMatch(/<p class="[^"]*max-lg:hidden[^"]*">Llegaron de la app y no cuadran<\/p>/);
    expect(li).toContain('aria-label="Revisar: Hay 5 pagos por revisar. Llegaron de la app y no cuadran"');
  });
  it('«Pasar lista» lleva a su clase y «Revisar» de un perfil, a la solicitud', () => {
    const h = vista([lista(), perfil('la foto')]);
    expect(h).toContain('href="/panel/clases?dia=2026-12-09&amp;clase=c1"');
    expect(h).toContain('href="/panel/equipo/solicitudes/r1"');
  });
  it('dos con el mismo nombre se distinguen a la vista y en lo que oye el lector', () => {
    const h = vista([pausa, { ...pausa, id: 'p2', alumna: { name: 'Mariana', lastName: 'Ríos' }, desde: '2026-12-15', reason: null } as Tarjeta]);
    expect(h).toContain('aria-label="Revisar: Mariana Prueba pide congelar su paquete. Del 14 al 21 de diciembre, por viaje"');
    expect(h).toContain('aria-label="Revisar: Mariana Ríos pide congelar su paquete. Del 15 al 21 de diciembre"');
  });
  it('dos tarjetas de la misma alumna van sin apellido', () => {
    const suya = { ...sinEnterarse('clase_cancelada'), alumna: { id: 'm', name: 'Mariana', lastName: 'Prueba' } } as Tarjeta;
    expect(vista([pausa, suya, lista()])).not.toContain('Mariana Prueba');
  });
  it('cambios sin publicar: al final, solo a quien publica y si hay', () => {
    pub.view = { ...SIN, canPublish: true, count: 2 };
    const h = vista([pausa]);
    expect(h).toContain(' · 2');
    expect(h.indexOf('Mariana pide')).toBeLessThan(h.indexOf('Hay 2 cambios sin publicar en tu página'));
    expect(vista([])).not.toContain('Nada te espera');
    pub.view = { ...SIN, count: 2 };
    expect(vista([])).toContain('Nada te espera');
    pub.view = { ...SIN, canPublish: true };
    expect(vista([])).toContain('Nada te espera');
  });
  it('la última publicación falló, con cambios: el aviso en lugar del renglón, en todos los anchos', () => {
    pub.view = { ...SIN, canPublish: true, count: 3, lastFailed: { numero: 4 } };
    const h = vista([pausa]);
    expect(h).toContain(' · 2');
    expect(h).toContain('La última vez no se pudo publicar');
    expect(h).not.toContain('Estudio, Equipo o Galería');
    expect(h).toContain('aria-label="Revisar: Hay 3 cambios sin publicar en tu página. La última vez no se pudo publicar"');
    // El aviso no lleva `max-lg:hidden` como el renglón: sale también en celular, y a 1024 con el menú abierto.
    const aviso = h.slice(h.lastIndexOf('<p ', h.indexOf('La última vez')), h.indexOf('La última vez'));
    expect(aviso).not.toMatch(/class="[^"]*hidden/);
    // Ya estaba al cargar la página: no llega, nace quieto (si llegara, nacería transparente para entrar suave).
    expect(aviso).not.toContain('opacity:0');
  });
  it('falló y ya no quedan cambios: no sale la falla, ni tarjeta, ni aviso, ni suma al número', () => {
    pub.view = { ...SIN, canPublish: true, lastFailed: { numero: 4 } };
    const h = vista([]);
    expect(h).toContain('Nada te espera');
    expect(h).not.toContain('La última vez no se pudo publicar');
    expect(h).not.toContain('Puedes intentarlo otra vez');
    const conOtra = vista([pausa]);
    expect(conOtra).toContain(' · 1');
    expect(conOtra).not.toContain('La última vez no se pudo publicar');
    expect(conOtra.match(/<li/g)).toHaveLength(1);
  });
  it('en «Ver como» el panel lateral no se abre: «Revisar» va a la pantalla de Publicar en todos los anchos', () => {
    pub.view = { ...SIN, canPublish: true, readOnly: true, count: 2 };
    expect(vista([])).not.toContain('aria-haspopup="dialog"');
    pub.view = { ...SIN, canPublish: true, count: 2 };
    expect(vista([])).toContain('aria-haspopup="dialog"');
  });
});
