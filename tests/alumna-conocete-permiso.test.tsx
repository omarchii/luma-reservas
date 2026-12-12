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
  it('la liga «Aviso de privacidad» nunca se parte: baja entera (sexta página, punto 2)', () => {
    const liga = clases(pinta({ parte: 'salud' }), /<a href="[^"]*"[^>]*class="([^"]*)"/);
    expect(liga).toContain('whitespace-nowrap');
  });

});
