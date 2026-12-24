import { describe, expect, it } from 'vitest';
import type { MotivoRechazo } from '@/db/schema';
import { ALUMNA_NETWORK_ERROR } from '@/lib/alumna/auth-messages';
import {
  AVISOS_COMPRA,
  ELEGIR_LUGAR,
  ELIGE_PAQUETE,
  HOJA_CLASE,
  LUGAR_APARTADO,
  PAGO,
  PAGO_LISTO,
  PAQUETES_Y_HORARIO,
  PDF_RECIBO,
  CORREO_RECIBO,
  RECIBO,
  RECIBOS,
  SIN_CLASES,
  claseDespuesTextos,
  llevaVigencia,
  perdioTexto,
  rechazoTexto,
  relojApartadoTexto,
  relojApartadoVoz,
  textoNoEmpieza,
  textosDeEstado,
  type DatosEstado,
} from '@/lib/alumna/compra-textos';
import type { MotivoNoEmpieza } from '@/lib/compra/empezar';
import { ESTADOS_COMPRA, MOTIVOS_PERDIO_VISIBLES } from '@/lib/compra/estado';
import { MOTIVOS_RECHAZO } from '@/db/schema';

/*
 * H10: cada clave de la compra tiene su texto, y cada texto es el del dibujo aprobado (versión 1797668936-f6db), copiado
 * de su fuente (`alumna-compra-2026-12-19\fuente\mas-3e-{n,o,p}.js`) con las respuestas del usuario (2026-12-19 y
 * 2026-12-20). Lo que el dibujo no tiene da `null`: la pantalla lo lleva a la forma genérica aprobada de su estado.
 */

// Un Record: si `MotivoNoEmpieza` suma una clave, tsc pide sumarla aquí.
const TODOS_NO_EMPIEZA: Record<MotivoNoEmpieza, true> = {
  cobros_apagados: true, muestra_en_estudio: true, no_se_vende: true, muchas_compras: true, confirmando: true, ya_pagada: true, lugar_tomado: true, clase_llena: true, clase_cerrada: true, algo_cambio: true,
};
const MOTIVOS_NO_EMPIEZA = Object.keys(TODOS_NO_EMPIEZA) as MotivoNoEmpieza[];
const NB = '\u00a0';

const D: DatosEstado = { precioCents: 210_000, clases: 12, motivoRechazo: null, claseDespues: null, hora: '10:00', tarda: false };

describe('el tiempo del lugar apartado (respuesta 2 del usuario: igual en todos lados)', () => {
  it('«Apartado · te quedan 8:47»; en el horario, junto a «Tu lugar apartado», «Te quedan 6:12» o solo «6:12» (R31)', () => {
    expect(relojApartadoTexto(527)).toEqual({ antes: 'Apartado · te quedan ', numero: '8:47' });
    expect(relojApartadoTexto(372, 'te-quedan')).toEqual({ antes: 'Te quedan ', numero: '6:12' });
    expect(relojApartadoTexto(372, 'numero')).toEqual({ antes: '', numero: '6:12' });
    expect(relojApartadoTexto(0)).toEqual({ antes: 'Apartado · te quedan ', numero: '0:00' });
  });
  it('la voz es literal del aria del dibujo de Elige tu paquete (minutos y segundos)', () => {
    expect(relojApartadoVoz(527)).toBe('Tu lugar está apartado. Te quedan 8 minutos 47 segundos');
    expect(relojApartadoVoz(108)).toBe('Tu lugar está apartado. Te quedan 1 minuto 48 segundos');
    expect(relojApartadoVoz(61)).toBe('Tu lugar está apartado. Te quedan 1 minuto 1 segundo');
    expect(relojApartadoVoz(45)).toBe('Tu lugar está apartado. Te quedan 45 segundos');
    expect(relojApartadoVoz(1)).toBe('Tu lugar está apartado. Te queda 1 segundo');
    expect(relojApartadoVoz(60)).toBe('Tu lugar está apartado. Te queda 1 minuto');
    expect(relojApartadoVoz(120)).toBe('Tu lugar está apartado. Te quedan 2 minutos');
    expect(relojApartadoVoz(0)).toBe('Tu lugar está apartado. Te quedan 0 segundos');
  });
});

