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
const PREGUNTAS = [
  // `x.role === 'coach'`, `role !== 'duena'`, `'recepcion' === u.role`… con cualquiera de los tres.
  /\brole\s*[!=]==?\s*['"](duena|recepcion|coach)['"]|['"](duena|recepcion|coach)['"]\s*[!=]==?\s*[\w.?!]*\brole\b/,
  // En una consulta: `eq(user.role, 'duena')`, `ne(…)`.
  /\b(eq|ne)\(\s*\w+\.role\s*,\s*['"](duena|recepcion|coach)['"]/,
  // `inArray(user.role, …)` y `notInArray(…)`, con lo que sea.
  /\b(inArray|notInArray)\(\s*\w+\.role\b/,
  // `['duena', 'coach'].includes(x.role)`, también con la lista en una constante.
  /\.includes\(\s*[\w.?!]*\brole\b/,
];
const pregunta = (codigo: string) => PREGUNTAS.some((r) => r.test(codigo));

/**
 * A propósito: `repartirNotaTodas` da «en todas» una sola vez a las cuentas de Gerencia y Recepción que ya tenían la nota
 * (spec del panel, sección 12, «Reparto»). No decide un acceso: deja escrito el permiso.
 */
const A_PROPOSITO = ['lib/permissions/reparto.ts'];

describe('ningún lugar pregunta por el puesto (decisión 12; spec del panel, sección 9, «Los cuatro lugares»)', () => {
  it('ni la nota, ni el correo, ni Cuenta, ni nada en src compara el puesto con uno de los tres: va por permisos', () => {
    const conPregunta = archivos(raiz)
      .filter((p) => pregunta(readFileSync(p, 'utf8')))
      .map((p) => relative(raiz, p).replaceAll('\\', '/'));
    // Igual y no «contenido en»: si la excepción ya no pregunta, sale de la lista.
    expect(conPregunta).toEqual(A_PROPOSITO);
  });

  it('la guardia ve cada forma de preguntar, y deja pasar las consultas con una clave cualquiera', () => {
    for (const codigo of [
      "u.role === 'duena'", "role !== 'coach'", "'recepcion' === u.role", "eq(user.role, 'duena')", "ne(user.role, 'coach')",
      "inArray(user.role, ['duena', 'recepcion'])", 'notInArray(user.role, CON_NOTA)', "['duena', 'recepcion'].includes(u.role)",
      "['coach'].includes(member?.role ?? '')", 'CON_NOTA.includes(u.role!)',
    ]) expect(pregunta(codigo), codigo).toBe(true);
    for (const codigo of ['eq(puesto.clave, user.role)', 'eq(user.role, clave)', 'r.role === filter', 'isNotNull(user.role)']) expect(pregunta(codigo), codigo).toBe(false);
  });
});
