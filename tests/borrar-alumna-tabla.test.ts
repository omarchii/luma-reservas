import { describe, expect, it } from 'vitest';
import { limpiaMotivo, puedeSerDe } from '@/lib/apertura/borrar-motivos';
import { quienEra } from '@/lib/apertura/borrar-textos';

/*
 * Cómo puede venir su nombre en un motivo del pago a coaches y qué se hace (spec 4c §16, 41). Un texto se limpia (se escribe
 * cómo queda), se queda y se dice (`QUEDA`) o no la menciona (`NADA`). Nunca se queda sin decirse.
 */

const QUEDA = 1;
const NADA = 0;
/** Se limpia una parte y otra se queda. */
type Esperado = string | typeof QUEDA | typeof NADA | { queda: string };
const de = (name: string, lastName: string, email = 'cliente7@ejemplo.mx', phone: string | null = '+52 998 111 5530') => quienEra({ name, lastName, email, phone });
const A = 'Alumna borrada';

const TABLA: [string, ReturnType<typeof de>, [string, Esperado][]][] = [
  ['Xiomara Zarzuela Quiroz', de('Xiomara', 'Zarzuela Quiroz', 'xiomara.zarzuela@ejemplo.mx'), [
    ['Avisó Xiomara', `Avisó ${A}`], ['cubrió a Xiomara', `cubrió a ${A}`], ['Cubrió a Xiomara el 5, $250', `Cubrió a ${A} el 5, $250`], ['Faltó Xiomara', `Faltó ${A}`],
    ['XIOMARA NO AVISÓ', `${A} NO AVISÓ`], ['FALTÓ XIOMARA', `FALTÓ ${A}`], ['Xiomara ya no vino', `${A} ya no vino`], ['Se le paga porque Xiomara canceló a las 8:50', `Se le paga porque ${A} canceló a las 8:50`],
    ['La señora Xiomara', `La señora ${A}`], ['La Sra. Xiomara pidió cambio', `La Sra. ${A} pidió cambio`], ['la alumna Xiomara', `la alumna ${A}`], ['Lo pidió Xiomara', `Lo pidió ${A}`], ['Le debemos a Xiomara $300', `Le debemos a ${A} $300`],
    ['Le dio 2 clases a Xiomara', `Le dio 2 clases a ${A}`], ['Le pagó $250 a Xiomara', `Le pagó $250 a ${A}`], ['Hay que llamarle a Xiomara', `Hay que llamarle a ${A}`],
    ['Xiomara Zarzuela', A], ['Clase de Xiomara Zarzuela, $250', `Clase de ${A}, $250`], ['Por Xiomara Quiroz', `Por ${A}`], ['XIOMARA ZARZUELA', A], ['Pagó Zarzuela Quiroz', QUEDA], ['xiomara zarzuela quiroz', A], ['xiomara zarzuela avisó', `${A} avisó`],
    // Una sola palabra, sin nada que diga que es una persona.
    ['Xiomara', QUEDA], ['Clase de Xiomara', QUEDA], ['Bien, Xiomara', QUEDA], ['Por Xiomara', QUEDA], ['Con Xiomara, 2 clases', QUEDA], ['Bono Xiomara', QUEDA], ['Canceló Xiomara', QUEDA], ['Viaje con Xiomara canceló', QUEDA],
    ['xiomara avisó', QUEDA], ['Lo de xiomara zarzuela', QUEDA], ['Zarzuela Xiomara', QUEDA], ['Xiomara2', QUEDA], ['XiomaraZarzuela', QUEDA], ['Xiomara_Zarzuela', QUEDA], ['Avisó Xiomara-Perla', QUEDA],
    ['Avisó Xiomara López', QUEDA], ['Avisó Perla Xiomara', QUEDA], ['Avisó Xiomara y Gaby', QUEDA], ['Xiomara Zarzuela Pérez', QUEDA], ['Avisó Xiomara de la Torre', QUEDA],
    // Con su correo o su celular al lado.
    ['Avisó Xiomara Zarzuela xiomara.zarzuela@ejemplo.mx que no venía', `Avisó ${A} [borrado] que no venía`], ['Avisó Xiomara xiomara.zarzuela@ejemplo.mx', `Avisó ${A} [borrado]`], ['xiomara.zarzuela@ejemplo.mx Xiomara Zarzuela', `[borrado] ${A}`],
    ['XIOMARA.ZARZUELA@EJEMPLO.MX', '[borrado]'], ['Llamar a Xiomara: 9981115530', `Llamar a ${A}: [borrado]`], ['Xiomara Zarzuela 9981115530 $300', `${A} [borrado] $300`],
    ['Xiomara Zarzuela Quiroz xiomara@otro.mx', { queda: `${A} xiomara@otro.mx` }], ['xiomara.zarzuela@ejemplo.mx.ar', QUEDA], ['x-xiomara.zarzuela@ejemplo.mx', QUEDA], ['xiomara.zarzuela+x@ejemplo.mx', QUEDA], ['Al correo luz@otro.mx', NADA],
    ['Xiomara Zarzuela avisó y luego Xiomara', { queda: `${A} avisó y luego Xiomara` }], ['Perla y Luz, $300', NADA], ['', NADA],
  ]],
  ['Ana López García', de('Ana', 'López García', 'ana.lopez@ejemplo.mx'), [
    // Con un puesto junto es alguien del equipo.
    ['Ana de recepción cubrió', QUEDA], ['la suplente Ana', QUEDA], ['Avisó la suplente Ana', QUEDA], ['la fisioterapeuta Ana', QUEDA], ['la recepcionista Ana avisó', QUEDA], ['Avisó Ana, de gerencia', QUEDA], ['Avisó Ana (recepción)', QUEDA], ['Ana la recepcionista', QUEDA], ['Avisó Ana la coach', QUEDA],
    ['la coach Ana López', QUEDA], ['Ana López, coach', QUEDA], ['La suplente, Ana avisó', QUEDA], ['su hija Ana', QUEDA], ['Avisó la otra Ana', QUEDA], ['la nueva Ana', QUEDA],
    ['Santa Ana', QUEDA], ['santa Ana', QUEDA], ['clínica Ana López', QUEDA], ['Mariana avisó', NADA], ['Analía y Susana', NADA], ['La semana pasada', NADA],
    ['¡Ana! llegó', QUEDA], ['Ana, López y García', QUEDA], ['Ana y López', QUEDA], ['Ana\nLópez', QUEDA], ['López, Ana', QUEDA], ['A. López', QUEDA], ['Ana L.', QUEDA], ['Ana 2', QUEDA], ['😀Ana😀', QUEDA], ['Avisó Ana 👍', `Avisó ${A} 👍`],
    ['Ana\u00a0López', A], ['Ana\u200bLópez', A], ['A\u0301na López', A], ['Ana Lopez', A], ['ANA LOPEZ', A], ['Avisó Ana el lunes', `Avisó ${A} el lunes`], ['Se cobró de más: Ana López llegó 8:10, $1,590.50', `Se cobró de más: ${A} llegó 8:10, $1,590.50`],
    ['Tel. 998 111 5530', 'Tel. [borrado]'], ['Tel. 998\u00a0111\u00a05530', 'Tel. [borrado]'], ['Tel. 998–111–5530', 'Tel. [borrado]'], ['Tel. 998—111—5530', 'Tel. [borrado]'], ['Tel. 998/111/5530', 'Tel. [borrado]'], ['Tel. (998) 111-5530', 'Tel. [borrado]'], ['Tel. (998 111 5530)', 'Tel. ([borrado])'],
    ['Tel. 0449981115530', 'Tel. [borrado]'], ['Tel. 0459981115530', 'Tel. [borrado]'], ['Tel. 019981115530', 'Tel. [borrado]'], ['Tel. 044 998 111 5530', 'Tel. 044 [borrado]'], ['Tel. 529981115530', 'Tel. [borrado]'], ['Tel. 5219981115530', 'Tel. [borrado]'], ['Tel. +52 1 998 111 5530', 'Tel. [borrado]'], ['Tel. 99 8111 5530', 'Tel. [borrado]'],
    ['Son 52 998 111 5530', 'Son 52 [borrado]'], ['Tel. 79981115530', QUEDA], ['Tel. 111-5530', QUEDA], ['Pagar $9981115530', QUEDA], ['Son 9981115530.50', QUEDA], ['Tel. 998 222 4040', NADA], ['$1,250 del 15/01/2027', NADA],
  ]],
  ['Mar Ruiz', de('Mar', 'Ruiz'), [
    ['Clase del Mar a las 8:00', QUEDA], ['El Mar no hubo clase', QUEDA], ['Lun, Mar y Mié', QUEDA], ['Lun y Mar, 2 clases', QUEDA], ['Lun/Mar/Mié', QUEDA], ['Lun-Mar', QUEDA], ['No dio la del Mar', QUEDA], ['Mar 5 de enero', QUEDA], ['Avisó Mar 5 de enero', QUEDA], ['Avisó Mar, Mié no', QUEDA], ['Faltó Mar', QUEDA],
    ['mar no vino', QUEDA], ['Avisó Mar', QUEDA], ['Mar Ruiz avisó', `${A} avisó`], ['Mar Ruiz 5 de enero', QUEDA], ['el mar 5 de enero', NADA], ['mar 2 veces', QUEDA], ['Marzo, $300', NADA], ['Mie y jue', NADA],
  ]],
  ['Abril Ruiz', de('Abril', 'Ruiz'), [
    ['Abril: 3 clases', QUEDA], ['Las clases de Abril', QUEDA], ['5 de Abril', QUEDA], ['Avisó en Abril', QUEDA], ['Abril no avisó', QUEDA], ['abril no avisó', QUEDA], ['el 5 de abril', NADA], ['Abril Ruiz faltó', `${A} faltó`], ['Clase de Abril Ruiz', QUEDA], ['LO DE ABRIL RUIZ', QUEDA], ['abril ruiz faltó', QUEDA], ['El 5 de Abril Ruiz faltó', QUEDA],
  ]],
  ['Luz Ruiz', de('Luz', 'Ruiz'), [
    ['Se fue la Luz a las 8', QUEDA], ['Luz fundida en la sala', QUEDA], ['Sin Luz no hubo clase', QUEDA], ['Faltó Luz', QUEDA], ['Luz no llegó', QUEDA], ['Recibo de Luz, $900', QUEDA], ['Avisó Luz', QUEDA], ['La señora Luz', QUEDA], ['Luz canceló', QUEDA], ['Luz Ruiz faltó', `${A} faltó`], ['SE FUE LA LUZ', QUEDA], ['sin luz', QUEDA],
  ]],
  ['Ana Reyes', de('Ana', 'Reyes'), [
    ['Bono de Reyes', QUEDA], ['Trabajó el día de Reyes', QUEDA], ['Bono por Reyes, 6 de enero', QUEDA], ['Cubrió en Reyes', QUEDA], ['Reyes no vino nadie', QUEDA], ['Reyes pago doble', QUEDA], ['Ana Reyes, 6 de enero', `${A}, 6 de enero`], ['El día de Reyes Ana avisó', QUEDA], ['día de reyes', QUEDA],
  ]],
  ['Ana León', de('Ana', 'León'), [['Faltó por viaje a León', QUEDA], ['Estaba en León', QUEDA], ['Por viaje a León canceló', QUEDA], ['Llevó a León', QUEDA], ['Ana León avisó', `${A} avisó`]]],
  ['Ana Mérida', de('Ana', 'Mérida'), [['Fue al curso de Mérida', QUEDA], ['Se fue a Mérida', QUEDA], ['Avisó desde Mérida', QUEDA], ['Vino de Mérida, $400 de taxi', QUEDA]]],
  ['Ana Guadalajara', de('Ana', 'Guadalajara'), [['Curso en Guadalajara', QUEDA], ['Viaje a Guadalajara, $2,000', QUEDA], ['Apoyo a Guadalajara', QUEDA]]],
  ['Ana Flores', de('Ana', 'Flores'), [
    ['Flores para la recepción, $300', QUEDA], ['Compró Flores para la recepción', QUEDA], ['Pidió Flores', QUEDA], ['Para Ana flores, $300', QUEDA], ['para ana flores, $300', QUEDA], ['PARA ANA FLORES, $300', QUEDA], ['Avisó Ana flores', QUEDA], ['Ana Flores avisó', `${A} avisó`], ['flores, $300', QUEDA],
  ]],
  ['Eva van Dijk', de('Eva', 'van Dijk'), [['Van 3 clases a $250', NADA], ['van 3 clases', NADA], ['Eva van Dijk avisó', `${A} avisó`], ['Eva Van Dijk', A], ['Avisó Van Dijk', `Avisó ${A}`], ['Con Eva van 3 clases', QUEDA]]],
  ['Eva Da Silva', de('Eva', 'Da Silva'), [['Da clases los martes', NADA], ['Avisó Da Silva', `Avisó ${A}`], ['Eva Da Silva, $250', `${A}, $250`]]],
  ['Mai Le', de('Mai', 'Le'), [['Le debemos $250', NADA], ['le debemos $250', NADA], ['Mai Le avisó', `${A} avisó`], ['Mai le debe $250', QUEDA], ['Avisó Le', QUEDA]]],
  ['Ana Dos Santos', de('Ana', 'Dos Santos'), [['Dos clases de más', NADA], ['Con Ana dos clases, $500', QUEDA], ['Avisó Ana dos veces', `Avisó ${A} dos veces`], ['AVISÓ ANA DOS VECES', QUEDA], ['Ana Dos Santos: 2 clases', `${A}: 2 clases`], ['Avisó Dos Santos', QUEDA]]],
  ['Ana De la O', de('Ana', 'De la O'), [['Ana De la O avisó', `${A} avisó`], ['Clase de la otra', NADA], ['Es de la o el', NADA], ['Avisó Ana', `Avisó ${A}`]]],
  ['Ana de la Cruz', de('Ana', 'de la Cruz'), [['Ana de la Cruz, $250', `${A}, $250`], ['Avisó De la Cruz', QUEDA], ['Se fue de la Cruz Roja', QUEDA], ['Clase de la tarde', NADA]]],
  ['Ana Segura', de('Ana', 'Segura'), [['Segura de que no vino nadie', QUEDA], ['Avisó Ana segura de que sí', QUEDA], ['Avisó Ana Segura', `Avisó ${A}`]]],
  ['Vale Bueno', de('Vale', 'Bueno'), [['Vale por una clase', QUEDA], ['Bueno, se le paga', QUEDA], ['vale, está bueno', QUEDA], ['Avisó Vale', QUEDA]]],
  ['Carmen Blanco', de('Carmen', 'Blanco'), [['Playa Carmen', QUEDA], ['Playa del Carmen', QUEDA], ['clínica Carmen', QUEDA], ['fraccionamiento Carmen', QUEDA], ['en Carmen', QUEDA], ['Vino Blanco para la inauguración', QUEDA], ['Avisó Carmen', QUEDA]]],
  ['Eva García-López', de('Eva', 'García-López'), [['Avisó García', `Avisó ${A}`], ['García', QUEDA], ['Avisó García López', `Avisó ${A}`], ['Clase de Eva García-López', `Clase de ${A}`], ['Eva García López', A], ['Eva García–López', A], ['Eva López', A], ['García-López, $250', QUEDA]]],
  ['Ana-Sofía Ruiz', de('Ana-Sofía', 'Ruiz'), [['Avisó Ana Sofía', `Avisó ${A}`], ['Avisó Ana', `Avisó ${A}`], ['Ana', QUEDA], ['Ana-Sofía Ruiz', A], ['Avisó Anasofía', `Avisó ${A}`]]],
  ['Sofia Garcia', de('Sofia', 'Garcia'), [['Avisó Sofía', `Avisó ${A}`], ['Sofía García', A], ['SOFÍA GARCÍA', A]]],
  ['Ana O’Brien', de('Ana', "O'Brien"), [['O’Brien vino', `${A} vino`], ["O'Brien vino", `${A} vino`], ["Ana O'Brien", A], ['Ana O’Brien', A], ['Obrien vino', `${A} vino`], ['Avisó Brien', `Avisó ${A}`], ["Bono O'Brien", QUEDA], ['Luz o Gaby', NADA]]],
  ['Ana Peña', de('Ana', 'Peña'), [['Pena por la espera', QUEDA], ['Avisó Pena', QUEDA], ['Avisó Peña', QUEDA], ['Ana Pena', A]]],
  ['Jo Kim', de('Jo', 'Kim'), [['jo avisó', QUEDA], ['Avisó Jo', `Avisó ${A}`], ['jóvenes', NADA], ['Jo Kim', A]]],
  ['Ana Ortega y Gasset', de('Ana', 'Ortega y Gasset'), [['Ana Ortega y Gasset', A], ['Avisó Ortega y Gasset', `Avisó ${A}`], ['Ana y Gasset', QUEDA]]],
  // Los de la revisión.
  ['Fernanda Castro Ruiz', de('Fernanda', 'Castro Ruiz', 'fer.castro@ejemplo.mx'), [
    ['Se quedó 30 min más con Fernanda', QUEDA], ['Fernanda llegó tarde y se le dio la clase completa', `${A} llegó tarde y se le dio la clase completa`], ['No avisó Fernanda, se le paga igual', `No avisó ${A}, se le paga igual`], ['Vino solo Fernanda', QUEDA],
    ['Solo vino Fernanda', `Solo vino ${A}`], ['Nadie más que Fernanda', QUEDA], ['Fernanda Castro canceló 20 min antes', `${A} canceló 20 min antes`], ['Fernanda Castro y Perla cancelaron', QUEDA],
    ['Reposición de Fernanda C.', QUEDA], ['Clase privada Fernanda Castro $450', `Clase privada ${A} $450`], ['Privada: fernanda castro', QUEDA], ['FERNANDA CASTRO CANCELÓ TARDE', `${A} CANCELÓ TARDE`],
    ['A Fernanda le dolía la espalda', QUEDA], ['Fernanda se sintió mal a media clase', `${A} se sintió mal a media clase`], ['Se lastimó Fernanda', `Se lastimó ${A}`], ['Fernanda no la quiso pagar', `${A} no la quiso pagar`],
    ['Fernanda ni avisó', QUEDA], ['Que siempre no vino Fernanda', `Que siempre no vino ${A}`], ['Fernanda me avisó por WhatsApp al 998-111-5530', `${A} me avisó por WhatsApp al [borrado]`], ['wa.me/5219981115530', 'wa.me/[borrado]'],
    ['@fernandacastro', QUEDA], ['ig @fernanda.castro', QUEDA], ['Fernanda Castro/ Perla Ruiz', { queda: `${A}/ Perla Ruiz` }], ['Fernanda Castro-reagendada', QUEDA],
    ['Fernanda Castro (embarazada) canceló', `${A} (embarazada) canceló`], ['Avisó Fernanda maría que no venía', QUEDA], ['Avisó Fernanda de la torre', QUEDA], ['Faltó Fernanda lópez', QUEDA],
    ['Avisó Fernanda que no venía', `Avisó ${A} que no venía`], ['Avisó Fernanda en la mañana', `Avisó ${A} en la mañana`], ['Avisó Fernanda, mamá de Perla', QUEDA], ['Avisó la mamá de Fernanda', QUEDA],
    ['Castro no vino', `${A} no vino`], ['Fernanda Ruiz', `${A}`], ['Ruiz Castro', QUEDA], ['Castro Ruiz, $300', QUEDA],
    ['Avisó Castro Ruiz', `Avisó ${A}`], ['Fernanda  Castro', A], ['Fernanda\tCastro', A], ['Fernanda Castro R.', QUEDA],
    ['fer.castro@ejemplo.mx', '[borrado]'], ['fer.castro @ejemplo.mx', QUEDA], ['Fernanda Castro 998 111 55 30 $250', `${A} [borrado] $250`], ['Tel 998, 111, 5530', QUEDA],
    ['Cel: 1115530', QUEDA], ['Fernanda se pagó doble', QUEDA], ['Fernanda no se pagó', QUEDA], ['Fernanda se canceló', QUEDA],
    ['Fernanda Castro, plomero', QUEDA],
  ]],
  ['María José Hernández Pérez', de('María José', 'Hernández Pérez'), [
    ['José Hernández arregló el reformer 3, $800', QUEDA], ['Se le pagó a José Hernández, plomero', QUEDA], ['Avisó José Hernández, el técnico', QUEDA], ['Avisó José Hernández', `Avisó ${A}`],
    ['Llegó José Hernández', QUEDA], ['Pagó María José', `Pagó ${A}`], ['Avisó Ma. José', QUEDA], ['María Pérez no vino', `${A} no vino`],
    ['Factura de Hernández Pérez, contador', QUEDA], ['María J. Hernández', QUEDA], ['Mariajosé avisó', QUEDA], ['Hernández canceló', `${A} canceló`],
    ['Avisó Jose', `Avisó ${A}`], ['MARIA JOSE HERNANDEZ', `${A}`], ['María Hernández, electricista', QUEDA], ['María Hernández, contador', QUEDA],
    ['María Hernández, proveedor', QUEDA], ['María Hernández, chofer', QUEDA],
  ]],
  ['Eva Reyes', de('Eva', 'Reyes'), [
    ['Reyes se pagó doble', QUEDA], ['Reyes no se pagó', QUEDA], ['El 6, Reyes, se paga doble', QUEDA], ['Puente de Reyes', QUEDA],
    ['Rosca de Reyes, $350', QUEDA], ['Reyes pagó doble', QUEDA], ['Avisó Reyes', QUEDA],
  ]],
  ['Luz Pérez', de('Luz', 'Pérez'), [
    ['Luz se pagó el 5, $900', QUEDA], ['Se pagó Luz, $900', QUEDA], ['Luz se fue y se canceló la clase', QUEDA], ['Pagó Luz, $900', QUEDA],
    ['Porque Luz se canceló dos horas', QUEDA], ['CFE, Luz: $900', QUEDA], ['Llegó Luz a las 8', QUEDA],
  ]],
  ['Rosa Flores', de('Rosa', 'Flores'), [
    ['Flores se pidió para el evento', QUEDA], ['Flores no se pagó', QUEDA], ['Lo pidió Rosa', QUEDA], ['Compró Rosa Flores, $200', QUEDA],
    ['Rosa mexicano para la pared', QUEDA], ['Tapete Rosa, $300', QUEDA],
  ]],
  ['Eva Correa', de('Eva', 'Correa'), [
    ['Faltó Correa en el reformer 3', QUEDA], ['FALTÓ CORREA', QUEDA], ['Llegó Correa nueva, $400', QUEDA], ['Correa rota, $400', QUEDA],
    ['Vino Correa', QUEDA], ['Avisó Correa', QUEDA], ['Eva Correa avisó', `${A} avisó`],
  ]],
  ['Ana Santa Cruz', de('Ana', 'Santa Cruz'), [
    ['Viaje a Santa Cruz', QUEDA], ['Taller en Santa Cruz, $500', QUEDA], ['Santa Cruz avisó', QUEDA], ['Avisó Santa Cruz', QUEDA],
    ['Ana Santa Cruz avisó', `${A} avisó`],
  ]],
  ['Ana San Miguel', de('Ana', 'San Miguel'), [
    ['Viaje a San Miguel, $500', QUEDA], ['Avisó San Miguel', QUEDA], ['Ana San Miguel avisó', `${A} avisó`],
  ]],
  ['Carmen Playa', de('Carmen', 'Playa'), [
    ['Taller en Playa del Carmen', QUEDA],
  ]],
  ['Ana Santander', de('Ana', 'Santander'), [
    ['Santander canceló el pago', QUEDA],
  ]],
  ['Ana Navidad', de('Ana', 'Navidad'), [
    ['Trabajó en Navidad', QUEDA],
  ]],
  ['Lía Le', de('Lía', 'Le'), [
    ['Clase con Le, $250', QUEDA], ['Bono. Le debemos $250', NADA], ['Se le debe', NADA],
  ]],
  ['Eva van Dijk Ruiz', de('Eva', 'van Dijk Ruiz'), [
    ['Clase con Van Dijk', QUEDA], ['Clase con Eva Dijk', `Clase con ${A}`],
  ]],
  ['Ana Del Río', de('Ana', 'Del Río'), [
    ['Del Río avisó', QUEDA], ['Se cayó al Río', QUEDA],
  ]],
  ['Otras palabras: Bueno', de('Ana', 'Bueno'), [
    ['Bueno dijo que sí venía', QUEDA],
  ]],
  ['Otras palabras: Paz', de('Ana', 'Paz'), [
    ['Paz pagó', QUEDA],
  ]],
  ['Otras palabras: Grande', de('Ana', 'Grande'), [
    ['Grande pidió cambio', QUEDA],
  ]],
  ['Abril Soto', de('Abril', 'Soto'), [
    ['Abril pagó tarde', QUEDA], ['Abril se pagó tarde', QUEDA], ['Avisó Abril', QUEDA],
  ]],
  ['May Soto', de('May', 'Soto'), [
    ['Avisó May', QUEDA], ['May Soto avisó', `${A} avisó`],
  ]],
  ['Ximena Gil', de('Ximena', 'Gil'), [
    ['Sub por Ximena: avisó 7am', QUEDA], ['ximena gil no asistió', QUEDA], ['Ximena gil no asistió', QUEDA], ['Gil avisó', `${A} avisó`],
    ['Cumple de Ximena, clase especial +$100', QUEDA], ['Se cayó Ximena del reformer', QUEDA], ['Ximena (1a vez) no llegó', QUEDA], ['Ximena🤰 avisó', QUEDA],
    ['Ximena,Perla y Gaby', QUEDA], ['Le regaló 1 clase a Ximena', `Le regaló 1 clase a ${A}`],
  ]],
  ['Anasofía Gil', de('Anasofía', 'Gil'), [
    ['Avisó Ana Sofía', QUEDA], ['Ana-Sofía Gil', QUEDA], ['Avisó Anasofía', `Avisó ${A}`],
  ]],
  ['Teléfono con forma de fecha', de('Ana', 'Ruiz', 'cliente7@ejemplo.mx', '2310202615'), [['23-10-2026 15', QUEDA], ['23/10/2026 15 lugares', QUEDA], ['23 10 2026 15', QUEDA], ['Tel. 2310202615', 'Tel. [borrado]']]],
];