describe('por qué no empezó la compra (`MotivoNoEmpieza` y `paquete_cambio`)', () => {
  it('cada clave tiene su texto o null', () => {
    const conTexto = MOTIVOS_NO_EMPIEZA.filter((m) => textoNoEmpieza(m) !== null);
    expect(conTexto).toEqual(['muchas_compras', 'clase_llena', 'clase_cerrada']);
  });
  it('sin texto aprobado: recargan, van a la compra o los dice Elegir lugar', () => {
    for (const m of ['no_se_vende', 'algo_cambio', 'ya_pagada', 'cobros_apagados', 'muestra_en_estudio', 'confirmando', 'lugar_tomado', 'paquete_cambio'] as const) {
      expect(textoNoEmpieza(m)).toBeNull();
    }
  });
  it('clase llena y cerrada: la hoja del dibujo', () => {
    expect(textoNoEmpieza('clase_llena')).toEqual({ tipo: 'hoja', ...HOJA_CLASE.clase_llena });
    expect(HOJA_CLASE.clase_llena).toEqual({ titulo: { antes: 'La clase se', enfasis: 'llenó.' }, apoyo: 'Alguien tomó el último lugar.' });
    expect(HOJA_CLASE.clase_cerrada).toEqual({ titulo: { antes: 'Ya no se puede', enfasis: 'reservar.' }, apoyo: 'Las reservas ya cerraron.' });
    expect(HOJA_CLASE.botones).toEqual({ paquete: 'Comprar solo el paquete', horario: 'Ver el horario', cerrar: 'Cerrar' });
  });
  it('muchas compras: el mismo texto de muchos intentos, con «Escribir al estudio» (respuesta 6)', () => {
    expect(textoNoEmpieza('muchas_compras')).toEqual({ tipo: 'muchos', mensaje: PAGO.muchos, boton: 'Escribir al estudio' });
    expect(PAGO.muchos).toEqual({ fuerte: 'Van varios intentos.', resto: 'Espera una hora o escríbenos.' });
  });
});

describe('por qué no pasó el pago (`MotivoRechazo`)', () => {
  const esperado: Record<MotivoRechazo, { fuerte: string; resto: string }> = {
    fondos: { fuerte: 'No pasó tu pago. No se te cobró.', resto: 'Tu tarjeta no tiene saldo suficiente.' },
    datos: { fuerte: 'No pasó tu pago. No se te cobró.', resto: 'Revisa el número, la fecha y el código.' },
    vencida: { fuerte: 'No pasó tu pago. No se te cobró.', resto: 'Esa tarjeta ya venció.' },
    verificacion: { fuerte: 'No pasó tu pago. No se te cobró.', resto: 'No se completó la verificación de tu banco.' },
    banco: { fuerte: 'No pasó tu pago. No se te cobró.', resto: 'Tu banco no autorizó el pago. Llámale o usa otra tarjeta.' },
    tecnico: { fuerte: 'No pudimos cobrar. No se te cobró.', resto: 'Intenta otra vez.' },
  };
  it.each(MOTIVOS_RECHAZO)('%s', (m) => expect(rechazoTexto(m)).toEqual(esperado[m]));
  it('sin motivo no se rellena con uno: solo la primera frase', () => {
    expect(rechazoTexto(null)).toEqual({ fuerte: 'No pasó tu pago. No se te cobró.', resto: null });
  });
});

describe('por qué perdió el lugar (`MotivoPerdioVisible`)', () => {
  it('los cuatro renglones de `p.gopagt.tiempo`', () => {
    expect(MOTIVOS_PERDIO_VISIBLES.map(perdioTexto)).toEqual([
      'Se acabó el tiempo de tu lugar. Puedes comprar tu paquete y reservar después.',
      'El estudio canceló esa clase. Tu paquete sí lo puedes comprar.',
      'El estudio cambió la hora de esa clase.',
      'Ese lugar salió de uso y la clase se llenó.',
    ]);
  });
  it('su reformer sigue en uso y la clase se llenó: no dice que salió de uso (R38)', () => expect(perdioTexto('clase_llena')).toBe('La clase se llenó. Puedes comprar tu paquete y elegir otra.'));
  it('el reformer cambió', () => {
    expect(PAGO.reformerCambio(3)).toBe('Tu lugar cambió: el Reformer 3 salió de uso.');
    expect(PAGO.reformerCedido(5)).toBe('Tu lugar cambió: ahora es el Reformer 5.');
  });
});

describe('qué sigue con la clase pendiente (`claseDespues`)', () => {
  it('reservar, tomar mi lugar y elegir otra', () => {
    expect(claseDespuesTextos('reservar', '10:00')).toEqual({ boton: 'Reservar la de las 10:00 AM', liga: 'Elegir otra clase' });
    expect(claseDespuesTextos('reservar', '13:00')).toEqual({ boton: 'Reservar la de la 1:00 PM', liga: 'Elegir otra clase' });
    expect(claseDespuesTextos('tomar_mi_lugar', '10:00')).toEqual({ boton: 'Tomar mi lugar', liga: 'Elegir otra clase' });
    expect(claseDespuesTextos('elegir_otra', '10:00')).toEqual({ boton: null, liga: 'Elegir otra clase' });
  });
  it('la hora solo hace falta para reservar: sin ella, «Elegir otra clase» sigue', () => {
    expect(claseDespuesTextos('reservar', null)).toEqual({ boton: null, liga: 'Elegir otra clase' });
    expect(claseDespuesTextos('tomar_mi_lugar', null)).toEqual({ boton: 'Tomar mi lugar', liga: 'Elegir otra clase' });
    expect(textosDeEstado('pagada_clase_pendiente', { ...D, claseDespues: 'tomar_mi_lugar', hora: null })).toMatchObject({ boton: 'Tomar mi lugar', liga: 'Elegir otra clase' });
    expect(textosDeEstado('pagada_clase_pendiente', { ...D, claseDespues: 'elegir_otra', hora: null })).toMatchObject({ boton: null, liga: 'Elegir otra clase' });
    expect(textosDeEstado('pagada_clase_pendiente', { ...D, claseDespues: 'reservar', hora: null })).toMatchObject({ boton: null, liga: 'Elegir otra clase' });
  });
});

