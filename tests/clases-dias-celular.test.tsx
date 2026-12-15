import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { studioInstant } from '@/lib/booking/time';
import { RECORRE, aDondeVa, aQueDia, comoLlega, dondeArranca } from '@/lib/panel/clases/tira';

vi.mock('server-only', () => ({}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: () => {}, replace: () => {}, back: () => {}, refresh: () => {} }) }));
const { DiasCelular } = await import('@/app/panel/clases/dias-celular');
const { Contexto } = await import('@/app/panel/clases/contexto');

const ventana = { hoy: '2026-12-09', desde: '2026-11-09', vistaHasta: '2026-12-16', abiertosAntes: ['2026-12-18'], armadoHasta: '2026-12-23', descansa: [6], descansosConClase: [], listaAbreMinutos: 30 };
const html = (dia: string, yendoA: string | null = null) =>
  renderToStaticMarkup(
    <Contexto
      value={{
        permisos: new Set(), ventana, dia, titulo: 'Clases', ir: () => {}, abrirClase: () => {}, cerrarClase: () => {}, yendo: yendoA !== null, yendoA, yendoAClase: null,
        ahora: studioInstant(ventana.hoy, '08:00'), ocupar: () => () => {},
      }}
    >
      <DiasCelular dia={dia} />
    </Contexto>,
  );
