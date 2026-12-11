import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Tarjeta } from '@/lib/equipo/inicio/te-esperan';

// La vista toma de `usePublish` cuántos cambios faltan por publicar; aquí se le pone a mano.
const pub = vi.hoisted(() => ({ view: { canPublish: false, readOnly: false, count: 0 } }));
vi.mock('@/components/publish/publish-provider', () => ({ usePublish: () => ({ view: pub.view, openReview: () => {} }) }));
vi.mock('server-only', () => ({}));
vi.mock('@/app/panel/inicio/actions', () => ({ enteradaAction: vi.fn(), noSeEnteroAction: vi.fn(), yaSeEnteroAction: vi.fn() }));
vi.mock('@/app/panel/pausas/actions', () => ({ pausaAction: vi.fn(), contestarPausaAction: vi.fn() }));
vi.mock('@/components/panel/listo', () => ({ avisarListo: vi.fn() }));

const { TeEsperan } = await import('@/app/panel/inicio/te-esperan');
const { claveDe, textoDeTarjeta } = await import('@/app/panel/inicio/te-esperan-textos');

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

describe('lo que dice cada tarjeta (spec 5.2)', () => {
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

describe('«Te esperan»', () => {
  beforeEach(() => void (pub.view = { canPublish: false, readOnly: false, count: 0 }));

  it('al día: «Nada te espera», sin número en el título', () => {
    const h = vista([]);
    expect(h).toContain('Nada te espera');
    expect(h).toContain('Cuando alguien pida algo, aparece aquí.');
    expect(h).not.toContain(' · ');
    expect(h).not.toContain('<li');
  });
  it('una tarjeta por cosa, en el orden que llega, y cuántas son', () => {
    const h = vista([lista(), suClase(), pausa]);
    expect(h).toContain(' · 3');
    expect(h.match(/<li/g)).toHaveLength(3);
    expect(h.indexOf('Pasa lista')).toBeLessThan(h.indexOf('Tu clase'));
    expect(h.indexOf('Tu clase')).toBeLessThan(h.indexOf('Mariana pide'));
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
    pub.view = { canPublish: true, readOnly: false, count: 2 };
    const h = vista([pausa]);
    expect(h).toContain(' · 2');
    expect(h.indexOf('Mariana pide')).toBeLessThan(h.indexOf('Hay 2 cambios sin publicar en tu página'));
    expect(vista([])).not.toContain('Nada te espera');
    pub.view = { canPublish: false, readOnly: false, count: 2 };
    expect(vista([])).toContain('Nada te espera');
    pub.view = { canPublish: true, readOnly: false, count: 0 };
    expect(vista([])).toContain('Nada te espera');
  });
  it('en «Ver como» el panel lateral no se abre: «Revisar» va a la pantalla de Publicar en todos los anchos', () => {
    pub.view = { canPublish: true, readOnly: true, count: 2 };
    expect(vista([])).not.toContain('aria-haspopup="dialog"');
    pub.view = { canPublish: true, readOnly: false, count: 2 };
    expect(vista([])).toContain('aria-haspopup="dialog"');
  });
});
