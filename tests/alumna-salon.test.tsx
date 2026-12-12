import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Salon } from '@/components/alumna/reservar/salon';

const seats = [
  { id: 'r1', number: 1, free: false },
  { id: 'r2', number: 2, free: false },
  { id: 'r3', number: 3, free: true },
  { id: 'r4', number: 4, free: true },
];
const estados = (html: string) => [...html.matchAll(/data-estado="([a-z]+)"[^>]*aria-label="Reformer (\d), ([^"]+)"/g)].map((m) => `${m[2]} ${m[1]} ${m[3]}`);
const nada = () => {};

describe('el salón', () => {
  it('Elegir lugar (2c) sigue igual: sin `mine`, ocupado, el que le ganaron, el elegido y libre', () => {
    const html = renderToStaticMarkup(<Salon seats={seats} chosen="r3" onChoose={nada} recien="r2" />);
    expect(estados(html)).toEqual(['1 tomado ocupado', '2 recien se acaba de ocupar', '3 tuyo el tuyo', '4 libre libre']);
    expect(html).toContain('Elegiste el <b class="font-medium text-ink">reformer 3</b>');
  });

  it('«Tu clase» (H8): el suyo viene ocupado pero es «Tuyo» y se puede tocar', () => {
    const html = renderToStaticMarkup(<Salon seats={seats} chosen="r2" mine="r2" onChoose={nada} />);
    expect(estados(html)).toEqual(['1 tomado ocupado', '2 tuyo el tuyo', '3 libre libre', '4 libre libre']);
    expect(html).not.toMatch(/aria-label="Reformer 2, el tuyo"[^>]*disabled=""/);
  });

  it('al elegir otro: ese dice «Nuevo» y el suyo «El de ahora»', () => {
    const html = renderToStaticMarkup(<Salon seats={seats} chosen="r4" mine="r2" onChoose={nada} />);
    expect(estados(html)).toEqual(['1 tomado ocupado', '2 ahora el que tienes', '3 libre libre', '4 tuyo el nuevo']);
    expect(html).toContain('El de ahora');
    expect(html).toContain('Nuevo');
  });

  it('«Ya cambiaste tu clase.» (4c): el suyo dice «Tuyo» aunque elija otro, y sin el rótulo «Elegiste el reformer»', () => {
    const otro = renderToStaticMarkup(<Salon seats={seats} chosen="r4" mine="r2" mioTexto="Tuyo" sinRotulo onChoose={nada} />);
    expect(estados(otro)).toEqual(['1 tomado ocupado', '2 ahora el que tienes', '3 libre libre', '4 tuyo el nuevo']);
    expect(otro).not.toContain('El de ahora');
    expect(otro).toMatch(/aria-label="Reformer 2, el que tienes"[\s\S]*?>Tuyo</);
    expect(otro).not.toContain('Elegiste el');
    // En la app el que le tocó viene libre (`seats` lo marca así al ganar): con el rótulo diría «Elegiste el reformer 3».
    const suyo = renderToStaticMarkup(<Salon seats={seats} chosen="r3" mine="r3" mioTexto="Tuyo" sinRotulo onChoose={nada} />);
    expect(suyo).not.toContain('Elegiste el');
  });
});
