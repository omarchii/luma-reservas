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
  ])('%s', (antes, despues) => expect(limpiaMotivo(antes, Q)).toMatchObject({ limpio: despues, dudoso: false, sigue: false }));

  it.each(['Apoyo en la puerta', 'Mariana y Analía', 'Del 2026-12-29 al 15-01-2027, $99,999', ''])('no toca «%s»', (t) => {
    expect(limpiaMotivo(t, Q)).toEqual({ limpio: t, nombres: [], dudoso: false, sigue: false });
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
    expect(limpiaMotivo(t, q)).toMatchObject({ limpio: t, dudoso: true, sigue: true });
  });
  it.each([
    ['Abril Ruiz faltó', de('Abril', 'Ruiz'), 'Alumna borrada faltó'],
    ['Mar no vino', de('Mar', 'Ruiz'), 'Alumna borrada no vino'],
    ['Lo pidió Dos Santos', de('Ana', 'Dos Santos'), 'Lo pidió Alumna borrada'],
  ])('con su apellido o lejos de un número, sí es ella: %s', (t, q, despues) => expect(limpiaMotivo(t, q)).toMatchObject({ limpio: despues, dudoso: false }));

  it('en minúsculas puede ser una palabra cualquiera: no se toca y se dice; un mes o un número en minúsculas, ni eso', () => {
    expect(limpiaMotivo('hacía sol', de('Sol', 'Ruiz'))).toMatchObject({ limpio: 'hacía sol', dudoso: false, sigue: true });
    expect(limpiaMotivo('Hacía sol y Sol faltó', de('Sol', 'Ruiz'))).toMatchObject({ limpio: 'Hacía sol y Alumna borrada faltó', sigue: true });
    expect(limpiaMotivo('dos clases en abril', de('Abril', 'Dos Santos'))).toMatchObject({ sigue: false });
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

  it('dice qué nombres encontró; dos unidos con «y» pueden ser dos personas', () => {
    expect(limpiaMotivo('Ana López García y luego García', Q).nombres).toEqual(['Ana López García', 'García']);
    expect(limpiaMotivo('Ana y García pagaron', Q).nombres).toEqual(['Ana', 'García']);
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
