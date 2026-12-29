import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { VistaUltimo } from '@/app/panel/inicio/lo-ultimo';
import { VistaNumeros } from '@/app/panel/inicio/numeros';
import { VistaSeguimiento } from '@/app/panel/inicio/seguimiento';
import type { Numeros } from '@/lib/equipo/inicio/numeros';
import type { Renglon } from '@/lib/equipo/inicio/ultimo';

// «Para seguimiento», «Cómo va el estudio» y «Lo último» (spec del panel, parte 2, 5.6 a 5.8), con datos armados.

const AHORA = new Date('2026-12-09T13:52:00Z'); // 8:52 en Cancún
const DE_NOCHE = new Date('2026-12-10T03:30:00Z'); // 22:30 del 9 en Cancún; en UTC ya es 10
const CUENTAS = { todas: 40, sin_clases: 3, vencen_pronto: 9, sin_venir: 4, no_han_vuelto: 5, solo_muestra: 2, en_pausa: 1, nuevas: 14 };
const N: Numeros = { lugares: { tomados: 22, cupo: 30 }, cuentas: CUENTAS, sinVenirDias: 30 };
const resto = { quien: 'estudio' as const, permisos: [], ahora: AHORA };
const html = (e: ReactElement) => renderToStaticMarkup(e);

/** Cada número, como se lee y a dónde lleva. */
const enlaces = (h: string) =>
  [...h.matchAll(/<a [^>]*href="([^"]+)"[^>]*>(.*?)<\/a>/g)].map(([, href, dentro]) => [dentro.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim(), href.replaceAll('&amp;', '&')]);

describe('Para seguimiento (5.6)', () => {
  const pinta = (n: Partial<Numeros>) => html(<VistaSeguimiento datos={{ ...N, ...n }} {...resto} />);
  it('los tres grupos, cada uno a Alumnas con su filtro', () => {
    const h = pinta({});
    expect(h).toMatch(/<h2[^>]*id="ini-seguimiento"[^>]*>Para seguimiento<\/h2>/);
    expect(enlaces(h)).toEqual([
      ['9 paquetes por vencer', '/panel/alumnas?filtro=vencen_pronto'],
      ['4 sin venir 30 días', '/panel/alumnas?filtro=sin_venir'],
      ['2 muestras sin paquete', '/panel/alumnas?filtro=solo_muestra'],
    ]);
  });
  it('un grupo en 0 no sale y los demás se reparten el ancho; en singular con una', () => {
    const h = pinta({ cuentas: { ...CUENTAS, vencen_pronto: 1, sin_venir: 0, solo_muestra: 1 } });
    expect(enlaces(h).map(([t]) => t)).toEqual(['1 paquete por vencer', '1 muestra sin paquete']);
    expect(h).toContain('--n:2');
    expect(pinta({ cuentas: { ...CUENTAS, vencen_pronto: 0, solo_muestra: 0 } })).toContain('--n:1');
  });
  it('«sin venir» dice los días del ajuste', () => {
    expect(enlaces(pinta({ sinVenirDias: 45 }))[1][0]).toBe('4 sin venir 45 días');
  });
  it('los tres en 0, o sin «Ver las alumnas», no sale nada', () => {
    expect(pinta({ cuentas: { ...CUENTAS, vencen_pronto: 0, sin_venir: 0, solo_muestra: 0 } })).toBe('');
    expect(pinta({ cuentas: null, sinVenirDias: null })).toBe('');
  });
});

