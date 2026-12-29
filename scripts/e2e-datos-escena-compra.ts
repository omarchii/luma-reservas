import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { and, asc, desc, eq, gt, inArray, lte } from 'drizzle-orm';
import sharp from 'sharp';
import type { Db } from '../src/db';
import {
  booking,
  cashMovement,
  classSession,
  creditMovement,
  packageType,
  payment,
  paymentHold,
  receipt,
  reformer,
  refund,
  sale,
  saleLine,
  setting,
  student,
  studentAccount,
  studentHealth,
  studentNotification,
  studentPackage,
  teamMember,
  waitlistEntry,
} from '../src/db/schema';
import { TERMS_VERSION } from '../src/lib/alumna/legal';
import { anularPaqueteTx } from '../src/lib/booking/anular';
import { book } from '../src/lib/booking/book';
import { cancelBooking } from '../src/lib/booking/cancel';
import { freeReformers, inBookingTx } from '../src/lib/booking/core';
import { reservaCerrada } from '../src/lib/booking/decide';
import { cancelClass } from '../src/lib/booking/class-cancel';
import { moveClass } from '../src/lib/booking/class-move';
import { cerrarLugarTx } from '../src/lib/compra/lugar';
import { grantPackage, grantPackageTx } from '../src/lib/booking/packages';
import { addDays, daysBetween, studioDate, studioInstant, studioTime } from '../src/lib/booking/time';
import { getBookingRules, guardarReglasTx } from '../src/lib/booking/rules';
import { notices, type Notice } from '../src/lib/booking/notices';
import { joinWaitlist } from '../src/lib/booking/waitlist';
import { empezarCompra } from '../src/lib/compra/empezar';
import { revisarCompra } from '../src/lib/compra/revisar';
import { logAudit } from '../src/lib/audit';
import { cancelarReciboTx, emitirReciboDevolucionTx, emitirReciboPagoTx } from '../src/lib/dinero/recibo';
import { getReglasDinero, REGLAS_DINERO_KEY } from '../src/lib/dinero/reglas';
import { aRevisarTx } from '../src/lib/dinero/revisar';
import { formatMXN } from '../src/lib/formato-dinero';
import { getLegalTexts } from '../src/lib/legal/texts';
import { recibirAviso } from '../src/lib/pagos/aviso';
import { nuevoPagoPendienteTx, pedirCobro } from '../src/lib/pagos/cobrar';
import { conductorParaCobrar } from '../src/lib/pagos/conductores';
import { direccionDeCompra, runPagosTick } from '../src/lib/pagos/reloj';
import { accionSimulada, marcarSimuladoRedirigido, type AccionSimulado } from '../src/lib/pagos/simulado';
import { PasarelaContestoError, PasarelaLentaError, type Conductor } from '../src/lib/pagos/tipos';
import type { MotivoRechazo } from '../src/db/schema';

/*
 * La escena del dibujo de la compra (plan de las pantallas de la compra, T0, R9 y R11). Solo con E2E_ESCENA_COMPRA=1 (la
 * enciende scripts/e2e-prepare.ts, al final): enciende el cobro en línea, cambia la coach y la foto de las clases de las
 * 10:00 que usa y siembra cuentas que otras pruebas no esperan. Sin la bandera no se crea nada.
 *
 * Todo con los servicios de verdad (`empezarCompra`, el simulado con su aviso firmado, `revisarCompra`, `runPagosTick`,
 * `book`, `joinWaitlist`, `cancelBooking`), cada paso con su `now` en el pasado reciente y en orden: el estado de cada
 * compra lo calcula el servidor al leerla. Lo que ningún servicio de esta rama hace (anular y rehacer una venta, la venta
 * de caja, la compra en línea de la clase muestra, que `empezarCompra` no deja empezar) se escribe en filas como lo dejan
 * los ayudantes de las pruebas (tests/helpers/dinero.ts), con sus CHECK.
 *
 * Lo que depende de la hora (R11): la venta, el lugar apartado y la oferta de la lista no se pueden alargar después (sus
 * filas no se editan: `sale_inmutable`, `payment_hold_inmutable`), así que la escena sube sus ajustes a lo más que dejan
 * (`minutosCobro` 60, `minutosApartado` 20, `esperaMinutosOferta` 240) y siembra lo abierto al final, con la hora de la
 * siembra. Desde ella: el lugar de «por pagar con lugar» aguanta `MINUTOS_LUGAR` minutos (luego la pantalla pasa a
 * «Revisando tu lugar» y, tras la gracia, a «por pagar sin lugar»); las ventas abiertas y los rechazos de «muchos
 * intentos», unos 50 minutos; la oferta de «tomar mi lugar», casi 4 horas. Los relojes del servidor no corren en las
 * pruebas (`src/instrumentation.ts`): nada cambia solo, salvo lo que la pantalla calcula con la hora. La hora que la
 * pantalla enseñe («hasta las …») es la de la siembra: las fotos fijan el reloj de la página (R11, `page.clock`).
 */

/** La contraseña de todas las cuentas de la escena. */
export const CONTRASENA_ESCENA_COMPRA = 'Reformer2026';
/** El «hoy» del dibujo y de la Red (`RED_HORA`, scripts/red.cjs): las fechas del dibujo se cuentan desde aquí. */
const HOY_DEL_DIBUJO = '2026-12-09';
/** Los ajustes de la escena, lo más que dejan (`reglasDineroSchema`, `bookingRulesSchema`): ver arriba. */
const MINUTOS_COBRO = 60;
export const MINUTOS_LUGAR = 20;
const MINUTOS_OFERTA = 240;

type Uso = 'foto' | 'e2e';
type Cuenta = { email: string; caso: string; uso: Uso; que: string };
const foto = (clave: string, caso: string, que: string): Cuenta => ({ email: `compra-${clave}@prueba.mx`, caso, uso: 'foto', que });

/**
 * Cada cuenta de la escena (R11): su correo, su caso y su uso. **Las de `foto` no las toca ninguna e2e** (solo se leen;
 * sirven a los dos anchos, salvo las cuatro del principio, que van por proyecto como pide el plan). Las de `e2e` van una
 * por proyecto (`telefono`, `computadora`): cada una hace una sola compra. Todas son «Sofía Martínez», con contraseña
 * `CONTRASENA_ESCENA_COMPRA`, los Términos aceptados y su salud contestada. Los ids (alumna, venta, clase, reformer)
 * quedan en tests/e2e/fixtures/escena-compra.json, que escribe e2e-prepare.ts.
 *
 * Las dos formas de Pago en el mismo servidor (paso 5): el servidor corre con PAGOS_SIMULADO_PANTALLA=embebido, así que
 * toda compra nueva enseña la pieza de prueba dentro de la app. Las compras marcadas aquí con `marcarSimuladoRedirigido`
 * (`irAPagar`, `e2eRedirigido` y `e2eVuelta`) enseñan «Ir a pagar», que lleva a /dev/pasarela/<ref>?volver=… y regresa a la compra
 * con `?volvio=1` tras pagar, rechazar o vencer.
 */
