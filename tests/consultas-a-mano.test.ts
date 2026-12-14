import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const raiz = (d: string) => fileURLToPath(new URL(`../${d}`, import.meta.url));
const archivos = (d: string) => (readdirSync(raiz(d), { recursive: true }) as string[]).filter((f) => /\.tsx?$/.test(f)).map((f) => `${d}/${f.replaceAll('\\', '/')}`);
const SRC = archivos('src');
const conPatron = (lista: string[], re: RegExp) => lista.filter((f) => re.test(readFileSync(raiz(f), 'utf8')));

describe('las consultas de pantalla, movimiento e instalada viven en lib', () => {
  it('nadie escribe la consulta dentro de matchMedia', () => {
    expect(conPatron(SRC, /matchMedia\(\s*['"`]/)).toEqual([]);
  });
  it('las consultas con nombre solo en breakpoints.ts e instalada.ts; piezas-de-hoja.tsx se queda (600px, no 37.5rem)', () => {
    const fuera = new Set(['src/lib/breakpoints.ts', 'src/lib/alumna/instalada.ts', 'src/app/panel/inicio/piezas-de-hoja.tsx']);
    expect(conPatron(SRC, /_MQ\s*=\s*['"`]\(/).filter((f) => !fuera.has(f))).toEqual([]);
  });
  it('«ya estoy en el navegador» solo en use-en-cliente.ts', () => {
    expect(conPatron(SRC, /useSyncExternalStore\(\s*\w+,\s*\(\) => true,\s*\(\) => false\s*\)/)).toEqual(['src/lib/use-en-cliente.ts']);
  });
  it('sin el puente alumna/use-desktop', () => {
    expect(existsSync(raiz('src/components/alumna/use-desktop.ts'))).toBe(false);
    expect(conPatron([...SRC, ...archivos('tests')], /components\/alumna\/use-desktop/).filter((f) => f !== 'tests/consultas-a-mano.test.ts')).toEqual([]);
  });
});
