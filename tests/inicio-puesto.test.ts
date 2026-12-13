import { describe, expect, it } from 'vitest';
import { avisaPorPublicar, cambiosPorPublicar, dosEnPcDe, inicioEnBlanco, sinClasesNiAlumnas } from '@/lib/panel/inicio-puesto';

const de = (...p: string[]) => new Set(p);

describe('El Inicio de un puesto sin clases ni alumnas (spec parte 2, 5.3)', () => {
  it('la definición, la única: algún permiso y ninguno de ver clases ni alumnas', () => {
    expect(sinClasesNiAlumnas(de('estudio.ver', 'equipo.editar', 'galeria.editar'))).toBe(true);
    expect(sinClasesNiAlumnas(de('textos.editar'))).toBe(true);
    expect(sinClasesNiAlumnas(de('galeria.editar', 'clases.ver_propias'))).toBe(false);
    expect(sinClasesNiAlumnas(de('galeria.editar', 'clases.ver_todas'))).toBe(false);
    expect(sinClasesNiAlumnas(de('galeria.editar', 'alumnas.ver'))).toBe(false);
    expect(sinClasesNiAlumnas(de())).toBe(false);
  });

  it('en blanco: solo sin ningún permiso', () => {
    expect(inicioEnBlanco(de())).toBe(true);
    expect(inicioEnBlanco(de('textos.editar'))).toBe(false);
  });

  it('«Hay N cambios por publicar»: quien cambia la página sin publicarla', () => {
    expect(avisaPorPublicar(de('equipo.editar'))).toBe(true);
    expect(avisaPorPublicar(de('estudio.editar'))).toBe(true);
    expect(avisaPorPublicar(de('galeria.editar'))).toBe(true);
    expect(avisaPorPublicar(de('equipo.editar', 'web.publicar'))).toBe(false);
    expect(avisaPorPublicar(de('estudio.ver'))).toBe(false);
    expect(cambiosPorPublicar(1)).toBe('Hay 1 cambio por publicar');
    expect(cambiosPorPublicar(3)).toBe('Hay 3 cambios por publicar');
  });
});

describe('«Tu página» en dos tarjetas en computadora (bloque 13, partes 11, 13 y 15)', () => {
  it('sin atajos, siempre; con hasta tres, cuando no caben las columnas; con cuatro o más, desde antes', () => {
    expect(dosEnPcDe(0)).toBe('siempre');
    expect(dosEnPcDe(1)).toBe('angosto');
    expect(dosEnPcDe(3)).toBe('angosto');
    expect(dosEnPcDe(4)).toBe('muy-angosto');
  });
});
