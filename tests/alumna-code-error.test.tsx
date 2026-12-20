import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ACodeError, ACodeInput } from '@/components/alumna/code-input';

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

// Vencido y sin intentos (caso 15, `k-c15-*-vencido` y `-intentos`): `.cod.apag>span{opacity:.45}` sin `.err`, así que las
// casillas llenas conservan el borde carbón y las vacías el suave; nada en tierra.
describe('las casillas apagadas', () => {
  const noop = () => {};
  const casillas = (html: string) => html.match(/<span[^>]*class="grid h-\[60px\][^"]*"/g) ?? [];

  it('con error y apagadas, ninguna casilla va en tierra y van al 45 %', () => {
    const html = renderToStaticMarkup(<ACodeInput value="482916" onChange={noop} onComplete={noop} disabled dim error />);
    expect(html).toContain('opacity-45');
    expect(html).not.toContain('opacity-50');
    const cs = casillas(html);
    expect(cs).toHaveLength(6);
    for (const c of cs) {
      expect(c).not.toContain('border-em');
      expect(c).toContain('border-ink');
    }
  });

  it('apagadas y vacías (sin intentos), el borde suave', () => {
    const html = renderToStaticMarkup(<ACodeInput value="" onChange={noop} onComplete={noop} disabled dim error />);
    for (const c of casillas(html)) expect(c).toContain('border-edge');
  });

  it('sin apagar, el error sigue en tierra', () => {
    const html = renderToStaticMarkup(<ACodeInput value="482916" onChange={noop} onComplete={noop} error />);
    const cs = casillas(html);
    expect(cs).toHaveLength(6);
    for (const c of cs) expect(c).toContain('border-em');
    expect(html).not.toContain('opacity-45');
  });
});
