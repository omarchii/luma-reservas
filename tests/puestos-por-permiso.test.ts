// tests/puestos-por-permiso.test.ts
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const raiz = join(__dirname, '..', 'src');
const archivos = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? archivos(p) : /\.(ts|tsx)$/.test(f) ? [p] : [];
  });
/** `x.role === 'coach'`, `role !== 'duena'`, `'recepcion' === u.role`… con cualquiera de los tres. */
const PREGUNTA = /\brole\s*[!=]==?\s*['"](duena|recepcion|coach)['"]|['"](duena|recepcion|coach)['"]\s*[!=]==?\s*[\w.]*\brole\b/;

describe('ningún lugar pregunta por el puesto (decisión 12; spec del panel, sección 9, «Los cuatro lugares»)', () => {
  it('ni la nota, ni el correo, ni Cuenta, ni nada en src compara el puesto con uno de los tres: va por permisos', () => {
    const conPregunta = archivos(raiz)
      .filter((p) => PREGUNTA.test(readFileSync(p, 'utf8')))
      .map((p) => relative(raiz, p));
    expect(conPregunta).toEqual([]);
  });
});