const dias = (h: string) => [...h.matchAll(/<a [^>]*data-dia="[^"]*"[^>]*>/g)].map((m) => m[0]);
const atributo = (a: string, n: string) => a.match(new RegExp(`${n}="([^"]*)"`))?.[1];
const elegidos = (h: string) => dias(h).filter((a) => a.includes('aria-current="date"')).map((a) => atributo(a, 'data-dia'));
const titulo = (h: string) => h.match(/<h1[^>]*>(.*?)<\/h1>/)?.[1];

describe('los días en celular (`dias6`, spec 6.2)', () => {
  it('hoy: 45 días, uno elegido, una sola parada del teclado y sin «Volver a hoy»', () => {
    const h = html('2026-12-09');
    expect(dias(h)).toHaveLength(45);
    expect(elegidos(h)).toEqual(['2026-12-09']);
    expect(dias(h).filter((a) => atributo(a, 'tabindex') === '0').map((a) => atributo(a, 'data-dia'))).toEqual(['2026-12-09']);
    expect(titulo(h)).toBe('Hoy, miércoles 9');
    expect(h).toContain('Diciembre 2026');
    expect(h).not.toContain('Volver a hoy');
    expect(h).toContain('data-desliza'); // recorrerla no regresa de pantalla
  });
  it('un día del mes anterior: cambia el mes de arriba y sale «Volver a hoy»', () => {
    const h = html('2026-11-27');
    expect(h).toContain('Noviembre 2026');
    expect(titulo(h)).toBe('Viernes 27');
    expect(h).toMatch(/<a [^>]*href="\/panel\/clases\?dia=2026-12-09"[^>]*>(?:(?!<\/a>).)*Volver a hoy<\/a>/);
  });
  it('al tocar otro día queda elegido al momento, mientras llegan sus clases', () => {
    const h = html('2026-12-09', '2026-12-11');
    expect(elegidos(h)).toEqual(['2026-12-11']);
    expect(titulo(h)).toBe('Viernes 11');
    expect(h).toContain('Volver a hoy');
  });
  it('el que ya pasó, el de hoy, el que ya ven y el que no, cada uno con lo suyo', () => {
    const de = (f: string) => dias(html('2026-12-10')).find((a) => atributo(a, 'data-dia') === f)!;
    expect(de('2026-12-08')).toContain('opacity-[.68]');
    expect(de('2026-12-08')).not.toContain('bg-card');
    for (const f of ['2026-12-09', '2026-12-18']) expect(de(f)).toContain('bg-card');
    expect(de('2026-12-17')).toContain('inset_0_0_0_1px');
    expect(de('2026-12-17')).toContain('las alumnas aún no lo ven');
  });
  it('con «Reducir movimiento», el HTML del servidor ya trae el elegido en su lugar: los de antes no ocupan, menos el anterior', () => {
    const escondidos = (h: string) => dias(h).filter((a) => a.includes('motion-reduce:group-data-llegando/tira:hidden')).map((a) => atributo(a, 'data-dia'));
    const hoy = html('2026-12-09');
    expect(hoy).toContain('data-llegando=""');
    expect(escondidos(hoy)).toHaveLength(29);
    expect(escondidos(hoy).at(-1)).toBe('2026-12-07');
    expect(dias(hoy).filter((a) => a.includes('motion-reduce:group-data-llegando/tira:-ml-')).map((a) => atributo(a, 'data-dia'))).toEqual(['2026-12-08']);
    expect(hoy).not.toContain('data-llegando:justify-end');
    // Uno de los últimos: la tira ya no da para más y se queda pegada al final.
    const ultimo = html('2026-12-21');
    expect(ultimo).toContain('motion-reduce:data-llegando:justify-end');
    expect(escondidos(ultimo).at(-1)).toBe('2026-12-15');
    expect(ultimo).not.toContain('motion-reduce:group-data-llegando/tira:-ml-');
  });
  it('si no, la trae una semana antes, para verla recorrer hasta el elegido al abrir (crítica 1, 2026-12-15)', () => {
    const escondidos = (h: string) => dias(h).filter((a) => a.includes('motion-safe:group-data-llegando/tira:hidden')).map((a) => atributo(a, 'data-dia'));
    const asomado = (h: string) => dias(h).filter((a) => a.includes('motion-safe:group-data-llegando/tira:-ml-')).map((a) => atributo(a, 'data-dia'));
    // Hoy, 9: arranca en el 2, con el 1 asomado.
    const hoy = html('2026-12-09');
    expect(escondidos(hoy)).toHaveLength(22);
    expect(asomado(hoy)).toEqual(['2026-12-01']);
    // Uno de los últimos (el 21): una semana antes del primero entero con la tira pegada al final (el 18): arranca en el 11.
    const ultimo = html('2026-12-21');
    expect(asomado(ultimo)).toEqual(['2026-12-10']);
    expect(ultimo).not.toContain('motion-safe:data-llegando:justify-end');
    // Sin una semana antes: desde la orilla de la tira, sin nada escondido ni asomado.
    const primero = html('2026-11-12');
    expect(escondidos(primero)).toEqual([]);
    expect(asomado(primero)).toEqual([]);
  });
});

describe('dónde se queda la tira', () => {
  it('cómo llega: con uno antes; en los últimos seis, pegada al final; en el primero, sin nada antes', () => {
    expect(comoLlega(45, 30)).toEqual({ desde: 29, alFinal: false });
    expect(comoLlega(45, 38)).toEqual({ desde: 37, alFinal: false });
    expect(comoLlega(45, 39)).toEqual({ desde: 37, alFinal: true });
    expect(comoLlega(45, 44)).toEqual({ desde: 37, alFinal: true });
    expect(comoLlega(45, 0)).toEqual({ desde: 0, alFinal: false });
  });
  it('dónde arranca a recorrer (crítica 1, 2026-12-15): una semana antes; en los últimos seis, del primero entero; sin días, de la orilla', () => {
    expect(RECORRE).toBe(7);
    expect(dondeArranca(45, 30)).toBe(23);
    expect(dondeArranca(45, 38)).toBe(31);
    expect(dondeArranca(45, 39)).toBe(32); // pegada al final: el primero entero es el 39
    expect(dondeArranca(45, 44)).toBe(32);
    expect(dondeArranca(45, 3)).toBe(0);
    expect(dondeArranca(15, 7)).toBe(0); // un día muy lejos: 15 días, el elegido en medio
    // Si se viene de más adelante («Volver a hoy» desde un día lejano), una semana después, sin pasarse del último.
    expect(dondeArranca(45, 30, true)).toBe(37);
    expect(dondeArranca(45, 40, true)).toBe(44);
  });
  it('al cambiar de día se mueve solo si no se veía entero o sin el anterior asomado', () => {
    const m = { ancho: 49, cabe: 390, relleno: 24 }; // a 390, cada día ocupa 55
    expect(aDondeVa({ ...m, izquierda: 24 + 30 * 55, movida: 30 * 55 })).toBeNull();
    expect(aDondeVa({ ...m, izquierda: 24 + 33 * 55, movida: 30 * 55 })).toBeNull();
    expect(aDondeVa({ ...m, izquierda: 24 + 36 * 55, movida: 30 * 55 })).toBe(36 * 55); // asoma por la derecha
    expect(aDondeVa({ ...m, izquierda: 24 + 29 * 55, movida: 30 * 55 })).toBe(29 * 55); // asoma por la izquierda
    expect(aDondeVa({ ...m, izquierda: 24, movida: 100 })).toBe(0);
  });
  it('las flechas de lado, Inicio y Fin; no da la vuelta, y arriba y abajo son de la página', () => {
    expect([aQueDia('ArrowRight', 3, 44), aQueDia('ArrowLeft', 3, 44), aQueDia('Home', 3, 44), aQueDia('End', 3, 44)]).toEqual([4, 2, 0, 44]);
    expect([aQueDia('ArrowRight', 44, 44), aQueDia('ArrowLeft', 0, 44)]).toEqual([44, 0]);
    for (const t of ['ArrowUp', 'ArrowDown', 'Enter', 'Tab']) expect(aQueDia(t, 3, 44)).toBeNull();
  });
});