describe('Cómo va el estudio (5.7)', () => {
  const pinta = (n: Partial<Numeros>, ahora = AHORA) => html(<VistaNumeros datos={{ ...N, ...n }} {...resto} ahora={ahora} />);
  it('los tres números, sin dinero, y a dónde lleva cada uno', () => {
    const h = pinta({});
    expect(h).toMatch(/<h2[^>]*id="ini-numeros"[^>]*>Cómo va el estudio<\/h2>/);
    expect(enlaces(h)).toEqual([
      ['22 de 30 lugares tomados hoy', '/panel/clases?dia=2026-12-09'],
      ['9 paquetes por vencer', '/panel/alumnas?filtro=vencen_pronto'],
      ['14 alumnas nuevas', '/panel/alumnas?filtro=nuevas'],
    ]);
    expect(h).not.toContain('$');
  });
  it('los tres en un renglón: la primera columna es la ancha y «22 de 30» no parte; en tableta, tres iguales (p9-inicio.css:70-71, 125)', () => {
    const h = pinta({});
    expect(h).toContain('[--cols:minmax(max-content,1.25fr)_1fr_1fr]');
    expect(h).toContain('min-[600px]:max-lg:[--cols:repeat(3,minmax(0,1fr))]');
    expect(h).toContain('@min-[11rem]:grid-cols-(--cols)');
    expect(h).toMatch(/<b class="[^"]*whitespace-nowrap[^"]*">22 de 30<\/b>/);
  });
  it('con la letra «Más grande» en celular siguen los tres en un renglón: el primero no baja a su renglón y los letreros achican su letra', () => {
    const h = pinta({});
    expect(h).not.toContain('col-span');
    expect(h).not.toContain('grid-cols-2');
    expect(h).not.toContain('17rem');
    // Los otros dos letreros no ensanchan su columna (su caja es un contenedor) y su letra no pasa de 13 ni de lo que cabe.
    expect(h.match(/<span class="@container\/letrero w-full"><span data-letrero="" class="[^"]*text-\[min\(0\.8125rem,21\.5cqi\)\]/g)).toHaveLength(2);
    // Y el número, en un celular angosto, cede lo justo para que los tres quepan, con 14 px aparte para Linux (CuadroNumero).
    expect(h.match(/<b class="[^"]*text-\[min\(1\.75rem,calc\(\(100cqi_-_1rem_-_14px\)\/7\.75\)\)\][^"]*">/g)).toHaveLength(3);
  });
  it('«lugares tomados hoy» pide su ancho en un renglón, como el dibujo (120 de 30 a 390), sin quitárselo a los otros dos (Fable J3, fila 1)', () => {
    const h = pinta({});
    const [primero, ...otros] = [...h.matchAll(/<li[^>]*>(.*?)<\/li>/g)].map((m) => m[1]);
    // Su letrero no va en un contenedor (que le quitaba el ancho a la columna: solo contaba «22 de 30»), va a 13 sin achicar
    // (la columna ancha nunca mide menos de 4.7 veces su letra) y llena su columna (min-w-full), pero lo que pide no pasa de
    // lo que deja a los otros dos 4.4 veces su letra para su palabra más larga, más los 8 entre columnas (8.15rem).
    expect(primero).not.toContain('@container/letrero');
    expect(primero).toMatch(/<span data-letrero="" class="block min-w-full @min-\[11rem\]:max-w-\[calc\(100cqi_-_8\.15rem\)\] text-\[0\.8125rem\] [^"]*">lugares tomados hoy<\/span>/);
    for (const o of otros) expect(o).toContain('<span class="@container/letrero w-full">');
    // En «Para seguimiento» y con dos o uno, ninguno pide su ancho: se reparten en partes iguales.
    expect(html(<VistaSeguimiento datos={N} {...resto} />)).not.toContain('8.15rem');
    expect(pinta({ lugares: null })).not.toContain('8.15rem');
    expect(pinta({ cuentas: null, sinVenirDias: null })).not.toContain('8.15rem');
  });
  it('con dos o con uno, se reparten el ancho como «Para seguimiento»', () => {
    expect(pinta({ lugares: null })).toContain('--n:2');
    expect(pinta({ lugares: null })).not.toContain('1.25fr');
    expect(pinta({ cuentas: null, sinVenirDias: null })).toContain('--n:1');
  });
  it('cada cuadro como los de «Para seguimiento»: 84 de alto, letrero de 13, 10 arriba y sin raya hasta pasar el ratón en computadora', () => {
    const cuadros = (h: string) => [...h.matchAll(/<a [^>]*class="([^"]+)"[^>]*><b[^>]*>[^<]*<\/b> ?(?:<span class="@container[^"]*">)?<span data-letrero="" class="([^"]+)">/g)].map((m) => [m[1], m[2]]);
    const numeros = cuadros(pinta({}));
    const seguimiento = cuadros(html(<VistaSeguimiento datos={N} {...resto} />));
    expect(numeros).toHaveLength(3);
    // La caja, igual en los seis; el letrero, igual salvo el de los lugares, que pide su ancho (la prueba de arriba).
    expect(numeros.map(([caja]) => caja)).toEqual(seguimiento.map(([caja]) => caja));
    expect(numeros.slice(1)).toEqual(seguimiento.slice(1));
    const quitaAncho = (l: string) => l.replace(' min-w-full @min-[11rem]:max-w-[calc(100cqi_-_8.15rem)] text-[0.8125rem]', ' text-[min(0.8125rem,21.5cqi)]');
    expect(quitaAncho(numeros[0][1])).toBe(seguimiento[0][1]);
    const [caja, letrero] = numeros[1];
    expect(caja).toContain('pt-2.5');
    expect(caja).toContain('min-h-21');
    expect(letrero).toContain('text-[min(0.8125rem,21.5cqi)]');
    expect(letrero).toContain('decoration-transparent');
    expect(letrero).toContain('lg:group-hover:decoration-line-2');
  });
  it('el día es el del estudio, también de noche', () => {
    expect(enlaces(pinta({}, DE_NOCHE))[0][1]).toBe('/panel/clases?dia=2026-12-09');
  });
  it('cada número con su permiso: sin clases o sin alumnas salen los otros', () => {
    expect(enlaces(pinta({ lugares: null })).map(([t]) => t)).toEqual(['9 paquetes por vencer', '14 alumnas nuevas']);
    expect(enlaces(pinta({ cuentas: null, sinVenirDias: null })).map(([t]) => t)).toEqual(['22 de 30 lugares tomados hoy']);
    expect(pinta({ lugares: null, cuentas: null, sinVenirDias: null })).toBe('');
  });
  it('un número en 0 sí sale, y con una va en singular', () => {
    expect(enlaces(pinta({ cuentas: { ...CUENTAS, vencen_pronto: 0, nuevas: 1 } })).map(([t]) => t)).toEqual(['22 de 30 lugares tomados hoy', '0 paquetes por vencer', '1 alumna nueva']);
  });
  it('un día sin clases dice «0», no «0 de 0»', () => {
    expect(enlaces(pinta({ lugares: { tomados: 0, cupo: 0 } }))[0][0]).toBe('0 lugares tomados hoy');
    expect(enlaces(pinta({ lugares: { tomados: 0, cupo: 5 } }))[0][0]).toBe('0 de 5 lugares tomados hoy');
  });
});

