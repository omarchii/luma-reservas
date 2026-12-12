import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync } from 'node:fs';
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

  it('la persona del ocupado es la del dibujo (`ic(\'persona\')`): 16 px, gris al 45 %, y solo la cama se apaga (`.ref.tom .cama>svg`)', () => {
    const html = renderToStaticMarkup(<Salon seats={seats} chosen="r3" onChoose={nada} recien="r2" />);
    const ocupados = [...html.matchAll(/aria-label="Reformer [12], [^"]+"[\s\S]*?<\/button>/g)].map((m) => m[0]);
    expect(ocupados).toHaveLength(2);
    for (const b of ocupados) {
      expect(b).toMatch(/<span aria-hidden="true" class="[^"]*text-ink\/45[^"]*"><svg data-persona="true"[^>]*class="size-4"[^>]*><path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0"/);
      expect(b).toMatch(/<svg data-cama="true"/);
    }
    // La regla del 35 % va a la cama y no a cualquier svg del reformer: si no, la persona queda casi blanca.
    const css = readFileSync('src/app/alumna/alumna.css', 'utf8');
    expect(css).toMatch(/\.a-ref:is\(\[data-estado='tomado'\], \[data-estado='recien'\]\) \[data-cama\] \{\s*opacity: 0\.35;/);
    expect(css).not.toMatch(/\.a-ref:is\(\[data-estado='tomado'\], \[data-estado='recien'\]\) svg \{/);
  });

  it('la «Coach» del salón lleva la misma persona del dibujo (`.dato` con `ic(\'persona\')`: 16 px, trazo 2, en carbón)', () => {
    const html = renderToStaticMarkup(<Salon seats={seats} chosen="r3" onChoose={nada} />);
    expect(html).toMatch(/<svg data-persona="true"[^>]*class="size-4"[^>]*stroke="currentColor" stroke-width="2"[^>]*><path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0"><\/path><\/svg>Coach<\/span>/);
    expect(html).not.toContain('lucide-user');
  });
});
