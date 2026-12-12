import type { KeyboardEvent } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { DESPIERTA, PULSO, TarjetaCoach, brincoDe, useRejilla } from '@/app/panel/clases/elegir';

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
      return horas.map((h, i) => <button key={h.value} type="button" disabled={!h.libre} {...t(i)} />);
    }
    const conTab = (elegida: string | null) => renderToStaticMarkup(<Rejilla elegida={elegida} />).split('<button').slice(1).map((b) => `${/tabindex="0"/.test(b) ? 'tab' : '-'}${/ disabled=""/.test(b) ? ' tachada' : ''}`);
    expect(conTab('10:00')).toEqual(['- tachada', '-', 'tab']);
    expect(conTab(null)).toEqual(['- tachada', 'tab', '-']);
    expect(conTab('08:00')).toEqual(['- tachada', 'tab', '-']);
  });

  it('las flechas pasan a la siguiente que se puede, la eligen y dan la vuelta; mientras guarda no mueven nada', () => {
    const horas = ['08:00', '09:00', '10:00', '11:00'].map((value) => ({ value, libre: value !== '10:00' }));
    const armar = (quieto?: boolean) => {
      const elegidas: string[] = [];
      const foco: number[] = [];
      let teclasDe: ReturnType<typeof useRejilla> = () => teclas;
      function Rejilla() {
        teclasDe = useRejilla(horas, '09:00', (v) => elegidas.push(v), quieto);
        return null;
      }
      renderToStaticMarkup(<Rejilla />);
      horas.forEach((_, i) => teclasDe(i).ref({ focus: () => foco.push(i) } as unknown as HTMLButtonElement));
      const tecla = (i: number, key: string) => {
        let frenada = false;
        teclasDe(i).onKeyDown({ key, preventDefault: () => (frenada = true) } as unknown as KeyboardEvent);
        return frenada;
      };
      return { elegidas, foco, tecla };
    };
    const r = armar();
    expect(r.tecla(1, 'ArrowRight')).toBe(true); // salta la tachada
    r.tecla(3, 'ArrowDown');
    r.tecla(0, 'ArrowLeft');
    r.tecla(3, 'Home');
    expect(r.tecla(0, 'a')).toBe(false);
    expect(r.foco).toEqual([3, 0, 3, 0]);
    expect(r.elegidas).toEqual(['11:00', '08:00', '11:00', '08:00']);
    const q = armar(true);
    expect(q.tecla(1, 'ArrowRight')).toBe(true); // sin esto, la hoja se desplazaría
    expect(q.foco).toEqual([]);
    expect(q.elegidas).toEqual([]);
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

describe('los efectos al elegir (bloque 8, vuelta 3)', () => {
  it('lo elegido entra con un pulso de .9 y opacidad .4 en .22 s; la que ya venía elegida no brinca; con menos movimiento, nada', () => {
    const on = brincoDe(true, false);
    expect(on).toMatchObject({ initial: false, animate: { scale: [0.9, 1], opacity: [0.4, 1] }, transition: { duration: 0.22 } });
    expect(brincoDe(false, false)).toMatchObject({ animate: { scale: 1, opacity: 1 } });
    expect(brincoDe(true, true)).toEqual({});
  });

  it('el pulso de la hora del boleto y el botón que despierta, con los valores del dibujo', () => {
    expect(PULSO[0]).toMatchObject({ opacity: 0.4, transform: 'scale(.9)', transformOrigin: '50% 60%' });
    expect(DESPIERTA[0]).toEqual({ opacity: 0.38, transform: 'scale(.97)' });
    expect(PULSO.at(-1)).toMatchObject({ opacity: 1, transform: 'none' });
    expect(DESPIERTA.at(-1)).toEqual({ opacity: 1, transform: 'none' });
  });
});
