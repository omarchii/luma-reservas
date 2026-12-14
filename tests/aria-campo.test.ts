import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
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

describe('describedBy: la lista de espera de la alumna oye lo mismo que antes', () => {
  const errores = [null, { en: 'tomar' as const }, { en: 'soltar' as const }];
  it('Mis clases (espera/mis-clases.tsx:348): «Tomar mi lugar» y «Ya no quiero esperar»', () => {
    const id = (que: 'error' | 'sin', pc: boolean) => `b-${que}-${pc ? 'pc' : 'cel'}`;
    for (const error of errores)
      for (const sinVisible of [false, true])
        for (const en of ['tomar', 'soltar'] as const)
          for (const pc of [false, true]) {
            const antes = [error?.en === en ? id('error', pc) : null, en === 'tomar' && sinVisible ? id('sin', pc) : null].filter(Boolean).join(' ') || undefined;
            expect(describedBy(error?.en === en ? id('error', pc) : null, en === 'tomar' && sinVisible ? id('sin', pc) : null)).toBe(antes);
          }
  });
  it('la ventana de la oferta (espera/oferta.tsx:238): «Tomar mi lugar»', () => {
    for (const error of errores)
      for (const sinClase of [false, true]) {
        const antes = [error?.en === 'tomar' ? 'e' : null, sinClase ? 's' : null].filter(Boolean).join(' ') || undefined;
        expect(describedBy(error?.en === 'tomar' ? 'e' : null, sinClase ? 's' : null)).toBe(antes);
      }
  });
});

describe('nadie más escribe describedBy a mano', () => {
  it('solo src/lib/aria-campo.ts junta ids con «filter(Boolean).join(\' \') || undefined»', () => {
    const src = fileURLToPath(new URL('../src', import.meta.url));
    const con = (readdirSync(src, { recursive: true }) as string[])
      .filter((f) => /\.tsx?$/.test(f) && /\.filter\(Boolean\)\.join\(' '\)\s*\|\|\s*undefined/.test(readFileSync(join(src, f), 'utf8')))
      .map((f) => `src/${f.replaceAll('\\', '/')}`);
    expect(con).toEqual(['src/lib/aria-campo.ts']);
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
