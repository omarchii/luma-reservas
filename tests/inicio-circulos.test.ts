import { describe, expect, it, vi } from 'vitest';
import { PARTES } from '@/components/shell/nav-items';
import type { ClaseEquipo } from '@/lib/equipo/dia';
import { ENTRADAS_ALUMNAS } from '@/lib/panel/entradas-alumnas';
import { DEFAULT_ROLE_TEMPLATES, type PermissionKey } from '@/lib/permissions/catalog';

vi.mock('@/lib/session', () => ({}));
// `ENTRADAS_ALUMNAS`, con Alumnas, son sus hojas de verdad: traen sus acciones y las de Clases, que leen la sesión de Next.
vi.mock('@/app/panel/alumnas/actions', () => ({}));
vi.mock('@/app/panel/clases/actions', () => ({}));
const { atajosDelPuesto, circulosDe, claseQueSigue, destinosDe } = await import('@/app/panel/inicio/circulos');

const TODO = { clases: true, alumnas: true, alta: true };
const NADA = { clases: false, alumnas: false, alta: false };
const HOY = '2026-12-09';
const CLASE = { id: 'c1', localDate: HOY };
const de = (permisos: readonly PermissionKey[], o: Partial<Parameters<typeof circulosDe>[0]> = {}) =>
  circulosDe({ permisos: new Set(permisos), destinos: TODO, conFicha: false, hoy: HOY, sigue: null, ...o });
const nombres = (...a: Parameters<typeof de>) => de(...a).map((c) => c.nombre);
const { duena, recepcion, coach } = DEFAULT_ROLE_TEMPLATES;

describe('qué círculos salen: por permiso (spec 5.3)', () => {
  it('Gerencia: reservar, alumna nueva y cancelar; sin «Cobrar»', () => {
    expect(nombres(duena)).toEqual(['Reservar', 'Nueva alumna', 'Cancelar']);
  });
  it('Recepción: cancela las reservas desde «Cancelar» (sin cancelar clases) y vende, también con solo cortesía', () => {
    expect(nombres(recepcion)).toEqual(['Reservar', 'Nueva alumna', 'Cancelar', 'Vender paquete']);
    expect(nombres(['alumnas.ver', 'paquetes.cortesia'])).toEqual(['Vender paquete']);
    expect(nombres(['alumnas.ver', 'clases.ver_todas', 'paquetes.vender', 'clases.cancelar'])).toEqual(['Cancelar']);
  });
  it('la coach: pasar lista (si hoy da clase), su semana y su perfil', () => {
    expect(nombres(coach, { conFicha: true, sigue: CLASE })).toEqual(['Pasar lista', 'Mi semana', 'Mi perfil']);
    expect(nombres(coach, { conFicha: true })).toEqual(['Mi semana', 'Mi perfil']);
  });
  it('«Mi perfil» sin ficha no sirve: no sale', () => {
    expect(nombres([...duena, 'perfil.proponer'])).not.toContain('Mi perfil');
    expect(nombres([...duena, 'perfil.proponer'], { conFicha: true })).toContain('Mi perfil');
  });
  it('«Mi semana» es de quien solo ve las suyas', () => {
    expect(nombres(['clases.ver_todas', 'clases.ver_propias'])).not.toContain('Mi semana');
  });
  it('reservar pide además ver clases: sin ellas no hay en cuál', () => {
    expect(nombres(['reservas.alumnas'])).toEqual([]);
    expect(nombres(['reservas.alumnas', 'clases.ver_propias'])).toContain('Reservar');
  });
  it('a dónde llevan: la clase, el día, su semana; los que abren una hoja, sin dirección', () => {
    const href = (cs: ReturnType<typeof de>) => Object.fromEntries(cs.map((c) => [c.clave, c.href]));
    expect(href(de(duena))).toEqual({ reservar: null, nueva: null, cancelar: null });
    expect(href(de(recepcion))).toMatchObject({ vender: '/panel/alumnas' });
    expect(href(de(coach, { conFicha: true, sigue: CLASE }))).toEqual({ lista: '/panel/clases?dia=2026-12-09&clase=c1', semana: '/panel/clases?vista=semana', perfil: '/panel/mi-perfil' });
  });
});

