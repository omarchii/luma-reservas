import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { InstalarVista } from '@/components/alumna/instalar/instalar-vista';
import { PasosIphone, PasosLista, pasosDeAndroid } from '@/components/alumna/reservar/pon-luma';
import type { IphoneDevice } from '@/lib/alumna/instalar';

const html = (d: IphoneDevice, junto = false) => renderToStaticMarkup(<PasosIphone device={d} junto={junto} />);
/** Lo que dice el lector de pantalla: sin lo que va en `aria-hidden` y sin etiquetas. */
const leido = (h: string) => h.replace(/<(\w+)[^>]*aria-hidden="true"[^>]*>.*?<\/\1>/g, '').replace(/<\/li>/g, '|').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').split('|').map((t) => t.trim()).filter(Boolean);

describe('los pasos de iPhone, para el lector de pantalla', () => {
  it('se lee lo que hace y dónde; el pedazo de pantalla no se lee', () => {
    expect(leido(html('ios27'))).toEqual([
      'Toca las tres líneas o Compartir El que veas en la barra',
      'Elige Compartir Si ya lo tocaste, sigue al 3',
      'Toca Ver más El último círculo, abajo',
      'Toca Agregar a Inicio Baja un poco en la lista',
      'Toca Agregar',
    ]);
    expect(leido(html('ios26'))[0]).toBe('Toca los tres puntos o Compartir El que veas en la barra');
    expect(leido(html('ipad'))[0]).toBe('Toca Compartir Arriba, a la derecha');
  });

  it('el paso 1 de iOS 26 y 27 enseña dos círculos; los íconos van de 17 con trazo 1.9', () => {
    for (const d of ['ios27', 'ios26'] as const) expect(html(d).split('</li>')[0].match(/<svg/g)).toHaveLength(2);
    for (const s of html('ios27').match(/<svg[^>]*>/g) ?? []) expect(s).toContain('stroke-width="1.9"');
    expect(html('ios27')).toContain('Ver más');
    expect(html('ios27')).toContain('Agregar a Inicio');
  });

  it('es una lista y es contenedor (a 330 o menos se va la palabra del pedazo)', () => {
    expect(html('ios27')).toMatch(/^<ol role="list" class="@container/);
    expect(html('ios27')).toContain('@max-[330px]:hidden');
  });

  it('en la hoja, 56 y 10 (48 a 330 o menos); en la página, 60 y 8 en todos los anchos', () => {
    expect(html('ios27', true)).toContain('min-h-14 py-2.5 @max-[330px]:min-h-12');
    expect(html('ios27', true)).not.toContain('@max-[330px]:py-');
    expect(html('ios27')).toContain('min-h-[60px] py-2');
    expect(html('ios27')).not.toMatch(/@max-\[330px\]:(min-h|py)-/);
  });

  it('Android sigue con sus íconos de trazo 2', () => {
    const h = renderToStaticMarkup(<PasosLista pasos={pasosDeAndroid()} />);
    expect(leido(h)[0]).toBe('Toca los tres puntos Arriba, a la derecha');
    for (const s of h.match(/<svg[^>]*>/g) ?? []) expect(s).toContain('stroke-width="2"');
  });
});

describe('/instalar en iPhone e iPad', () => {
  const vista = (inicial: Parameters<typeof InstalarVista>[0]['inicial']) => renderToStaticMarkup(<InstalarVista inicial={inicial} liga="https://prueba.mx/instalar" host="prueba.mx" qr="" />);

  it('los pasos dicen «¿La abriste desde otra app? Ábrela en Safari.» con «Copiar la liga», sin Instagram; desde otra app sigue «Primero ábrela en Safari»', () => {
    for (const d of ['ios27', 'ios26', 'ios18', 'ios', 'ipad'] as const) {
      expect(vista(d)).toMatch(/¿La abriste desde otra app\? Ábrela en Safari\.<\/p>.*Copiar la liga/);
      expect(vista(d)).not.toContain('Instagram');
    }
    expect(vista('otra-app')).toContain('Primero ábrela en Safari');
  });

  it('el iPad dice «En iPad · 4 toques»', () => {
    expect(vista('ipad')).toContain('En iPad · 4 toques');
  });

  it('el ancho de 512 del dibujo de iPad sale solo en iPad: la tableta Android y los demás, como estaban', () => {
    expect(vista('ipad')).toMatch(/^<main data-ipad=""/);
    for (const c of ['ios27', 'ios26', 'ios18', 'ios', 'android', 'otra-app', 'ya'] as const) expect(vista(c)).not.toContain('data-ipad=');
  });

  it('«Ábrela desde tu inicio. Te pedirá entrar una vez.» va en dos frases que no se parten', () => {
    for (const d of ['ios27', 'ios26', 'ios18', 'ios', 'ipad'] as const) {
      expect(vista(d)).toContain('<span class="inline-block">Ábrela desde tu inicio.</span> <span class="inline-block">Te pedirá entrar una vez.</span>');
    }
  });
});
