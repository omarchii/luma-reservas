import { describe, expect, it } from 'vitest';
import { hijaProvisional, type ReglaDeHija } from '@/lib/panel/hija-provisional';
import type { PermissionKey } from '@/lib/permissions/catalog';

const ID = '3f2c1a4e-5b6d-4e7f-8a9b-0c1d2e3f4a5b';
const TODAS = new Set<PermissionKey>(['clases.ver_todas']);
const PROPIAS = new Set<PermissionKey>(['clases.ver_propias']);
const de = (direccion: string, permisos: ReadonlySet<PermissionKey> = TODAS, reglas?: readonly ReglaDeHija[]) => {
  const u = new URL(direccion, 'http://x');
  return hijaProvisional(u.pathname, u.searchParams, permisos, reglas);
};

describe('la hija provisional: lo que la dirección ya dice antes de que la pantalla hable', () => {
  it('una clase en la dirección: «Clases › La clase», y cerrar deja el día', () => {
    const dia = '/panel/clases?dia=2026-12-10';
    expect(de(`${dia}&clase=${ID}`)).toEqual({ migas: [{ etiqueta: 'Clases', href: dia }, { etiqueta: 'La clase' }], alCerrarVaA: dia });
  });
  it('a quien solo ve las suyas, «Mis clases»', () => {
    expect(de(`/panel/clases?dia=2026-12-10&clase=${ID}`, PROPIAS)?.migas[0].etiqueta).toBe('Mis clases');
  });
  it('sin día (o con uno que no existe), cerrar deja hoy: Clases a secas', () => {
    expect(de(`/panel/clases?clase=${ID}`)?.alCerrarVaA).toBe('/panel/clases');
    expect(de(`/panel/clases?dia=2026-02-31&clase=${ID}`)?.alCerrarVaA).toBe('/panel/clases');
  });
  it('ninguna: sin clase, con algo que no es un id, en la semana, sin permiso o en otra pantalla', () => {
    for (const d of ['/panel/clases', '/panel/clases?dia=2026-12-10', '/panel/clases?clase=nada', `/panel/clases?vista=semana&clase=${ID}`, `/panel?clase=${ID}`, `/panel/cuenta?clase=${ID}`, `/panel/alumnas?alumna=${ID}`]) {
      expect(de(d), d).toBeNull();
    }
    expect(de(`/panel/clases?dia=2026-12-10&clase=${ID}`, new Set<PermissionKey>(['alumnas.ver']))).toBeNull();
  });
  it('un parámetro repetido toma el primero, como la página (`leerDireccion`)', () => {
    expect(de(`/panel/clases?clase=${ID}&clase=nada&dia=2026-12-10&dia=2026-12-11`)?.alCerrarVaA).toBe('/panel/clases?dia=2026-12-10');
  });
  it('Alumnas con `&alumna=`: «Alumnas › Su ficha», y cerrar deja la lista con su filtro y su búsqueda (tarea 5)', () => {
    const VE = new Set<PermissionKey>(['alumnas.ver']);
    const SOFIA = 'V1StGXR8Z5jdHi6BmyT9qLwE0aKcPn2f';
    expect(de(`/panel/alumnas?alumna=${SOFIA}`, VE)).toEqual({ migas: [{ etiqueta: 'Alumnas', href: '/panel/alumnas' }, { etiqueta: 'Su ficha' }], alCerrarVaA: '/panel/alumnas' });
    const lista = '/panel/alumnas?filtro=sin_venir&q=kar';
    expect(de(`${lista}&alumna=${SOFIA}`, VE)).toEqual({ migas: [{ etiqueta: 'Alumnas', href: lista }, { etiqueta: 'Su ficha' }], alCerrarVaA: lista });
    // Sin `alumnas.ver` (la coach), sin ficha o con algo que no es un id: ninguna.
    for (const d of [`/panel/alumnas?alumna=${SOFIA}`, '/panel/alumnas', '/panel/alumnas?alumna=a/b']) expect(de(d, d.includes(SOFIA) ? TODAS : VE), d).toBeNull();
  });
  it('otra pantalla se suma con su regla, sin tocar nada más (Alumnas: `&alumna=`)', () => {
    const alumnas: ReglaDeHija = {
      ruta: '/panel/alumnas',
      hija: (b) => (b.get('alumna') ? { migas: [{ etiqueta: 'Alumnas', href: '/panel/alumnas' }, { etiqueta: 'La alumna' }], alCerrarVaA: '/panel/alumnas' } : null),
    };
    expect(de('/panel/alumnas?alumna=abc', TODAS, [alumnas])?.alCerrarVaA).toBe('/panel/alumnas');
    expect(de('/panel/alumnas', TODAS, [alumnas])).toBeNull();
  });
});