describe('cada estado de la compra (`EstadoCompra`)', () => {
  it('todos tienen texto salvo `anulada` (la página lleva al recibo)', () => {
    const sin = ESTADOS_COMPRA.filter((e) => textosDeEstado(e, D) === null);
    expect(sin).toEqual(['anulada']);
  });
  it('por pagar: «Paga tu paquete.», la etiqueta solo con lugar y «Pagar $2,100»', () => {
    expect(textosDeEstado('por_pagar_con_lugar', D)).toMatchObject({ etiqueta: 'Para reservar tu clase', titulo: { antes: 'Paga tu', enfasis: 'paquete.' }, mensaje: null, boton: 'Pagar $2,100' });
    expect(textosDeEstado('por_pagar_sin_lugar', D)).toMatchObject({ etiqueta: null, titulo: { antes: 'Paga tu', enfasis: 'paquete.' }, boton: 'Pagar $2,100' });
    // Fable, sesión 6, punto 2: sin lugar apartado pero con su oferta viva, su clase va en el boleto y lleva la etiqueta.
    expect(textosDeEstado('por_pagar_sin_lugar', { ...D, oferta: true })).toMatchObject({ etiqueta: 'Para reservar tu clase' });
  });
  it('no pasó: el motivo y «Intentar otra vez · $2,100»', () => {
    expect(textosDeEstado('no_paso', { ...D, motivoRechazo: 'banco' })).toMatchObject({ etiqueta: null, mensaje: rechazoTexto('banco'), boton: 'Intentar otra vez · $2,100' });
  });
  it('no se abrió, muchos intentos', () => {
    expect(textosDeEstado('sin_abrir', D)).toMatchObject({ mensaje: { fuerte: 'No pudimos abrir el pago.', resto: 'No se te cobró nada.' }, boton: 'Intentar otra vez' });
    expect(textosDeEstado('muchos_intentos', D)).toMatchObject({ mensaje: PAGO.muchos, boton: 'Escribir al estudio' });
  });
  it('confirmando: sin botón; a los 2 minutos, «Está tardando…» y «Revisar otra vez»', () => {
    expect(textosDeEstado('confirmando', D)).toMatchObject({ etiqueta: 'Tu pago', titulo: { antes: `Estamos${NB}confirmando tu`, enfasis: 'pago.', unido: true }, lead: null, boton: null });
    expect(textosDeEstado('confirmando', { ...D, tarda: true })).toMatchObject({ lead: 'Está tardando. Puedes cerrar: te avisamos en cuanto quede.', boton: 'Revisar otra vez' });
  });
  it('cerrada', () => {
    expect(textosDeEstado('cerrada', D)).toMatchObject({ etiqueta: 'Tu compra', titulo: { antes: 'Esta compra se', enfasis: 'cerró.' }, lead: 'No se te cobró nada.', boton: 'Empezar otra vez' });
  });
  it('pago listo: sin clase, pendiente, perdió el lugar y sin entregar', () => {
    expect(textosDeEstado('pagada_sin_clase', D)).toMatchObject({ etiqueta: 'Pago listo', titulo: { antes: 'Ya tienes tus', enfasis: '12 clases.' }, boton: 'Elegir mi clase', recibo: 'El recibo va en camino a tu correo.' });
    expect(textosDeEstado('pagada_clase_pendiente', { ...D, claseDespues: 'reservar' })).toMatchObject({ titulo: { antes: 'Ya tienes tus', enfasis: '12 clases.' }, boton: 'Reservar la de las 10:00 AM', liga: 'Elegir otra clase' });
    expect(textosDeEstado('pagada_perdio_lugar', D)).toMatchObject({ etiqueta: 'Pago listo', titulo: { antes: 'Tu pago sí', enfasis: 'pasó.' }, lead: 'Tu lugar ya no estaba.', boton: 'Elegir otra hora' });
    expect(textosDeEstado('pagada_sin_entregar', D)).toMatchObject({ etiqueta: 'Tu pago', titulo: { antes: 'Tu pago sí', enfasis: 'pasó.' }, lead: 'Falta un detalle con tu paquete y el estudio te va a escribir.', boton: 'Escribir al estudio' });
    expect(textosDeEstado('pagada_con_reserva', D)).toMatchObject({ recibo: 'El recibo va en camino a tu correo.' });
  });
  // T12 (R15; DIBUJO-r, versión 1797790293-4a3b, `fuente\mas-3e-r.js`): la compra cancelada cuyo pago sí se cobró.
  it('cobrada de más: «Este pago sí se cobró.», lo que se le devuelve, «Ver mis pagos» y «Escríbenos»', () => {
    expect(textosDeEstado('cobrada_de_mas', { ...D, devolverCents: 210_000 })).toEqual({
      etiqueta: 'Tu compra',
      titulo: { antes: 'Este pago sí se', enfasis: 'cobró.', unido: true },
      lead: `Ya tenías tu paquete con tu otra compra. Te${NB}vamos a devolver${NB}$2,100.`,
      mensaje: null,
      boton: 'Ver mis pagos',
      liga: 'Escríbenos',
      ligaAria: 'Escríbenos por WhatsApp',
      recibo: null,
    });
    expect(PAGO.deMas.titulo).toEqual({ antes: 'Este pago sí se', enfasis: 'cobró.', unido: true });
  });
  it('cobrada de más ya devuelta (R38): «Ya tenías tu paquete con tu otra compra. Te devolvimos $2,100.»', () => {
    expect(textosDeEstado('cobrada_de_mas', { ...D, devolverCents: null, devueltoCents: 210_000 })).toMatchObject({ lead: `Ya tenías tu paquete con tu otra compra. Te${NB}devolvimos${NB}$2,100.`, boton: 'Ver mis pagos' });
  });
  it('ya devuelta y con su otra compra sin entregar (aprobado el 2026-12-22): solo «Te devolvimos $2,100.»; lo demás, igual', () => {
    const d = { ...D, devolverCents: null, devueltoCents: 210_000 };
    expect(textosDeEstado('cobrada_de_mas', { ...d, otraSinEntregar: true })).toEqual({ ...textosDeEstado('cobrada_de_mas', d), lead: `Te${NB}devolvimos${NB}$2,100.` });
  });
  it('cobrada de más con su otra compra sin entregar (DIBUJO-u): otra frase, y lo demás igual; no promete devolución ni paquete', () => {
    const antes = textosDeEstado('cobrada_de_mas', { ...D, devolverCents: 210_000 });
    const t = textosDeEstado('cobrada_de_mas', { ...D, devolverCents: null, enRevision: true });
    expect(t).toEqual({ ...antes, lead: `Lo estamos revisando junto con tu otra compra. El${NB}estudio te${NB}va a${NB}escribir.` });
    expect(RECIBOS.estado.en_revision).toBe('En revisión');
    expect(RECIBOS.renglon.enRevision).toBe('El estudio te va a escribir.');
    expect(RECIBOS.filaEnRevisionAria('12 clases', '30 nov 2026', 210_000)).toBe('12 clases, 30 nov 2026, $2,100. En revisión: el estudio te va a escribir. Ver mi compra');
    const todo = JSON.stringify([t, RECIBOS.estado.en_revision, RECIBOS.renglon.enRevision, RECIBOS.filaEnRevisionAria('12 clases', '30 nov 2026', 210_000)]).toLowerCase();
    for (const no of ['devol', 'tu paquete', 'no se te cobr', 'días', 'conekta', 'banco']) expect(todo).not.toContain(no);
  });
  it('cobrada de más sin el monto: no se inventa, va sin renglón de apoyo', () => {
    expect(textosDeEstado('cobrada_de_mas', D)).toMatchObject({ lead: null, boton: 'Ver mis pagos' });
    expect(textosDeEstado('cobrada_de_mas', { ...D, devolverCents: null })).toMatchObject({ lead: null });
  });
  it('cobrada de más: nunca «no se te cobró», «reembolsable», «vigencia», ni cuándo o por dónde llega la devolución', () => {
    const todo = JSON.stringify([textosDeEstado('cobrada_de_mas', { ...D, devolverCents: 210_000 }), PAGO.deMas, RECIBOS.estado.cobrado_de_mas, RECIBOS.renglon.teLoDevolvemos, RECIBOS.filaDeMasAria('12 clases', '30 nov 2026', 210_000)]).toLowerCase();
    for (const t of ['no se te cobr', 'reembolsable', 'vigencia', 'días', 'hábiles', 'tarjeta', 'cuenta', 'conekta', 'banco']) expect(todo).not.toContain(t);
  });
  it('el boleto de Pago lleva «Vigencia … · no es reembolsable» en todos los estados salvo cobrada de más (punto 3 aprobado)', () => {
    expect(ESTADOS_COMPRA.filter((e) => !llevaVigencia(e))).toEqual(['cobrada_de_mas']);
  });
  it('el título nombra lo que compró, con la forma de «Ya tienes tus 12 clases.»: el Ilimitado y una sola clase (R24)', () => {
    for (const e of ['pagada_sin_clase', 'pagada_clase_pendiente'] as const) {
      expect(textosDeEstado(e, { ...D, clases: null })!.titulo).toEqual({ antes: 'Ya tienes tu', enfasis: 'plan ilimitado.' });
      expect(textosDeEstado(e, { ...D, clases: 1 })!.titulo).toEqual({ antes: 'Ya tienes tu', enfasis: 'clase.' });
    }
  });
});