export const ESCENA_COMPRA = {
  // Por proyecto: la compra empieza desde Tu cuenta o el Horario.
  terminado: (p: Proyecto) => ({ email: `compra-terminado-${p}@prueba.mx`, caso: 'terminado', uso: 'foto' as Uso, que: 'paquete de 8 clases del 15 nov, 8 de 8 tomadas' }),
  nunca: (p: Proyecto) => ({ email: `compra-nunca-${p}@prueba.mx`, caso: 'nunca', uso: 'foto' as Uso, que: 'sin paquete y sin clase tomada; su lista de recibos, vacía' }),
  vence: (p: Proyecto) => ({ email: `compra-vence-${p}@prueba.mx`, caso: 'vence', uso: 'foto' as Uso, que: 'paquete de 8 clases que vence el día antes de `claseVence`' }),
  vigente: (p: Proyecto) => ({ email: `compra-vigente-${p}@prueba.mx`, caso: 'vigente', uso: 'foto' as Uso, que: '12 clases, 10 de 12, vence en 15 días («empieza cuando se acabe el que tienes»); 10 clases tomadas en Tu camino (9 con un paquete de 16 ya vencido)' }),
  // Una por estado de la compra (VistaCompra), para los dos anchos.
  porPagarConLugar: foto('por-pagar-con-lugar', 'por_pagar_con_lugar', 'lugar apartado en `clase` (la primera de las 10:00 con Mary Tere), reformer 3'),
  porPagarSinLugar: foto('por-pagar-sin-lugar', 'por_pagar_sin_lugar', 'sin clase'),
  porPagarPerdioTiempo: foto('por-pagar-perdio', 'por_pagar_sin_lugar', 'su lugar en `clase` (no el reformer 3) venció por tiempo (porQuePerdio «tiempo»)'),
  irAPagar: foto('ir-a-pagar', 'por_pagar_sin_lugar', 'sin clase, marcada para «Ir a pagar» (la página de prueba)'),
  sinAbrir: foto('sin-abrir', 'sin_abrir', 'la pasarela no abrió el pago'),
  correoNoAceptado: foto('correo-no-aceptado', 'correo_no_aceptado', 'sin clase; la pasarela no acepta su correo'),
  confirmando: foto('confirmando', 'confirmando', 'su pago en proceso; también la tarjeta «Confirmando tu pago» de Pagos y recibos'),
  noPasoFondos: foto('no-paso-fondos', 'no_paso', 'motivo fondos'),
  noPasoDatos: foto('no-paso-datos', 'no_paso', 'motivo datos'),
  noPasoVencida: foto('no-paso-vencida', 'no_paso', 'motivo vencida'),
  noPasoVerificacion: foto('no-paso-verificacion', 'no_paso', 'motivo verificacion'),
  noPasoBanco: foto('no-paso-banco', 'no_paso', 'motivo banco'),
  noPasoTecnico: foto('no-paso-tecnico', 'no_paso', 'motivo tecnico'),
  muchosIntentos: foto('muchos-intentos', 'muchos_intentos', 'cinco rechazos en la última hora'),
  cerrada: foto('cerrada', 'cerrada', 'su venta venció sin pago'),
  anulada: foto('anulada', 'anulada', 'pagada y anulada por el estudio (recibo cancelado)'),
  // R26: pagó y el estudio canceló o movió su clase mientras tanto (cada una con su clase propia, de nadie más).
  pagadaCancelada: foto('pagada-cancelada', 'pagada_clase_pendiente', 'compró con lugar en `clasePagadaCancelada`, el estudio la canceló y pagó después: claseDespues «elegir_otra» y «El estudio canceló esa clase.»'),
  pagadaMovida: foto('pagada-movida', 'pagada_clase_pendiente', 'compró con lugar en `clasePagadaMovida`, el estudio la movió de hora y pagó después: claseDespues «reservar» y «Esa clase cambió de hora.»'),
  pagadaSinClase: foto('pagada-sin-clase', 'pagada_sin_clase', '12 clases sin clase; su lista de recibos, «una sola»'),
  pagadaConReserva: foto('pagada-con-reserva', 'pagada_con_reserva', 'reservada en `clase2`, en el reformer 3 si estaba libre (dice cuál en el JSON)'),
  pagadaPerdioLugar: foto('pagada-perdio-lugar', 'pagada_perdio_lugar', 'pagó a tiempo, el aviso llegó tarde y `llena` ya no tenía lugar'),
  pagadaReservar: foto('pagada-reservar', 'pagada_clase_pendiente', 'claseDespues «reservar»: pagó tarde y `clase` sigue con lugar'),
  pagadaTomarMiLugar: foto('pagada-tomar-mi-lugar', 'pagada_clase_pendiente', 'claseDespues «tomar_mi_lugar»: oferta viva de la lista en `llena2`'),
  pagadaElegirOtra: foto('pagada-elegir-otra', 'pagada_clase_pendiente', 'claseDespues «elegir_otra»: pagó tarde y `llena` está llena'),
  pagadaIlimitado: foto('pagada-ilimitado', 'pagada_sin_clase', 'Ilimitado, sin clase elegida'),
  pagadaSuelta: foto('pagada-suelta', 'pagada_sin_clase', 'Clase suelta (una sola clase), sin clase elegida'),
  sinEntregar: foto('sin-entregar', 'pagada_sin_entregar', '12 clases · $2,100 pagadas en línea y sin entregar (el renglón lleva la marca de muestra y ella ya tomó la suya; la muestra no se vende en línea)'),
  // Pagos y recibos.
  recibos: foto('recibos', 'recibos', 'los cinco de «varias» (parte p): 12 clases 30 nov 9:12 AM en línea (en espera), y en el estudio con tarjeta 4242: 8 clases 15 nov (te quedan 6), 8 clases 1 oct (8 de 8: terminado), suelta 12 sep (vencido) y 16 clases 3 ago 6:40 PM devuelta el 5 ago 10:15 AM (anulado)'),
  recibosConf: foto('recibos-conf', 'recibos', '«conf» (parte p): un pago de 12 clases confirmándose y, abajo, las cuatro compras viejas de «varias» en el estudio'),
  recibosSinEnt: foto('recibos-sinent', 'recibos', '«sinent» (parte p): arriba una compra en línea de 12 clases · $2,100 (30 nov) pagada sin entregar y, abajo, las cuatro viejas de «varias»'),
  reciboRecepcion: foto('recibo-recepcion', 'recibos', 'una sola compra, de recepción (efectivo)'),
  recibosCambios: foto('recibos-cambios', 'recibos', 'un recibo sustituido (venta rehecha) y uno cancelado (venta anulada), de recepción'),
  // «Este pago sí se cobró» (R15, DIBUJO-r): la compra A (12 clases, 30 nov) se canceló al empezar la B (también de 12), la B
  // se pagó y el pago de A llegó después. Sus recibos: la B, la A y dos viejas (8 clases terminado, suelta vencida).
  cobradaDeMas: foto('cobrada-de-mas', 'cobrada_de_mas', 'la A cancelada con su pago cobrado de más ($2,100); la B pagada le dio el paquete (12 de 12)'),
  // La misma con la otra compra pagada y sin entregar (U1 de los arreglos de U4, DIBUJO-u). Se siembra al final de la escena.
  enRevision: foto('en-revision', 'cobrada_de_mas', 'la A cancelada con su pago cobrado de más ($2,100) y la B pagada sin entregar: «Lo estamos revisando junto con tu otra compra.»; sus recibos, la B, la A («En revisión») y las dos viejas de `cobradaDeMas`'),
  // Las fotos que pedía capturas-compra.alumna.ts (tabla de research\revisiones\compra-fotos-tabla.md). Todas con clase propia (a
  // las 12:05, 12:35, 2:05 y 2:35 PM, de hoy + 2 a hoy + 5), de nadie más: así hay lugar para cada una.
  porPagarEnFila: foto('por-pagar-en-fila', 'por_pagar_con_lugar', 'con lugar apartado (reformer 3) en una clase propia de las 10:00 de un día sin clase a esa hora y con un paquete vigente de 12 (10 de 12): la compra queda «en fila»'),
  porPagarLugarEnCero: foto('por-pagar-lugar-en-cero', 'por_pagar_con_lugar', 'su lugar en `clasePorPagar` ya pasó de su hora y nadie lo ha cerrado («Revisando tu lugar…»)'),
  porPagarClaseCancelada: foto('por-pagar-clase-cancelada', 'por_pagar_sin_lugar', 'el estudio canceló su clase mientras pagaba (porQuePerdio «clase_cancelada»)'),
  porPagarClaseMovida: foto('por-pagar-clase-movida', 'por_pagar_sin_lugar', 'el estudio movió su clase de hora mientras pagaba (porQuePerdio «clase_movida»)'),
  porPagarReformerFuera: foto('por-pagar-reformer-fuera', 'por_pagar_sin_lugar', 'su lugar se soltó con el motivo «reformer_fuera» (el cierre que escribe el servidor al sacar un reformer; el reformer sigue en uso: sacarlo cambiaría las reservas de todas; por eso Pago dice «La clase se llenó. Puedes comprar tu paquete y elegir otra.», R38)'),
  porPagarOtroReformer: foto('por-pagar-otro-reformer', 'por_pagar_con_lugar', 'lugar vivo cambiado del reformer 3 al 5 («Tu lugar cambió: el Reformer 3 salió de uso.»; mismo caso: el reformer sigue en uso)'),
  porPagarConOferta: foto('por-pagar-con-oferta', 'por_pagar_sin_lugar', 'perdió su lugar por tiempo, está en la lista de espera y tiene una oferta viva en su clase'),
  // N3, con el aviso de «se acabaron tus clases» sin ver (las fechas del dibujo valen a la hora de la Red; a otra, relativas).
  sinClasesVencido: foto('sin-clases-vencido', 'sin_clases', '8 clases que vencieron el 28 nov con 7 sin usar'),
  sinClasesNoSeVende: foto('sin-clases-no-se-vende', 'sin_clases', '8 de 8 de un paquete que ya no se vende'),
  sinClasesIlimitado: foto('sin-clases-ilimitado', 'sin_clases', 'Ilimitado vencido el 28 nov'),
  sinClasesSuelta: foto('sin-clases-suelta', 'sin_clases', 'clase suelta vencida el 28 nov, sin tomar'),
  sinClasesSueltaTomada: foto('sin-clases-suelta-tomada', 'sin_clases', 'clase suelta ya tomada'),
  // «0 · Aún sin paquete» de quien ya vino (n-c-paq, sin): su único paquete lo anuló el estudio después de una clase tomada.
  sinPaquete: foto('sin-paquete', 'sin_paquete', 'ya tomó una clase y no tiene ningún paquete (el suyo está anulado): Paquetes «Aún sin paquete», sin la clase muestra'),
  acaboHorario: (p: Proyecto) => ({ email: `compra-acabo-horario-${p}@prueba.mx`, caso: 'acabo', uso: 'foto' as Uso, que: 'por pagar con lugar en `clase` ya pasado de hora y sin cerrar: «Se acabó el tiempo.» en el Horario' }),
  acaboClase: (p: Proyecto) => ({ email: `compra-acabo-clase-${p}@prueba.mx`, caso: 'acabo', uso: 'foto' as Uso, que: 'por pagar con lugar ya pasado de hora y sin cerrar: «Se acabó el tiempo.» en la clase; en otra de la siembra que nadie más usa: su `classId`' }),
  // Las e2e, una por proyecto y una compra cada una.
  e2ePagar: (p: Proyecto) => e2e('pagar', p, 'compra por pagar con lugar en `claseE2ePago`, recién empezada: paga con la pieza y llega a su resultado'),
  e2eSalidas: (p: Proyecto) => e2e('salidas', p, 'compra por pagar sin clase: solo abre Pago y sale (no paga)'),
  e2eMudo: (p: Proyecto) => e2e('mudo', p, 'compra por pagar sin clase cuyo cobro no contesta («No contestar»): con `?volvio=1` se queda en «Confirmando»'),
  e2eVuelta: (p: Proyecto) => e2e('vuelta', p, 'como `e2eRedirigido`: «Ir a pagar», paga a la primera y regresa a su resultado'),
  e2eRechazo: (p: Proyecto) => e2e('rechazo', p, 'su pago no pasa'),
  e2eVencer: (p: Proyecto) => e2e('vencer', p, 'compra por pagar con lugar en `claseE2ePago`, empezada hace 61 min: su lugar y su compra ya pasaron de su hora y nadie los ha cerrado'),
  e2eCerrada: (p: Proyecto) => e2e('cerrada', p, 'su venta venció sin pago, como `cerrada`'),
  e2eElige: (p: Proyecto) => e2e('elige', p, 'Elige tu paquete sin comprar: la clase que cierra, «Atrás» y las flechas (aparte de `e2eLlena`: a un correo se le mandan pocos códigos seguidos)'),
  e2eLlena: (p: Proyecto) => e2e('llena', p, 'intenta comprar con `llena` (sin lugar) y con `cerro`'),
  e2eReservar: (p: Proyecto) => e2e('reservar', p, 'claseDespues «reservar», como `pagadaReservar`: pagó tarde y `claseE2eReservar` sigue con lugar'),
  e2eTomar: (p: Proyecto) => e2e('tomar', p, 'claseDespues «tomar_mi_lugar», como `pagadaTomarMiLugar`: oferta viva de la lista en `claseE2eTomar`'),
  e2eHechaCancelada: (p: Proyecto) => e2e('hecha-cancelada', p, 'pagada con reserva, en una clase propia (pasado mañana, 1:05 PM) que el estudio canceló después'),
  e2eHechaPasada: (p: Proyecto) => e2e('hecha-pasada', p, 'pagada con reserva hace dos días, en una clase propia (ayer, 1:05 PM) que ya se dio'),
  e2eAjeno: (p: Proyecto) => e2e('ajeno', p, 'abre el recibo y el PDF de `e2eRecibos` (no son suyos): 404'),
  e2eEntradas: (p: Proyecto) => e2e('entradas', p, 'sin paquete: aparta su lugar en `claseE2eEntradas` y compra desde Paquetes (las entradas a la compra, `compra-entradas.alumna.ts`; aparte de `e2eContinuar`)'),
  e2ePrimera: (p: Proyecto) => e2e('primera', p, 'nunca ha venido ni ha tenido paquete: Paquetes con la clase muestra (`compra-entradas.alumna.ts`)'),
  e2eVieja: (p: Proyecto) => e2e('vieja', p, '12 clases pagadas en línea hace 20 días y las 12 tomadas: abrir su compra lleva a su recibo (R25)'),
  e2eContinuar: (p: Proyecto) => e2e('continuar', p, 'sin paquete: «Continuar» con `claseE2e` (aparta un lugar en ella, no en las clases de las fotos)'),
  e2eRecibos: (p: Proyecto) => e2e('recibos', p, 'una compra de 12 clases pagada en línea: la lista, su recibo y «Descargar»'),
  // N3 (`compra-entradas.alumna.ts`): el aviso de «sin clases» con el cobro encendido, sin haberlo visto (`noClassesNoticeAt` vacío).
  e2eSinClases: (p: Proyecto) => e2e('sin-clases', p, 'paquete de 8 clases (el tipo que se vende a $1,450), las 8 tomadas y el aviso de que se acabaron aún sin ver: «Comprar otro igual»'),
  e2eVencido: (p: Proyecto) => e2e('vencido', p, 'paquete de 8 clases que ya venció con 7 sin usar y el aviso aún sin ver: «Comprar otro igual»'),
  // Los avisos de la compra (p-avi, P5): uno por foto, con el resto de la bandeja del dibujo (crítica 1). Por proyecto: abrir
  // la bandeja los deja vistos.
  avisosLista: (p: Proyecto) => ({ email: `compra-avisos-lista-${p}@prueba.mx`, caso: 'avisos', uso: 'foto' as Uso, que: '«Tu pago quedó» (12 clases) hace 5 min, nuevo' }),
  avisosSinLugar: (p: Proyecto) => ({ email: `compra-avisos-sinlugar-${p}@prueba.mx`, caso: 'avisos', uso: 'foto' as Uso, que: '«Tu pago sí pasó», su lugar ya no estaba, hace 1 min, nuevo' }),
  avisosSinEnt: (p: Proyecto) => ({ email: `compra-avisos-sinent-${p}@prueba.mx`, caso: 'avisos', uso: 'foto' as Uso, que: '«Tu pago sí pasó», falta un detalle con su paquete (12 clases sin entregar), hace 1 min, nuevo' }),
  e2eRedirigido: (p: Proyecto) => e2e('redirigido', p, 'compra abierta sin clase, marcada para «Ir a pagar»: paga en /dev/pasarela y vuelve'),
} as const;
export type Proyecto = 'telefono' | 'computadora';
export const PROYECTOS: readonly Proyecto[] = ['telefono', 'computadora'];
function e2e(caso: string, p: Proyecto, que: string): Cuenta {
  return { email: `compra-e2e-${caso}-${p}@prueba.mx`, caso, uso: 'e2e', que };
}

/** Lo que deja la escena para las pruebas (tests/e2e/fixtures/escena-compra.json). */
export type DatosEscenaCompra = {
  clases: Record<'clase' | 'clase2' | 'llena' | 'llena2' | 'claseVence', { id: string; startsAt: string }> & {
    cerro: { id: string; startsAt: string } | null;
    /** La de las e2e que apartan lugar (`e2eContinuar`): ninguna de las 10:00 de las fotos. */
    claseE2e: { id: string; startsAt: string } | null;
    /** La de las e2e que ya traen su lugar apartado (`e2ePagar`, `e2eVencer`): otra, ninguna de las de arriba. */
    claseE2ePago: { id: string; startsAt: string };
    /** La de `e2eReservar` (con lugar) y la de `e2eTomar` (llena, con una oferta para cada proyecto): otras dos. */
    claseE2eReservar: { id: string; startsAt: string };
    claseE2eTomar: { id: string; startsAt: string };
    /** La de `e2eEntradas` (cuatro lugares: cada proyecto aparta uno). */
    claseE2eEntradas: { id: string; startsAt: string };
    /** Las de `pagadaCancelada` y `pagadaMovida`: propias, a las 1:05 PM y 1:35 PM (esa, movida a las 3:05 PM). */
    clasePagadaCancelada: { id: string; startsAt: string };
    clasePagadaMovida: { id: string; startsAt: string };
  };
  /** `pagadaId`: en `cobradaDeMas`, la compra B (la que sí le dio el paquete); en `enRevision`, la B sin entregar. */
  cuentas: Record<string, { email: string; studentId: string; saleId: string | null; reformer: number | null; classId: string | null; pagadaId?: string }>;
  /** La hora de la siembra (ISO): las fotos de los avisos fijan el reloj de la página aquí para que «Hace 5 min» diga 5. */
  ahora: string;
  /** Lo que la escena no pudo sembrar, con su porqué. */
  sinSembrar: string[];
};

const MIN = 60_000;
const MOTIVOS: readonly MotivoRechazo[] = ['fondos', 'datos', 'vencida', 'verificacion', 'banco', 'tecnico'];

/** Una fecha del dibujo contada desde el «hoy» de la corrida: con la Red (`RED_HORA`, 9 dic) sale la misma del dibujo. */
function delDibujo(hoy: string, fecha: string): string {
  const dias = Math.round((Date.parse(`${fecha}T12:00:00Z`) - Date.parse(`${HOY_DEL_DIBUJO}T12:00:00Z`)) / 86_400_000);
  return addDays(hoy, dias);
}

type Clase = { id: string; startsAt: Date };
type Opciones = {
  /** La foto de Mary Tere (la del dibujo). Las pruebas de Vitest no la ponen (no hay disco de fotos). */
  foto?: boolean;
  /** Cifra la contraseña (better-auth/crypto). Sin ella, las cuentas no llevan contraseña (Vitest). */
  cifrar?: (contrasena: string) => Promise<string>;
};

