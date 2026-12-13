import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ACodeError } from '@/components/alumna/code-input';

// El aviso bajo las casillas del código (Entrar y «Tu correo nuevo»).
describe('el aviso bajo las casillas del código', () => {
  it('sin internet lleva el círculo con «i» de Lucide, no el wifi tachado (sexta página, punto 14)', () => {
    const html = renderToStaticMarkup(<ACodeError id="x" icon="red">Parece que no hay internet.</ACodeError>);
    expect(html).toContain('lucide-info');
    expect(html).not.toContain('lucide-wifi-off');
  });

  it('el código vencido conserva el reloj', () => {
    const html = renderToStaticMarkup(<ACodeError id="x" icon="reloj">Ese código ya venció.</ACodeError>);
    expect(html).toContain('lucide-clock');
  });
});
