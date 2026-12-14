import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ActionResult } from '@/lib/action-result';
import type { Saludo as DatosSaludo } from '@/lib/equipo/inicio/saludo';
import type { PermissionKey } from '@/lib/permissions/catalog';

// La página lee con `runEquipoRead` (la sesión de Next): aquí se contesta a mano.
const estado = vi.hoisted(() => ({ respuesta: null as unknown }));
vi.mock('@/lib/session', () => ({ requirePanelSession: async () => null, requireMember: async () => null }));
vi.mock('next/cache', () => ({ revalidatePath: () => {} }));
vi.mock('@/lib/equipo/sesion', async (original) => ({ ...(await original<object>()), runEquipoRead: async () => estado.respuesta }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {} }) }));
// El Inicio de un puesto cuenta sus atajos con `circulos.ts`, que trae las hojas de Alumnas y Clases (con sus acciones).
vi.mock('@/app/panel/alumnas/actions', () => ({}));
vi.mock('@/app/panel/clases/actions', () => ({}));
// Las piezas leen cada una lo suyo: aquí cada una deja solo su marca, para ver en qué orden las pone la página.
vi.mock('@/app/panel/inicio/secciones', async () => {
  const { createElement } = await import('react');
  const marca = (id: string) => () => createElement('section', { 'data-pieza': id });
  return {
    SeccionTeEsperan: marca('te-esperan'),
    SeccionHacerAlgo: marca('hacer-algo'),
    SeccionCelebrar: marca('celebrar'),
    SeccionClases: marca('clases'),
    SeccionSeguimiento: marca('seguimiento'),
    SeccionNumeros: marca('numeros'),
    SeccionSemana: marca('semana'),
    SeccionUltimo: marca('ultimo'),
  };
});

const { Dia } = await import('@/app/panel/inicio/dia');
const { FormaDelDia } = await import('@/app/panel/inicio/formas');
const { piezasDe } = await import('@/app/panel/inicio/piezas');
const { Saludo } = await import('@/app/panel/inicio/saludo');
const { saludoBase } = await import('@/lib/equipo/inicio/saludo');

const con = (...p: PermissionKey[]) => new Set<PermissionKey>(p);
const NOW = new Date('2026-12-09T13:52:00Z'); // 8:52 en Cancún
const yo = { nombre: 'Ximena', fecha: 'miércoles 9 de diciembre', momento: 'Buenos días' };
const sigue = { time: '09:00', coach: 'Mary Tere', llena: true };
const dia = { clases: 6, tomados: 22, cupo: 30, sigue, siguen: [{ ...sigue, startsAt: new Date('2026-12-09T14:00:00Z') }] };
const html = (e: ReactElement) => renderToStaticMarkup(e);

describe('qué piezas salen: por permiso, no por puesto (spec 5)', () => {
  it('con «Ver todas las clases», el Inicio del estudio', () => {
    expect(piezasDe('estudio', con('clases.ver_todas', 'alumnas.ver'))).toEqual({ celebrar: true, clases: true, seguimiento: true, numeros: true, ultimo: true, semana: false });
    expect(piezasDe('estudio', con('clases.ver_todas'))).toMatchObject({ seguimiento: false, numeros: true, ultimo: true });
  });
  it('solo con las suyas, el de la coach: su semana, sin números ni lo último', () => {
    expect(piezasDe('coach', con('clases.ver_propias'))).toEqual({ celebrar: true, clases: true, seguimiento: false, numeros: false, ultimo: false, semana: true });
    expect(piezasDe('coach', con('clases.ver_propias', 'alumnas.ver'))).toMatchObject({ seguimiento: true, numeros: false, ultimo: false });
  });
  it('sin clases pero con «Ver las alumnas»: seguimiento, los números y lo último', () => {
    expect(piezasDe('otro', con('alumnas.ver'))).toEqual({ celebrar: false, clases: false, seguimiento: true, numeros: true, ultimo: true, semana: false });
  });
  it('sin clases ni alumnas, ninguna de estas', () => {
    expect(Object.values(piezasDe('otro', con('galeria.editar'))).some(Boolean)).toBe(false);
    expect(Object.values(piezasDe('otro', con())).some(Boolean)).toBe(false);
  });
});

