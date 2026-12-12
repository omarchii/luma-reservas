import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }), useSearchParams: () => new URLSearchParams() }));
vi.mock('@/app/alumna/_acciones/horario', () => ({ reservarAction: vi.fn() }));

import { LugarCuerpo, type useReservar } from '@/components/alumna/reservar/lugar-panel';
import type { Clase, Credit } from '@/lib/alumna/clase';

// «Elige tu lugar.» al reservar, como la tercera página de la 4c (f-lug-*): en celular y tableta sin la nota de llegar
// y cancelar; en la columna de computadora se queda. Con un error, el error va solo (sin nota ni renglón).
const seats = [
  { id: 'r1', number: 1, free: false },
  { id: 'r2', number: 2, free: true },
  { id: 'r3', number: 3, free: true },
];
const OK: Credit = { kind: 'ok', line: 'Usa 1 de tus 8 clases' };
const SIN: Credit = {
  kind: 'sin',
  reason: 'terminado',
  text: 'Ya no te quedan clases.',
  paquetes: true,
  frase: 'Ya usaste todas tus clases. Con otro paquete apartas este lugar.',
  accion: { label: 'Ver paquetes', href: '/paquetes' },
};
const clase = (credit: Credit) =>
  ({ id: 'c1', date: '2026-11-30', seats, suggestedId: 'r3', razon: null, credit, notaLineas: ['Llega 10 minutos antes.', 'Cancela sin costo hasta 6 horas antes.'] }) as unknown as Clase;
type R = ReturnType<typeof useReservar>;
const base: R = { seats, chosen: 'r3', choose: () => {}, tomado: false, llena: false, recien: null, sacude: 0, error: null, offline: false, pending: false, reservar: () => {} };
const pinta = (r: Partial<R>, opts: { credit?: Credit; columna?: boolean } = {}) =>
  renderToStaticMarkup(<LugarCuerpo clase={clase(opts.credit ?? OK)} r={{ ...base, ...r }} columna={opts.columna} />);
const NOTA = 'Llega 10 minutos antes.';
const RENGLON = 'Usa 1 de tus 8 clases';

describe('Elige tu lugar al reservar (4c, f-lug)', () => {
  it('celular y tableta: sin la nota, con un renglón bajo el botón y el rótulo del salón', () => {
    const html = pinta({});
    expect(html).not.toContain(NOTA);
    expect(html).toContain(RENGLON);
    expect(html).toContain('reformer 3');
  });

  it('columna de computadora: la nota se queda', () => {
    const html = pinta({}, { columna: true });
    expect(html).toContain(NOTA);
    expect(html).toContain(RENGLON);
  });

  it('reservando: «Reservando…» y el mismo renglón', () => {
    const html = pinta({ pending: true });
    expect(html).toContain('Reservando…');
    expect(html).toContain(RENGLON);
  });

  it('le ganaron ese lugar: el aviso en un renglón dentro del salón, sin renglón bajo el botón ni nota (también en la columna)', () => {
    for (const columna of [false, true]) {
      const html = pinta({ tomado: true, recien: 'r1' }, { columna });
      expect(html).toMatch(/role="alert"[^>]*>[\s\S]*?Alguien tomó ese lugar\. Elige otro\./);
      expect(html).not.toContain('Alguien acaba de tomar');
      expect(html).not.toContain(RENGLON);
      expect(html).not.toContain(NOTA);
    }
  });

  it('sin internet: el error va solo bajo el botón (sin renglón ni nota, también en la columna)', () => {
    for (const columna of [false, true]) {
      const html = pinta({ offline: true }, { columna });
      expect(html).not.toContain(RENGLON);
      expect(html).not.toContain(NOTA);
    }
  });

  it('se llenó: sin aviso en el salón, «Ver el horario» y «No se usó ninguna clase de tu paquete.»', () => {
    for (const columna of [false, true]) {
      const html = pinta({ llena: true, chosen: null, seats: seats.map((s) => ({ ...s, free: false })) }, { columna });
      expect(html).not.toContain('Alguien tomó el último lugar');
      expect(html).not.toContain('Se llenó:');
      expect(html).toContain('Ver el horario');
      expect(html).toContain('No se usó ninguna clase de tu paquete.');
      expect(html).not.toContain(NOTA);
    }
  });

  it('botón apagado: en celular y tableta la frase corta; en la columna, la larga', () => {
    const corto = pinta({}, { credit: SIN });
    expect(corto).toContain('Ya no te quedan clases.');
    expect(corto).not.toContain('Ya usaste todas tus clases');
    expect(corto).toContain('Ver paquetes');
    // `.pie .btn+.ap-r{margin-top:12px}`: 20 del botón a la frase (8 del pie y 12 de más), como el dibujo (598 a 390).
    expect(corto).toMatch(/class="ap-r mt-3 /);
    const largo = pinta({}, { credit: SIN, columna: true });
    expect(largo).toContain('Ya usaste todas tus clases.');
    expect(largo).toContain(NOTA);
  });
});
