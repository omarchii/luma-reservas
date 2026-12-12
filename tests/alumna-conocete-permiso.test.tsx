import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ConoceteForm } from '@/components/alumna/conocete-form';

// La casilla del permiso de salud, en el alta (`parte="salud"`) y en Tu salud de la cuenta (`parte="todo"`). Cómo cae de
// verdad (renglones, distancias) se mide en el navegador (entrar, salud).
const TEXTO = 'Acepto que LÜMA guarde estos datos para cuidarme en clase.';
const pinta = (props: Partial<React.ComponentProps<typeof ConoceteForm>> = {}) =>
  renderToStaticMarkup(<ConoceteForm formId="f" error={null} consentText={TEXTO} onSubmit={() => {}} {...props} />);

/** Las clases del elemento que abre con `inicio` (la primera vez que sale). */
const clases = (html: string, inicio: RegExp) => html.match(inicio)?.[1].split(' ') ?? [];

describe('la casilla del permiso de salud', () => {
  it('la liga «Aviso de privacidad» nunca se parte: baja entera (sexta página, punto 2), en el alta y en Tu salud', () => {
    for (const parte of ['salud', 'todo'] as const) {
      const liga = clases(pinta({ parte }), /<a href="[^"]*"[^>]*class="([^"]*)"/);
      expect(liga).toContain('whitespace-nowrap');
    }
  });

  it('Tu salud lleva la liga, como el alta (sexta página, punto 3)', () => {
    expect(pinta({ parte: 'todo' })).toContain('Aviso de privacidad');
  });

  it('con tarjeta, las preguntas van dentro y la casilla fuera, debajo (usuario, 2026-12-12)', () => {
    const html = pinta({ parte: 'todo', marcoClassName: 'tarjeta', arriba: <p>fecha</p> });
    const tarjeta = html.indexOf('<div class="tarjeta">');
    expect(tarjeta).toBeGreaterThan(-1);
    // La tarjeta se cierra antes de la casilla: lo que va dentro de ella termina antes del campo del permiso.
    const dentro = html.slice(tarjeta);
    const casilla = dentro.indexOf('id="f-permiso"');
    expect(dentro.indexOf('fecha')).toBeLessThan(dentro.indexOf('¿Estás embarazada?'));
    // Cuenta los <div> abiertos y cerrados entre la tarjeta y el campo: quedan abiertos solo los dos de la casilla (el
    // bloque y su renglón). Si la casilla fuera dentro de la tarjeta, serían tres.
    const tramo = dentro.slice(0, casilla);
    expect((tramo.match(/<div/g) ?? []).length - (tramo.match(/<\/div>/g) ?? []).length).toBe(2);
  });

  it('en Tu salud, de 768 para arriba el renglón mide lo que el cuadro y se toca en 44 (sexta página, punto 15); en el alta no', () => {
    const fila = (html: string) => clases(html, /<div class="([^"]*)"><input id="f-permiso"/);
    const texto = (html: string) => clases(html, /<label for="f-permiso" class="(min-w-0[^"]*)"/);
    const todo = pinta({ parte: 'todo' });
    expect(fila(todo)).toEqual(expect.arrayContaining(['min-h-11', 'md:min-h-6']));
    expect(texto(todo)).toEqual(expect.arrayContaining(['md:relative', 'md:before:absolute', 'md:before:-inset-y-2.5', 'md:before:-left-9', 'md:before:right-0']));
    const alta = pinta({ parte: 'salud' });
    expect(fila(alta)).not.toContain('md:min-h-6');
    expect(texto(alta)).not.toContain('md:before:absolute');
  });
});