export async function prepararEscenaCompra(db: Db, ahora: Date, opts: Opciones = {}): Promise<DatosEscenaCompra> {
  if (process.env.PAYMENTS_PROVIDER?.trim() !== 'simulado' || !process.env.PAGOS_SIMULADO_LLAVE?.trim()) {
    throw new Error('Escena de la compra: falta PAYMENTS_PROVIDER=simulado o PAGOS_SIMULADO_LLAVE (playwright.config.ts las pone con E2E_ESCENA_COMPRA=1).');
  }
  const R = ahora.getTime();
  const m = (n: number) => new Date(R + n * MIN);
  const hoy = studioDate(ahora);
  const sinSembrar: string[] = [
    '«8 clases de tarde» ($1,300, caso noalc): un paquete no tiene horario en esta rama (package_type no guarda «solo en la tarde»); si se sembrara visible, saldría en la lista de todas las alumnas.',
    'porQuePerdio «clase_movida» y «reformer_fuera», y «Tu lugar cambió» (reformerCambio): mover la clase o sacar un reformer de uso cambia la escena de todas; T11 dice qué guarda el servidor.',
  ];
  const sistema = { kind: 'sistema' } as const;
  const cuentas: DatosEscenaCompra['cuentas'] = {};

  // 1. Cobrar en línea, encendido (con tarjeta), y los tiempos más largos que dejan los ajustes (los minutos del cobro
  // primero: el lugar no puede durar más que el cobro).
  const reglas = await getReglasDinero(db);
  // La razón social del dibujo (parte p, `EST.fis` de mas-3e-p.js: «Razón social del estudio»); el RFC del dibujo es un texto
  // de relleno que el ajuste no acepta (`reglasDineroSchema`), así que va el RFC genérico del SAT. Antes de todo recibo: cada
  // recibo copia el ajuste al emitirse.
  const valor = {
    ...reglas,
    enLinea: { activo: true, formas: ['tarjeta'], minutosCobro: MINUTOS_COBRO },
    recibo: { ...reglas.recibo, razonSocial: 'Razón social del estudio', rfc: 'XAXX010101000' },
  };
  await db.insert(setting).values({ key: REGLAS_DINERO_KEY, value: valor }).onConflictDoUpdate({ target: setting.key, set: { value: valor, updatedAt: ahora } });
  await inBookingTx(db, (tx) => guardarReglasTx(tx, null, ahora, () => ({ minutosApartado: MINUTOS_LUGAR, esperaMinutosOferta: MINUTOS_OFERTA })));

  // 2. Los paquetes del dibujo (los de la carga ya traen estos precios; se fijan por si una prueba los movió).
  const PAQUETES = [
    { key: 'muestra', priceCents: 15000, classes: 1, validityDays: 30, recommended: false },
    { key: 'suelta', priceCents: 20000, classes: 1, validityDays: 30, recommended: false },
    { key: '8', priceCents: 145000, classes: 8, validityDays: 30, recommended: false },
    { key: '12', priceCents: 210000, classes: 12, validityDays: 30, recommended: true },
    { key: '16', priceCents: 265000, classes: 16, validityDays: 45, recommended: false },
    { key: 'ilimitado', priceCents: 340000, classes: null, validityDays: 30, recommended: false },
  ];
  for (const p of PAQUETES) {
    const hechos = await db.update(packageType).set({ priceCents: p.priceCents, classes: p.classes, validityDays: p.validityDays, recommended: p.recommended, visible: true }).where(eq(packageType.key, p.key)).returning({ id: packageType.id });
    if (hechos.length === 0) throw new Error(`Escena de la compra: no está el paquete «${p.key}» de la carga.`);
  }
  // Un paquete de 8 clases que ya no se vende (`sinClasesNoSeVende`): no se ve ni se compra, pero sus alumnas lo tuvieron.
  const [ocho] = await db.select().from(packageType).where(eq(packageType.key, '8'));
  await db.insert(packageType).values({ ...ocho, id: randomUUID(), key: 'ocho-viejo', name: '8 clases (ya no se vende)', visible: false, recommended: false });
  const tipos = new Map((await db.select().from(packageType)).map((t) => [t.key, t]));
  const tipo = (key: string) => tipos.get(key)!;

  // 3. Mary Tere, con su foto (la del dibujo), en las clases de la escena.
  const [mary] = await db.select({ id: teamMember.id }).from(teamMember).where(eq(teamMember.name, 'Mary Tere'));
  if (!mary) throw new Error('Escena de la compra: no está la ficha de Mary Tere.');
  if (opts.foto) {
    const { diskStorage } = await import('../src/lib/photos/storage');
    const { storePhoto } = await import('../src/lib/photos/service');
    const { refreshStartupPublication } = await import('../src/lib/publish/startup');
    // Las coaches que salen en el Horario de atrás (el dibujo les pone cara a todas, también a las de la tarde): la foto del
    // dibujo de cada una (la de `docs/diseno/p3/_fuente/.cache`: retrato `p-` donde lo hay, si no el avatar `a-`).
    const RETRATOS: [string, string][] = [
      ['Mary Tere', 'p-mt'],
      ['Gaby', 'p-ga'],
      ['Andrea Silva Tappan', 'p-at'],
      ['Valeria de Santiago Ruiz', 'a-vs'],
      ['Vero', 'a-ve'],
    ];
    for (const [nombre, archivo] of RETRATOS) {
      const retrato = await sharp(readFileSync(`docs/diseno/p3/_fuente/.cache/${archivo}.webp`)).resize(1000, 1500, { fit: 'cover', position: 'top' }).jpeg({ quality: 92 }).toBuffer();
      const f = await storePhoto(db, diskStorage(), retrato, 'equipo', 'center', null);
      const hechas = await db.update(teamMember).set({ photoId: f.id }).where(eq(teamMember.name, nombre)).returning({ id: teamMember.id });
      if (hechas.length === 0) throw new Error(`Escena de la compra: no está la ficha de «${nombre}».`);
    }
    await refreshStartupPublication(db);
  }
  const equipo = { kind: 'equipo', id: mary.id } as const;
  const reformers = await db.select({ id: reformer.id, number: reformer.number }).from(reformer).where(eq(reformer.inUse, true)).orderBy(asc(reformer.number));
  const tres = reformers.find((r) => r.number === 3);
  if (!tres) throw new Error('Escena de la compra: no está el reformer 3.');
  const numero = (id: string) => reformers.find((r) => r.id === id)?.number ?? null;

  // 4. Las clases: las de las 10:00 que vienen, en orden (R11: la de la escena es la primera con el reformer 3 libre).
  const reglasReserva = await getBookingRules(db);
  const deLas10 = (await db
    .select({ id: classSession.id, startsAt: classSession.startsAt })
    .from(classSession)
    .where(and(gt(classSession.startsAt, m(5)), eq(classSession.status, 'programada')))
    .orderBy(asc(classSession.startsAt))).filter((c) => studioTime(c.startsAt) === '10:00' && c.startsAt.getTime() < R + 6 * 86_400_000 && !reservaCerrada(c.startsAt, ahora, reglasReserva));
  const libres = async (c: Clase) => freeReformers(db, c.id);
  const usadas = new Set<string>();
  type Libres = { id: string; number: number }[];
  /** La primera de las 10:00 sin usar que cumple; con `prefiere`, primero las que además lo cumplen (si no hay, cualquiera que cumpla). */
  const elegir = async (que: string, cumple: (l: Libres) => boolean, prefiere?: (l: Libres) => boolean): Promise<Clase> => {
    for (const pide of prefiere ? [(l: Libres) => cumple(l) && prefiere(l), cumple] : [cumple]) {
      for (const c of deLas10) {
        if (usadas.has(c.id)) continue;
        if (pide(await libres(c))) {
          usadas.add(c.id);
          await db.update(classSession).set({ coachId: mary.id }).where(eq(classSession.id, c.id));
          return c;
        }
      }
    }
    throw new Error(`Escena de la compra: no hay una clase de las 10:00 para «${que}» en los próximos 6 días.`);
  };
  const crearPropia = async (fecha: string, hora: string): Promise<Clase> => {
    let inicio = studioInstant(fecha, hora);
    while ((await db.select({ id: classSession.id }).from(classSession).where(eq(classSession.startsAt, inicio)).limit(1)).length > 0) inicio = new Date(inicio.getTime() + MIN);
    const [c] = await db.insert(classSession).values({ localDate: fecha, startsAt: inicio, durationMinutes: 50, coachId: mary.id }).returning({ id: classSession.id, startsAt: classSession.startsAt });
    return c;
  };
  const conTres = (l: { number: number }[]) => l.some((r) => r.number === 3);
  /** Lo que pide el dibujo de Elegir lugar: el 2, el 3 y el 4 libres (el 1 y el 5 los ocupa la escena). */
  const libresDelDibujo = (l: { number: number }[]) => [2, 3, 4].every((n) => l.some((r) => r.number === n));
  // `clase` (R11): la primera de las 10:00 sin ninguna reserva; si no hay, la primera con el 2, el 3 y el 4 libres. Con las
  // capturas (CAPTURAS=1, la Red) e2e-prepare ya reservó lugares en varias de las 10:00 antes de la escena: con «el 3 libre» a
  // secas salía una con el 2 tomado y, con el 1 y el 5 de la escena, en el teléfono quedaba llena (H-RED).
  const clase = await elegir('clase', libresDelDibujo, (l) => l.length === reformers.length);
  // Las demás, la siguiente con lugar (el reformer 3, si está libre: «pagada con reserva» lo prefiere). Las que se llenan, de
  // preferencia sin el 3 libre: las que lo tienen le sirven a `claseVence` y a `porPagarEnFila` (abajo).
  const clase2 = await elegir('clase2', (l) => l.length >= 1);
  const llena = await elegir('llena', (l) => l.length >= 1, (l) => !conTres(l));
  const llena2 = await elegir('llena2', (l) => l.length >= 1, (l) => !conTres(l));
  // La de «vence»: de pasado mañana en adelante, fuera de las de arriba (ni `clase` ni `clase2`, donde `pagadaConReserva` aparta
  // el 3), con el 2, el 3 y el 4 libres (si no hay, propia, abajo).
  let claseVence: Clase = clase2;
  for (const c of deLas10) {
    if (studioDate(c.startsAt) < addDays(hoy, 2) || usadas.has(c.id) || !libresDelDibujo(await libres(c))) continue;
    claseVence = c;
    usadas.add(c.id);
    await db.update(classSession).set({ coachId: mary.id }).where(eq(classSession.id, c.id));
    break;
  }
  // Sin otra de las 10:00 que sirva (si las de las 10:00 no alcanzan), `claseVence` es propia: de las 10:00 de un día sin clase a
  // esa hora, de nadie más. Las fotos de Elegir lugar de `vence`, `terminado` y `nunca` la usan: el 3 libre y el 1 y el 5 ocupados
  // (abajo), como el dibujo; ya no es `clase2`, donde `pagadaConReserva` aparta el 3.
  if (claseVence === clase2) {
    const dia = [2, 3, 4, 5].map((n) => addDays(hoy, n)).find((d) => !deLas10.some((c) => studioDate(c.startsAt) === d)) ?? addDays(hoy, 4);
    claseVence = await crearPropia(dia, '10:00');
  }
  // La que ya cerró (caso `cerro`): cerrada para reservar con la regla de verdad (`reservaCerrada`), de preferencia la de las
  // 10:00 de hoy, con Mary Tere como las demás. El horizonte solo arma clases que no han empezado: si la de las 10:00 de hoy
  // ya cerró y no está, se crea como las clases pasadas de e2e-prepare (sin horario, cerrada por el reloj si ya terminó). Si
  // aún no cierra (la siembra corre antes de las 10:00), la más reciente que ya cerró, de hoy o de antes.
  const cerradas = (await db
    .select({ id: classSession.id, startsAt: classSession.startsAt })
    .from(classSession)
    .where(and(lte(classSession.startsAt, new Date(R + reglasReserva.cierraMinutos * MIN)), eq(classSession.status, 'programada')))
    .orderBy(desc(classSession.startsAt))
    .limit(20)).filter((c) => reservaCerrada(c.startsAt, ahora, reglasReserva));
  const hoyALas10 = studioInstant(hoy, '10:00');
  let cerro: Clase | null = cerradas.find((c) => c.startsAt.getTime() === hoyALas10.getTime()) ?? null;
  if (!cerro && reservaCerrada(hoyALas10, ahora, reglasReserva)) {
    const termino = hoyALas10.getTime() + 50 * MIN <= R;
    const [row] = await db
      .insert(classSession)
      .values({ localDate: hoy, startsAt: hoyALas10, durationMinutes: 50, coachId: mary.id, closedAt: termino ? ahora : null })
      .returning({ id: classSession.id, startsAt: classSession.startsAt });
    cerro = row;
  }
  cerro ??= cerradas[0] ?? null;
  if (cerro) await db.update(classSession).set({ coachId: mary.id }).where(eq(classSession.id, cerro.id));
  else sinSembrar.push('`cerro`: no hay ninguna clase que ya cerró en la base y la de las 10:00 de hoy todavía no cierra.');
  // La de las e2e que apartan lugar: la primera de mañana en adelante que no sea de las 10:00 (las de las fotos), con dos
  // lugares (una por proyecto).
  let claseE2e: Clase | null = null;
  // Y la de las que ya traen su lugar (`e2ePagar` y `e2eVencer`, una por proyecto): otra, con cuatro lugares.
  let claseE2ePago: Clase | null = null;
  // Las de las que ya pagaron y su clase quedó pendiente (`e2eReservar` y `e2eTomar`, una por proyecto).
  let claseE2eReservar: Clase | null = null;
  let claseE2eTomar: Clase | null = null;
  // La de las entradas a la compra (`e2eEntradas`, una por proyecto): cuatro lugares, solo suya.
  let claseE2eEntradas: Clase | null = null;
  // Ninguna con lista de espera de otra prueba (e2e-prepare): un lugar que se suelta aquí le llegaría a esa alumna.
  const conLista = new Set((await db.select({ classId: waitlistEntry.classId }).from(waitlistEntry).where(inArray(waitlistEntry.status, ['esperando', 'ofrecida']))).map((w) => w.classId));
  for (const c of await db
    .select({ id: classSession.id, startsAt: classSession.startsAt })
    .from(classSession)
    .where(and(gt(classSession.startsAt, m(24 * 60)), eq(classSession.status, 'programada')))
    .orderBy(asc(classSession.startsAt))) {
    if (conLista.has(c.id) || studioTime(c.startsAt) === '10:00' || reservaCerrada(c.startsAt, ahora, reglasReserva)) continue;
    const lugares = (await libres(c)).length;
    if (!claseE2e && lugares >= 2) claseE2e = c;
    else if (!claseE2ePago && lugares >= 4) claseE2ePago = c;
    else if (!claseE2eReservar && lugares >= 4) claseE2eReservar = c;
    else if (!claseE2eTomar && lugares >= 2) claseE2eTomar = c;
    else if (!claseE2eEntradas && lugares >= 4) claseE2eEntradas = c;
    if (claseE2e && claseE2ePago && claseE2eReservar && claseE2eTomar && claseE2eEntradas) break;
  }
  if (!claseE2ePago) throw new Error('Escena de la compra: no hay una clase de mañana en adelante (fuera de las 10:00) con cuatro lugares para `e2ePagar` y `e2eVencer`.');
  if (!claseE2eReservar || !claseE2eTomar) throw new Error('Escena de la compra: no hay dos clases más de mañana en adelante (fuera de las 10:00) con lugar para `e2eReservar` y `e2eTomar`.');
  if (!claseE2eEntradas) throw new Error('Escena de la compra: no hay otra clase de mañana en adelante (fuera de las 10:00) con cuatro lugares para `e2eEntradas`.');
  if (!claseE2e) sinSembrar.push('`claseE2e`: no hay una clase de mañana en adelante (fuera de las 10:00) con dos lugares.');

  // 5. Las cuentas.
  const consentVersion = (await getLegalTexts(db)).permisoSalud.version;
  let celular = 0;
  // «Ya vino» (`hasTakenClass`): reservas tomadas de verdad en clases pasadas (de las 8:00, con Mary Tere), un lugar por
  // reserva; si la clase de ese día ya está llena, la del día anterior.
  const pasadas = new Map<string, { id: string; usados: Set<string> }>();
  const clasePasada = async (fecha: string): Promise<{ classId: string; reformerId: string }> => {
    for (let f = fecha; ; f = addDays(f, -1)) {
      let c = pasadas.get(f);
      if (!c) {
        // Un solo inicio por hora (`class_session_start_idx`): si la siembra de las pruebas ya tiene una clase ese día a las 8:00,
        // la de la escena empieza unos minutos después (08:01, 08:02…), no se junta con ella.
        let inicio = studioInstant(f, '08:00');
        while ((await db.select({ id: classSession.id }).from(classSession).where(eq(classSession.startsAt, inicio)).limit(1)).length > 0) inicio = new Date(inicio.getTime() + MIN);
        const [row] = await db.insert(classSession).values({ localDate: f, startsAt: inicio, durationMinutes: 50, coachId: mary.id, closedAt: ahora }).returning({ id: classSession.id });
        c = { id: row.id, usados: new Set() };
        pasadas.set(f, c);
      }
      const libre = reformers.find((r) => !c.usados.has(r.id));
      if (libre) {
        c.usados.add(libre.id);
        return { classId: c.id, reformerId: libre.id };
      }
    }
  };
  /** Una clase tomada el día `fecha` con el paquete `packageId` (su reserva y su movimiento, como al reservar). */
  const vinoCon = async (studentId: string, packageId: string, fecha: string) => {
    const lugar = await clasePasada(fecha);
    const [b] = await db.insert(booking).values({ studentId, ...lugar, packageId, status: 'tomada' }).returning({ id: booking.id });
    await db.insert(creditMovement).values({ packageId, studentId, delta: -1, reason: 'reserva', bookingId: b.id, actorKind: 'alumna', actorId: studentId, createdAt: studioInstant(addDays(fecha, -1), '12:00') });
  };
  /**
   * `vino`: `viejo` (lo de casi todas), una clase suelta de hace tres meses, tomada y ya vencida (no cambia su paquete de hoy
   * ni su lista de recibos, que sale de las ventas); `propio`, la tomó con su propio paquete y quien llama la pone
   * (`vinoCon`); `nunca`, ninguna (solo `nunca`: «¿Es tu primera vez?»).
   */
  const alumna = async (clave: string, c: Cuenta, vino: 'viejo' | 'propio' | 'nunca' = 'viejo'): Promise<string> => {
    const id = randomUUID();
    celular++;
    await db.insert(student).values({
      id,
      name: 'Sofía',
      lastName: 'Martínez',
      email: c.email,
      phone: `+52 998 31${String(celular).padStart(2, '0')} ${String(4000 + celular)}`,
      emailVerified: true,
      birthDate: '1995-03-14',
      termsAcceptedAt: m(-60 * 24 * 200),
      termsVersion: TERMS_VERSION,
      memberSince: delDibujo(hoy, '2026-08-03') < hoy ? delDibujo(hoy, '2026-08-03') : hoy,
      healthAskedAt: m(-60 * 24 * 200),
      passwordOfferedAt: m(-60 * 24 * 200),
    });
    await db.insert(studentHealth).values({ studentId: id, hasInjury: false, injury: '', pregnant: false, consentAt: m(-60 * 24 * 200), consentVersion });
    if (opts.cifrar) {
      await db.insert(studentAccount).values({ id: randomUUID(), accountId: id, providerId: 'credential', userId: id, password: await opts.cifrar(CONTRASENA_ESCENA_COMPRA) });
    }
    cuentas[clave] = { email: c.email, studentId: id, saleId: null, reformer: null, classId: null };
    if (vino === 'viejo') {
      // Con margen: caben 5 alumnas por día, así que sus clases van de hoy −90 para atrás. El paquete (30 días, hasta hoy −81)
      // empieza antes que todas.
      const inicio = addDays(hoy, -110);
      const pkg = await grantPackage(db, sistema, { studentId: id, typeKey: 'suelta', startsOn: inicio }, studioInstant(inicio, '12:00'));
      await vinoCon(id, pkg, addDays(hoy, -90));
    }
    return id;
  };
  const anotar = (clave: string, saleId: string, lugar?: { classId: string; reformerId: string }) => {
    cuentas[clave] = { ...cuentas[clave], saleId, classId: lugar?.classId ?? null, reformer: lugar ? numero(lugar.reformerId) : null };
  };
  const relleno = async (n: number) => {
    const id = randomUUID();
    await db.insert(student).values({ id, name: 'Relleno', lastName: `Compra ${n}`, email: `compra-relleno${n}@prueba.mx`, emailVerified: true, phone: `+52 998 319 ${String(5000 + n)}` });
    await grantPackage(db, sistema, { studentId: id, typeKey: '16' }, m(-60 * 24));
    return id;
  };
  let rellenos = 0;

  // 6. Los ayudantes de la compra, con los servicios de verdad.
  const ultimoPago = async (saleId: string) => (await db.select().from(payment).where(eq(payment.saleId, saleId)).orderBy(desc(payment.createdAt), desc(payment.id)).limit(1))[0];
  const comprar = async (clave: string, studentId: string, typeKey: string, now: Date, lugar?: { clase: Clase; reformerId: string }, conductor?: Conductor) => {
    const t = tipo(typeKey);
    const r = await empezarCompra(
      db,
      studentId,
      {
        ventaId: randomUUID(),
        typeId: t.id,
        vio: { priceCents: t.priceCents, classes: t.classes, validityDays: t.validityDays, ...(lugar && { startsAt: lugar.clase.startsAt.toISOString() }) },
        ...(lugar && { classId: lugar.clase.id, reformerId: lugar.reformerId }),
      },
      now,
      conductor ? { conductor } : {},
    );
    if (!r.ok) throw new Error(`Escena de la compra: la de «${clave}» no empezó (${r.motivo}).`);
    anotar(clave, r.saleId, lugar && { classId: lugar.clase.id, reformerId: lugar.reformerId });
    return r.saleId;
  };
  const accion = async (saleId: string, a: AccionSimulado, now: Date, avisoEn: Date = now, motivo?: MotivoRechazo) => {
    const p = await ultimoPago(saleId);
    if (!p?.providerRef) throw new Error(`Escena de la compra: la venta ${saleId} no tiene cobro abierto para «${a}».`);
    const enviar = async (cuerpo: string, encabezados: Headers) => (await recibirAviso(db, { proveedor: 'simulado', cuerpo, encabezados }, avisoEn)).status;
    const { avisos } = await accionSimulada(db, { ref: p.providerRef, accion: a, ...(motivo && { motivo }) }, enviar, now);
    if (avisos.some((s) => s !== 200)) throw new Error(`Escena de la compra: el aviso de «${a}» de la venta ${saleId} no entró (${avisos.join(', ')}).`);
  };
  const revisar = async (studentId: string, saleId: string, now: Date) => {
    await revisarCompra(db, studentId, saleId, now);
  };
  /** Un reformer libre: el que prefiere; si no, el de número más alto que no sea el 3 (el de la escena); si no, el que haya. */
  const libreEn = async (c: Clase, prefiere: number | null = 3) => {
    const l = await libres(c);
    const r = l.find((x) => x.number === prefiere) ?? l.filter((x) => x.number !== 3).at(-1) ?? l.at(-1);
    if (!r) throw new Error('Escena de la compra: la clase ya no tiene lugar.');
    return r.id;
  };
  /** Llena la clase con alumnas de relleno (las reserva Mary Tere) hasta dejar `dejar` reformers libres. */
  const llenar = async (c: Clase, dejar: number, now: Date) => {
    const l = await libres(c);
    const reservas: { studentId: string; bookingId: string }[] = [];
    for (const r of l.slice(0, Math.max(0, l.length - dejar))) {
      const sid = await relleno(++rellenos);
      const b = await book(db, equipo, { studentId: sid, classId: c.id, reformerId: r.id }, now);
      reservas.push({ studentId: sid, bookingId: b.bookingId });
    }
    return reservas;
  };
  // Ocupa esos reformers de `claseVence` con alumnas de relleno: quedan libres el 2 y el 4 y el 3 es de quien lo aparte.
  for (const n of [1, 5]) {
    const r = reformers.find((x) => x.number === n);
    if (!r || !(await libres(claseVence)).some((x) => x.id === r.id)) continue;
    await book(db, equipo, { studentId: await relleno(++rellenos), classId: claseVence.id, reformerId: r.id }, m(-65));
  }

  // 7. Los recibos del dibujo (parte p): después, con la venta de caja (abajo).
  const enDia = (fecha: string, hora = '12:00') => studioInstant(delDibujo(hoy, fecha), hora);
  // Las de recepción: una sola de recepción; y un recibo sustituido (venta rehecha) y uno cancelado (venta anulada).
  /** `forma`: efectivo, o con tarjeta en la terminal (con los últimos 4 del dibujo, 4242, para «Pagaste con»). */
  const ventaDeCaja = async (studentId: string, typeKey: string, now: Date, opciones: { conPaquete?: boolean; forma?: 'efectivo' | 'terminal' } = {}) =>
    inBookingTx(db, async (tx) => {
      const t = tipo(typeKey);
      const pkg = opciones.conPaquete === false ? null : await grantPackageTx(tx, sistema, { studentId, typeKey }, now);
      const saleId = randomUUID();
      await tx.insert(sale).values({ id: saleId, studentId, buyerName: null, channel: 'caja', status: 'pagada', listTotalCents: t.priceCents, discountCents: 0, totalCents: t.priceCents, cortesia: false, expiresAt: null, createdBy: null, createdAt: now, paidAt: now, migrated: false });
      await tx.insert(saleLine).values({ saleId, position: 1, kind: 'paquete', packageTypeId: t.id, name: t.name, classes: t.classes, validityDays: t.validityDays, isTrial: t.isTrial, listPriceCents: t.priceCents, discountCents: 0, totalCents: t.priceCents, cortesia: false, packageId: pkg?.id ?? null });
      const forma = opciones.forma ?? 'efectivo';
      const detail = forma === 'terminal' ? { marca: 'visa', ultimos4: '4242' } : null;
      const [p] = await tx.insert(payment).values({ saleId, method: forma, amountCents: t.priceCents, status: 'pagado', provider: null, providerRef: null, detail, excess: false, registeredBy: null, createdAt: now, paidAt: now }).returning({ id: payment.id });
      await tx.insert(cashMovement).values({ kind: 'cobro', method: forma, amountCents: t.priceCents, paymentId: p.id, refundId: null, saleId, note: null, cutId: null, createdBy: null, createdAt: now });
      const recibo = await emitirReciboPagoTx(tx, saleId, now);
      return { saleId, packageId: pkg?.id ?? null, paymentId: p.id, receiptId: recibo!.receiptId };
    });
  {
    // «Este pago sí se cobró» (R15, DIBUJO-r). La marca la escribe `cobroPagadoTx` en la rama del panel (a265222b): el pago
    // tardío de una compra cancelada, con otra suya ya pagada después de cancelarla, queda `pagado` con `excess`, la venta
    // sigue `cancelada` y va a «Por revisar» (`pago_de_mas`). Aquí esa última parte se siembra con las mismas filas; lo de
    // antes (A abierta, B la cancela, B pagada) pasa por el camino de verdad.
    const sid = await alumna('cobradaDeMas', ESCENA_COMPRA.cobradaDeMas, 'propio');
    // Las dos viejas, como en el dibujo (r-pag): de recepción, «1 oct · en el estudio» (8 clases, 8 de 8) y «12 sep · en el
    // estudio» (suelta, vencida). Después, en línea, la A y la B.
    await ventaDeCaja(sid, 'suelta', enDia('2026-09-12', '10:30'), { forma: 'terminal' });
    const v8 = await ventaDeCaja(sid, '8', enDia('2026-10-01', '18:15'), { forma: 'terminal' });
    // Un paquete entra en fila detrás del anterior: su clase cae el día que le toca empezar, no antes.
    const [empieza8] = await db.select({ startsOn: studentPackage.startsOn }).from(studentPackage).where(eq(studentPackage.id, v8.packageId!));
    await vinoCon(sid, v8.packageId!, addDays(empieza8.startsOn!, 2));
    await db.insert(creditMovement).values({ packageId: v8.packageId!, studentId: sid, delta: -7, reason: 'ajuste', actorKind: 'sistema', note: 'Escena de la compra: 8 de 8 tomadas', createdAt: enDia('2026-10-25') });
    // La B es también de 12 (DIBUJO-r, nota 9): con la A abierta y con tiempo, «empezar» la daría otra vez (la misma); por
    // eso la B empieza pasado el tiempo de la A (`minutosCobro`, 60), con la A todavía abierta: la cancela al empezar.
    const a = await comprar('cobradaDeMas', sid, '12', enDia('2026-11-30', '11:00'));
    const b = await comprar('cobradaDeMas', sid, '12', enDia('2026-11-30', '12:05'));
    await accion(b, 'pagar', enDia('2026-11-30', '12:07'));
    const [deA] = await db.select().from(payment).where(eq(payment.saleId, a));
    const [ventaA] = await db.select({ status: sale.status }).from(sale).where(eq(sale.id, a));
    if (ventaA?.status !== 'cancelada' || deA?.status !== 'vencido' || !deA.providerRef) {
      throw new Error(`Escena de la compra: la compra A de «cobradaDeMas» no quedó cancelada con su pago vencido (${ventaA?.status}, ${deA?.status}).`);
    }
    const llego = enDia('2026-11-30', '12:20');
    await db.transaction(async (tx) => {
      await tx.update(payment).set({ status: 'pagado', paidAt: llego, excess: true }).where(eq(payment.id, deA.id));
      await aRevisarTx(tx, { kind: 'pago_de_mas', paymentId: deA.id, saleId: a });
      await logAudit(tx, { actorId: null, action: 'venta.pago_de_mas', entity: 'venta', entityId: a, summary: `Llegó un pago de más de ${formatMXN(deA.amountCents)} de la escena de la compra` });
    });
    cuentas.cobradaDeMas.saleId = a;
    cuentas.cobradaDeMas.pagadaId = b;
  }

  {
    // «Te quedan 6», como `recep` del dibujo: una tomada y otra de ajuste.
    const sid = await alumna('reciboRecepcion', ESCENA_COMPRA.reciboRecepcion, 'propio');
    const v = await ventaDeCaja(sid, '8', enDia('2026-11-15', '18:30'));
    await vinoCon(sid, v.packageId!, delDibujo(hoy, '2026-11-17'));
    await db.insert(creditMovement).values({ packageId: v.packageId!, studentId: sid, delta: -1, reason: 'ajuste', actorKind: 'sistema', note: 'Escena de la compra: clases ya tomadas', createdAt: enDia('2026-11-20') });
    cuentas.reciboRecepcion.saleId = v.saleId;
  }
  /**
   * Las cuatro compras viejas de «varias» (parte p), lo más viejo primero; también van abajo en «conf» y «sinent». Devuelve la
   * de 16 clases.
   */
  const comprasViejas = async (sid: string) => {
    // En el estudio con tarjeta (4242): 16 clases del 3 ago, 6:40 PM, devuelta
    // entera a la tarjeta el 5 ago, 10:15 AM, con su paquete quitado (Anulado, «Te devolvimos $2,650.»); suelta del 12 sep
    // (Vencido); 8 clases del 1 oct, 8 de 8 (Terminado); 8 clases del 15 nov, 2 tomadas (Te quedan 6). Los folios los da la
    // base (su forma es la del ajuste, no la del ejemplo del dibujo).
    const v16 = await ventaDeCaja(sid, '16', enDia('2026-08-03', '18:40'), { forma: 'terminal' });
    const devuelta = enDia('2026-08-05', '10:15');
    await inBookingTx(db, async (tx) => {
      const [r] = await tx
        .insert(refund)
        .values({ saleId: v16.saleId, saleLineId: null, paymentId: null, method: 'terminal', amountCents: 265000, status: 'hecho', provider: null, providerRef: null, classesEffect: 'quitar_paquete', classesRemoved: 0, retryOf: null, note: 'Se lo devolvemos a su tarjeta', createdBy: null, createdAt: devuelta, doneAt: devuelta })
        .returning({ id: refund.id });
      await tx.insert(cashMovement).values({ kind: 'devolucion', method: 'terminal', amountCents: -265000, paymentId: null, refundId: r.id, saleId: v16.saleId, note: null, cutId: null, createdBy: null, createdAt: devuelta });
      await tx.update(studentPackage).set({ voidedAt: devuelta, voidedBy: 'gerencia', voidReason: 'Devolución' }).where(eq(studentPackage.id, v16.packageId!));
      await emitirReciboDevolucionTx(tx, r.id, devuelta);
    });
    await ventaDeCaja(sid, 'suelta', enDia('2026-09-12', '10:30'), { forma: 'terminal' });
    const v8b = await ventaDeCaja(sid, '8', enDia('2026-10-01', '18:15'), { forma: 'terminal' });
    await db.insert(creditMovement).values({ packageId: v8b.packageId!, studentId: sid, delta: -8, reason: 'ajuste', actorKind: 'sistema', note: 'Escena de la compra: 8 de 8 tomadas', createdAt: enDia('2026-10-25') });
    const v8 = await ventaDeCaja(sid, '8', enDia('2026-11-15', '19:05'), { forma: 'terminal' });
    await vinoCon(sid, v8.packageId!, delDibujo(hoy, '2026-11-17'));
    await db.insert(creditMovement).values({ packageId: v8.packageId!, studentId: sid, delta: -1, reason: 'ajuste', actorKind: 'sistema', note: 'Escena de la compra: clases ya tomadas', createdAt: enDia('2026-11-20') });
    return v16;
  };
  {
    // «varias»: las cuatro y, en línea, 12 clases del 30 nov, pagada a las 9:12 AM (En espera, detrás de la de 8).
    const sid = await alumna('recibos', ESCENA_COMPRA.recibos, 'propio');
    const v16 = await comprasViejas(sid);
    const v12 = await comprar('recibos', sid, '12', enDia('2026-11-30', '09:10'));
    await accion(v12, 'pagar', enDia('2026-11-30', '09:12'));
    cuentas.recibos = { ...cuentas.recibos, saleId: v16.saleId, classId: null, reformer: null, pagadaId: v12 };
  }
  {
    const sid = await alumna('recibosCambios', ESCENA_COMPRA.recibosCambios);
    // Sustituido (p-rec, sust): una venta de 12 clases · $2,100 rehecha (Rehacer, 3c) en otra de 12 clases, del 30 nov a las
    // 9:12 AM; el recibo viejo apunta al nuevo. El paquete va con la venta nueva (un paquete es de un solo renglón). El dinero
    // pasa con un traspaso, como lo hace Rehacer (spec 3, §11): el recibo nuevo no tiene texto aprobado para «Pagaste con»
    // (`RECIBO.forma`), así que la foto sale sin ese renglón y el dibujo lo trae con «Tarjeta terminada en 4242». Esa diferencia
    // no se tapa aquí: se le enseña al usuario (decide el 3c qué dirá un recibo rehecho).
    const vieja = await ventaDeCaja(sid, '12', enDia('2026-11-30', '09:00'), { conPaquete: false, forma: 'terminal' });
    const cuandoRehace = enDia('2026-11-30', '09:12');
    await inBookingTx(db, async (tx) => {
      const t = tipo('12');
      const pkg = await grantPackageTx(tx, sistema, { studentId: sid, typeKey: '12' }, cuandoRehace);
      const nueva = randomUUID();
      await tx.insert(sale).values({ id: nueva, studentId: sid, buyerName: null, channel: 'caja', status: 'pagada', listTotalCents: t.priceCents, discountCents: 0, totalCents: t.priceCents, cortesia: false, expiresAt: null, createdBy: null, createdAt: cuandoRehace, paidAt: cuandoRehace, migrated: false });
      await tx.insert(saleLine).values({ saleId: nueva, position: 1, kind: 'paquete', packageTypeId: t.id, name: t.name, classes: t.classes, validityDays: t.validityDays, isTrial: false, listPriceCents: t.priceCents, discountCents: 0, totalCents: t.priceCents, cortesia: false, packageId: pkg.id });
      await tx.insert(payment).values({ saleId: nueva, method: 'traspaso', amountCents: t.priceCents, status: 'pagado', provider: null, providerRef: null, excess: false, fromPaymentId: vieja.paymentId, originPaymentId: vieja.paymentId, registeredBy: null, createdAt: cuandoRehace, paidAt: cuandoRehace });
      await tx.update(sale).set({ status: 'anulada', voidedAt: cuandoRehace, voidedBy: 'gerencia', voidKind: 'rehecha', voidNote: 'Cambió la fecha de inicio', replacedBy: nueva }).where(eq(sale.id, vieja.saleId));
      const recibo = await emitirReciboPagoTx(tx, nueva, cuandoRehace);
      await tx.update(receipt).set({ status: 'sustituido', replacedBy: recibo!.receiptId }).where(eq(receipt.id, vieja.receiptId));
    });
    // Cancelado: una de suelta anulada (3c), con su paquete anulado y su recibo cancelado.
    const anulada = await ventaDeCaja(sid, 'suelta', enDia('2026-09-12', '19:00'));
    const cuandoAnula = enDia('2026-09-12', '19:20');
    await inBookingTx(db, async (tx) => {
      await tx.update(sale).set({ status: 'anulada', voidedAt: cuandoAnula, voidedBy: 'gerencia', voidKind: 'anulada', voidNote: 'Se cobró dos veces' }).where(eq(sale.id, anulada.saleId));
      await tx.update(studentPackage).set({ voidedAt: cuandoAnula, voidedBy: 'gerencia', voidReason: 'Venta anulada' }).where(eq(studentPackage.id, anulada.packageId!));
      await cancelarReciboTx(tx, anulada.receiptId);
    });
    cuentas.recibosCambios.saleId = vieja.saleId;
  }

  // 8. Los cuatro casos de la compra, por proyecto.
  for (const p of PROYECTOS) {
    // terminado: 8 clases del 15 nov, las 8 tomadas.
    {
      const sid = await alumna(`terminado-${p}`, ESCENA_COMPRA.terminado(p), 'propio');
      const empieza = delDibujo(hoy, '2026-11-15');
      const pkg = await grantPackage(db, sistema, { studentId: sid, typeKey: '8', startsOn: empieza }, studioInstant(empieza, '12:00'));
      await vinoCon(sid, pkg, addDays(empieza, 2));
      await db.insert(creditMovement).values({ packageId: pkg, studentId: sid, delta: -7, reason: 'ajuste', actorKind: 'sistema', note: 'Escena de la compra: 8 de 8 tomadas', createdAt: m(-60 * 24) });
    }
    // nunca: nada.
    await alumna(`nunca-${p}`, ESCENA_COMPRA.nunca(p), 'nunca');
    // vence: su paquete vence el día antes de `claseVence`.
    {
      const sid = await alumna(`vence-${p}`, ESCENA_COMPRA.vence(p), 'propio');
      const vence = addDays(studioDate(claseVence.startsAt), -1);
      const empieza = addDays(vence, -29);
      const pkg = await grantPackage(db, sistema, { studentId: sid, typeKey: '8', startsOn: empieza }, studioInstant(empieza, '12:00'));
      await db.update(studentPackage).set({ expiresOn: vence }).where(eq(studentPackage.id, pkg));
      await vinoCon(sid, pkg, addDays(empieza, 1));
      await db.insert(creditMovement).values({ packageId: pkg, studentId: sid, delta: -4, reason: 'ajuste', actorKind: 'sistema', note: 'Escena de la compra: clases ya tomadas', createdAt: m(-60 * 24) });
    }
    // vigente: 12 clases, 10 de 12.
    {
      const sid = await alumna(`vigente-${p}`, ESCENA_COMPRA.vigente(p), 'propio');
      const pkg = await grantPackage(db, sistema, { studentId: sid, typeKey: '12', startsOn: addDays(hoy, -15) }, m(-60 * 24 * 15));
      await db.update(studentPackage).set({ expiresOn: addDays(hoy, 15) }).where(eq(studentPackage.id, pkg));
      await vinoCon(sid, pkg, addDays(hoy, -14));
      await db.insert(creditMovement).values({ packageId: pkg, studentId: sid, delta: -1, reason: 'ajuste', actorKind: 'sistema', note: 'Escena de la compra: clases ya tomadas', createdAt: m(-60 * 24) });
      // «Tu camino · 10 clases» (n-c-hor): diez tomadas en total, las otras nueve con un paquete de 16 anterior (ya vencido).
      const antes = addDays(hoy, -80);
      const viejo = await grantPackage(db, sistema, { studentId: sid, typeKey: '16', startsOn: antes }, studioInstant(antes, '12:00'));
      for (let i = 1; i <= 9; i++) await vinoCon(sid, viejo, addDays(antes, i));
      await db.insert(creditMovement).values({ packageId: viejo, studentId: sid, delta: -7, reason: 'ajuste', actorKind: 'sistema', note: 'Escena de la compra: 16 de 16 tomadas', createdAt: m(-60 * 24 * 30) });
    }
  }

  // 9. Las compras, en el orden de su hora (cada servicio con su `now`).
  // R−100: «cerrada»: su venta vence a los 60 minutos y el reloj de pagos la cierra a las R−37 (consulta, cancela su cobro).
  // Va primero: esa vuelta del reloj no debe encontrar las demás.
  {
    const sid = await alumna('cerrada', ESCENA_COMPRA.cerrada);
    await comprar('cerrada', sid, '12', m(-100));
    for (const p of PROYECTOS) await comprar(`e2eCerrada-${p}`, await alumna(`e2eCerrada-${p}`, ESCENA_COMPRA.e2eCerrada(p)), '12', m(-100));
    await runPagosTick(db, m(-37));
  }
  // R−60: tres lugares que vencen por tiempo a las R−40 y se cierran a las R−37 (pasada la gracia de 2 minutos).
  const sReservar = await alumna('pagadaReservar', ESCENA_COMPRA.pagadaReservar);
  const sElegir = await alumna('pagadaElegirOtra', ESCENA_COMPRA.pagadaElegirOtra);
  const sTomar = await alumna('pagadaTomarMiLugar', ESCENA_COMPRA.pagadaTomarMiLugar);
  await llenar(llena, 1, m(-65));
  const rellenasLlena2 = await llenar(llena2, 1, m(-65));
  // En `clase2` (no en `clase`): ahí quedan las de «Se acabó el tiempo» y la de por pagar con lugar, que ocupan los cinco lugares.
  const vReservar = await comprar('pagadaReservar', sReservar, '12', m(-60), { clase: clase2, reformerId: await libreEn(clase2, null) });
  const vElegir = await comprar('pagadaElegirOtra', sElegir, '12', m(-60), { clase: llena, reformerId: await libreEn(llena, null) });
  const vTomar = await comprar('pagadaTomarMiLugar', sTomar, '12', m(-60), { clase: llena2, reformerId: await libreEn(llena2, null) });
  for (const [s, v] of [[sReservar, vReservar], [sElegir, vElegir], [sTomar, vTomar]] as const) await revisar(s, v, m(-37));
  // `llena2` se llena otra vez (una de relleno toma el lugar que se soltó).
  rellenasLlena2.push(...(await llenar(llena2, 0, m(-36))));
  // R−35: «perdió el lugar» aparta el último lugar de `llena` (vence a las R−15).
  const sPerdio = await alumna('pagadaPerdioLugar', ESCENA_COMPRA.pagadaPerdioLugar);
  const vPerdio = await comprar('pagadaPerdioLugar', sPerdio, '12', m(-35), { clase: llena, reformerId: await libreEn(llena, null) });
  // R−20: las tres de R−60 pagan tarde (después de que su lugar se cerró, antes de que venza su venta): solo el paquete.
  for (const v of [vReservar, vElegir, vTomar]) await accion(v, 'pagar', m(-20));
  // «Por pagar, perdió el lugar» aparta en `clase` (otro que el 3) a las R−23 (vence a las R−3).
  const sPorPagarPerdio = await alumna('porPagarPerdioTiempo', ESCENA_COMPRA.porPagarPerdioTiempo);
  const vPorPagarPerdio = await comprar('porPagarPerdioTiempo', sPorPagarPerdio, '12', m(-23), { clase, reformerId: await libreEn(clase, null) });
  // R−12: el lugar de «perdió el lugar» se cierra por tiempo; R−11, una de relleno toma el de `llena`.
  await revisar(sPerdio, vPerdio, m(-12));
  await llenar(llena, 0, m(-11));
  // «Perdió el lugar»: pagó a las R−16 (con su lugar todavía apartado) y el aviso llega a las R−10, con `llena` ya llena.
  await accion(vPerdio, 'pagar', m(-16), m(-10));
  // «Tomar mi lugar»: se anota en la lista de `llena2` (ya tiene sus 12 clases) y una de relleno cancela: la oferta es suya.
  await joinWaitlist(db, { kind: 'alumna', id: sTomar }, { studentId: sTomar, classId: llena2.id }, m(-5));
  const deRelleno = rellenasLlena2[0];
  await cancelBooking(db, equipo, { studentId: deRelleno.studentId, bookingId: deRelleno.bookingId }, m(-3));
  const ofertas = await db.select({ id: waitlistEntry.id }).from(waitlistEntry).where(and(eq(waitlistEntry.studentId, sTomar), eq(waitlistEntry.status, 'ofrecida')));
  if (ofertas.length !== 1) throw new Error('Escena de la compra: a «tomar mi lugar» no le llegó la oferta de la lista de espera.');
  // R: el lugar de «por pagar, perdió el lugar» se cierra por tiempo (venció a las R−3, la gracia acabó a las R−1).
  await revisar(sPorPagarPerdio, vPorPagarPerdio, ahora);

  // Las e2e de la clase pendiente, por el mismo camino que `pagadaReservar` y `pagadaTomarMiLugar`, en sus propias clases:
  // su lugar venció a las R−40 y se cerró a las R−37, pagaron a las R−20 y a las de la lista les llega su oferta a las R−3.
  {
    const rellenas = await llenar(claseE2eTomar, PROYECTOS.length, m(-65));
    const tardias: { k: 'e2eReservar' | 'e2eTomar'; sid: string; v: string }[] = [];
    for (const p of PROYECTOS) {
      for (const [k, c] of [['e2eReservar', claseE2eReservar], ['e2eTomar', claseE2eTomar]] as const) {
        const sid = await alumna(`${k}-${p}`, ESCENA_COMPRA[k](p));
        tardias.push({ k, sid, v: await comprar(`${k}-${p}`, sid, '12', m(-60), { clase: c, reformerId: await libreEn(c, null) }) });
      }
    }
    for (const t of tardias) await revisar(t.sid, t.v, m(-37));
    rellenas.push(...(await llenar(claseE2eTomar, 0, m(-36))));
    for (const t of tardias) await accion(t.v, 'pagar', m(-20));
    const enLista = tardias.filter((t) => t.k === 'e2eTomar');
    for (const t of enLista) await joinWaitlist(db, { kind: 'alumna', id: t.sid }, { studentId: t.sid, classId: claseE2eTomar.id }, m(-5));
    for (const r of rellenas.slice(0, enLista.length)) await cancelBooking(db, equipo, { studentId: r.studentId, bookingId: r.bookingId }, m(-3));
    const suyas = await db.select({ id: waitlistEntry.id }).from(waitlistEntry).where(and(inArray(waitlistEntry.studentId, enLista.map((t) => t.sid)), eq(waitlistEntry.status, 'ofrecida')));
    if (suyas.length !== enLista.length) throw new Error('Escena de la compra: a `e2eTomar` no le llegó su oferta de la lista de espera.');
  }
  let pendientesPropias: { clasePagadaCancelada: Clase; clasePagadaMovida: Clase } | undefined;
  // Las dos con su reserva hecha y la clase ya sin darse o ya dada. Sus clases son propias, a una hora fuera del horario
  // (1:05 PM): ni la cancelada ni la pasada salen en el Horario, y ninguna alumna de otra prueba está en ellas.
  {
    const propia = async (fecha: string, hora = '13:05'): Promise<Clase> => {
      const [c] = await db.insert(classSession).values({ localDate: fecha, startsAt: studioInstant(fecha, hora), durationMinutes: 50, coachId: mary.id }).returning({ id: classSession.id, startsAt: classSession.startsAt });
      return c;
    };
    const conReserva = async (k: 'e2eHechaCancelada' | 'e2eHechaPasada', c: Clase, compra: Date, pago: Date) => {
      for (const p of PROYECTOS) {
        const sid = await alumna(`${k}-${p}`, ESCENA_COMPRA[k](p));
        await accion(await comprar(`${k}-${p}`, sid, '12', compra, { clase: c, reformerId: await libreEn(c, null) }), 'pagar', pago);
      }
    };
    const cancelada = await propia(addDays(hoy, 2));
    await conReserva('e2eHechaCancelada', cancelada, m(-10), m(-9));
    await cancelClass(db, sistema, { classId: cancelada.id, reason: 'Se descompuso el aire' }, m(-4));
    const pasada = await propia(addDays(hoy, -1));
    await conReserva('e2eHechaPasada', pasada, m(-60 * 48), m(-60 * 48 + 1));
    // Ya terminó: como la deja el reloj (`closeFinishedClasses`, que aquí cerraría también las de otras pruebas).
    const termino = new Date(pasada.startsAt.getTime() + 60 * MIN);
    await db.update(booking).set({ status: 'tomada', updatedAt: termino }).where(and(eq(booking.classId, pasada.id), eq(booking.status, 'reservada')));
    await db.update(classSession).set({ closedAt: termino }).where(eq(classSession.id, pasada.id));
    // R26: compró con su lugar (vence a los `MINUTOS_LUGAR` minutos), el estudio canceló o movió la clase con el lugar todavía
    // apartado (la clase suelta el lugar con su motivo) y pagó después: el servidor la deja «pagada, clase pendiente». Cada una
    // en su clase propia (hoy + 3 y hoy + 4 a las 1:05 PM; la movida pasa a las 3:05 PM), de nadie más.
    const clasePagadaCancelada = await propia(addDays(hoy, 3));
    const clasePagadaMovida = await propia(addDays(hoy, 4));
    const sCancelada = await alumna('pagadaCancelada', ESCENA_COMPRA.pagadaCancelada);
    const sMovida = await alumna('pagadaMovida', ESCENA_COMPRA.pagadaMovida);
    const vCancelada = await comprar('pagadaCancelada', sCancelada, '12', m(-8), { clase: clasePagadaCancelada, reformerId: await libreEn(clasePagadaCancelada, null) });
    const vMovida = await comprar('pagadaMovida', sMovida, '12', m(-8), { clase: clasePagadaMovida, reformerId: await libreEn(clasePagadaMovida, null) });
    await cancelClass(db, sistema, { classId: clasePagadaCancelada.id, reason: 'Se descompuso el aire' }, m(-5));
    await moveClass(db, sistema, { classId: clasePagadaMovida.id, time: '15:05' }, m(-5));
    for (const v of [vCancelada, vMovida]) await accion(v, 'pagar', m(-3));
    pendientesPropias = { clasePagadaCancelada, clasePagadaMovida };
  }

  // R−8 a R: las que siguen abiertas y las pagadas.
  {
    const sid = await alumna('porPagarConLugar', ESCENA_COMPRA.porPagarConLugar);
    await comprar('porPagarConLugar', sid, '12', ahora, { clase, reformerId: tres.id });
  }
  // Las de la tabla de fotos que el dibujo trae con clase: dos clases propias de cinco lugares (2:05 y 2:35 PM de hoy + 5).
  // Fuera del día de `clase` (el de las fotos del Horario): con la Red, `clase` puede caer en hoy + 5; entonces, hoy + 6.
  const diaFoto = [5, 6].map((n) => addDays(hoy, n)).find((d) => d !== studioDate(clase.startsAt))!;
  const cFotoA = await crearPropia(diaFoto, '14:05');
  const cFotoB = await crearPropia(diaFoto, '14:35');
  const conLugar = async (c: Clase) => ({ clase: c, reformerId: await libreEn(c, null) });
  // Las fotos de Pago que el dibujo trae a las 10:00 con Mary Tere (o-pasa, o-pago «fuera»): aquí nace la cuenta, en su
  // orden (su celular no cambia), y la compra va al final, cuando ya se sabe qué clases de las 10:00 quedan libres.
  type Lugar = { clase: Clase; reformerId: string };
  const pagoDelDibujo: { clave: string; comprar: (lugar: Lugar) => Promise<void> }[] = [];
  await comprar('porPagarSinLugar', await alumna('porPagarSinLugar', ESCENA_COMPRA.porPagarSinLugar), '12', ahora);
  {
    const sid = await alumna('irAPagar', ESCENA_COMPRA.irAPagar);
    pagoDelDibujo.push({
      clave: 'irAPagar',
      comprar: async (lugar) => {
        const v = await comprar('irAPagar', sid, '12', ahora, lugar);
        await marcarSimuladoRedirigido(db, (await ultimoPago(v)).providerRef!);
      },
    });
  }
  {
    const sid = await alumna('confirmando', ESCENA_COMPRA.confirmando);
    // El Reformer 3, el de su dibujo (o-pasa, conf).
    const v = await comprar('confirmando', sid, '12', m(-2), { clase: cFotoA, reformerId: await libreEn(cFotoA, 3) });
    await accion(v, 'en_proceso', m(-1));
  }
  {
    const sid = await alumna('recibosConf', ESCENA_COMPRA.recibosConf, 'propio');
    await comprasViejas(sid);
    const v = await comprar('recibosConf', sid, '12', m(-2));
    await accion(v, 'en_proceso', m(-1));
  }
  {
    // La pasarela no responde al abrir el cobro: el pago se queda sin referencia («No se abrió el pago»).
    const sid = await alumna('sinAbrir', ESCENA_COMPRA.sinAbrir);
    const real = conductorParaCobrar(db);
    if (!real) throw new Error('Escena de la compra: no hay conductor para cobrar.');
    const lento: Conductor = { ...real, crearCobro: async () => { throw new PasarelaLentaError(8000); } };
    pagoDelDibujo.push({ clave: 'sinAbrir', comprar: async (lugar) => void (await comprar('sinAbrir', sid, '12', m(-1), lugar, lento)) });
  }
  for (const motivo of MOTIVOS) {
    const clave = `noPaso${motivo[0].toUpperCase()}${motivo.slice(1)}` as keyof typeof ESCENA_COMPRA;
    const sid = await alumna(clave, ESCENA_COMPRA[clave] as Cuenta);
    pagoDelDibujo.push({
      clave,
      comprar: async (lugar) => {
        const v = await comprar(clave, sid, '12', m(-3), lugar);
        await accion(v, 'rechazar_intento', m(-2), m(-2), motivo);
      },
    });
  }
  {
    const sid = await alumna('muchosIntentos', ESCENA_COMPRA.muchosIntentos);
    pagoDelDibujo.push({
      clave: 'muchosIntentos',
      comprar: async (lugar) => {
        const v = await comprar('muchosIntentos', sid, '12', m(-8), lugar);
        for (let i = 0; i < 5; i++) await accion(v, 'rechazar_intento', m(-7 + i), m(-7 + i), 'fondos');
      },
    });
  }
  {
    const sid = await alumna('pagadaSinClase', ESCENA_COMPRA.pagadaSinClase);
    const v = await comprar('pagadaSinClase', sid, '12', m(-3));
    await accion(v, 'pagar', m(-2));
  }
  for (const [clave, typeKey] of [['pagadaIlimitado', 'ilimitado'], ['pagadaSuelta', 'suelta']] as const) {
    const sid = await alumna(clave, ESCENA_COMPRA[clave]);
    await accion(await comprar(clave, sid, typeKey, m(-3)), 'pagar', m(-2));
  }
  {
    const sid = await alumna('pagadaConReserva', ESCENA_COMPRA.pagadaConReserva);
    const v = await comprar('pagadaConReserva', sid, '12', m(-3), { clase: clase2, reformerId: await libreEn(clase2) });
    await accion(v, 'pagar', m(-2));
  }
  {
    // Anulada: pagada y anulada por el estudio (3c): la venta, su paquete y su recibo.
    const sid = await alumna('anulada', ESCENA_COMPRA.anulada);
    const v = await comprar('anulada', sid, '12', m(-4));
    await accion(v, 'pagar', m(-3));
    await inBookingTx(db, async (tx) => {
      await tx.update(sale).set({ status: 'anulada', voidedAt: m(-2), voidedBy: 'gerencia', voidKind: 'anulada', voidNote: 'Se cobró por error' }).where(eq(sale.id, v));
      const [l] = await tx.select({ packageId: saleLine.packageId }).from(saleLine).where(eq(saleLine.saleId, v));
      if (l?.packageId) await tx.update(studentPackage).set({ voidedAt: m(-2), voidedBy: 'gerencia', voidReason: 'Venta anulada' }).where(eq(studentPackage.id, l.packageId));
      const [r] = await tx.select({ id: receipt.id }).from(receipt).where(and(eq(receipt.saleId, v), eq(receipt.status, 'vigente')));
      if (r) await cancelarReciboTx(tx, r.id);
    });
  }
  /**
   * «Pagó y falta entregar» con lo que dibuja el dibujo: 12 clases · $2,100 (la clase muestra no se vende en línea). El único
   * renglón que la pasarela deja sin entregar es el de muestra (`entregarVentaTx`: la alumna ya la tomó), así que la venta se
   * escribe como la dejaría `empezarCompra` (que no deja empezar la muestra, `muestra_en_estudio`) y su renglón lleva la copia
   * del paquete de 12 con la marca de muestra: lo que se ve es «12 clases · $2,100», y la entrega lo trata como muestra ya
   * tomada. El pago va por el camino de verdad (pago pendiente, cobro del simulado, su aviso firmado, la entrega que anota
   * el detalle y deja «Tu pago sí pasó»).
   */
  const muestraSinEntregar = async (clave: string, sid: string, now: Date) => {
    const t0 = new Date(now.getTime() - MIN);
    await grantPackage(db, sistema, { studentId: sid, typeKey: 'muestra', startsOn: addDays(hoy, -40) }, m(-60 * 24 * 40));
    const t = tipo('12');
    const saleId = randomUUID();
    // La venta y su renglón en una transacción: la base revisa al confirmar que la venta tenga renglones.
    await db.transaction(async (tx) => {
      await tx.insert(sale).values({ id: saleId, studentId: sid, buyerName: null, channel: 'en_linea', status: 'abierta', listTotalCents: t.priceCents, discountCents: 0, totalCents: t.priceCents, cortesia: false, expiresAt: new Date(t0.getTime() + MINUTOS_COBRO * MIN), createdBy: null, createdAt: t0, closedAt: null, migrated: false, classId: null, reformerId: null, termsVersion: TERMS_VERSION });
      await tx.insert(saleLine).values({ saleId, position: 1, kind: 'paquete', packageTypeId: t.id, name: t.name, classes: t.classes, validityDays: t.validityDays, isTrial: true, listPriceCents: t.priceCents, discountCents: 0, totalCents: t.priceCents, cortesia: false });
    });
    const { paymentId } = await inBookingTx(db, (tx) => nuevoPagoPendienteTx(tx, { saleId, method: 'en_linea', proveedor: 'simulado' }, t0));
    await pedirCobro(db, paymentId, t0, { volverA: direccionDeCompra(saleId) });
    await accion(saleId, 'pagar', now);
    anotar(clave, saleId);
    return saleId;
  };
  {
    // Ya había tomado su clase muestra (sin la suelta de `viejo`): lo que la pasarela deja sin entregar.
    const sid = await alumna('sinEntregar', ESCENA_COMPRA.sinEntregar, 'propio');
    await muestraSinEntregar('sinEntregar', sid, m(-2));
  }
  {
    // «Pagado sin entregar» arriba de sus compras viejas, con la fecha del dibujo (30 nov, 9:12 AM).
    const sid = await alumna('recibosSinEnt', ESCENA_COMPRA.recibosSinEnt, 'propio');
    await comprasViejas(sid);
    await muestraSinEntregar('recibosSinEnt', sid, enDia('2026-11-30', '09:12'));
  }

  // 10. Las e2e: cuentas limpias (una compra cada una), salvo las que ya traen la suya abierta: las dos de «Ir a pagar», la
  // que solo sale, la que no contesta y las dos con lugar. `e2ePagar`, recién empezada (su lugar aguanta `MINUTOS_LUGAR`). `e2eVencer`, de hace un minuto más que
  // `minutosCobro`: su lugar y su compra ya pasaron de su hora en el servidor, a cualquier hora que corra la prueba, y siguen
  // abiertos porque los relojes no corren en las pruebas (así quedan entre su cero y la vuelta del reloj).
  for (const p of PROYECTOS) {
    for (const k of ['e2eRechazo', 'e2eElige', 'e2eLlena', 'e2eAjeno', 'e2eContinuar', 'e2eEntradas'] as const) await alumna(`${k}-${p}`, ESCENA_COMPRA[k](p));
    // `e2eAjeno` mira Elegir lugar desde `compra-entradas` sin la hoja de «se acabaron tus clases» encima: ya la vio (como quien
    // ya sabe que no tiene clases). El aviso se compara con la hora en que la base escribió su paquete (la de verdad, no la de la
    // siembra), así que se anota una hora adelante. Su clase suelta vieja sigue ahí y no cambia nada más.
    await alumna(`e2ePrimera-${p}`, ESCENA_COMPRA.e2ePrimera(p), 'nunca');
    await db.update(student).set({ noClassesNoticeAt: new Date(Math.max(Date.now(), R) + 60 * MIN) }).where(eq(student.id, cuentas[`e2eAjeno-${p}`].studentId));
    for (const [k, now] of [['e2eVencer', m(-(MINUTOS_COBRO + 1))], ['e2ePagar', ahora]] as const) {
      const sid = await alumna(`${k}-${p}`, ESCENA_COMPRA[k](p));
      await comprar(`${k}-${p}`, sid, '12', now, { clase: claseE2ePago, reformerId: await libreEn(claseE2ePago, null) });
    }
    {
      const sid = await alumna(`e2eRecibos-${p}`, ESCENA_COMPRA.e2eRecibos(p));
      const v = await comprar(`e2eRecibos-${p}`, sid, '12', m(-6));
      await accion(v, 'pagar', m(-5));
    }
    // N3: sus paquetes cuentan desde `hoy` (aguantan cualquier hora y día): el terminado empezó hace 12 días (13 la de computadora,
    // para no compartir clase pasada) y el vencido hace 40 (30 días de vigencia: venció hace 10), cada uno con su primera clase
    // tomada de verdad (`vinoCon`). Ninguna ha visto el aviso (`noClassesNoticeAt` nulo), así que la hoja sale al abrir la clase.
    {
      const desde = addDays(hoy, p === 'telefono' ? -12 : -13);
      const sid = await alumna(`e2eSinClases-${p}`, ESCENA_COMPRA.e2eSinClases(p), 'propio');
      const pkg = await grantPackage(db, sistema, { studentId: sid, typeKey: '8', startsOn: desde }, studioInstant(desde, '12:00'));
      await vinoCon(sid, pkg, addDays(desde, 1));
      await db.insert(creditMovement).values({ packageId: pkg, studentId: sid, delta: -7, reason: 'ajuste', actorKind: 'sistema', note: 'Escena de la compra: 8 de 8 tomadas', createdAt: m(-60 * 24) });
    }
    {
      const desde = addDays(hoy, p === 'telefono' ? -40 : -41);
      const sid = await alumna(`e2eVencido-${p}`, ESCENA_COMPRA.e2eVencido(p), 'propio');
      const pkg = await grantPackage(db, sistema, { studentId: sid, typeKey: '8', startsOn: desde }, studioInstant(desde, '12:00'));
      await vinoCon(sid, pkg, addDays(desde, 1));
    }
    {
      // R25: 12 clases pagadas en línea hace 20 días (a las 12:00) y las 12 tomadas, una por día después de empezar el paquete,
      // con sus reservas y movimientos como al reservar (`vinoCon`): el paquete se acabó sin vencer.
      const sid = await alumna(`e2eVieja-${p}`, ESCENA_COMPRA.e2eVieja(p), 'propio');
      const v = await comprar(`e2eVieja-${p}`, sid, '12', studioInstant(addDays(hoy, -20), '12:00'));
      await accion(v, 'pagar', studioInstant(addDays(hoy, -20), '12:01'));
      const [pkg] = await db.select({ id: studentPackage.id, startsOn: studentPackage.startsOn }).from(studentPackage).where(eq(studentPackage.studentId, sid));
      if (!pkg) throw new Error('Escena de la compra: `e2eVieja` no recibió su paquete.');
      for (let i = 1; i <= 12; i++) await vinoCon(sid, pkg.id, addDays(pkg.startsOn!, i));
    }
    for (const k of ['e2eRedirigido', 'e2eVuelta', 'e2eSalidas', 'e2eMudo'] as const) {
      const v = await comprar(`${k}-${p}`, await alumna(`${k}-${p}`, ESCENA_COMPRA[k](p)), '12', ahora);
      if (k === 'e2eRedirigido' || k === 'e2eVuelta') await marcarSimuladoRedirigido(db, (await ultimoPago(v)).providerRef!);
      if (k === 'e2eMudo') await accion(v, 'no_contestar', ahora);
    }
  }

  // 11. Los avisos de la compra (p-avi): uno por foto, nuevo y ya enviado, a la hora del dibujo (`AV` de mas-3e-p.js), con
  // el resto de la bandeja del dibujo (crítica 1, `listaM` de mas-3e-m.js): «El estudio cambió tu reserva» nuevo hace 2 h; ya
  // vistos, «Tu clase es hoy» y «El estudio canceló tu clase». Sus textos, los del dibujo, como las capturas del 2e-avisos.
  const hace = (min: number) => new Date(R - min * MIN);
  const enviado = { claimedAt: ahora, deliveredAt: ahora };
  const bandeja = async (sid: string, aviso: Notice, minutos: number) => {
    // `sinEnt` ya trae el suyo (lo deja la entrega): se le pone la hora del dibujo.
    await db
      .insert(studentNotification)
      .values({ studentId: sid, ...aviso, createdAt: hace(minutos), readAt: null, ...enviado })
      .onConflictDoUpdate({ target: [studentNotification.studentId, studentNotification.dedupeKey], set: { createdAt: hace(minutos), readAt: null, ...enviado } });
    const fila = (k: string, kind: string, title: string, body: string, min: number, visto: boolean) => ({ studentId: sid, kind, title, body, href: '/mis-clases', dedupeKey: `e2e:compra-avisos:${k}`, createdAt: hace(min), readAt: visto ? ahora : null, ...enviado });
    // El texto que genera el servidor (R30): «Ahora es el jue 17 dic · 7:00 PM con Andrea, en el reformer 4.»
    const cambio = notices.reservaCambiada('escena', { when: 'Jue 17 dic · 7:00 PM', time: '19:00', coach: 'Andrea' }, 4, ahora);
    await db.insert(studentNotification).values([
      fila('cambio', cambio.kind, cambio.title, cambio.body, 120, false),
      fila('recordatorio', 'recordatorio', 'Tu clase es hoy', '10:00 AM con Gaby · Reformer 3', 60 * 4, true),
      fila('cancelada', 'clase_cancelada', 'El estudio canceló tu clase', 'Vie 11, 6:00 PM. Tu clase regresó a tu paquete', 60 * 24 * 6, true),
    ]);
  };
  for (const p of PROYECTOS) {
    {
      const sid = await alumna(`avisosLista-${p}`, ESCENA_COMPRA.avisosLista(p));
      const v = await comprar(`avisosLista-${p}`, sid, '12', m(-9));
      await accion(v, 'pagar', m(-7));
      await bandeja(sid, notices.compraLista(v, 12), 5);
    }
    {
      const sid = await alumna(`avisosSinLugar-${p}`, ESCENA_COMPRA.avisosSinLugar(p));
      const v = await comprar(`avisosSinLugar-${p}`, sid, '12', m(-4));
      await accion(v, 'pagar', m(-2));
      await bandeja(sid, notices.compraSinLugar(v), 1);
    }
    {
      const sid = await alumna(`avisosSinEnt-${p}`, ESCENA_COMPRA.avisosSinEnt(p), 'propio');
      const v = await muestraSinEntregar(`avisosSinEnt-${p}`, sid, m(-2));
      await bandeja(sid, notices.compraSinEntregar(v), 1);
    }
  }

  // Los estados de Pago con clase que faltaban (tabla de fotos), con los servicios de verdad. Cada uno con su clase propia.
  let claseEnFila: Clase | null = null;
  {
    const sFila = await alumna('porPagarEnFila', ESCENA_COMPRA.porPagarEnFila, 'propio');
    const pkgFila = await grantPackage(db, sistema, { studentId: sFila, typeKey: '12', startsOn: addDays(hoy, -15) }, m(-60 * 24 * 15));
    await vinoCon(sFila, pkgFila, addDays(hoy, -14));
    await db.insert(creditMovement).values({ packageId: pkgFila, studentId: sFila, delta: -1, reason: 'ajuste', actorKind: 'sistema', note: 'Escena de la compra: clases ya tomadas', createdAt: m(-60 * 24) });
    // Con su lugar apartado y su reloj, como `o-pago-390-tiene` (Reformer 3), en una clase propia a las 10:00 de un día sin clase
    // a esa hora (la que no sale en ninguna foto de Elegir lugar: ahí el 3 debe quedar libre). Si no hay día así, la siguiente
    // hora libre. Las clases de las 10:00 de la escena ya tienen cada una su 3 apartado o su foto.
    // Otro día que `clase`, que `claseVence` y que cualquier clase de las 10:00 (la página pinta el día de la clase: ahí no deben
    // salir dos clases de Mary Tere seguidas). Si no queda ninguno (con la Red, `claseVence` propia toma el único), una de las
    // 10:00 de la siembra que la escena no usa, con el 3 libre; si tampoco, hoy + 6 (sigue en la semana de 7 días).
    let diaSin10: string | null = null;
    for (const d of [1, 2, 3, 4, 5, 6].map((n) => addDays(hoy, n))) {
      if (d === studioDate(clase.startsAt) || d === studioDate(claseVence.startsAt)) continue;
      if ((await db.select({ id: classSession.id }).from(classSession).where(eq(classSession.startsAt, studioInstant(d, '10:00'))).limit(1)).length > 0) continue;
      diaSin10 = d;
      break;
    }
    let cFila: Clase | null = diaSin10 ? await crearPropia(diaSin10, '10:00') : null;
    for (const c of deLas10) {
      if (cFila) break;
      if (usadas.has(c.id) || !conTres(await libres(c))) continue;
      usadas.add(c.id);
      await db.update(classSession).set({ coachId: mary.id }).where(eq(classSession.id, c.id));
      cFila = c;
    }
    cFila ??= await crearPropia(addDays(hoy, 6), '10:00');
    claseEnFila = cFila;
    await comprar('porPagarEnFila', sFila, '12', ahora, { clase: cFila, reformerId: await libreEn(cFila, 3) });
    // Fuera del día de `clase`: ese es el que enseñan las fotos del Horario, y el dibujo no trae clases a estas horas.
    const diaCero = [2, 3].map((n) => addDays(hoy, n)).find((d) => d !== studioDate(clase.startsAt))!;
    const cCero = await crearPropia(diaCero, '12:05');
    const cCan = await crearPropia(diaCero, '12:35');
    const cMov = await crearPropia(addDays(hoy, 3), '14:05');
    const cFue = await crearPropia(addDays(hoy, 3), '14:35');
    const cOtro = await crearPropia(addDays(hoy, 4), '14:05');
    const cOfe = await crearPropia(addDays(hoy, 4), '14:35');
    const unaCompra = async (clave: string, c: Clase, now: Date) => comprar(clave, await alumna(clave, ESCENA_COMPRA[clave as 'porPagarLugarEnCero']), '12', now, await conLugar(c));
    // Lugar pasado de hora y sin cerrar, como `e2eVencer`: los relojes no corren en las pruebas.
    await unaCompra('porPagarLugarEnCero', cCero, m(-(MINUTOS_COBRO + 1)));
    await unaCompra('porPagarClaseCancelada', cCan, m(-8));
    await cancelClass(db, sistema, { classId: cCan.id, reason: 'Se descompuso el aire' }, m(-5));
    await unaCompra('porPagarClaseMovida', cMov, m(-8));
    await moveClass(db, sistema, { classId: cMov.id, time: '16:05' }, m(-5));
    // «reformer_fuera»: el cierre del servidor (`cerrarLugarTx`, como `sacarReformerEnTx` cuando no hay otro libre) sin sacar el
    // reformer: sacarlo movería o cancelaría las reservas de las demás cuentas de la escena.
    const vFue = await unaCompra('porPagarReformerFuera', cFue, m(-8));
    const [hFue] = await db.select({ id: paymentHold.id }).from(paymentHold).where(eq(paymentHold.saleId, vFue));
    await inBookingTx(db, async (tx) => void (await cerrarLugarTx(tx, hFue.id, { status: 'soltado', reason: 'reformer_fuera', ofrecer: false }, m(-5))));
    // «Otro reformer»: el cambio que escribe el servidor al sacar el reformer (3 al 5), con el lugar vivo.
    const vOtro = await comprar('porPagarOtroReformer', await alumna('porPagarOtroReformer', ESCENA_COMPRA.porPagarOtroReformer), '12', ahora, { clase: cOtro, reformerId: tres.id });
    const cinco = reformers.find((r) => r.number === 5);
    if (!cinco) throw new Error('Escena de la compra: no está el reformer 5.');
    await db.update(paymentHold).set({ reformerId: cinco.id, reformerAntesId: tres.id, reformerCambio: 'fuera' }).where(eq(paymentHold.saleId, vOtro));
    cuentas.porPagarOtroReformer.reformer = 5;
    // Con oferta: perdió el lugar por tiempo, la clase se llenó, se anotó en la lista y una de relleno canceló.
    // La lista de espera pide tener clase disponible: con un paquete vigente (de 12, 10 de 12) como `porPagarEnFila`.
    const sOfe = await alumna('porPagarConOferta', ESCENA_COMPRA.porPagarConOferta, 'propio');
    const pkgOfe = await grantPackage(db, sistema, { studentId: sOfe, typeKey: '12', startsOn: addDays(hoy, -15) }, m(-60 * 24 * 15));
    await vinoCon(sOfe, pkgOfe, addDays(hoy, -14));
    await db.insert(creditMovement).values({ packageId: pkgOfe, studentId: sOfe, delta: -1, reason: 'ajuste', actorKind: 'sistema', note: 'Escena de la compra: clases ya tomadas', createdAt: m(-60 * 24) });
    const rellenasOfe = await llenar(cOfe, 1, m(-55));
    const vOfe = await comprar('porPagarConOferta', sOfe, '12', m(-50), await conLugar(cOfe));
    await revisar(sOfe, vOfe, m(-27));
    rellenasOfe.push(...(await llenar(cOfe, 0, m(-26))));
    await joinWaitlist(db, { kind: 'alumna', id: sOfe }, { studentId: sOfe, classId: cOfe.id }, m(-5));
    await cancelBooking(db, equipo, { studentId: rellenasOfe[0].studentId, bookingId: rellenasOfe[0].bookingId }, m(-3));
  }
  // «Se acabó el tiempo» en el Horario y en la clase: lugar en `clase` pasado de hora y sin cerrar (una por ancho).
  // Las de la clase no caben en `clase` con las capturas (CAPTURAS=1 le reserva lugares, y Elegir lugar necesita uno libre para
  // marcarlo). Detrás de su aviso se ve
  // el Horario de ese día, así que no va en una clase inventada: va en una de la siembra que nadie más de la escena usa, la más
  // lejana que ya se puede reservar, de la mañana si la hay y con lugar de sobra.
  const deLaEscena = new Set([...usadas, ...[claseVence, claseE2e, claseE2ePago, claseE2eReservar, claseE2eTomar, claseE2eEntradas].map((c) => c?.id)]);
  let cAcabo: Clase | null = null;
  for (const soloManana of [true, false]) {
    for (const c of await db
      .select({ id: classSession.id, startsAt: classSession.startsAt })
      .from(classSession)
      .where(and(gt(classSession.startsAt, m(24 * 60)), lte(classSession.startsAt, m(6 * 24 * 60)), eq(classSession.status, 'programada')))
      .orderBy(desc(classSession.startsAt))) {
      const hora = studioTime(c.startsAt);
      if (cAcabo || deLaEscena.has(c.id) || conLista.has(c.id) || !hora.endsWith(':00') || (soloManana && hora >= '12:00')) continue;
      if ((await libres(c)).length >= 4) cAcabo = c;
    }
  }
  if (!cAcabo) throw new Error('Escena de la compra: no hay una clase con cuatro lugares para `acaboClase`.');
  for (const p of PROYECTOS) {
    for (const k of ['acaboHorario', 'acaboClase'] as const) {
      const suya = k === 'acaboClase' ? cAcabo : clase;
      // En `clase` quedan libres el 2 y el 4 (con el 3 de `porPagarConLugar`): como en el dibujo de Elegir lugar (2, 3 y 4
      // libres, y «otro reformer» marca el 4). Estas dos ocupan el 5 y el 1; si su número ya lo tenía otra, otro que no sea el 2
      // ni el 4. Lo que no cabe se anota (esa foto se salta con su nombre).
      const suyoEn = k === 'acaboHorario' ? (p === 'telefono' ? 5 : 1) : null;
      const quedan = await libres(suya);
      const suyo =
        k === 'acaboHorario' ? (quedan.find((r) => r.number === suyoEn) ?? quedan.find((r) => ![2, 3, 4].includes(r.number)))?.id : quedan.length ? await libreEn(suya, suyoEn) : undefined;
      if (!suyo) {
        sinSembrar.push(`\`${k}-${p}\`: \`clase\` ya no tiene lugar libre fuera del 2 y el 4 del dibujo (la foto de «Se acabó el tiempo» de este ancho se salta).`);
        continue;
      }
      const sid = await alumna(`${k}-${p}`, ESCENA_COMPRA[k](p));
      await comprar(`${k}-${p}`, sid, '12', m(-(MINUTOS_COBRO + 1)), { clase: suya, reformerId: suyo });
    }
  }
  // N3 sin haber visto el aviso: vencidos «el 28 nov» (relativo a hoy a otra hora), terminados de un paquete que ya no se vende,
  // Ilimitado y suelta.
  {
    const vencio = delDibujo(hoy, '2026-11-28');
    const conPaquete = async (clave: 'sinClasesVencido' | 'sinClasesIlimitado' | 'sinClasesSuelta' | 'sinClasesSueltaTomada' | 'sinClasesNoSeVende', typeKey: string, dias: number, tomadas: number) => {
      const sid = await alumna(clave, ESCENA_COMPRA[clave], tomadas === 0 ? 'viejo' : 'propio');
      const desde = clave === 'sinClasesNoSeVende' ? delDibujo(hoy, '2026-11-10') : addDays(vencio, -(dias - 1));
      const pkg = await grantPackage(db, sistema, { studentId: sid, typeKey }, studioInstant(desde, '12:00')).then(async (id) => {
        await db.update(studentPackage).set({ startsOn: desde, expiresOn: clave === 'sinClasesNoSeVende' ? addDays(desde, dias - 1) : vencio }).where(eq(studentPackage.id, id));
        return id;
      });
      for (let i = 1; i <= tomadas; i++) await vinoCon(sid, pkg, addDays(desde, 3 * i));
    };
    await conPaquete('sinClasesVencido', '8', 30, 1);
    await conPaquete('sinClasesIlimitado', 'ilimitado', 30, 0);
    await conPaquete('sinClasesSuelta', 'suelta', 30, 0);
    await conPaquete('sinClasesSueltaTomada', 'suelta', 30, 1);
    await conPaquete('sinClasesNoSeVende', 'ocho-viejo', 30, 8);
  }

  // «0 · Aún sin paquete» (n-c-paq, sin): tomó una clase y el estudio anuló ese paquete (el servicio de Anular).
  {
    const sid = await alumna('sinPaquete', ESCENA_COMPRA.sinPaquete, 'propio');
    const desde = addDays(hoy, -40);
    const pkg = await grantPackage(db, sistema, { studentId: sid, typeKey: '8', startsOn: desde }, studioInstant(desde, '12:00'));
    await vinoCon(sid, pkg, addDays(desde, 1));
    await inBookingTx(db, (tx) => anularPaqueteTx(tx, sistema, { packageId: pkg, motivo: 'Se cobró por error' }, m(-60 * 24)));
  }

  /*
   * Pago a las 10:00 con Mary Tere (o-pasa, o-pago «fuera»). El dibujo trae a todas en el Reformer 3, pero hay una sola hora
   * de las 10:00 por día y solo se compra en los días que ella ve (`abreDias`). En orden: (1) las de las 10:00 que la escena
   * no usa y, en los días sin clase a esa hora, una propia: la que tenga libre el Reformer 3 lo da; (2) si no alcanzan, los
   * demás reformers de esas y de la de `porPagarEnFila` (lo que enseña su foto no cambia); (3) si ni así, las de las 2:05 y
   * 2:35 PM, y se anota. Nunca `clase`, `clase2` (le debe quedar lugar), `claseVence`, `llena`, `llena2` ni el día de «Se
   * acabó el tiempo». Con las capturas, antes se cancelan las reservas que otras siembras dejaron en las que se usan.
   */
  {
    const diasAjenos = new Set([clase, cAcabo].map((c) => studioDate(c.startsAt)));
    const intocables = new Set([...deLaEscena, cAcabo.id, claseEnFila?.id]);
    // Contado desde la compra más vieja (la de «muchos intentos», hace 8 min): recién pasada la medianoche, ese día es ayer.
    const desde = studioDate(m(-8));
    const enSuVentana = (d: string) => daysBetween(desde, d) <= reglasReserva.abreDias && !diasAjenos.has(d);
    const porEmpezar = (await db
      .select({ id: classSession.id, startsAt: classSession.startsAt })
      .from(classSession)
      .where(and(gt(classSession.startsAt, m(5)), eq(classSession.status, 'programada')))
      .orderBy(asc(classSession.startsAt))).filter((c) => studioTime(c.startsAt) === '10:00' && !reservaCerrada(c.startsAt, ahora, reglasReserva));
    const libresDeLa10 = porEmpezar.filter((c) => !intocables.has(c.id) && !conLista.has(c.id) && enSuVentana(studioDate(c.startsAt)));
    const enFila = claseEnFila && !conLista.has(claseEnFila.id) && studioTime(claseEnFila.startsAt) === '10:00' && enSuVentana(studioDate(claseEnFila.startsAt)) ? claseEnFila : null;
    // Con las capturas, e2e-prepare ya reservó lugares en algunas de estas (en la Red del 9 dic: `ocupa-cel` el Reformer 3 del
    // mié 16 y `cap2d-varias` uno del vie 11) y las nueve no caben a las 10:00. Esas reservas, de alumnas ajenas a la escena,
    // se cancelan con el servicio de verdad: la escena va sola, con su base (red-filas.cjs), así que no cambia otras fotos.
    if (process.env.CAPTURAS) {
      const deLaCompra = new Set(Object.values(cuentas).map((c) => c.studentId));
      const usables = [...libresDeLa10, ...(enFila ? [enFila] : [])].map((c) => c.id);
      const reservadas = usables.length
        ? await db.select({ id: booking.id, studentId: booking.studentId }).from(booking).where(and(inArray(booking.classId, usables), eq(booking.status, 'reservada')))
        : [];
      for (const b of reservadas) {
        if (!deLaCompra.has(b.studentId)) await cancelBooking(db, equipo, { studentId: b.studentId, bookingId: b.id }, m(-3));
      }
    }
    const dar = async (c: Clase) => {
      await db.update(classSession).set({ coachId: mary.id }).where(eq(classSession.id, c.id));
      return c;
    };
    const sueltas: Clase[] = [];
    const conElTres: Lugar[] = [];
    const sumar = async (c: Clase) => {
      sueltas.push(await dar(c));
      if (conTres(await libres(c))) conElTres.push({ clase: c, reformerId: tres.id });
    };
    for (const c of libresDeLa10) await sumar(c);
    for (let n = 1; n <= reglasReserva.abreDias && conElTres.length < pagoDelDibujo.length; n++) {
      const d = addDays(hoy, n);
      if (!enSuVentana(d) || porEmpezar.some((c) => studioDate(c.startsAt) === d)) continue;
      await sumar(await crearPropia(d, '10:00'));
    }
    const demas: Lugar[] = [];
    for (const c of [...sueltas, ...(enFila ? [enFila] : [])]) {
      for (const r of await libres(c)) if (!conElTres.some((x) => x.clase.id === c.id && x.reformerId === r.id)) demas.push({ clase: c, reformerId: r.id });
    }
    const lugares = [...conElTres, ...demas];
    // El Reformer 3, primero a la foto que sale en más anchos (sin saldo) y a las de tres.
    const ORDEN = ['noPasoFondos', 'muchosIntentos', 'sinAbrir', 'irAPagar'];
    const lugarEnOrden = (clave: string) => (ORDEN.indexOf(clave) + 1 || ORDEN.length + 1);
    for (const [i, p] of [...pagoDelDibujo].sort((a, b) => lugarEnOrden(a.clave) - lugarEnOrden(b.clave)).entries()) {
      let lugar: Lugar | undefined = lugares[i];
      if (!lugar) {
        const otra = (await libres(cFotoA)).length ? cFotoA : cFotoB;
        lugar = await conLugar(otra);
        sinSembrar.push(`\`${p.clave}\`: no queda lugar a las 10:00 en sus días; su clase es la de las ${studioTime(otra.startsAt)}.`);
      }
      await p.comprar(lugar);
    }
  }

  /*
   * «Este pago sí se cobró» con la otra compra sin entregar (U1 de los arreglos de U4, DIBUJO-u): las compras de `cobradaDeMas`,
   * con la B pagada y sin entregar. Va al final y sin apartar lugar en ninguna clase: los folios, los celulares y las clases
   * pasadas de las demás cuentas quedan como estaban, y sus fotos también. La A la cancela la B al empezar; como la B se
   * escribe en filas (`muestraSinEntregar`), la A se cierra igual, a mano. El pago tardío de la A sí va por el camino de
   * verdad: el simulado lo cobra, su aviso llega y `cobroPagadoTx` lo marca de más.
   */
  {
    const sid = await alumna('enRevision', ESCENA_COMPRA.enRevision, 'propio');
    await ventaDeCaja(sid, 'suelta', enDia('2026-09-12', '10:30'), { forma: 'terminal' });
    const v8 = await ventaDeCaja(sid, '8', enDia('2026-10-01', '18:15'), { forma: 'terminal' });
    await db.insert(creditMovement).values({ packageId: v8.packageId!, studentId: sid, delta: -8, reason: 'ajuste', actorKind: 'sistema', note: 'Escena de la compra: 8 de 8 tomadas', createdAt: enDia('2026-10-25') });
    const a = await comprar('enRevision', sid, '12', enDia('2026-11-30', '11:30'));
    const cierre = enDia('2026-11-30', '12:06');
    await db.transaction(async (tx) => {
      await tx.update(payment).set({ status: 'vencido', closedAt: cierre, gatewayState: 'sin_respuesta' }).where(eq(payment.saleId, a));
      await tx.update(sale).set({ status: 'cancelada', closedAt: cierre }).where(eq(sale.id, a));
    });
    const b = await muestraSinEntregar('enRevision', sid, enDia('2026-11-30', '12:07'));
    await accion(a, 'pagar', enDia('2026-11-30', '12:20'));
    const [deA] = await db.select({ status: payment.status, excess: payment.excess }).from(payment).where(eq(payment.saleId, a));
    if (deA?.status !== 'pagado' || !deA.excess) throw new Error(`Escena de la compra: el pago de la A de «enRevision» no quedó de más (${deA?.status}).`);
    cuentas.enRevision.saleId = a;
    cuentas.enRevision.pagadaId = b;
  }

  /*
   * «El pago en línea no acepta tu correo.» (Parte zk): la pasarela contestó eso al pedir el cobro. Al final y sin clase, para no mover
   * los celulares ni los lugares de las demás. El simulado de la app sí lo acepta: con la última consulta puesta en mañana, volver a
   * la compra no vuelve a pedir el cobro (`pedirSiCorrigieronCorreo`) y la foto la halla así.
   */
  {
    const sid = await alumna('correoNoAceptado', ESCENA_COMPRA.correoNoAceptado);
    const real = conductorParaCobrar(db);
    if (!real) throw new Error('Escena de la compra: no hay conductor para cobrar.');
    const sinCorreo: Conductor = { ...real, crearCobro: async () => { throw new PasarelaContestoError('La pasarela de mentira no acepta el correo', 'no_aceptado'); } };
    const v = await comprar('correoNoAceptado', sid, '12', m(-1), undefined, sinCorreo);
    await db.update(payment).set({ checkedAt: m(60 * 24) }).where(eq(payment.saleId, v));
  }

  // Las reservas de la escena no deben quedar en `clase` con el reformer 3: es el de «por pagar con lugar».
  const enTres = await db.select({ id: booking.id }).from(booking).where(and(eq(booking.classId, clase.id), eq(booking.reformerId, tres.id), inArray(booking.status, ['reservada', 'tomada'])));
  if (enTres.length) throw new Error('Escena de la compra: el reformer 3 de la clase de la escena quedó reservado.');

  const iso = (c: Clase) => ({ id: c.id, startsAt: c.startsAt.toISOString() });
  return {
    clases: { clase: iso(clase), clase2: iso(clase2), llena: iso(llena), llena2: iso(llena2), claseVence: iso(claseVence), cerro: cerro ? iso(cerro) : null, claseE2e: claseE2e ? iso(claseE2e) : null, claseE2ePago: iso(claseE2ePago), claseE2eReservar: iso(claseE2eReservar), claseE2eTomar: iso(claseE2eTomar), claseE2eEntradas: iso(claseE2eEntradas), clasePagadaCancelada: iso(pendientesPropias!.clasePagadaCancelada), clasePagadaMovida: iso(pendientesPropias!.clasePagadaMovida) },
    cuentas,
    ahora: ahora.toISOString(),
    sinSembrar,
  };
}
