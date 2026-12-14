import { describe, expect, it } from 'vitest';
import { juntar as juntarPuestos } from '@/app/panel/usuarios/puestos/logica';
import { plural as pluralInicio } from '@/lib/equipo/inicio/textos';
import { juntar } from '@/lib/panel/clases/dia';
import { capitalizar, inicial, joinEs, plural } from '@/lib/text';

// Copias de 24bac33d.
const viejas = {
  plural: (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`, // alumna/clase.ts:82, equipo/inicio/textos.ts:9
  cuenta: (k: number, uno: string, varios: string) => (k === 1 ? `1 ${uno}` : `${k} ${varios}`), // panel/clases/semana.ts:18
  juntar: (xs: readonly string[]) => (xs.length < 2 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} y ${xs[xs.length - 1]}`), // panel/clases/dia.ts:35
  juntarPuestos: (partes: readonly string[]) => (partes.length <= 1 ? partes.join('') : `${partes.slice(0, -1).join(', ')} y ${partes[partes.length - 1]}`), // usuarios/puestos/logica.ts:29-31
  mayuscula: (s: string) => s.charAt(0).toUpperCase() + s.slice(1), // las 9 funciones y las 8 en línea
  inicial: (s: string) => s.trim().charAt(0).toUpperCase(), // kit/avatar.tsx:14, shell/person-avatar.tsx:28, kit/arch-portrait.tsx:18, panel/figura-lugares.tsx:109
};

const PALABRAS = ['', ' ', '  ana', 'ana', 'Ana', 'élite', 'ñandú', 'über', '1 clase', '¿Abrir?', 'ß', 'ǆ', '😀 hola', 'a', 'junto al ventanal', ' trailing '];
const LISTAS: string[][] = [[], ['a'], ['a', 'b'], ['a', 'b', 'c'], ['Inicio', 'Clases', 'Alumnas', 'Cuenta'], ['', ''], ['x', '']];

describe('lo común de los textos (lib/text.ts)', () => {
  it('plural: «1 clase», «0 clases», «3 clases», igual que sus tres copias', () => {
    for (let n = -3; n <= 250; n++) {
      expect(plural(n, 'clase', 'clases')).toBe(viejas.plural(n, 'clase', 'clases'));
      expect(plural(n, 'faltó', 'faltaron')).toBe(viejas.cuenta(n, 'faltó', 'faltaron'));
      expect(pluralInicio(n, 'alumna', 'alumnas')).toBe(viejas.plural(n, 'alumna', 'alumnas'));
    }
    expect(plural(1, 'clase', 'clases')).toBe('1 clase');
  });
  it('«a, b y c»: juntar del panel y de puestos son joinEs', () => {
    for (const xs of LISTAS) {
      expect(joinEs(xs)).toBe(viejas.juntar(xs));
      expect(joinEs(xs)).toBe(viejas.juntarPuestos(xs));
      expect(juntar(xs)).toBe(viejas.juntar(xs));
      expect(juntarPuestos(xs)).toBe(viejas.juntarPuestos(xs));
    }
  });
  it('capitalizar: solo la primera letra, el resto igual', () => {
    for (const s of PALABRAS) expect(capitalizar(s)).toBe(viejas.mayuscula(s));
    expect(capitalizar('diciembre')).toBe('Diciembre');
  });
  it('inicial: sin espacios y en mayúscula, la del panel', () => {
    for (const s of PALABRAS) expect(inicial(s)).toBe(viejas.inicial(s));
    expect(inicial('  camila')).toBe('C');
  });
});