describe('un puesto sin clases ni alumnas: Galería, Equipo y Estudio (spec 5.3, dibujo `iniciop`)', () => {
  it('cada uno con su permiso, en ese orden y con su pantalla', () => {
    const cs = de(['estudio.ver', 'equipo.editar', 'galeria.editar']);
    expect(cs.map((c) => [c.nombre, c.href])).toEqual([
      ['Galería', '/panel/galeria'],
      ['Equipo', '/panel/equipo'],
      ['Estudio', '/panel/estudio'],
    ]);
    // «Estudio», solo con `estudio.ver`: su página lo pide (decidido por el usuario, 2026-12-13).
    expect(nombres(['estudio.ver'])).toEqual(['Estudio']);
    expect(nombres(['estudio.editar'])).toEqual([]);
    expect(nombres(['textos.editar'])).toEqual([]);
  });
  it('«Mi perfil» va después de los del puesto (bloque 13, parte 13)', () => {
    expect(nombres(['perfil.proponer', 'galeria.editar', 'equipo.editar', 'estudio.ver'], { conFicha: true })).toEqual(['Galería', 'Equipo', 'Estudio', 'Mi perfil']);
  });
  it('solo en este Inicio: Gerencia, Recepción y Coach no cambian', () => {
    expect(nombres(duena)).toEqual(['Reservar', 'Nueva alumna', 'Cancelar']);
    expect(nombres(['alumnas.ver', 'galeria.editar', 'equipo.editar', 'estudio.ver'])).toEqual([]);
    expect(nombres(['clases.ver_propias', 'galeria.editar'])).not.toContain('Galería');
  });
  it('«Cancelar» (crítica 1, F9): con `clases.cancelar` o con `reservas.alumnas`, viendo clases; abre su hoja aquí mismo', () => {
    expect(nombres(['clases.ver_todas', 'clases.cancelar'])).toEqual(['Cancelar']);
    expect(nombres(['clases.ver_todas', 'reservas.alumnas'])).toEqual(['Reservar', 'Cancelar']);
    expect(nombres(['clases.ver_propias', 'reservas.alumnas'])).toContain('Cancelar');
    // Sin ver clases no hay qué cancelar; la coach no lo tiene.
    expect(nombres(['clases.cancelar'])).toEqual([]);
    expect(nombres(['reservas.alumnas'])).toEqual([]);
    expect(nombres(coach, { conFicha: true })).not.toContain('Cancelar');
    expect(de(['clases.ver_todas', 'clases.cancelar'])[0].href).toBeNull();
  });
  it('«Cancelar» pide Clases en el menú: sin ella, no sale', () => {
    expect(nombres(['clases.ver_todas', 'clases.cancelar', 'reservas.alumnas'], { destinos: NADA })).toEqual(['Reservar']);
  });
});

describe('cuántos atajos tiene un puesto, para su forma (bloque 13)', () => {
  const redes: PermissionKey[] = ['estudio.ver', 'equipo.editar', 'galeria.editar'];
  it('los mismos que salen: tres; con su ficha y «perfil.proponer», cuatro; sin ninguno, cero', () => {
    expect(atajosDelPuesto(new Set(redes), false)).toBe(3);
    expect(atajosDelPuesto(new Set<PermissionKey>([...redes, 'perfil.proponer']), true)).toBe(4);
    expect(atajosDelPuesto(new Set<PermissionKey>([...redes, 'perfil.proponer']), false)).toBe(3);
    expect(atajosDelPuesto(new Set<PermissionKey>(['textos.editar']), false)).toBe(0);
  });
});

describe('un círculo sin destino no sale', () => {
  it('sin Clases ni Alumnas: solo lo que ya tiene pantalla', () => {
    expect(nombres(duena, { destinos: NADA })).toEqual(['Reservar']);
    expect(nombres(recepcion, { destinos: NADA })).toEqual(['Reservar']);
    expect(nombres(coach, { destinos: NADA, conFicha: true, sigue: CLASE })).toEqual(['Mi perfil']);
  });
  it('cada uno se prende con lo suyo', () => {
    expect(nombres(duena, { destinos: { ...NADA, clases: true } })).toEqual(['Reservar', 'Cancelar']);
    expect(nombres(recepcion, { destinos: { ...NADA, alumnas: true } })).toEqual(['Reservar', 'Vender paquete']);
    expect(nombres(recepcion, { destinos: { ...NADA, alta: true } })).toEqual(['Reservar', 'Nueva alumna']);
  });
  it('los destinos salen del menú y de las entradas de Alumnas, y piden su permiso', () => {
    const existe = (parte: string) => PARTES.find((p) => p.parte === parte)!.existe;
    expect(destinosDe(new Set(duena))).toEqual({ clases: existe('clases'), alumnas: existe('alumnas'), alta: ENTRADAS_ALUMNAS.AlumnaNueva !== null });
    expect(destinosDe(new Set())).toMatchObject({ clases: false, alumnas: false });
  });
});

describe('su clase que sigue', () => {
  const c = (id: string, hora: number, o: { suya?: boolean; terminada?: boolean; status?: 'programada' | 'cancelada'; pasarLista?: boolean } = {}) =>
    ({ id, localDate: HOY, startsAt: new Date(Date.UTC(2026, 11, 9, hora + 5)), terminada: o.terminada ?? false, status: o.status ?? 'programada', acceso: { esSuya: o.suya ?? true, pasarLista: o.pasarLista ?? true } }) as ClaseEquipo;
  it('la primera suya que no ha terminado (la que está en curso también)', () => {
    expect(claseQueSigue([c('b', 10), c('a', 9), c('z', 8, { terminada: true })])?.id).toBe('a');
    expect(claseQueSigue([c('de-otra', 8, { suya: false }), c('cancelada', 9, { status: 'cancelada' }), c('mia', 18)])?.id).toBe('mia');
  });
  it('si ya acabaron todas, la última, mientras se pueda pasar lista', () => {
    expect(claseQueSigue([c('a', 8, { terminada: true }), c('b', 9, { terminada: true })])?.id).toBe('b');
    expect(claseQueSigue([c('a', 8, { terminada: true, pasarLista: false })])).toBeNull();
  });
  it('sin clase hoy, ninguna', () => {
    expect(claseQueSigue([c('a', 9, { suya: false })])).toBeNull();
    expect(claseQueSigue([])).toBeNull();
  });
});
