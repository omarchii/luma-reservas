import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/* Guardas del plan 4b (base compartida, pasos 6 y 7): cada una falla si vuelve a aparecer una copia de algo que el plan
   dejó en un solo lugar. Recorren src sin git, como «nadie escribe el velo a mano» de tests/tokens.test.ts. Las clases de
   ejemplo van con ‹ › (Tailwind lee tests/; ver el encabezado de tokens.test.ts). */
const raiz = join(__dirname, '..', 'src');
const archivos = (readdirSync(raiz, { recursive: true }) as string[]).filter((f) => /\.(tsx?|css)$/.test(f)).map((f) => f.replaceAll('\\', '/'));
const leer = (f: string) => readFileSync(join(raiz, f), 'utf8');
const clase = (s: string) => s.replaceAll('‹', '[').replaceAll('›', ']');
/** Los archivos de src (fuera de `fuera`) donde está el patrón. */
const copias = (patron: RegExp, fuera: readonly string[]) => archivos.filter((f) => !fuera.includes(f) && patron.test(leer(f)));

/**
 * Archivos que pueden tener la copia, con su motivo. Medido sobre 24bac33d con las tareas 1 a 9: quedan vacías. La inicial
 * de `app/alumna/(app)/cuenta/datos/hoja-dato.tsx:115` usa `m[0]` y CAPITALIZAR no la ve; `MONTHS` de `lib/booking/time.ts`
 * son los meses cortos y MESES no los ve; la tarea 9 cambió las cuatro curvas de alumna.css y las tres de componentes; la
 * tarea 7 dejó el velo solo en velo.ts. Un archivo nuevo que caiga en una guarda no se suma aquí: se usa la pieza común.
 */
const EXCEPCIONES: Record<'meses' | 'curva' | 'velo' | 'capitalizar', string[]> = {
  meses: [],
  curva: [],
  velo: [],
  capitalizar: [],
};

const MESES = /(['"`])enero\1\s*,\s*(['"`])febrero\2/;
/** La curva de la alumna, como función de CSS (con espacios o guiones bajos de Tailwind) o como arreglo de Motion. */
const CURVA = /cubic-bezier\(\s*0?\.16[\s_]*,[\s_]*1[\s_]*,[\s_]*0?\.3[\s_]*,[\s_]*1[\s_]*\)|\[\s*0?\.16\s*,\s*1\s*,\s*0?\.3\s*,\s*1\s*\]/;
const VELO = /bg-(?:\(--a-veil\)|\[var\(--a-veil\)\])/;
const CAPITALIZAR = /charAt\(0\)\.toUpperCase\(\)(?:\s*\+\s*|\}\$\{)[\w.$?()[\]]*\.slice\(1\)/;

describe('las búsquedas encuentran las copias escritas de varias maneras', () => {
  it('los meses', () => {
    for (const s of ["['enero', 'febrero', 'marzo']", '["enero","febrero"]', "[`enero`,\n  `febrero`]"]) expect(s).toMatch(MESES);
    for (const s of ["'enero'", "['febrero', 'enero']", "'Enero', 'Febrero'"]) expect(s).not.toMatch(MESES);
  });
  it('la curva', () => {
    for (const s of ['cubic-bezier(0.16, 1, 0.3, 1)', 'cubic-bezier(.16,1,.3,1)', clase('‹transition:transform_.3s_cubic-bezier(0.16,_1,_0.3,_1)›'), 'ease: [0.16, 1, 0.3, 1]'])
      expect(s).toMatch(CURVA);
    for (const s of ['cubic-bezier(0.22, 1, 0.36, 1)', 'cubic-bezier(0.16, 1, 0.3, 0.9)', 'var(--e-ui)', 'ease-(--a-ease)']) expect(s).not.toMatch(CURVA);
  });
  it('el velo de la alumna', () => {
    for (const s of ['bg-(--a-veil)', clase('bg-‹var(--a-veil)›')]) expect(s).toMatch(VELO);
    for (const s of ['--a-veil: var(--veil);', 'bg-scrim']) expect(s).not.toMatch(VELO);
  });
  it('la primera letra en mayúscula', () => {
    for (const s of ['s.charAt(0).toUpperCase() + s.slice(1)', 'dia.charAt(0).toUpperCase()+dia.slice(1)', 'x.nombre.charAt(0).toUpperCase() + x.nombre.slice(1)', '`${s.charAt(0).toUpperCase()}${s.slice(1)}`', '`${x.nombre.charAt(0).toUpperCase()}${x.nombre.slice(1)}`'])
      expect(s).toMatch(CAPITALIZAR);
    for (const s of ['s.charAt(0).toUpperCase()', 's.toUpperCase()', 'capitalizar(s)']) expect(s).not.toMatch(CAPITALIZAR);
  });
});

describe('nadie vuelve a copiar lo que el plan 4b dejó en un solo lugar', () => {
  it('los meses en español solo en lib/fechas-es.ts', () => {
    expect(copias(MESES, ['lib/fechas-es.ts', ...EXCEPCIONES.meses])).toEqual([]);
  });
  it('la curva solo en lib/curva.ts y en --e-glide de globals.css', () => {
    expect(copias(CURVA, ['lib/curva.ts', 'app/globals.css', ...EXCEPCIONES.curva])).toEqual([]);
    // En globals.css, solo su declaración: sin ella, no queda ninguna.
    const globals = leer('app/globals.css');
    expect(globals.match(/--e-glide:\s*cubic-bezier\(0\.16, 1, 0\.3, 1\);/g)).toHaveLength(1);
    expect(globals.replace(/--e-glide:\s*cubic-bezier\(0\.16, 1, 0\.3, 1\);/, '')).not.toMatch(CURVA);
  });
  it('el velo de la alumna solo en components/alumna/velo.ts', () => {
    expect(copias(VELO, ['components/alumna/velo.ts', ...EXCEPCIONES.velo])).toEqual([]);
  });
  it('la primera letra en mayúscula solo en lib/text.ts', () => {
    expect(copias(CAPITALIZAR, ['lib/text.ts', ...EXCEPCIONES.capitalizar])).toEqual([]);
  });
  it('cada excepción existe y todavía tiene su copia (si ya no, se borra de la lista)', () => {
    const patrones = { meses: MESES, curva: CURVA, velo: VELO, capitalizar: CAPITALIZAR };
    for (const [guarda, lista] of Object.entries(EXCEPCIONES) as [keyof typeof patrones, string[]][])
      for (const f of lista) {
        expect(archivos, `${guarda}: ${f}`).toContain(f);
        expect(leer(f), `${guarda}: ${f}`).toMatch(patrones[guarda]);
      }
  });
});
