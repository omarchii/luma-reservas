import { describe, expect, it } from 'vitest';
import { limpiaMotivo, partesDeNomina, puedeSerDe, quienEra } from '@/lib/apertura/borrar-textos';

/* Quitar su nombre de los motivos del pago a coaches (spec 4c §16, 41): la parte que no toca la base. */

const de = (name: string, lastName: string, phone: string | null = '+52 998 111 5530') => quienEra({ name, lastName, email: 'ana.lopez@ejemplo.mx', phone });
const Q = de('Ana', 'López García');

describe('limpiaMotivo: se va su nombre y se quedan las cantidades y las fechas', () => {
  it.each([
    ['Se le deben $250 del 5 de enero: Ana López llegó 8:10', 'Se le deben $250 del 5 de enero: Alumna borrada llegó 8:10'],
    ['Ana, 2 clases a $1,590.50 (15/01/2027)', 'Alumna borrada, 2 clases a $1,590.50 (15/01/2027)'],
    ['Llamar a ana.lopez@ejemplo.mx o al 998 111 5530 por los $300', 'Llamar a [borrado] o al [borrado] por los $300'],
    ['Lo pagó Ana López el 5 de Abril', 'Lo pagó Alumna borrada el 5 de Abril'],
    // «52» puede ser una cantidad: solo se va con su «+».
    ['Son 52 998 111 5530', 'Son 52 [borrado]'],
    ['Al +52 998 111 5530', 'Al [borrado]'],
    ['Su celular (998 111 5530) no contesta', 'Su celular ([borrado]) no contesta'],
    ['Al (998) 111-5530', 'Al [borrado]'],
  ])('%s', (antes, despues) => expect(limpiaMotivo(antes, Q)).toEqual({ limpio: despues, sigue: false }));

  it.each(['Apoyo en la puerta', 'Mariana y Analía', 'Del 2026-12-29 al 15-01-2027, $99,999', ''])('no toca «%s»', (t) => {
    expect(limpiaMotivo(t, Q)).toEqual({ limpio: t, sigue: false });
  });

  it('con los acentos sueltos también', () => {
    expect(limpiaMotivo('Avisó Sofi\u0301a', de('Sofía', 'Ruiz')).limpio).toBe('Avisó Alumna borrada');
  });

  it.each([
    ['5 de Abril', de('Abril', 'Ruiz')],
    ['Las clases de Abril', de('Abril', 'Ruiz')],
    ['El 5 de Abril Ruiz faltó', de('Abril', 'Ruiz')],
    ['Mar 5 de enero', de('Mar', 'Ruiz')],
    ['Dos clases de más', de('Ana', 'Dos Santos')],
    ['Los del Domingo', de('Ana', 'Domingo')],
    ['Pagar $9981115530', Q],
    ['Son 9981115530.50', Q],
    ['23-10-2026 15', de('Ana', 'Ruiz', '2310202615')],
    ['2026-10-23 15', de('Ana', 'Ruiz', '2026102315')],
  ])('si puede ser una fecha o una cantidad, no se toca y se dice: %s', (t, q) => {
    expect(limpiaMotivo(t, q)).toEqual({ limpio: t, sigue: true });
  });
  it.each([
    ['Abril Ruiz faltó', de('Abril', 'Ruiz'), 'Alumna borrada faltó'],
    ['Mar no vino', de('Mar', 'Ruiz'), 'Alumna borrada no vino'],
    ['Lo pidió Dos Santos', de('Ana', 'Dos Santos'), 'Lo pidió Alumna borrada'],
  ])('con su apellido o lejos de un número, sí es ella: %s', (t, q, despues) => expect(limpiaMotivo(t, q)).toEqual({ limpio: despues, sigue: false }));

  it.each([
    ['hacía sol', de('Sol', 'Ruiz')],
    ['abril no avisó', de('Abril', 'Ruiz')],
    ['mar no vino', de('Mar', 'Ruiz')],
    ['jo avisó', de('Jo', 'Ruiz')],
    ['dos clases en abril', de('Abril', 'Dos Santos')],
  ])('en minúsculas puede ser cualquier palabra: se queda y se avisa: %s', (t, q) => expect(limpiaMotivo(t, q)).toEqual({ limpio: t, sigue: true }));
  it.each([
    ['Con Ana dos clases, $500', de('Ana', 'Dos Santos')],
    ['VINO ANA DOS VECES', de('Ana', 'Dos Santos')],
    ['EN ABRIL ANA FALTÓ', de('Ana', 'Abril')],
    ['EN ABRIL RUIZ FALTÓ', de('Abril', 'Ruiz')],
    ['en abril Ruiz faltó', de('Abril', 'Ruiz')],
    ['Lo de abril Ruiz no lo sabe', de('Abril', 'Ruiz')],
    ['LO DE ABRIL ANA YA LO SABE', de('Ana', 'Abril')],
    ['Vino Ana Dos: $500', de('Ana', 'Dos Santos')],
    ['mar 2 veces no vino', de('Mar', 'Ruiz')],
  ])('una cantidad o una fecha pegada a su nombre no se va con él: %s', (t, q) => expect(limpiaMotivo(t, q)).toEqual({ limpio: t, sigue: true }));
  it('una fecha con su número, en minúsculas, ni se avisa', () => {
    expect(limpiaMotivo('el 5 de abril', de('Abril', 'Ruiz'))).toEqual({ limpio: 'el 5 de abril', sigue: false });
    expect(limpiaMotivo('el mar 5 de enero', de('Mar', 'Ruiz')).sigue).toBe(false);
  });

  it('cada mención por separado: lo seguro se quita aunque quede algo dudoso', () => {
    expect(limpiaMotivo('Hacía sol y Sol faltó', de('Sol', 'Ruiz'))).toEqual({ limpio: 'Hacía sol y Alumna borrada faltó', sigue: true });
    expect(limpiaMotivo('Ana López García (9981115530, ana.lopez@ejemplo.mx) y la otra, Ana Ruiz', Q)).toEqual({ limpio: 'Alumna borrada ([borrado], [borrado]) y la otra, Ana Ruiz', sigue: true });
    expect(limpiaMotivo('ana lópez garcía avisó', Q)).toEqual({ limpio: 'Alumna borrada avisó', sigue: false });
    expect(limpiaMotivo('Ana lópez avisó', Q).limpio).toBe('Alumna borrada avisó');
  });

  it('lo que también lleva otra persona se queda; el nombre completo que nadie más lleva, no', () => {
    const otra = (h: string) => puedeSerDe(h, 'Ana Ruiz');
    expect(limpiaMotivo('Ana avisó', Q, otra)).toEqual({ limpio: 'Ana avisó', sigue: true });
    expect(limpiaMotivo('Ana López García avisó; Ana, de gerencia, dijo que sí', Q, otra)).toEqual({ limpio: 'Alumna borrada avisó; Ana, de gerencia, dijo que sí', sigue: true });
  });

  describe('junto a otra palabra con mayúscula puede ser otra persona o un lugar', () => {
    const X = de('Xiomara', 'Zarzuela Quiroz');
    const C = de('Carmen', 'Ruiz');
    it.each([
      ['Vino Xiomara López', X], ['Avisó Ana María López', Q], ['Quiroz Perla apartó y no pagó', X], ['Lo pidió Perla Xiomara', X], ['Perla Xiomara avisó', X],
      ['Vive en Playa del Carmen', C], ['Playa del Carmen: turno doble', C], ['María del Carmen avisó', C], ['Ma. del Carmen avisó', C], ['Fue por la calle del Carmen', C],
      ['Avisó Xiomara de la Torre', X], ['Avisó Xiomara De La O', X], ['Avisó Quiroz y Gasset', X], ['Avisó Xiomara L.', X], ['Avisó J. Xiomara', X], ['Avisó Xiomara-López', X], ['Avisó Ana-María', Q],
      ['La cubrió la coach Xiomara', X], ['A Xiomara@otro.mx', X], ['Pagó Xiomara Zarzuela Quiroz López', X], ['A ana.lopez@ejemplo.mx.ar', de('Pía', 'Ruiz')],
    ])('%s', (t, q) => expect(limpiaMotivo(t, q)).toEqual({ limpio: t, sigue: true }));
    it.each([
      'Faltó @', 'Bien, @', 'Falto @', 'Clase de @', 'Ok. @ no vino', '@ No avisó', '@, Gaby y Luz', 'De Gaby a @', 'La Sra. @ avisó', 'La señora @ avisó', 'La Señora @ avisó', 'Le cobró a @ $50', 'Todo bien: vino @',
      'Gaby cubrió. Vinieron @', 'Y @ también', '@\nGaby', 'Vino @ el 5', 'Vino @ (Gaby la vio)', 'FALTÓ @',
    ])('sí es ella: %s', (t) => expect(limpiaMotivo(t.replace('@', 'Xiomara'), X)).toEqual({ limpio: t.replace('@', 'Alumna borrada'), sigue: false }));
  });

  it('con o sin acentos, en los dos sentidos; «ñ» no es «n»', () => {
    expect(limpiaMotivo('Avisó Sofía García', de('Sofia', 'Garcia')).limpio).toBe('Avisó Alumna borrada');
    expect(limpiaMotivo('Avisó Sofia Garcia', de('Sofía', 'García')).limpio).toBe('Avisó Alumna borrada');
    expect(limpiaMotivo('Avisó SOFÍA', de('sofia', 'garcia')).limpio).toBe('Avisó Alumna borrada');
    expect(limpiaMotivo('Pena por la espera', de('Ana', 'Peña'))).toEqual({ limpio: 'Pena por la espera', sigue: true });
  });

  it('nunca corta: si con «Alumna borrada» pasa de 140 letras, en su lugar va «…»', () => {
    const cola = ' el 5 de enero, $1,250';
    const texto = `Ana ${'x'.repeat(140 - 4 - cola.length)}${cola}`;
    expect([...texto]).toHaveLength(140);
    const { limpio } = limpiaMotivo(texto, Q);
    expect(limpio).toBe(texto.replace('Ana', '…'));
    const justo = `Ana ${'x'.repeat(140 - 4 - 11 - cola.length)}${cola}`;
    expect([...limpiaMotivo(justo, Q).limpio]).toHaveLength(140);
    expect(limpiaMotivo(justo, Q).limpio).toContain('Alumna borrada');
    // Un correo corto también crece.
    const corto = `${'x'.repeat(133)} a@b.mx`;
    expect([...limpiaMotivo(corto, quienEra({ name: 'Ana', lastName: '', email: 'a@b.mx', phone: null })).limpio].length).toBeLessThanOrEqual(140);
  });

  it('dos unidos con «y» pueden ser dos personas: basta con que uno sea de otra', () => {
    expect(limpiaMotivo('Ana y García pagaron', Q, (h) => h === 'García')).toEqual({ limpio: 'Ana y García pagaron', sigue: true });
    expect(limpiaMotivo('Ana López García y luego García', Q)).toEqual({ limpio: 'Alumna borrada y luego Alumna borrada', sigue: false });
  });
});