describe('Lo último (5.8)', () => {
  const R: Renglon[] = [
    { id: 'r:1', quien: 'Sofía', texto: 'reservó la clase de las 9:00 AM', at: new Date('2026-12-09T13:47:00Z'), cuando: 'hace 5 min' },
    { id: 'a:2', quien: '', texto: 'La página quedó publicada', at: new Date('2026-12-09T01:02:00Z'), cuando: '8:02 PM' },
  ];
  const pinta = (datos: Renglon[]) => html(<VistaUltimo datos={datos} {...resto} />);
  it('quién, qué y cuándo, en una lista', () => {
    const h = pinta(R);
    expect(h).toMatch(/<h2[^>]*id="ini-ultimo"[^>]*>Lo último<\/h2>/);
    const renglones = [...h.matchAll(/<li[^>]*><span[^>]*>(.*?)<\/span>\s*<time[^>]*dateTime="([^"]+)"[^>]*>(.*?)<\/time><\/li>/g)].map((m) => m.slice(1));
    expect(renglones).toEqual([
      ['Sofía reservó la clase de las 9:00\u00a0AM', '2026-12-09T13:47:00.000Z', 'hace 5 min'],
      ['La página quedó publicada', '2026-12-09T01:02:00.000Z', '8:02 PM'],
    ]);
  });
  it('sin nada, no sale', () => {
    expect(pinta([])).toBe('');
  });
});