const casos = TABLA.flatMap(([quien, q, filas]) => filas.map(([texto, esperado]) => [quien, texto, q, esperado] as const));

it('trae 150 textos o más, sin repetir', () => {
  expect(casos.length).toBeGreaterThanOrEqual(150);
  expect(new Set(casos.map(([quien, texto]) => `${quien}|${texto}`)).size).toBe(casos.length);
});

describe('cada texto acaba como se espera', () => {
  it.each(casos)('%s: %s', (_, texto, q, esperado) => {
    const r = limpiaMotivo(texto, q);
    if (typeof esperado === 'number') expect(r).toEqual({ limpio: texto, sigue: esperado === QUEDA });
    else if (typeof esperado === 'string') expect(r).toEqual({ limpio: esperado, sigue: false });
    else expect(r).toEqual({ limpio: esperado.queda, sigue: true });
    // Lo ya limpio no vuelve a cambiar.
    expect(limpiaMotivo(r.limpio, q).limpio).toBe(r.limpio);
  });
  it.each(casos)('ningún número cambia, y con otra que se llama igual no se toca el nombre: %s: %s', (_, texto, q) => {
    const { limpio, sigue } = limpiaMotivo(texto, q, () => true);
    expect(limpio).not.toContain(A);
    if (limpiaMotivo(texto, q).limpio.includes(A)) expect(sigue).toBe(true);
    const numeros = (x: string): string[] => x.match(/\d+/g) ?? [];
    const deElla = new Set(numeros(texto).filter((n) => !numeros(limpiaMotivo(texto, q).limpio).includes(n)));
    for (const n of deElla) expect(`${q.escrito.diez} 52 1 044 045 01 5219981115530 0449981115530 0459981115530 019981115530 529981115530`).toContain(n);
  });
});

