import { renderToStaticMarkup } from 'react-dom/server';
import { Bell } from 'lucide-react';
import { describe, expect, it } from 'vitest';
import { AvisoListo } from '@/components/alumna/aviso-listo';

// 4c, segunda página del dibujo (`e-av-*`, aprobada el 2026-12-11 con la palomita también en celular): el aviso blanco de
// «Listo» va arriba y al centro en todos los anchos. Dónde queda de verdad y que no toque la ✕, la flecha ni la campana se
// mide en el navegador (`avisoArriba`, tests/e2e/alumna-helpers.ts); aquí, la pieza.

const pinta = (texto: string, celular?: string) => renderToStaticMarkup(<AvisoListo aviso={{ texto, n: 1, celular }} onClose={() => {}} />);
/** Las frases como las parte el aviso (`<i>`), con sus clases. */
const frases = (html: string) => [...html.matchAll(/<i class="([^"]*)">([^<]*)<\/i>/g)].map((m) => ({ clases: m[1].split(' '), texto: m[2] }));

describe('el aviso de «Listo»', () => {
  it('arriba al centro: 16 + la zona segura en celular, 28 en tableta y 20 en computadora', () => {
    const html = pinta('Listo: cambiamos tu celular.');
    expect(html).toContain('top-[calc(env(safe-area-inset-top)+16px)]');
    expect(html).toContain('min-[600px]:top-7');
    expect(html).toContain('lg:top-5');
    // Abraza su texto y se centra en la columna de la página (la pantalla en celular y tableta).
    expect(html).toContain('justify-center');
    expect(html).toContain('w-max');
    expect(html).not.toMatch(/inset-x-5|lg:w-\[440px\]|top-\[122px\]|top-\[148px\]|top-\[206px\]/);
  });

  it('su ancho: la pantalla menos 152 en celular, 408 en tableta y el menor de 560 y la columna menos 80 en computadora', () => {
    const html = pinta('Listo: cambiamos tu celular.');
    expect(html).toContain('max-w-[calc(100%-152px)]');
    expect(html).toContain('min-[600px]:max-w-[408px]');
    expect(html).toContain('lg:max-w-[min(560px,calc(100cqw-80px))]');
  });

  it('con palomita en todos los anchos, letra 14/20, relleno 10 × 16 (14 a la izquierda), radio 22 y alto 44 (40 en computadora)', () => {
    const html = pinta('Listo: cambiamos tu celular.');
    expect(html).toContain('lucide-check');
    expect(html).not.toMatch(/<svg[^>]*class="[^"]*\bhidden\b[^"]*lucide-check/);
    for (const c of ['text-sm', 'leading-5', 'py-2.5', 'pr-4', 'pl-3.5', 'rounded-[22px]', 'min-h-11', 'lg:min-h-10', 'gap-2.5']) expect(html, c).toContain(c);
    // Entra en 250 ms desde 8 px arriba; con «reducir movimiento», sin moverse.
    expect(html).toContain('motion-safe:animate-[a-aviso-entra_0.25s_var(--a-ease)_both]');
  });

  it('dos frases: en celular una por renglón; en tableta, solo si no caben (más de 56 letras); en computadora, seguidas', () => {
    const corta = frases(pinta('Retiraste tu solicitud. Tu paquete sigue igual.'));
    expect(corta.map((f) => f.texto)).toEqual(['Retiraste tu solicitud.', 'Tu paquete sigue igual.']);
    for (const f of corta) {
      expect(f.clases).toContain('max-[600px]:block');
      expect(f.clases).not.toContain('min-[600px]:max-lg:block');
    }
    const larga = frases(pinta('Cancelaste tu clase del vie 18 dic. La clase regresó a tu paquete.'));
    expect(larga).toHaveLength(2);
    for (const f of larga) expect(f.clases).toContain('min-[600px]:max-lg:block');
    // Una sola frase no se parte a la fuerza.
    const una = frases(pinta('Listo: cambiamos tu celular.'));
    expect(una).toHaveLength(1);
    expect(una[0].clases).not.toContain('max-[600px]:block');
  });

  // 4c, quinta página, grupo 5: el corto vale en celular y en tableta (bajo 1024); en computadora, el largo.
  it('con un texto corto, cada texto en su ancho (el corto en celular y tableta)', () => {
    const html = pinta('Cancelaste tu clase del vie 18 dic. La clase regresó a tu paquete.', 'Cancelaste tu clase. Regresó a tu paquete.');
    expect(html).toMatch(/<span class="lg:hidden">(<i[^>]*>[^<]*<\/i> ?)*<\/span>/);
    expect(html).toContain('Regresó a tu paquete.</i>');
    expect(html).toMatch(/<span class="max-lg:hidden">.*La clase regresó a tu paquete\./);
  });

  // Bloque 14, C7 (`.p14c-av` de p14-c.css): solo el aviso de «Gracias, Sofía. Ya puedes seguir.» lo pide.
  it('centrado (C7): texto al centro, frases sin renglón forzado, palomita en tierra a media altura; los demás, igual', () => {
    const html = renderToStaticMarkup(<AvisoListo aviso={{ texto: 'Gracias, Sofía. Ya puedes seguir.', n: 1 }} onClose={() => {}} centrado />);
    expect(html).toContain('text-center');
    expect(html).not.toContain('text-left');
    expect(html).toMatch(/<svg[^>]*class="[^"]*lucide-check[^"]*\bself-center\b[^"]*\btext-em\b/);
    for (const f of frases(html)) expect(f.clases).not.toContain('max-[600px]:block');
    const comun = pinta('Gracias, Sofía. Ya puedes seguir.');
    expect(comun).toContain('text-left');
    expect(frases(comun)[0].clases).toContain('max-[600px]:block');
  });

  it('con otro ícono en lugar de la palomita (la campana de «Sin avisos…», `l-avs-*-no`), en el mismo lugar y tamaño', () => {
    const html = renderToStaticMarkup(<AvisoListo aviso={{ texto: 'Sin avisos. Préndelos en Cuenta, Avisos.', n: 1, icono: Bell }} onClose={() => {}} />);
    expect(html).toContain('lucide-bell');
    expect(html).not.toContain('lucide-check');
    expect(html).toMatch(/<svg[^>]*class="[^"]*lucide-bell[^"]*mt-0\.5 size-5 shrink-0 self-start/);
  });
});
