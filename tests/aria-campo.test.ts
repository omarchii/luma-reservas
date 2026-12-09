import { describe, expect, it } from 'vitest';
import { describedBy } from '@/lib/aria-campo';

describe('describedBy', () => {
  it('junta los ids en el orden dado y salta los vacíos', () => {
    expect(describedBy('a-hint', false, undefined, 'a-error')).toBe('a-hint a-error');
  });
  it('sin ids, nada (no un texto vacío)', () => {
    expect(describedBy(false, null, '')).toBeUndefined();
  });
});

// Lo que cada campo ponía antes en `aria-describedby`, copiado tal cual, para fijar que la cadena
// (ids, orden y espacios) y el undefined no cambian en ninguna combinación.
const id = 'c';
const textos = [undefined, '', 'algo'] as const;

describe('describedBy: los campos oyen lo mismo que antes', () => {
  it('text-field y phone-field (panel): ayuda y error', () => {
    for (const hint of textos)
      for (const error of textos) {
        const antes = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ') || undefined;
        expect(describedBy(hint && `${id}-hint`, error && `${id}-error`)).toBe(antes);
      }
    expect(describedBy(`${id}-hint`, `${id}-error`)).toBe('c-hint c-error');
  });

  it('limited-field: el de afuera, ayuda, contador, lo que sobra y error', () => {
    const bools = [false, true];
    for (const extra of [undefined, '', 'seccion-titulo', 'a b'])
      for (const hint of textos)
        for (const showCount of bools)
          for (const over of bools)
            for (const shownError of textos) {
              const antes =
                [extra, hint && `${id}-hint`, showCount && `${id}-count`, over && `${id}-extra`, shownError && `${id}-error`]
                  .filter(Boolean)
                  .join(' ') || undefined;
              const ahora = describedBy(extra, hint && `${id}-hint`, showCount && `${id}-count`, over && `${id}-extra`, shownError && `${id}-error`);
              expect(ahora).toBe(antes);
            }
    expect(describedBy('t', 'c-hint', 'c-count', 'c-extra', 'c-error')).toBe('t c-hint c-count c-extra c-error');
  });

  it('alumna/field y alumna/phone-field: solo el error', () => {
    for (const error of textos) {
      const antes = error ? `${id}-error` : undefined;
      expect(describedBy(error && `${id}-error`)).toBe(antes);
    }
  });
});