describe('Pago (O1 a O3)', () => {
  it('boleto, cabeza y botones', () => {
    expect(PAGO.vigencia(30)).toBe('Vigencia 30 días · no es reembolsable');
    expect(PAGO.enFila).toBe('Empieza cuando se acabe el que tienes.');
    expect(PAGO.conCoach('Mary Tere', 3)).toBe('con Mary Tere · Reformer 3');
    expect(PAGO.revisandoLugar).toBe('Revisando tu lugar…');
    expect(PAGO.guardamos('09:20')).toBe('Te lo guardamos hasta las 9:20 AM');
    expect(PAGO.pagar(210_000)).toBe('Pagar $2,100');
    expect(PAGO.pagando).toBe('Pagando…');
    expect(PAGO.verificando).toBe('Verificando con tu banco…');
    expect(PAGO.redirigido.apoyo).toBe('Pagas en la página segura de Conekta y regresas aquí.');
    expect(PAGO.redirigido.boton(210_000)).toBe('Ir a pagar · $2,100');
    expect(PAGO.sinInternet).toEqual({ fuerte: 'Sin internet.', resto: 'Lo que escribiste sigue aquí.' });
    expect(PAGO.cabeza).toEqual({ regresar: 'Regresar', regresarAria: 'Regresar a Elige tu paquete', cerrar: 'Cerrar' });
    expect(PAGO.riel).toBe('Tu compra');
  });
});