it('combinado con lo que puede ir antes y después, su nombre nunca se queda sin decirse ni se pierde un número', () => {
  const antes = ['', 'Avisó ', 'avisó ', 'Faltó ', 'Clase de ', 'cubrió a ', 'la coach ', 'Perla ', 'viaje a ', 'Le debemos $250 a ', '5 de ', '¡', '(', 'Gaby y ', 'x-', 'La señora ', 'cliente7@ejemplo.mx ', '9981115530 '];
  const despues = ['', ' avisó', ' no vino', ', $300', ' 3 clases', ' de recepción', ' López', ' y Gaby', '-2', '2', '_x', ' cliente7@ejemplo.mx', ' 044 9981115530', '@otro.mx', ' el 5 de enero', '\nGaby', '👍'];
  const plano = (x: string) => x.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const fallas: string[] = [];
  for (const [quien, q] of TABLA.filter(([, x]) => x.escrito.diez === '9981115530' && x.escrito.email === 'cliente7@ejemplo.mx')) {
    const partes = plano(q.escrito.nombre).split(/[^\p{L}]+/u).filter((p) => p.length > 1 && !['de', 'del', 'la', 'van', 'da', 'dos', 'le', 'y'].includes(p));
    const formas = [...new Set([q.escrito.nombre, ...q.escrito.nombre.split(' ').slice(0, 1), ...q.escrito.nombre.split(' ').slice(-1)])].flatMap((f) => [f, f.toUpperCase(), f.toLowerCase(), plano(f)]);
    for (const f of formas) for (const a of antes) for (const d of despues) {
      const t = a + f + d;
      const r = limpiaMotivo(t, q);
      const queda = plano(r.limpio.replaceAll(A, '')).split(/[^\p{L}]+/u).some((p) => partes.includes(p));
      const fechaClara = /\b5 de (?:abril|mar|may)|\b(?:abril|mar|may) (?:5|3) de/.test(t);
      const contacto = /cliente7@ejemplo\.mx|9981115530/.test(r.limpio);
      const numeros = (x: string) => (x.replaceAll('cliente7', '').replaceAll('9981115530', '').match(/\d+/g) ?? []).join();
      if (((queda && !fechaClara) || contacto) && !r.sigue) fallas.push(`${quien}: calla «${t}» → «${r.limpio}»`);
      if (numeros(t) !== numeros(r.limpio)) fallas.push(`${quien}: número «${t}» → «${r.limpio}»`);
    }
  }
  expect(fallas).toEqual([]);
});

it.each([
  ['Avisó Anasofía', de('Ana-Sofía', 'Ruiz'), 'Ana Sofía Pérez'],
  ['Avisó Ana Sofía Ruiz', de('Ana Sofía', 'Ruiz'), 'Anasofía Ruiz'],
  ['Avisó María José', de('María José', 'Hernández'), 'Mariajosé Ruiz'],
  ['María José Hernández avisó', de('María José', 'Hernández'), 'Mariajose Hernández'],
  ['Avisó Eva Del Río', de('Eva', 'Del Río'), 'Eva Delrío'],
])('con otra guardada junta o separada, no se toca y se dice: %s', (t, q, otra) => {
  expect(limpiaMotivo(t, q, (h) => puedeSerDe(h, otra))).toEqual({ limpio: t, sigue: true });
  expect(limpiaMotivo(t, q, (h) => puedeSerDe(h, 'Perla Soto')).sigue).toBe(false);
});
