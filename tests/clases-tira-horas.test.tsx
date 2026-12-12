import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { TiraDeHoras } from '@/app/panel/clases/tira-horas';
import { HORAS_PARA_ABRIR } from '@/lib/booking/huecos';
import type { HoraDeTira, PorQueNo } from '@/lib/panel/clases/horas';

const nada = () => {};
const tachas: Record<string, PorQueNo> = { '06:00': 'paso', '07:00': 'paso', '18:00': 'hay_clase', '19:00': 'la_de_hoy' };
const horas: HoraDeTira[] = HORAS_PARA_ABRIR.map((time) => ({ time, libre: !tachas[time], porque: tachas[time] ?? null }));
const pintar = (elegida: string | null, quieta = false) => renderToStaticMarkup(<TiraDeHoras horas={horas} elegida={elegida} alElegir={nada} etiqueta="Hora nueva" quieta={quieta} />);
const botones = (html: string) => html.split('<button').slice(1);
const de = (html: string, time: string) => botones(html).find((b) => b.includes(`data-hora="${time}"`)) ?? '';

describe('la tira de horas (bloque 8, punto 8)', () => {
  it('es un grupo de opciones con las 16 horas: AM o PM arriba y la hora abajo', () => {
    const html = pintar('20:00');
    expect(html).toMatch(/role="radiogroup" aria-label="Hora nueva"/);
    expect(botones(html)).toHaveLength(16);
    expect(botones(html).every((b) => b.includes('role="radio"'))).toBe(true);
    expect(de(html, '20:00')).toMatch(/>PM<\/span><b[^>]*>8:00<\/b>/);
    expect(de(html, '11:00')).toMatch(/>AM<\/span><b[^>]*>11:00<\/b>/);
    expect(de(html, '12:00')).toMatch(/>PM<\/span><b[^>]*>12:00<\/b>/);
  });

  it('la elegida en carbón con letra marfil y es la parada de Tab; las demás no', () => {
    const html = pintar('20:00');
    const elegida = de(html, '20:00');
    expect(elegida).toContain('aria-checked="true"');
    expect(elegida).toContain('bg-ink');
    expect(elegida).toContain('text-background');
    expect(elegida).toContain('tabindex="0"');
    expect(botones(html).filter((b) => b.includes('tabindex="0"'))).toHaveLength(1);
    expect(de(html, '09:00')).toContain('aria-checked="false"');
    expect(de(html, '09:00')).toContain('bg-card');
  });

  it('sin elegida, Tab entra a la primera que se puede', () => {
    const html = pintar(null);
    expect(botones(html).filter((b) => b.includes('aria-checked="true"'))).toHaveLength(0);
    expect(de(html, '08:00')).toContain('tabindex="0"');
  });

  it('la tachada: sin fondo, línea fina, la hora tachada, no se elige y dice por qué al ratón y al lector', () => {
    const html = pintar('20:00');
    const pasada = de(html, '07:00');
    expect(pasada).toMatch(/ disabled=""/);
    expect(pasada).toContain('aria-label="7:00 AM, ya pasó"');
    expect(pasada).toContain('title="Ya pasó"');
    expect(pasada).toContain('shadow-[inset_0_0_0_1px_var(--line-2)]');
    expect(pasada).not.toContain('bg-card');
    expect(pasada).toMatch(/<b class="[^"]*line-through[^"]*">7:00<\/b>/);
    expect(de(html, '18:00')).toContain('title="Ya hay clase"');
    expect(de(html, '19:00')).toContain('aria-label="7:00 PM, es la hora que tiene hoy"');
    // La libre no lleva motivo.
    expect(de(html, '09:00')).toContain('aria-label="9:00 AM"');
    expect(de(html, '09:00')).not.toContain('title=');
    expect(de(html, '09:00')).not.toContain('line-through');
  });

  it('una elegida que quedó tachada no sale elegida', () => {
    expect(de(pintar('18:00'), '18:00')).toContain('aria-checked="false"');
  });

  it('en celular se desliza sin barra y sin regresar de pantalla; desde 27rem, dos renglones de ocho', () => {
    const html = pintar('20:00');
    expect(html).toContain('@container/horas');
    expect(html).toContain('data-desliza=""');
    expect(html).toContain('overflow-x-auto');
    expect(html).toContain('[scrollbar-width:none]');
    expect(html).toContain('snap-x');
    expect(html).toContain('@min-[27rem]/horas:grid-cols-8');
    expect(de(html, '20:00')).toContain('snap-start');
    expect(de(html, '20:00')).toContain('@min-[27rem]/horas:h-11');
  });

  it('el foco se dibuja (outline-solid) y al tocar se hunde', () => {
    const b = de(pintar('20:00'), '09:00');
    expect(b).toContain('focus-visible:outline-solid');
    expect(b).toContain('active:scale-[.975]');
  });

  it('mientras guarda, el grupo se anuncia apagado', () => {
    expect(pintar('20:00', true)).toMatch(/role="radiogroup" aria-label="Hora nueva" aria-disabled="true"/);
    expect(pintar('20:00')).not.toContain('aria-disabled');
  });
});