describe('Pago listo (O4)', () => {
  it('la reserva hecha en computadora junta la confirmación, el recibo y lo que le queda', () => {
    expect(PAGO_LISTO.confirmacionYRecibo('Te quedan 11 clases.')).toBe('La confirmación y tu recibo van en camino a tu correo. Te quedan 11 clases.');
    expect(PAGO_LISTO.claseCoach('Mary Tere', 50)).toBe('con Mary Tere · 50 min');
    expect(PAGO_LISTO.claseAria).toBe('Tu clase');
  });
});

describe('Elegir lugar sin crédito (N1)', () => {
  it('«Elegir paquete» y su renglón', () => {
    expect(ELEGIR_LUGAR.boton).toBe('Elegir paquete');
    expect(ELEGIR_LUGAR.terminado).toBe('Ya no te quedan clases.');
    expect(ELEGIR_LUGAR.nunca).toBe('Todavía no tienes paquete.');
    expect(ELEGIR_LUGAR.vence('miércoles 2')).toBe('Tu paquete vence el miércoles 2.');
  });
});

describe('Elige tu paquete (N2)', () => {
  it('título, botón y renglones', () => {
    expect(ELIGE_PAQUETE.etiqueta).toBe('Sin contratos, sin permanencia');
    expect(ELIGE_PAQUETE.titulo).toEqual({ antes: 'Elige tu', enfasis: 'paquete.' });
    expect(ELIGE_PAQUETE.primeraVez).toEqual({ pregunta: '¿Es tu primera vez?', pide: 'Pide tu clase muestra por', liga: 'WhatsApp' });
    expect(ELIGE_PAQUETE.ninguno).toBe('Elige un paquete');
    expect(ELIGE_PAQUETE.continuar()).toBe('Continuar');
    expect(ELIGE_PAQUETE.continuar(210_000)).toBe('Continuar · $2,100');
    expect(ELIGE_PAQUETE.noAlcanza).toBe('No alcanza para esta clase');
    expect(ELIGE_PAQUETE.noAparta).toBe('Este paquete no aparta tu lugar.');
    expect(ELIGE_PAQUETE.sinInternet).toBe('Parece que no hay internet. Revisa tu conexión y vuelve a intentar.');
    expect(ELIGE_PAQUETE.sinInternet).toBe(ALUMNA_NETWORK_ERROR);
    expect(ELIGE_PAQUETE.claseCuando('Hoy, lunes 30', '10:00 AM')).toBe('Hoy, lunes 30 · 10:00 AM');
    expect(ELIGE_PAQUETE.claseCoach('Mary Tere', 3)).toBe('Con Mary Tere · Reformer 3');
    expect(ELIGE_PAQUETE.claseCoachPc('Mary Tere', 50)).toBe('Con Mary Tere · 50 minutos');
    expect(ELIGE_PAQUETE.reformer(3)).toBe('Reformer 3');
    expect(ELIGE_PAQUETE.tuClase).toBe('Tu clase');
    expect(ELIGE_PAQUETE.buenoSaber).toBe('Bueno saber');
    expect(ELIGE_PAQUETE.cerrarAria).toBe('Cerrar y regresar');
  });
});

describe('Sin clases (N3)', () => {
  it('títulos, renglón y botones', () => {
    expect(SIN_CLASES.titulo.terminoCel).toEqual({ antes: 'Uy, se acabaron tus', enfasis: 'clases.' });
    expect(SIN_CLASES.titulo.terminoPc).toEqual({ antes: '¿Vamos por otra', enfasis: 'ronda?' });
    expect(SIN_CLASES.titulo.vencio).toEqual({ antes: 'Tu paquete', enfasis: 'venció.' });
    expect(SIN_CLASES.termino(8)).toBe(`Tu paquete de 8 clases se${NB}terminó.`);
    expect(SIN_CLASES.vencio(8, '2026-11-28')).toBe(`Tu paquete de 8 clases venció el 28${NB}de${NB}noviembre.`);
    // Sin número de clases (R32): el Ilimitado y la clase suelta vencidos; la suelta ya tomada, sin renglón.
    expect(SIN_CLASES.vencio(null, '2026-11-28')).toBe(`Tu plan ilimitado venció el 28${NB}de${NB}noviembre.`);
    expect(SIN_CLASES.vencio(1, '2026-11-28')).toBe(`Tu clase venció el 28${NB}de${NB}noviembre.`);
    for (const n of [1, null]) expect(SIN_CLASES.termino(n)).toBeNull();
    expect(SIN_CLASES.otroIgual(145_000)).toBe('Comprar otro igual · $1,450');
    expect(SIN_CLASES.otroIgual(1_290_000)).toBe('Comprar otro igual · $12,900');
    expect(SIN_CLASES.verPaquetes).toBe('Ver paquetes');
    expect(SIN_CLASES.sinInternet).toEqual(['Parece que no hay internet.', 'Revisa tu conexión y vuelve a intentar.']);
  });
});

