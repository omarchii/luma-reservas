import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { InstalarVista } from '@/components/alumna/instalar/instalar-vista';
import { PasosLista, pasosDe } from '@/components/alumna/reservar/pon-luma';

const html = (d: Parameters<typeof pasosDe>[0]) => renderToStaticMarkup(<PasosLista pasos={pasosDe(d)} />);
/** Lo que dice el lector de pantalla: sin lo que va en `aria-hidden` y sin etiquetas. */
const leido = (h: string) => h.replace(/<(\w+)[^>]*aria-hidden="true"[^>]*>.*?<\/\1>/g, '').replace(/<\/li>/g, '|').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').split('|').map((t) => t.trim());

describe('los pasos, para el lector de pantalla', () => {
  it('los tres puntos se leen «Más», como los nombra el iPhone', () => {
    expect(html('ios26')).toContain('•••');
    expect(leido(html('ios26'))[0]).toBe('Toca Más Abajo, junto a la dirección');
    expect(leido(html('ios'))[0]).toBe('Toca el menú de la página o Más Junto a la dirección');
    expect(leido(html('ios27'))[0]).toBe('Toca el menú de la página A la izquierda de la dirección');
  });

  it('en iOS 26 el ícono del paso 1 son los tres puntos del dibujo (`puntos`, puntos de 2 de trazo en gris), no los de lucide', () => {
    const primero = html('ios26').split('</li>')[0];
    expect(primero).toMatch(/<svg[^>]*stroke-width="2"[^>]*class="[^"]*text-\(--a-txt2\)[^"]*"[^>]*><path d="M6 12h\.01M12 12h\.01M18 12h\.01"/);
    expect(primero).not.toContain('<circle');
  });

  it('los íconos de los pasos van con trazo 2, como `.ln .ic` del dibujo', () => {
    for (const d of ['ios27', 'ios26', 'ios18', 'ios', 'android'] as const) {
      const iconos = [...html(d).matchAll(/<svg[^>]*>/g)].map((m) => m[0]);
      expect(iconos.length).toBe(pasosDe(d).length);
      for (const i of iconos) expect(i).toContain('stroke-width="2"');
    }
  });

  it('siguen siendo una lista (VoiceOver deja de decirlo si no lleva números ni puntos del navegador)', () => {
    expect(html('ios27')).toMatch(/^<ol role="list"/);
  });
});

describe('/instalar en iPhone', () => {
  const vista = (inicial: Parameters<typeof InstalarVista>[0]['inicial']) => renderToStaticMarkup(<InstalarVista inicial={inicial} liga="https://prueba.mx/instalar" host="prueba.mx" qr="" />);

  it('los pasos dicen «¿La abriste desde otra app? Ábrela en Safari.» con «Copiar la liga», sin Instagram; desde otra app sigue «Primero ábrela en Safari»', () => {
    for (const d of ['ios27', 'ios26', 'ios18', 'ios'] as const) {
      expect(vista(d)).toMatch(/¿La abriste desde otra app\? Ábrela en Safari\.<\/p>.*Copiar la liga/);
      expect(vista(d)).not.toContain('Instagram');
    }
    expect(vista('otra-app')).toContain('Primero ábrela en Safari');
  });

  it('«Ábrela desde tu inicio. Te pedirá entrar una vez.» va en dos frases que no se parten: si no caben juntas, una por renglón', () => {
    for (const d of ['ios27', 'ios26', 'ios18', 'ios'] as const) {
      expect(vista(d)).toContain('<span class="inline-block">Ábrela desde tu inicio.</span> <span class="inline-block">Te pedirá entrar una vez.</span>');
    }
  });
});
