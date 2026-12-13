import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { HoraClase } from '@/app/panel/clases/hora-clase';

// Una sola pieza para la hora de una clase, en el Inicio y en el día de Clases (decisión del usuario del 2026-12-12: la del
// Inicio; ELECCIONES-P9, decisión 3 del J3).
const pintar = (props: { tachada?: boolean; sobreArena?: boolean; numeroTachado?: string }) => renderToStaticMarkup(<HoraClase time="10:00" className="text-[1.75rem]" {...props} />);
const piezas = (h: string) => [...h.matchAll(/<span class="([^"]*)">([^<]*)<\/span>/g)].map(([, cls, texto]) => ({ cls: cls.split(' '), texto }));
const caja = (h: string) => /^<b class="([^"]*)"/.exec(h)![1].split(' ');

describe('la hora de una clase', () => {
  it('sin tachar: serif, «AM» chico y gris; sobre arena, «AM» en carbón; nada apagado ni rayado', () => {
    for (const sobreArena of [false, true]) {
      const h = pintar({ sobreArena });
      expect(h).not.toMatch(/line-through|opacity-/);
      expect(caja(h)).toEqual(expect.arrayContaining(['font-heading', 'font-normal', 'whitespace-nowrap', 'text-[1.75rem]', 'leading-none']));
      // El número va suelto (sin su `span`), como iba en Clases.
      expect(h).toMatch(/^<b class="[^"]*">10:00<span /);
      const [ap] = piezas(h);
      expect(ap.texto).toBe('AM');
      expect(ap.cls).toEqual(expect.arrayContaining(['font-sans', 'text-[0.75rem]', 'font-semibold', 'tracking-[.12em]', sobreArena ? 'text-ink' : 'text-muted-ink']));
    }
  });

  it('tachada: «10:00» a .55 (sobre arena, .6) y «AM» en su gris entero, cada uno con su raya de 1.5 en carbón', () => {
    for (const sobreArena of [false, true]) {
      const h = pintar({ tachada: true, sobreArena });
      // Se apaga con el color, no con `opacity`: apagaría también «AM» (2.4:1; decisión del usuario del 2026-12-12).
      expect(h).not.toMatch(/opacity-/);
      expect(caja(h)).not.toContain('line-through');
      const [num, ap] = piezas(h);
      expect(num.texto).toBe('10:00');
      expect(num.cls).toContain(sobreArena ? 'text-ink/60' : 'text-ink/55');
      expect(ap.texto).toBe('AM');
      expect(ap.cls).toContain(sobreArena ? 'text-ink' : 'text-muted-ink');
      expect(ap.cls.some((c) => c.startsWith('text-ink/'))).toBe(false);
      for (const p of [num, ap]) expect(p.cls).toEqual(expect.arrayContaining(['line-through', 'decoration-ink', 'decoration-[1.5px]']));
      expect(h).not.toMatch(/decoration-1( |")|inline-block/);
    }
  });

  it('`numeroTachado` se suma solo al número tachado (el Inicio lo sube a .7 donde mide 22); sin tachar no se usa', () => {
    const extra = '@max-[29.4375rem]/fila:text-ink/70';
    const [num, ap] = piezas(pintar({ tachada: true, numeroTachado: extra }));
    expect(num.cls).toEqual(expect.arrayContaining(['text-ink/55', extra]));
    expect(ap.cls).not.toContain(extra);
    expect(pintar({ numeroTachado: extra })).not.toContain(extra);
  });
});
