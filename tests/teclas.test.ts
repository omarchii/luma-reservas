import { describe, expect, it } from 'vitest';
import { moverEn as moverEnPista } from '@/components/kit/pista';
import { moverEn } from '@/lib/teclas';

/** Lo que hacía `mover` de src/components/alumna/paquetes/elige.tsx:25-39 en 24bac33d, tal cual, con su evento, setSel y las fichas de mentira. */
function antes(key: string, i: number, n: number): string[] {
  const pasos: string[] = [];
  const plans = { length: n };
  const fichas = { current: Array.from({ length: n }, (_, k) => ({ focus: () => pasos.push(`foco ${k}`) })) };
  const setSel = (j: number) => pasos.push(`elige ${j}`);
  const e = { key, preventDefault: () => pasos.push('preventDefault') };
  // ↓ copiado del original
  if (e.key === 'Home' || e.key === 'End') {
    e.preventDefault();
    const j = e.key === 'Home' ? 0 : plans.length - 1;
    setSel(j);
    fichas.current[j]?.focus();
    return pasos;
  }
  const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
  if (!d) return pasos;
  e.preventDefault();
  const j = (i + d + plans.length) % plans.length;
  setSel(j);
  fichas.current[j]?.focus();
  return pasos;
}

/** El `mover` nuevo de elige.tsx, con las mismas piezas de mentira. */
function despues(key: string, i: number, n: number): string[] {
  const pasos: string[] = [];
  const plans = { length: n };
  const fichas = { current: Array.from({ length: n }, (_, k) => ({ focus: () => pasos.push(`foco ${k}`) })) };
  const setSel = (j: number) => pasos.push(`elige ${j}`);
  const e = { key, preventDefault: () => pasos.push('preventDefault') };
  // ↓ igual que en elige.tsx
  const j = moverEn(e.key, i, plans.length - 1);
  if (j === null) return pasos;
  e.preventDefault();
  setSel(j);
  fichas.current[j]?.focus();
  return pasos;
}

const TECLAS = ['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'Enter', ' ', 'Tab', 'Escape', 'PageUp', 'PageDown', 'a', ''];

describe('moverEn vive en lib/teclas', () => {
  it('la pista reexporta la misma función', () => {
    expect(moverEnPista).toBe(moverEn);
  });
  it('las flechas de Paquetes (computadora) hacen lo mismo que antes, en el mismo orden, con 1 a 8 paquetes', () => {
    for (let n = 1; n <= 8; n++)
      for (let i = 0; i < n; i++)
        for (const tecla of TECLAS) expect(despues(tecla, i, n), `${tecla} desde ${i} de ${n}`).toEqual(antes(tecla, i, n));
  });
});
