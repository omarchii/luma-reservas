import { describe, expect, it } from 'vitest';
import { REGLAS_EN_TEXTOS, enTextos, vigenciaEnTextos } from '@/lib/legal/reglas-en-textos';
import { DEFAULT_LEGAL_TEXTS, type LegalTexts } from '@/lib/legal/texts';

const conTerminos = (cambiar: (t: LegalTexts['terminos']) => void): LegalTexts => {
  const t = structuredClone(DEFAULT_LEGAL_TEXTS);
  cambiar(t.terminos);
  return t;
};

describe('qué regla dicen los textos legales', () => {
  it('cancelar: los Términos dicen «hasta 6 horas antes» y «menos de 6 horas»; con 8 se avisan las dos', () => {
    expect(enTextos(DEFAULT_LEGAL_TEXTS, 'cancelarHoras', 8)).toEqual([
      { documento: 'terminos', seccion: 'Política de Cancelación', dice: 'hasta 6 horas antes' },
      { documento: 'terminos', seccion: 'Política de Cancelación', dice: 'menos de 6 horas' },
    ]);
    // Con el mismo número que ya dicen, no hay nada que avisar.
    expect(enTextos(DEFAULT_LEGAL_TEXTS, 'cancelarHoras', 6)).toEqual([]);
  });

  it('llegar: «llega 10 minutos antes» en Reservaciones; «Llegadas tarde de más de 10 minutos» no es esta regla', () => {
    expect(enTextos(DEFAULT_LEGAL_TEXTS, 'llegaMinutosAntes', 15)).toEqual([{ documento: 'terminos', seccion: 'Reservaciones', dice: 'llega 10 minutos antes' }]);
  });

  it('busca en todo el documento: si el estudio cambió el nombre de la sección, la avisa con el nombre nuevo', () => {
    const t = conTerminos((d) => {
      d.secciones[1].titulo = 'Si cancelas';
    });
    expect(enTextos(t, 'cancelarHoras', 4).map((x) => x.seccion)).toEqual(['Si cancelas', 'Si cancelas']);
    // Lo que el estudio ya corrigió a 4 deja de avisarse.
    const corregido = conTerminos((d) => {
      d.secciones[1].bloques[0] = { tipo: 'parrafo', texto: 'Cancelaciones sin cargo: hasta 4 horas antes del inicio de la clase.' };
    });
    expect(enTextos(corregido, 'cancelarHoras', 4)).toEqual([{ documento: 'terminos', seccion: 'Política de Cancelación', dice: 'menos de 6 horas' }]);
  });

  it('renglón por renglón: el número al final de un punto y la palabra al empezar el siguiente no se juntan', () => {
    const t = conTerminos((d) => {
      d.secciones[6].bloques.push({ tipo: 'lista', titulo: '', items: ['Si te toca cambiar, avisa hasta', '6 horas antes, por mensaje.'] });
      d.secciones[6].bloques.push({ tipo: 'parrafo', texto: 'Cuando haya fila, recuerda que se cancela con menos de' }, { tipo: 'parrafo', texto: '6 horas: lo decide el estudio.' });
    });
    expect(enTextos(t, 'cancelarHoras', 8)).toEqual(enTextos(DEFAULT_LEGAL_TEXTS, 'cancelarHoras', 8));
  });

  it('las demás reglas, la vigencia de los paquetes y los valores que no son número no avisan nada', () => {
    // La vigencia no es una regla: va aparte, en `vigenciaEnTextos`.
    expect(Object.keys(REGLAS_EN_TEXTOS).sort()).toEqual(['cancelarHoras', 'llegaMinutosAntes']);
    expect(enTextos(DEFAULT_LEGAL_TEXTS, 'pausaDiasMax', 20)).toEqual([]);
    expect(enTextos(DEFAULT_LEGAL_TEXTS, 'esperaSinTurnos', true)).toEqual([]);
    expect(enTextos(DEFAULT_LEGAL_TEXTS, 'cancelarHoras', '8')).toEqual([]);
    expect(enTextos(DEFAULT_LEGAL_TEXTS, 'constructor', 8)).toEqual([]);
  });
});

describe('la vigencia de un paquete en los Términos', () => {
  it('cambiar la vigencia avisa los «N días» de antes que dice un renglón de vigencia', () => {
    // «Los paquetes de 8 clases, 12 clases e Ilimitado tienen una vigencia de 30 días; el de 16 clases, de 45 días…»
    expect(vigenciaEnTextos(DEFAULT_LEGAL_TEXTS, 30, 60)).toEqual([{ documento: 'terminos', seccion: 'Paquetes', dice: 'de 30 días' }]);
    expect(vigenciaEnTextos(DEFAULT_LEGAL_TEXTS, 45, 30)).toEqual([{ documento: 'terminos', seccion: 'Paquetes', dice: 'de 45 días' }]);
  });

  it('sin cambio, o con una vigencia de antes que el texto no dice, nada', () => {
    expect(vigenciaEnTextos(DEFAULT_LEGAL_TEXTS, 30, 30)).toEqual([]);
    expect(vigenciaEnTextos(DEFAULT_LEGAL_TEXTS, 15, 30)).toEqual([]);
  });

  it('una lista cuyo título (o el párrafo que la presenta) habla de vigencia: cuentan sus puntos', () => {
    const t = conTerminos((d) => {
      d.secciones[3].bloques.push({ tipo: 'lista', titulo: 'Vigencia', items: ['8 clases: 30 días', '16 clases: 45 días'] });
      d.secciones[4].bloques.push({ tipo: 'parrafo', texto: 'La vigencia de cada paquete:' }, { tipo: 'lista', titulo: '', items: ['Ilimitado: 30 días'] });
      // Una lista de otra cosa, o con su propio título aunque el párrafo de antes hable de vigencia, no cuenta.
      d.secciones[5].bloques.push({ tipo: 'lista', titulo: 'Horarios de pausa', items: ['Sábado: 30 días'] });
      d.secciones[7].bloques.push({ tipo: 'parrafo', texto: 'Sobre la vigencia:' }, { tipo: 'lista', titulo: 'Pausas', items: ['Hasta 30 días'] });
    });
    expect(vigenciaEnTextos(t, 30, 60)).toEqual([
      { documento: 'terminos', seccion: 'Paquetes', dice: 'de 30 días' },
      { documento: 'terminos', seccion: 'Salud y Seguridad', dice: '30 días' },
      { documento: 'terminos', seccion: 'Código de Conducta', dice: '30 días' },
    ]);
    expect(vigenciaEnTextos(t, 45, 30)).toEqual([
      { documento: 'terminos', seccion: 'Paquetes', dice: 'de 45 días' },
      { documento: 'terminos', seccion: 'Salud y Seguridad', dice: '45 días' },
    ]);
  });

  it('solo los renglones que hablan de vigencia; con la sección de hoy; sin acento en «dias» también', () => {
    const t = conTerminos((d) => {
      d.secciones[2].titulo = 'Tus paquetes';
      // Otro renglón con «30 días» que no habla de la vigencia: no cuenta.
      d.secciones[0].bloques.push({ tipo: 'parrafo', texto: 'Puedes pausar tu paquete hasta 30 días.' });
      d.secciones[6].bloques.push({ tipo: 'lista', titulo: '', items: ['La clase muestra tiene vigencia de 30 dias'] });
    });
    expect(vigenciaEnTextos(t, 30, 15)).toEqual([
      { documento: 'terminos', seccion: 'Tus paquetes', dice: 'de 30 días' },
      { documento: 'terminos', seccion: 'Fotografías y Videos', dice: 'de 30 dias' },
    ]);
  });
});