describe('la foto con el saludo (5.1)', () => {
  const datos: DatosSaludo = { ...yo, quien: 'estudio', dia };
  it('la fecha, el saludo en el título y la frase de cada ancho', () => {
    const h = html(<Saludo saludo={datos} />);
    expect(h).toMatch(/<h1[^>]*>Buenos días, Ximena\.<\/h1>/);
    expect(h).toContain('miércoles 9 de diciembre');
    expect(h).toMatch(/lg:hidden[^>]*>6 clases · van 22 de 30 lugares</);
    expect(h).toMatch(/max-lg:hidden[^>]*>Hoy hay 6 clases y van 22 de 30 lugares\. Sigue Mary Tere a las 9:00 AM, llena\.</);
  });
  it('si las dos frases son la misma, va una sola vez', () => {
    const h = html(<Saludo saludo={{ ...datos, dia: { clases: 0, tomados: 0, cupo: 0, sigue: null } }} />);
    expect(h.match(/Hoy no hay clases\./g)).toHaveLength(1);
  });
  it('sin clases en sus permisos, sin frase', () => {
    expect(html(<Saludo saludo={{ ...yo, quien: 'otro', dia: null }} />)).not.toMatch(/clase/);
  });
});

describe('cargando y el error del día (3)', () => {
  it('cargando: el saludo y «Cargando tu día…»', () => {
    const h = html(<FormaDelDia yo={yo} />);
    expect(h).toContain('Buenos días, Ximena.');
    expect(h).toContain('Cargando tu día…');
  });
  it('el saludo de antes de leer es el mismo que el de la lectura', () => {
    expect(saludoBase('Ximena Prueba', NOW)).toEqual(yo);
  });
  it('a una coach, el nombre corto de su ficha (como las tarjetas): un nombre compuesto sale entero', () => {
    expect(saludoBase('Mary Tere López', NOW, 'Mary Tere').nombre).toBe('Mary Tere');
    expect(saludoBase('Guadalupe Montserrat Ruiz', NOW, 'Guadalupe Montserrat Ruiz').nombre).toBe('Guadalupe');
    expect(saludoBase('Mary Tere López', NOW).nombre, 'sin ficha, la primera palabra').toBe('Mary');
  });

  beforeEach(() => void (estado.respuesta = null));
  const pinta = async (respuesta: ActionResult<unknown>) => {
    estado.respuesta = respuesta;
    return html(await Dia({ yo, now: NOW }));
  };
  it('si falla la lectura del día, el error de página, con el saludo arriba', async () => {
    const h = await pinta({ ok: false, message: 'Algo salió mal.' });
    expect(h).toContain('Buenos días, Ximena.');
    expect(h).toContain('No pudimos cargar tu día');
    expect(h).toContain('Revisa tu internet y vuelve a intentar.');
    expect(h).toContain('Intentar de nuevo');
    expect(h).not.toContain('estudio.webp');
  });
  it('una cuenta sin ningún permiso ve su saludo y no truena', async () => {
    const h = await pinta({ ok: true, data: { saludo: { ...yo, quien: 'otro', dia: null }, permisos: [] } });
    expect(h).toContain('Buenos días, Ximena.');
  });
});

describe('el orden de las piezas (vuelta 5 del bloque 9)', () => {
  const orden = async (quien: 'estudio' | 'coach', permisos: PermissionKey[]) => {
    estado.respuesta = { ok: true, data: { saludo: { ...yo, quien, dia }, permisos } };
    const h = html(await Dia({ yo, now: NOW }));
    return { h, piezas: [...h.matchAll(/data-pieza="([^"]+)"/g)].map((m) => m[1]) };
  };
  // En celular y tableta se lee de arriba abajo: el documento va en ese orden, que es el del lector y el del tabulador.
  it('Gerencia y Recepción: «Hacer algo», «Te esperan», para celebrar, las clases y lo demás', async () => {
    const { piezas } = await orden('estudio', ['clases.ver_todas', 'alumnas.ver']);
    expect(piezas).toEqual(['hacer-algo', 'te-esperan', 'celebrar', 'clases', 'seguimiento', 'numeros', 'ultimo']);
  });
  it('la coach también empieza por «Hacer algo» y acaba con su semana', async () => {
    const { piezas } = await orden('coach', ['clases.ver_propias']);
    expect(piezas).toEqual(['hacer-algo', 'te-esperan', 'celebrar', 'clases', 'semana']);
  });
  it('el orden no se cambia con CSS: sin «order» ni renglones al revés', async () => {
    const { h } = await orden('estudio', ['clases.ver_todas', 'alumnas.ver']);
    expect(h).not.toMatch(/\b(order-|flex-col-reverse|flex-row-reverse)/);
  });
});