describe('Paquetes y el horario (N4)', () => {
  it('«Comprar», la muestra y la tarjeta del horario', () => {
    expect(PAQUETES_Y_HORARIO).toMatchObject({ comprar: 'Comprar', enEstudio: 'Se paga en el estudio', tarjeta: 'Comprar paquete' });
    expect(PAQUETES_Y_HORARIO.desde(145_000)).toBe('Desde $1,450');
  });
});

describe('El lugar apartado fuera de Pago (N5)', () => {
  it('horario y Elegir lugar', () => {
    expect(LUGAR_APARTADO.aviso).toEqual({ titulo: 'Tu lugar está apartado', boton: 'Pagar', botonAria: 'Pagar: seguir con tu compra' });
    expect(LUGAR_APARTADO.enClase).toBe('Tu lugar apartado');
    expect(LUGAR_APARTADO.verlo).toBe('Verlo');
    expect(LUGAR_APARTADO.claseAria('10:00 AM, con Mary Tere')).toBe('10:00 AM, con Mary Tere, tu lugar está apartado');
    expect(LUGAR_APARTADO.titulo).toEqual({ antes: 'Tu lugar está', enfasis: 'apartado.' });
    expect(LUGAR_APARTADO.tituloPc).toEqual({ antes: 'Tu lugar está', enfasis: 'apartado' });
    expect(LUGAR_APARTADO.apartaste(3)).toEqual({ antes: 'Apartaste el ', fuerte: 'reformer 3' });
    expect(LUGAR_APARTADO.cambias(4)).toEqual({ antes: 'Cambias al ', fuerte: 'reformer 4' });
    expect(LUGAR_APARTADO.seguir).toBe('Seguir con mi compra');
    expect(LUGAR_APARTADO.seguirConLugar(4)).toBe('Seguir con el lugar 4');
    expect(LUGAR_APARTADO.tuyo).toBe('Tuyo');
    expect(LUGAR_APARTADO.acabo).toEqual(['Se acabó el tiempo.', 'Tu lugar quedó libre.']);
    expect(LUGAR_APARTADO.hojaAcabo).toEqual({ titulo: { antes: 'Se acabó el', enfasis: 'tiempo.' }, apoyo: 'Tu lugar quedó libre.' });
  });
});

