// tests/helpers/excel.ts
import { createRequire } from 'node:module';
import { expect } from 'vitest';

/* Lee un .xlsx de verdad, para las pruebas de los archivos de los reportes. */

// `fflate` viene con la librería, no con el proyecto: se toma de donde ella la toma.
const { unzipSync } = createRequire(createRequire(import.meta.url).resolve('write-excel-file/node'))('fflate') as { unzipSync: (b: Uint8Array) => Record<string, Uint8Array> };

export const sinEscape = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
const DE_FABRICA: Record<string, string> = { 9: '0%', 18: 'h:mm AM/PM', 49: '@' };
const columnaN = (letras: string) => [...letras].reduce((n, l) => n * 26 + l.charCodeAt(0) - 64, 0) - 1;

/** Un texto sale como texto, un número como número y una fecha u hora como «día …», «hora …»: así no se confunden. */
export type Celda = string | number | null;
export type Libro = { nombres: string[]; hojas: Record<string, Celda[][]>; formatos: Record<string, (string | null)[][]>; archivos: string[]; todo: string };

export function abrir(contenido: Buffer): Libro {
  const zip = unzipSync(new Uint8Array(contenido));
  const leer = (f: string) => new TextDecoder('utf-8', { fatal: true }).decode(zip[f]);
  const xml = Object.fromEntries(Object.keys(zip).map((f) => [f, leer(f)]));
  const textos = [...xml['xl/sharedStrings.xml'].matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => sinEscape([...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) => t[1]).join('')));
  const propios = Object.fromEntries([...xml['xl/styles.xml'].matchAll(/<numFmt\b[^>]*>/g)].map((m) => [/numFmtId="(\d+)"/.exec(m[0])![1], sinEscape(/formatCode="([^"]*)"/.exec(m[0])![1])]));
  const estilos = [.../<cellXfs[^>]*>([\s\S]*?)<\/cellXfs>/.exec(xml['xl/styles.xml'])![1].matchAll(/<xf\b[^>]*>/g)].map((m) => {
    const id = /numFmtId="(\d+)"/.exec(m[0])?.[1] ?? '0';
    return propios[id] ?? DE_FABRICA[id] ?? null;
  });
  const destino = Object.fromEntries([...xml['xl/_rels/workbook.xml.rels'].matchAll(/<Relationship\b[^>]*>/g)].map((m) => [/Id="([^"]*)"/.exec(m[0])![1], /Target="([^"]*)"/.exec(m[0])![1]]));
  const libro: Libro = { nombres: [], hojas: {}, formatos: {}, archivos: Object.keys(zip), todo: Object.entries(xml).flat().map(sinEscape).join('\n') };
  for (const [tag] of xml['xl/workbook.xml'].matchAll(/<sheet\b[^>]*>/g)) {
    const nombre = sinEscape(/name="([^"]*)"/.exec(tag)![1]);
    const hoja = xml[`xl/${destino[/r:id="([^"]*)"/.exec(tag)![1]].replace(/^\/?(xl\/)?/, '')}`];
    const filas: Celda[][] = [];
    const formatos: (string | null)[][] = [];
    for (const [, fila, dentro] of hoja.matchAll(/<row\b[^>]*?\br="(\d+)"[^>]*>([\s\S]*?)<\/row>/g)) {
      const f: Celda[] = [];
      const fmt: (string | null)[] = [];
      for (const [, letras, atributos, valor] of dentro.matchAll(/<c r="([A-Z]+)\d+"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const n = columnaN(letras);
        const formato = estilos[Number(/\bs="(\d+)"/.exec(atributos)?.[1] ?? -1)] ?? null;
        fmt[n] = formato;
        // Ninguna celda es una fórmula.
        expect(valor ?? '').not.toContain('<f');
        const v = /<v>([^<]*)<\/v>/.exec(valor ?? '')?.[1];
        if (v === undefined) continue;
        if (/\bt="s"/.test(atributos)) f[n] = textos[Number(v)];
        else {
          const cuando = () => new Date(Math.round((Number(v) - 25569) * 1440) * 60_000).toISOString();
          f[n] =
            formato === 'dd/mm/yyyy' ? `día ${cuando().replace('T00:00:00.000Z', '')}`
            : formato === 'dd/mm/yyyy h:mm AM/PM' ? `día ${cuando().slice(0, 16).replace('T', ' ')}`
            : formato === 'h:mm AM/PM' ? `hora ${cuando().slice(11, 16)}`
            : Number(v);
        }
      }
      filas[Number(fila) - 1] = Array.from(f, (x) => x ?? null);
      formatos[Number(fila) - 1] = Array.from(fmt, (x) => x ?? null);
    }
    libro.nombres.push(nombre);
    libro.hojas[nombre] = filas;
    libro.formatos[nombre] = formatos;
  }
  return libro;
}

/** Cada renglón con el título de su columna. */
export const renglones = (l: Libro, hoja: string) => {
  const [titulos, ...filas] = l.hojas[hoja];
  return filas.map((f) => Object.fromEntries(titulos.map((t, i) => [t, f[i] ?? null])));
};
export const titulos = (l: Libro) => Object.fromEntries(l.nombres.filter((n) => n !== 'Notas').map((n) => [n, l.hojas[n][0]]));
export const notas = (l: Libro) => Object.fromEntries(l.hojas['Notas']) as Record<string, string>;
