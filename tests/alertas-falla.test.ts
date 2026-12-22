import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DrizzleQueryError } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { codigoDe, marcosDe, rutaSegura, tipoDe } from '@/lib/alertas/falla';
import { crearBuscador } from '@/lib/alertas/lugar';

const conPila = (mensaje: string, ...marcos: string[]) => {
  const e = new Error(mensaje);
  e.stack = `Error: ${mensaje}\n${marcos.map((m) => `    at ${m}`).join('\n')}`;
  return e;
};

describe('el tipo y el código', () => {
  it('de un error de la base, con el código de su causa', () => {
    const e = new DrizzleQueryError('select $1', ['ana@correo.com'], Object.assign(new Error('x'), { code: '23505' }));
    expect([tipoDe([e]), codigoDe([e])]).toEqual(['DrizzleQueryError', '23505']);
  });
  it('de red', () => {
    const e = Object.assign(new TypeError('fetch failed'), { cause: Object.assign(new Error('x'), { code: 'ECONNREFUSED' }) });
    expect([tipoDe([e]), codigoDe([e])]).toEqual(['TypeError', 'ECONNREFUSED']);
  });
  it('del resumen que ya anota el código (errorSummary) y del objeto de una acción', () => {
    expect([tipoDe(['PostgresError 23505']), codigoDe(['PostgresError 23505'])]).toEqual(['PostgresError', '23505']);
    expect(codigoDe([{ error: 'aP 40001', sql: 'select' }])).toBe('40001');
  });
  it('el nombre recortado por la compilación no dice nada: «Error»', () => {
    class aP extends Error {}
    expect(tipoDe([new aP('x')])).toBe('Error');
  });
  it.each(['Ana López', 'ana@correo.com', '9981234567', '482913', '4242424242424242', 'ADMIN', '77500', 'Error 77500', 'Error de Ana'])('«%s» no pasa ni como tipo ni como código', (dato) => {
    const e = Object.assign(new Error('x'), { name: dato, code: dato });
    for (const args of [[e], [dato], [{ error: dato }]]) {
      expect(tipoDe(args)).toBe('Error');
      expect(codigoDe(args)).toBeNull();
    }
  });
  it('un error con trampas (getters que truenan) no tumba nada', () => {
    const e = new Error('x');
    for (const k of ['name', 'code', 'cause', 'stack']) Object.defineProperty(e, k, { get: () => { throw new Error('trampa'); } });
    expect(tipoDe([e])).toBe('Error');
    expect(codigoDe([e])).toBeNull();
    expect(marcosDe(e)).toEqual([]);
  });
});

describe('el archivo y el renglón', () => {
  const { buscar } = crearBuscador('/app');
  it('del propio código; se salta librerías y Node', async () => {
    const e = conPila('x', 'q (/app/node_modules/pg/lib/client.js:5:6)', 'node:internal/process:9:1', 'async pagar (/app/src/lib/pagos/cobrar.ts:228:7)');
    expect(await buscar(marcosDe(e))).toBe('src/lib/pagos/cobrar.ts:228');
  });
  it('en Windows, con carpetas de Next', async () => {
    const e = conPila('x', String.raw`X (C:\dev\r-apertura\src\app\alumna\(app)\clase\[id]\page.tsx:10:2)`);
    expect(await buscar(marcosDe(e))).toBe('src/app/alumna/(app)/clase/[id]/page.tsx:10');
  });
  it('un mensaje que parece pila no se cuela', async () => {
    const e = conPila('Failed query: x\nparams: \n    at ana (/app/src/ana-lopez-4242.ts:1:1)', 'pagar (/app/src/lib/a.ts:2:3)');
    expect(await buscar(marcosDe(e))).toBe('src/lib/a.ts:2');
  });
  it('en producción lee el mapa de la compilación; sin mapa, el archivo compilado', async () => {
    const raiz = await mkdtemp(join(tmpdir(), 'alertas-'));
    const carpeta = join(raiz, '.next', 'server', 'chunks');
    await mkdir(carpeta, { recursive: true });
    // Renglón 1, columna 1 → node_modules/pg/x.js:1; columna 11 → src/lib/b.ts:3.
    await writeFile(join(carpeta, 'a._.js.map'), JSON.stringify({ version: 3, sources: ['../../../node_modules/pg/x.js', '../../../src/lib/b.ts'], names: [], mappings: 'AAAA,UCEA' }));
    const { buscar: b } = crearBuscador(raiz);
    const m = (f: string, c: number) => `${join(carpeta, f)}:1:${c}`;
    expect(await b(marcosDe(conPila('x', `a (${m('a._.js', 2)})`, `b (${m('a._.js', 12)})`)))).toBe('src/lib/b.ts:3');
    expect(await b(marcosDe(conPila('x', m('sin._.js', 12))))).toBe('.next/server/chunks/sin._.js:1:12');
  });
  it('un renglón enorme hecho a propósito no la hace lenta', () => {
    const e = new Error('x');
    e.stack = `Error: x\n    at ${' ('.repeat(15_000)}x\n    at f (/app/src/lib/b.ts:3:1)`;
    const t = performance.now();
    expect(marcosDe(e)).toHaveLength(1);
    expect(performance.now() - t).toBeLessThan(50);
  });
  it('sin pila, nada', async () => {
    expect(await buscar(marcosDe('texto'))).toBeNull();
  });
});

describe('la ruta', () => {
  it('solo el patrón de Next', () => {
    expect(rutaSegura('/panel/alumnas/[id]')).toBe('/panel/alumnas/[id]');
    expect(rutaSegura('/alumna/(app)/clase/[id]/page')).toBe('/alumna/(app)/clase/[id]/page');
  });
  it.each(['/clase/8f14e45f-ceea-467f-9d2c-1f0b6f1c2a11', '/alumnas?correo=ana@correo.com', '/x/ana@correo.com', '/pagos/9981234567', '/c/482913', 'sin barra', '', undefined, 7])('%s no pasa', (ruta) => {
    expect(rutaSegura(ruta)).toBeNull();
  });
});