describe('Pagos y recibos (P1 a P3)', () => {
  it('la entrada y la lista', () => {
    // El grupo «Tus compras» de Tu cuenta es del armazón (`menu.ts`, GROUPS): aquí solo el renglón.
    expect(RECIBOS.entrada).toEqual({ titulo: 'Pagos y recibos', apoyo: 'Lo que has comprado, con su recibo' });
    // Las migas y la ✕ salen de `CuentaCabeza` y del rastro (`nombreDe`): sin copias aquí.
    expect(RECIBOS).not.toHaveProperty('migas');
    expect(RECIBOS).not.toHaveProperty('regresarAria');
    expect(RECIBO).not.toHaveProperty('regresarAria');
    expect(RECIBOS.titulo).toEqual({ antes: 'Pagos y', enfasis: 'recibos' });
    expect(RECIBOS.estado).toMatchObject({ en_espera: 'En espera', terminado: 'Terminado', vencido: 'Vencido', anulado: 'Anulado', pagado: 'Pagado' });
    expect(RECIBOS.estado.vigente(6)).toBe('Te quedan 6');
    // El Ilimitado, con la palabra de Tu paquete (patrón aprobado, ELECCIONES-COMPRA renglón 152, (3)).
    expect(RECIBOS.estado.ilimitado).toBe('Sin límite');
    expect(RECIBOS.renglon.enFila).toBe('Empieza cuando se acabe el que tienes.');
    expect(RECIBOS.renglon.sinEntregar).toBe('Falta un detalle. El estudio te va a escribir.');
    expect(RECIBOS.renglon.devuelto(265_000)).toBe('Te devolvimos $2,650.');
    expect(RECIBOS.canal).toEqual({ en_linea: 'en línea', estudio: 'en el estudio' });
    expect(RECIBOS.columnas).toEqual(['Paquete', 'Fecha', 'Cómo está', 'Total']);
    expect(RECIBOS.confirmando.titulo).toBe('Confirmando tu pago');
    expect(RECIBOS.confirmando.detalle('12 clases', 210_000)).toBe('12 clases · $2,100');
    expect(RECIBOS.confirmando.aria('12 clases', 210_000)).toBe('Estamos confirmando tu pago de 12 clases, $2,100. Ver mi compra');
    expect(RECIBOS.filaAria('12 clases', '30 nov 2026', 210_000, 'En espera')).toBe('12 clases, 30 nov 2026, $2,100. En espera. Ver recibo');
    // T12 (DIBUJO-r): el renglón de la compra cancelada que sí se cobró. Sin «recibo»: abre su compra.
    expect(RECIBOS.estado.cobrado_de_mas).toBe('Cobrado de más');
    expect(RECIBOS.renglon.teLoDevolvemos).toBe('Te lo devolvemos.');
    expect(RECIBOS.filaDeMasAria('12 clases', '30 nov 2026', 210_000)).toBe('12 clases, 30 nov 2026, $2,100. Cobrado de más: te lo devolvemos. Ver mi compra');
    expect(RECIBOS.vacia).toEqual({ titulo: { antes: 'Aquí van a salir tus', enfasis: 'recibos.' }, boton: 'Ver paquetes' });
  });
  it('el recibo', () => {
    expect(RECIBO.titulo).toEqual({ antes: 'Tu', enfasis: 'recibo' });
    expect(RECIBO.vigencia(30)).toBe('30 días');
    expect(RECIBO.reemplaza('R-2026-00128')).toBe('Reemplaza al recibo R-2026-00128.');
    expect(RECIBO.cancelado).toBe('Este recibo se canceló.');
    expect(RECIBO.botones).toEqual({ descargar: 'Descargar', factura: 'Pedir factura' });
    expect(RECIBO.renglones).toEqual({ fecha: 'Fecha', paquete: 'Paquete', vigencia: 'Vigencia', pagaste: 'Pagaste con', total: 'Total', moneda: 'MXN', recibo: 'Recibo' });
    expect(RECIBO.devolucion).toEqual({ titulo: 'Devolución', folio: 'Folio', fecha: 'Fecha', devolvimos: 'Te devolvimos', regreso: 'Regresó a' });
  });
  // «Pedir factura» (patrón de Escríbenos y Mis datos: «Hola, soy …»; ELECCIONES-COMPRA renglón 152, (1)).
  it('el mensaje de «Pedir factura», con su nombre y el folio; sin nombre, solo «Hola.»', () => {
    expect(RECIBO.facturaMensaje('Sofía Martínez', 'R-2026-00128')).toBe('Hola, soy Sofía Martínez. Quiero pedir la factura de mi recibo R-2026-00128.');
    expect(RECIBO.facturaMensaje('  ', 'R-2026-00128')).toBe('Hola. Quiero pedir la factura de mi recibo R-2026-00128.');
    expect(RECIBO.facturaMensaje(' Sofía ', 'R-2026-00128')).toBe('Hola, soy Sofía. Quiero pedir la factura de mi recibo R-2026-00128.');
  });
});

describe('cómo pagó (R17): una sola forma de pago, con el patrón de «Tarjeta terminada en 4242»', () => {
  type Pago = Parameters<typeof RECIBO.forma>[0][number];
  const p = (forma: Pago['forma'], ultimos4: string | null = null): Pago => ({ forma, ultimos4 });
  it.each([
    ['efectivo', null, 'Efectivo'],
    ['efectivo', '4242', 'Efectivo'],
    ['terminal', '4242', 'Tarjeta terminada en 4242'],
    ['terminal', null, 'Tarjeta'],
    ['transferencia', null, 'Transferencia'],
    ['en_linea', '4242', 'Tarjeta terminada en 4242'],
    ['en_linea', null, null],
    ['pasarela', '4242', 'Tarjeta terminada en 4242'],
    ['pasarela', null, null],
    ['spei', null, null],
    ['spei', '4242', null],
    ['traspaso', null, null],
  ] as const)('%s con últimos 4 %s: %s', (forma, ultimos4, esperado) => {
    expect(RECIBO.forma([p(forma, ultimos4)])).toBe(esperado);
  });
  it('varios pagos de la misma forma: esa forma (R22)', () => {
    expect(RECIBO.forma([p('efectivo'), p('efectivo')])).toBe('Efectivo');
    expect(RECIBO.forma([p('transferencia'), p('transferencia')])).toBe('Transferencia');
  });
  it('varios pagos con tarjeta: «terminada en» solo si todos son de los mismos últimos 4 y de la misma fuente; si no, «Tarjeta»', () => {
    expect(RECIBO.forma([p('terminal', '4242'), p('terminal', '4242')])).toBe('Tarjeta terminada en 4242');
    expect(RECIBO.forma([p('en_linea', '4242'), p('en_linea', '4242')])).toBe('Tarjeta terminada en 4242');
    expect(RECIBO.forma([p('terminal', '4242'), p('terminal', '1881')])).toBe('Tarjeta');
    expect(RECIBO.forma([p('terminal', '4242'), p('terminal', null)])).toBe('Tarjeta');
    expect(RECIBO.forma([p('terminal'), p('terminal')])).toBe('Tarjeta');
    // Dos marcas conocidas distintas con los mismos últimos 4 no son la misma tarjeta.
    expect(RECIBO.forma([{ ...p('en_linea', '4242'), marca: 'visa' }, { ...p('en_linea', '4242'), marca: 'mastercard' }])).toBe('Tarjeta');
    expect(RECIBO.forma([{ ...p('en_linea', '4242'), marca: 'visa' }, { ...p('en_linea', '4242'), marca: 'Visa' }])).toBe('Tarjeta terminada en 4242');
    expect(RECIBO.forma([{ ...p('en_linea', '4242'), marca: 'visa' }, p('en_linea', '4242')])).toBe('Tarjeta terminada en 4242');
    // Terminal y en línea con los mismos últimos 4: el dato no prueba que sea la misma tarjeta (dos orígenes distintos).
    expect(RECIBO.forma([p('terminal', '4242'), p('en_linea', '4242')])).toBe('Tarjeta');
  });
  it('formas distintas, o alguno que no puede decirse: el renglón no sale (null)', () => {
    expect(RECIBO.forma([p('efectivo'), p('terminal', '4242')])).toBeNull();
    expect(RECIBO.forma([p('efectivo'), p('transferencia')])).toBeNull();
    expect(RECIBO.forma([p('spei'), p('spei')])).toBeNull();
    expect(RECIBO.forma([p('efectivo'), p('traspaso')])).toBeNull();
    expect(RECIBO.forma([p('en_linea', '4242'), p('en_linea', null)])).toBeNull();
    expect(RECIBO.forma([p('pasarela'), p('pasarela')])).toBeNull();
  });
  it('sin pagos, null', () => {
    expect(RECIBO.forma([])).toBeNull();
  });
});

