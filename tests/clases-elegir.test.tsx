import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PastillaHora, TarjetaCoach, useRejilla } from '@/app/panel/clases/elegir';

const nada = () => {};
const teclas = { ref: nada, tabIndex: 0, onKeyDown: nada };

describe('las piezas para elegir horas y coaches (bloque 6, abrir6)', () => {
  it('un solo lugar para Tab: la elegida; sin ella, la primera que se puede; una tachada no se elige', () => {
    const horas = [
      { value: '08:00', libre: false },
      { value: '09:00', libre: true },
      { value: '10:00', libre: true },
    ];
    function Rejilla({ elegida }: { elegida: string | null }) {
      const t = useRejilla(horas, elegida, nada);
      return horas.map((h, i) => <PastillaHora key={h.value} time={h.value} libre={h.libre} on={h.value === elegida} etiqueta={h.value} alElegir={nada} teclas={t(i)} />);
    }
    const conTab = (elegida: string | null) => renderToStaticMarkup(<Rejilla elegida={elegida} />).split('<button').slice(1).map((b) => `${/tabindex="0"/.test(b) ? 'tab' : '-'}${/ disabled=""/.test(b) ? ' tachada' : ''}`);
    expect(conTab('10:00')).toEqual(['- tachada', '-', 'tab']);
    expect(conTab(null)).toEqual(['- tachada', 'tab', '-']);
    expect(conTab('08:00')).toEqual(['- tachada', 'tab', '-']);
  });

  it('la elegida cambia la sombra por el aro; el foco se dibuja (outline-solid)', () => {
    const una = (on: boolean) => renderToStaticMarkup(<PastillaHora time="18:00" libre on={on} deSiempre etiqueta="6:00 PM, de siempre" alElegir={nada} teclas={teclas} />);
    expect(una(false)).toContain('shadow-card');
    expect(una(true)).not.toContain('shadow-card');
    expect(una(true)).toContain('shadow-[inset_0_0_0_1.5px_var(--ink)]');
    expect(una(true)).toContain('focus-visible:outline-solid');
    expect(una(true)).toContain('De siempre');
  });

  it('una coach sin foto: su inicial, escondida al lector (el nombre va en la etiqueta)', () => {
    const t = renderToStaticMarkup(
      <TarjetaCoach coach={{ id: 'x', name: 'Andrea', short: 'Andrea', first: 'Andrea', photo: null }} on etiqueta="Andrea, da la tarde" alElegir={nada} teclas={teclas}>
        <em>Libre</em>
      </TarjetaCoach>,
    );
    expect(t).toMatch(/role="radio" aria-checked="true" aria-label="Andrea, da la tarde"/);
    expect(t).toMatch(/<span aria-hidden="true"[^>]*><b[^>]*>A<\/b><\/span><em>Libre<\/em>/);
  });
});
