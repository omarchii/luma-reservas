import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }), useSearchParams: () => new URLSearchParams() }));
vi.mock('@/app/alumna/_acciones/horario', () => ({ reservarAction: vi.fn() }));

import { LugarCuerpo, type useReservar } from '@/components/alumna/reservar/lugar-panel';
import type { Clase, Credit, NoCreditReason } from '@/lib/alumna/clase';

/* N1 de la compra (T8): Elegir lugar sin un paquete que le sirva, con «Cobrar en línea» encendido (`n-a-lug-*`, pieza a). */

const seats = [1, 2, 3, 4, 5].map((n) => ({ id: `r${n}`, number: n, free: n !== 1 && n !== 5 }));
const R = { seats, chosen: 'r3', choose: () => {}, tomado: false, llena: false, recien: null, sacude: 0, error: null, offline: false, pending: false, reservar: () => {} } as ReturnType<typeof useReservar>;
const sin = (reason: NoCreditReason): Credit => ({ kind: 'sin', reason, text: 'La corta.', paquetes: true, frase: 'La larga.', accion: { label: 'Ver paquetes', href: '/paquetes' } });
const pinta = (reason: NoCreditReason, o: { comprar?: Clase['comprar']; columna?: boolean; r?: Partial<typeof R> } = {}) =>
  renderToStaticMarkup(
    <LugarCuerpo
      clase={{ id: 'c1', date: '2026-12-04', seats, suggestedId: 'r3', razon: null, credit: sin(reason), notaLineas: ['Llega 10 minutos antes.', 'Cancela sin costo.'], comprar: 'comprar' in o ? o.comprar : { activo: true } } as unknown as Clase}
      r={{ ...R, ...o.r }}
      columna={o.columna}
    />,
  );

describe('N1 · «Elegir paquete»', () => {
  it.each([
    ['terminado', { activo: true }, 'Ya no te quedan clases.'],
    ['nunca', { activo: true }, 'Todavía no tienes paquete.'],
    ['vence_antes', { activo: true, vence: 'miércoles 2' }, 'Tu paquete vence el miércoles\u00a02.'],
  ] as const)('%s: el botón vivo con el reformer marcado y un solo renglón corto, igual en la hoja y en la columna', (reason, comprar, renglon) => {
    for (const columna of [false, true]) {
      const html = pinta(reason, { comprar, columna });
      // Un `<a>`: carga completa.
      expect(html).toMatch(/<a href="\/comprar\?clase=c1&amp;lugar=r3"[^>]*>Elegir paquete<\/a>/);
      expect(html).toContain(renglon);
      expect(html).not.toContain('Ver paquetes');
      expect(html).not.toContain('Reservar el lugar');
      expect(html).not.toContain('La larga.');
      expect(html).toContain('Elegiste el');
      // La columna conserva su nota.
      expect(html.includes('Llega 10 minutos antes.')).toBe(columna);
    }
  });

  it('lleva el reformer que marcó', () => {
    expect(pinta('terminado', { r: { chosen: 'r4' } })).toContain('/comprar?clase=c1&amp;lugar=r4');
  });

  it('si le ganaron el lugar al empezar la compra, el aviso va solo, sin el renglón', () => {
    const html = pinta('terminado', { r: { tomado: true } });
    expect(html).toContain('Alguien tomó ese lugar. Elige otro.');
    expect(html).toContain('Elegir paquete');
    expect(html).not.toContain('Ya no te quedan clases.');
  });

  it.each(['ilimitado_dia', 'pausa', 'empieza_despues'] as const)('%s: igual que con el cobro apagado', (reason) => {
    for (const columna of [false, true]) expect(pinta(reason, { columna })).toBe(pinta(reason, { columna, comprar: undefined }));
  });
});