it('puedeSerDe: el nombre encontrado es de otra si ella lleva todas esas palabras, con o sin acentos', () => {
  expect(puedeSerDe('Ana', 'Ana María Pérez')).toBe(true);
  expect(puedeSerDe('ANA LOPEZ', 'Ana López Ruiz')).toBe(true);
  expect(puedeSerDe('Ana', 'Ana-María')).toBe(true);
  expect(puedeSerDe('Ana López', 'Ana Pérez')).toBe(false);
  expect(puedeSerDe('Ana', 'Mariana López')).toBe(false);
});

describe('partesDeNomina: de cada frase, solo el motivo', () => {
  /** Los motivos, y que lo demás se quede igual al volver a juntarla. */
  const motivos = (accion: string, frase: string) => {
    const p = partesDeNomina(accion, frase);
    if (p) expect(p.join('')).toBe(frase);
    return p?.filter((_, i) => i % 2 === 1) ?? null;
  };
  it.each([
    ['nomina.bono', 'Le puso a Gaby un bono de $500 del 1 al 15 de enero: «Apoyó a «Ana»: bien»', ['Apoyó a «Ana»: bien']],
    ['nomina.quitar_bono', 'Le quitó a Gaby el bono de $500 del 5 de enero: «M»', ['M']],
    ['nomina.correccion', 'Le puso a Gaby una corrección de −$250.50 del 1 al 15 de enero, en el periodo del 16 al 31 de enero: «M»', ['M']],
    ['nomina.quitar_correccion', 'Le quitó a Gaby la corrección de $5 del 1 al 15 de enero: «M»', ['M']],
    ['nomina.decidir_clase', 'Decidió no pagarle a Gaby la clase del 5 de enero a las 8:00 AM, en la que no vino nadie: «M»', ['M']],
    ['nomina.decidir_clase', 'Decidió pagarle a Gaby la clase del 5 de enero a las 8:00 AM, cancelada: «M» (antes, no pagarla: «N»)', ['M', 'N']],
    ['nomina.regresar_clase', 'Regresó la clase del 5 de enero a las 8:00 AM, de Gaby, a como estaba (antes, pagarla: «M»)', ['M']],
    ['nomina.no_pagarla', 'Decidió no pagarle a Gaby la clase del 5 de enero a las 8:00 AM, en la que no vino nadie, del periodo cerrado del 1 al 15 de enero: «M»', ['M']],
    ['nomina.regresar_diferencia', 'Regresó a «Por decidir» la diferencia de Gaby del 1 al 15 de enero, $0: «La clase del martes 5, 8:00 AM». Ana había decidido no pagarla («M»)', ['M']],
    ['nomina.sueldo_periodo', 'Cambió el sueldo de Gaby del 1 al 15 de enero a $3,000: «M»; antes, $2,000', ['M']],
    ['nomina.sueldo_periodo', 'Cambió el sueldo de Gaby del 1 al 15 de enero a $3,000: «M»; antes, $2,000 («N»)', ['M', 'N']],
    ['nomina.sueldo_periodo', 'Escribió cuánto le toca a Gaby del 1 al 15 de enero, de su sueldo de $3,000 por quincena: $900; antes, $2,000 («N»)', ['N']],
    ['nomina.sueldo_periodo', 'Confirmó $900 para Gaby del 1 al 15 de enero, de su sueldo de $3,000 por quincena: «M»; antes, $900 («M»), de $2,000 por quincena, con los días fuera del equipo del 1 al 3 de enero', ['M', 'M']],
    ['nomina.sueldo_periodo_quitar', 'Quitó lo escrito para Gaby del 1 al 15 de enero, $900 («M»)', ['M']],
    ['nomina.sueldo_periodo_quitar', 'Quitó lo escrito para Gaby del 1 al 15 de enero, $900 («M»), al quitar ese cambio', ['M']],
    ['nomina.pagada', 'Marcó pagado lo de Gaby del 1 al 15 de enero, $900: el 16 de enero de 2027, Efectivo $900, «M»', ['M']],
    ['nomina.pagada_corregir', 'Corrigió el pago de Gaby del 1 al 15 de enero, $900. Decía: el 16 de enero de 2027, sin forma, «M». Ahora: el 17 de enero de 2027, sin forma, «N»', ['M', 'N']],
    ['nomina.pagada_corregir', 'Corrigió el pago de Gaby del 1 al 15 de enero, $900. Decía: el 16 de enero de 2027, sin forma, «M». Ahora: el 17 de enero de 2027, sin forma', ['M']],
    ['nomina.pagada_corregir', 'Corrigió el pago de Gaby del 1 al 15 de enero, $900. Decía: el 16 de enero de 2027, sin forma. Ahora: el 17 de enero de 2027, sin forma, «N»', ['N']],
    ['nomina.pagada_quitar', 'Le quitó «Pagada» a lo de Gaby del 1 al 15 de enero, $900. Decía: el 16 de enero de 2027, sin forma, «M»', ['M']],
    // Sin nada escrito a mano.
    ['nomina.sueldo_quitar', 'Quitó el «Sin sueldo» de Gaby desde el primer periodo', null],
    ['nomina.dejar_diferencia', 'Dejó así la diferencia de Gaby del 1 al 15 de enero, $5: «La clase del martes 5 ya no está a tu nombre»', null],
    ['nomina.pagada', 'Marcó pagado lo de Gaby del 1 al 15 de enero, $900: el 16 de enero de 2027, sin forma', null],
  ])('%s: %s', (accion, frase, esperado) => expect(motivos(accion, frase)).toEqual(esperado));
});