describe('el PDF y el correo del recibo (P4)', () => {
  it('PDF', () => {
    expect(PDF_RECIBO).toMatchObject({ recibimos: 'Recibimos de', formaDePago: 'Forma de pago', columnas: ['Concepto', 'Vigencia', 'Importe'], noEsFactura: 'Este recibo no es una factura. Si la necesitas, pídela por WhatsApp con este folio.' });
    expect(PDF_RECIBO.concepto(12)).toBe('Paquete de 12 clases');
    // Como `varias()` del correo: con una clase no hay dibujo de «Paquete de 1 clase»; el PDF pone el nombre guardado.
    expect(PDF_RECIBO.concepto(1)).toBeNull();
    expect(PDF_RECIBO.whatsapp('+52 998 123 4567')).toBe('WhatsApp +52 998 123 4567');
    expect(PDF_RECIBO.concepto(null)).toBeNull();
  });
  it('correo (sin «¿Algo no cuadra?»: respuesta 4)', () => {
    expect(CORREO_RECIBO.asunto(12)).toBe('Tu recibo de LÜMA: 12 clases');
    expect(CORREO_RECIBO.titulo).toBe('Tu recibo');
    // La etiqueta y el pie no los usa el correo (El boleto no los lleva; el pie traía frases de `LO_QUE_SALE`).
    expect(CORREO_RECIBO).not.toHaveProperty('etiqueta');
    expect(CORREO_RECIBO).not.toHaveProperty('pie');
    expect(CORREO_RECIBO.asunto(1)).toBe('Tu recibo de LÜMA: 1 clase');
    expect(CORREO_RECIBO.asunto(null)).toBe('Tu recibo de LÜMA'); // Ilimitado (R20)
    expect(CORREO_RECIBO.gracias('Sofía', 12)).toBe('Gracias por tu compra, Sofía. Ya tienes tus 12 clases.');
    expect(CORREO_RECIBO.gracias('Sofía', 1)).toBeNull();
    expect(CORREO_RECIBO.gracias('Sofía', null)).toBeNull();
    expect(CORREO_RECIBO.verlo).toEqual({ antes: 'Lo puedes ver y descargar cuando quieras en ', liga: 'Pagos y recibos', despues: '.' });
    expect(JSON.stringify(CORREO_RECIBO)).not.toContain('no cuadra');
  });
});

describe('los tres avisos de la compra (P5)', () => {
  it('título y cuerpo del dibujo', () => {
    expect(AVISOS_COMPRA).toEqual({
      compra_lista: { titulo: 'Tu pago quedó', cuerpo: expect.any(Function) },
      compra_sin_lugar: { titulo: 'Tu pago sí pasó', cuerpo: `Tu lugar ya no estaba. Elige otra${NB}hora` },
      compra_sin_entregar: { titulo: 'Tu pago sí pasó', cuerpo: 'Falta un detalle con tu paquete. El estudio te va a escribir' },
    });
    expect(AVISOS_COMPRA.compra_lista.cuerpo(12)).toBe('Ya tienes tus 12 clases');
    expect(AVISOS_COMPRA.compra_lista.cuerpo(1)).toBeNull();
    expect(AVISOS_COMPRA.compra_lista.cuerpo(null)).toBeNull();
  });
});

describe('lo apartado por el usuario no se escribe', () => {
  it('ni «Tus recibos», ni «Compraste», ni «Comprar otra igual»', async () => {
    const fuente = JSON.stringify(await import('@/lib/alumna/compra-textos'), (_k, v) => (typeof v === 'function' ? v.toString() : v));
    for (const t of ['Tus recibos', 'Compraste', 'Comprar otra igual', 'Guardando']) expect(fuente).not.toContain(t);
  });
});
