import { describe, expect, it } from 'vitest';
import type { HoldCloseReason, HoldStatus } from '@/db/schema';
import { AVISO_TARDA_MS, ESTADOS_COMPRA, MOTIVOS_PERDIO_VISIBLES,TOPE_COMPRAS_HORA, TOPE_RECHAZOS_HORA, VENTANA_TOPES_MS, estadoDeCompra, type EntradaEstado, type VistaCompra } from '@/lib/compra/estado';

/*
 * G2 del 3b: la tabla de la spec 3b §4, en su orden. Cada caso dice la entrada y lo que debe enseñar. Al final, que cada
 * estado de la lista sale en al menos un caso (si sobra uno, la tabla no lo alcanza).
 */

const NOW = new Date('2026-12-21T16:00:00Z');
const min = (n: number) => new Date(NOW.getTime() + n * 60_000);

const base = (o: Partial<EntradaEstado> = {}): EntradaEstado => ({
  venta: { status: 'abierta', classId: null, paidAt: null },
  pago: { status: 'pendiente', providerRef: 'ref-1', gatewayState: null, failureCode: null },
  lugar: null,
  deliveryIssue: null,
  rechazosUltimaHora: 0,
  vuelveDePagar: false,
  claseConLugar: false,
  ofertaViva: false,
  tieneReserva: false,
  claseMovida: false,
  ...o,
});
const conClase = (o: Partial<EntradaEstado> = {}) => base({ venta: { status: 'abierta', classId: 'c1', paidAt: null }, ...o });
const pagada = (o: Partial<EntradaEstado> = {}, paidAt = min(-1)) =>
  base({ venta: { status: 'pagada', classId: 'c1', paidAt }, pago: { status: 'pagado', providerRef: 'ref-1', gatewayState: null, failureCode: null }, ...o });
/** Como el CHECK de G1: un lugar `apartado` no tiene cierre; los demás cierran, por omisión al vencer. */
const lugar = (status: HoldStatus, closeReason: HoldCloseReason | null = null, expiresAt = min(5), closedAt: Date | null = status === 'apartado' ? null : expiresAt) =>
  ({ status, closeReason, expiresAt, closedAt });
const pago = (o: Partial<NonNullable<EntradaEstado['pago']>>): NonNullable<EntradaEstado['pago']> => ({
  status: 'pendiente',
  providerRef: 'ref-1',
  gatewayState: null,
  failureCode: null,
  ...o,
});
const cerrada = (status: 'vencida' | 'cancelada', p: Partial<NonNullable<EntradaEstado['pago']>>) =>
  base({ venta: { status, classId: null, paidAt: null }, pago: pago({ status: 'vencido', ...p }) });

const CASOS: [string, EntradaEstado, Partial<VistaCompra>][] = [
  ['anulada por el estudio (lleva a su recibo)', base({ venta: { status: 'anulada', classId: 'c1', paidAt: min(-60) }, deliveryIssue: 'tipo_inactivo' }), { estado: 'anulada' }],
  ['pagada con detalle en la entrega: gana sobre la reserva', pagada({ deliveryIssue: 'tipo_inactivo', lugar: lugar('usado') }), { estado: 'pagada_sin_entregar' }],
  ['pagada con su lugar usado', pagada({ lugar: lugar('usado') }), { estado: 'pagada_con_reserva' }],
  ['pagó a tiempo y el lugar venció antes de reservar (caso 14)', pagada({ lugar: lugar('vencido', 'tiempo', min(0)) }, min(-1)), { estado: 'pagada_perdio_lugar' }],
  ['pagó a tiempo con el lugar ya vencido y sí reservó (spec §6.2; hallazgo 6)', pagada({ lugar: lugar('vencido', 'tiempo', min(0)), tieneReserva: true }, min(-1)), { estado: 'pagada_con_reserva' }],
  ['pagó en el instante exacto en que vencía', pagada({ lugar: lugar('vencido', 'tiempo', min(-1)) }, min(-1)), { estado: 'pagada_perdio_lugar' }],
  ['pagó después de que el lugar venció', pagada({ lugar: lugar('vencido', 'tiempo', min(-2)) }, min(-1)), { estado: 'pagada_clase_pendiente', claseDespues: 'elegir_otra', porQuePerdio: null }],
  ['pagó tarde, pero ya tenía reserva en esa clase', pagada({ lugar: lugar('vencido', 'tiempo', min(-2)), tieneReserva: true }, min(-1)), { estado: 'pagada_con_reserva' }],
  ['pagada con la clase cancelada por el estudio (caso 20)', pagada({ lugar: lugar('soltado', 'clase_cancelada', min(-2)) }), { estado: 'pagada_clase_pendiente', claseDespues: 'elegir_otra', porQuePerdio: 'clase_cancelada' }],
  ['pagada con la clase movida por el estudio', pagada({ lugar: lugar('soltado', 'clase_movida', min(-2)), claseConLugar: true }), { estado: 'pagada_clase_pendiente', claseDespues: 'reservar', porQuePerdio: 'clase_movida' }],
  // Fable 2 (F1): pagó a tiempo, el lugar venció y después el estudio movió la clase: lo mismo que con el lugar soltado por
  // `clase_movida` (la fila de arriba), no «perdió el lugar».
  ['pagó a tiempo, el lugar venció y luego la movieron (Fable 2)', pagada({ lugar: lugar('vencido', 'tiempo', min(0)), claseMovida: true, claseConLugar: true }, min(-1)), { estado: 'pagada_clase_pendiente', claseDespues: 'reservar', porQuePerdio: 'clase_movida' }],
  ['pagó a tiempo, la movieron y ya tenía reserva a la hora nueva', pagada({ lugar: lugar('vencido', 'tiempo', min(0)), claseMovida: true, tieneReserva: true }, min(-1)), { estado: 'pagada_con_reserva' }],
  ['pagó después de que el lugar venció y la movieron: sin razón del estudio, como antes', pagada({ lugar: lugar('vencido', 'tiempo', min(-2)), claseMovida: true }, min(-1)), { estado: 'pagada_clase_pendiente', claseDespues: 'elegir_otra', porQuePerdio: null }],
  ['pagada con el reformer fuera de uso', pagada({ lugar: lugar('soltado', 'reformer_fuera', min(-2)) }), { estado: 'pagada_clase_pendiente', porQuePerdio: 'reformer_fuera' }],
  ['pagada y el lugar lo pasó ella a otra compra: sin razón del estudio', pagada({ lugar: lugar('soltado', 'otra_compra', min(-2)) }), { estado: 'pagada_clase_pendiente', porQuePerdio: null }],
  ['pagada con clase y sin lugar, la clase con lugar', pagada({ claseConLugar: true }), { estado: 'pagada_clase_pendiente', claseDespues: 'reservar' }],
  ['pagada con clase y una oferta viva: gana tomar su lugar', pagada({ claseConLugar: true, ofertaViva: true }), { estado: 'pagada_clase_pendiente', claseDespues: 'tomar_mi_lugar' }],
  ['pagada sin clase pedida', base({ venta: { status: 'pagada', classId: null, paidAt: min(-1) }, pago: pago({ status: 'pagado' }) }), { estado: 'pagada_sin_clase' }],
  ['abierta con el pago en proceso', base({ pago: pago({ gatewayState: 'en_proceso' }) }), { estado: 'confirmando' }],
  ['abierta, vuelve de pagar y no hay respuesta', base({ vuelveDePagar: true }), { estado: 'confirmando' }],
  ['abierta, vuelve de pagar y la pasarela no contestó', base({ vuelveDePagar: true, pago: pago({ gatewayState: 'sin_respuesta' }) }), { estado: 'confirmando' }],
  ['abierta, la última consulta quedó sin respuesta (la clave `confirmando` de K2; pregunta 7)', base({ pago: pago({ gatewayState: 'sin_respuesta' }) }), { estado: 'confirmando' }],
  ['abierta sin respuesta pero sin referencia: nunca se abrió, no se pudo pagar', base({ pago: pago({ gatewayState: 'sin_respuesta', providerRef: null }) }), { estado: 'sin_abrir' }],
  ['vuelve de pagar pero el último intento se rechazó', base({ vuelveDePagar: true, pago: pago({ gatewayState: 'rechazado', failureCode: 'fondos' }) }), { estado: 'no_paso', motivoRechazo: 'fondos' }],
  ['vencida con la última respuesta en proceso', cerrada('vencida', { gatewayState: 'en_proceso' }), { estado: 'confirmando' }],
  ['cancelada con la pasarela sin responder', cerrada('cancelada', { gatewayState: 'sin_respuesta' }), { estado: 'confirmando' }],
  ['vencida sin respuesta pendiente', cerrada('vencida', {}), { estado: 'cerrada' }],
  ['cancelada después de un rechazo', cerrada('cancelada', { gatewayState: 'rechazado' }), { estado: 'cerrada' }],
  ['cinco rechazos en la última hora', base({ rechazosUltimaHora: 5, pago: pago({ gatewayState: 'rechazado', failureCode: 'banco' }) }), { estado: 'muchos_intentos' }],
  ['cuatro rechazos: todavía no pasó', base({ rechazosUltimaHora: 4, pago: pago({ gatewayState: 'rechazado', failureCode: 'banco' }) }), { estado: 'no_paso', motivoRechazo: 'banco' }],
  ['el pago no tiene referencia de la pasarela', base({ pago: pago({ providerRef: null }) }), { estado: 'sin_abrir' }],
  ['no hay pago', base({ pago: null }), { estado: 'sin_abrir' }],
  ['la pasarela no acepta su correo (Parte zk): sin rechazo ni motivo', base({ pago: pago({ providerRef: null, failureCode: 'datos' }) }), { estado: 'correo_no_aceptado', motivoRechazo: null, lugarHasta: null }],
  ['ídem, y una consulta después quedó sin respuesta', base({ pago: pago({ providerRef: null, failureCode: 'datos', gatewayState: 'sin_respuesta' }) }), { estado: 'correo_no_aceptado' }],
  ['ídem, con su lugar apartado: sigue su tiempo', conClase({ pago: pago({ providerRef: null, failureCode: 'datos' }), lugar: lugar('apartado') }), { estado: 'correo_no_aceptado', lugarHasta: min(5) }],
  ['ídem, y su lugar ya venció', conClase({ pago: pago({ providerRef: null, failureCode: 'datos' }), lugar: lugar('vencido', 'tiempo', min(-1)) }), { estado: 'correo_no_aceptado', porQuePerdio: 'tiempo', lugarHasta: null }],
  ['ídem, con muchos rechazos antes: esperar una hora no lo arregla', base({ rechazosUltimaHora: 5, pago: pago({ providerRef: null, failureCode: 'datos' }) }), { estado: 'correo_no_aceptado' }],
  ['sin referencia y con otro motivo no es el correo', base({ pago: pago({ providerRef: null, failureCode: 'banco' }) }), { estado: 'sin_abrir' }],
  ['con la venta vencida, cerrada', base({ venta: { status: 'vencida', classId: null, paidAt: null }, pago: pago({ status: 'vencido', providerRef: null, failureCode: 'datos' }) }), { estado: 'cerrada' }],
  ['rechazado sin motivo: técnico', base({ pago: pago({ gatewayState: 'rechazado' }) }), { estado: 'no_paso', motivoRechazo: 'tecnico' }],
  ['no pasó con su lugar apartado: sigue su tiempo', conClase({ pago: pago({ gatewayState: 'rechazado', failureCode: 'datos' }), lugar: lugar('apartado') }),
    { estado: 'no_paso', motivoRechazo: 'datos', lugarHasta: min(5), revisandoLugar: false }],
  ['no pasó y su lugar ya venció', conClase({ pago: pago({ gatewayState: 'rechazado', failureCode: 'datos' }), lugar: lugar('vencido', 'tiempo', min(-1)) }),
    { estado: 'no_paso', porQuePerdio: 'tiempo', lugarHasta: null }],
  ['por pagar con su lugar', conClase({ lugar: lugar('apartado') }), { estado: 'por_pagar_con_lugar', lugarHasta: min(5), revisandoLugar: false }],
  ['por pagar con el tiempo en cero y el pago sin resolver', conClase({ lugar: lugar('apartado', null, min(0)) }), { estado: 'por_pagar_con_lugar', revisandoLugar: true }],
  ['por pagar sin lugar: el estudio movió la clase', conClase({ lugar: lugar('soltado', 'clase_movida', min(-3)) }), { estado: 'por_pagar_sin_lugar', porQuePerdio: 'clase_movida' }],
  ['por pagar sin lugar: el reformer salió de uso', conClase({ lugar: lugar('soltado', 'reformer_fuera', min(-3)) }), { estado: 'por_pagar_sin_lugar', porQuePerdio: 'reformer_fuera' }],
  ['por pagar sin lugar: ella lo pasó a otra compra', conClase({ lugar: lugar('soltado', 'otra_compra', min(-3)) }), { estado: 'por_pagar_sin_lugar', porQuePerdio: null }],
  // Arreglos de la revisión aparte de G2 (2026-12-20).
  ['vuelve de pagar con un `no_pagado` anotado mientras escribía la tarjeta: confirmando', base({ vuelveDePagar: true, pago: pago({ gatewayState: 'no_pagado' }) }), { estado: 'confirmando' }],
  ['sin volver de pagar, un `no_pagado` sigue por pagar', conClase({ pago: pago({ gatewayState: 'no_pagado' }), lugar: lugar('apartado') }), { estado: 'por_pagar_con_lugar' }],
  ['vuelve de pagar con `no_pagado` pero sin referencia: no se abrió', base({ vuelveDePagar: true, pago: pago({ gatewayState: 'no_pagado', providerRef: null }) }), { estado: 'sin_abrir' }],
  ['pagó antes de que venciera su tiempo, el lugar cerró después: perdió el lugar', pagada({ lugar: lugar('vencido', 'tiempo', min(-3), min(-1)) }, min(-4)), { estado: 'pagada_perdio_lugar' }],
  ['pagó en la espera de 2 minutos en cero (caso 19): perdió el lugar', pagada({ lugar: lugar('vencido', 'tiempo', min(-3), min(-1)) }, min(-2)), { estado: 'pagada_perdio_lugar' }],
  ['pagó en el instante en que el lugar se cerró: perdió el lugar', pagada({ lugar: lugar('vencido', 'tiempo', min(-3), min(-1)) }, min(-1)), { estado: 'pagada_perdio_lugar' }],
  ['pagó después de que el lugar se cerró: clase pendiente', pagada({ lugar: lugar('vencido', 'tiempo', min(-3), min(-1)) }, min(0)), { estado: 'pagada_clase_pendiente', porQuePerdio: null }],
  ['pagada con el lugar soltado por otra compra antes de pagar: clase pendiente', pagada({ lugar: lugar('soltado', 'otra_compra', min(5), min(-3)) }, min(-4)), { estado: 'pagada_clase_pendiente', porQuePerdio: null }],
  ['por pagar sin lugar: reservó aparte, sin texto en el dibujo', conClase({ lugar: lugar('soltado', 'reservo_aparte', min(-3)) }), { estado: 'por_pagar_sin_lugar', porQuePerdio: null }],
  ['por pagar sin lugar: se vendió en caja, sin texto en el dibujo', conClase({ lugar: lugar('soltado', 'venta_en_caja', min(-3)) }), { estado: 'por_pagar_sin_lugar', porQuePerdio: null }],
  ['no pasó y reservó aparte: sin porqué', conClase({ pago: pago({ gatewayState: 'rechazado', failureCode: 'banco' }), lugar: lugar('soltado', 'reservo_aparte', min(-3)) }), { estado: 'no_paso', porQuePerdio: null }],
  ['pagada con la venta en caja: sin porqué', pagada({ lugar: lugar('soltado', 'venta_en_caja', min(-3)) }), { estado: 'pagada_clase_pendiente', porQuePerdio: null }],
  ['cinco rechazos gana a un pago sin referencia', base({ rechazosUltimaHora: 5, pago: pago({ providerRef: null }) }), { estado: 'muchos_intentos' }],
  ['cinco rechazos gana a no hay pago', base({ rechazosUltimaHora: 5, pago: null }), { estado: 'muchos_intentos' }],
  ['en proceso gana a cinco rechazos', base({ rechazosUltimaHora: 5, pago: pago({ gatewayState: 'en_proceso' }) }), { estado: 'confirmando' }],
  // Fable 3, IMPORTANTE 2 de la revisión de F1: cerrada con un pago suyo vencido en el aire que no es el último (P1 rechazado,
  // «Intentar otra vez», P1 vencido sin confirmar su cancelación y P2 cancelado sí): el mismo «Confirmando» que con el último.
  ['vencida con un pago anterior en el aire y el último cancelado confirmado', { ...cerrada('vencida', { gatewayState: 'no_pagado' }), pagoEnElAire: true }, { estado: 'confirmando' }],
  ['cancelada con un pago anterior en el aire y el último rechazado', { ...cerrada('cancelada', { gatewayState: 'rechazado', failureCode: 'fondos' }), pagoEnElAire: true }, { estado: 'confirmando' }],
  ['vencida sin ningún pago en el aire: cerrada', { ...cerrada('vencida', { gatewayState: 'no_pagado' }), pagoEnElAire: false }, { estado: 'cerrada' }],
  // Abierta: su pago de ahora se puede pagar y el lugar ya espera por el anterior (decisión 17); la spec 3b §6.6 habla de la cerrada.
  ['abierta con un pago anterior en el aire: confirmando, sin «Pagar» (R35)', base({ pagoEnElAire: true }), { estado: 'confirmando' }],
  ['pagada con un pago anterior en el aire: pagada', pagada({ pagoEnElAire: true, lugar: lugar('usado') }), { estado: 'pagada_con_reserva' }],
  ['por pagar sin clase', base(),{ estado: 'por_pagar_sin_lugar', porQuePerdio: null, lugarHasta: null, revisandoLugar: false, claseDespues: null, motivoRechazo: null }],
  // T12 (R15 del plan; DIBUJO-r): la venta cancelada al empezar otra cuyo pago sí se cobró queda cancelada, con ese pago
  // `pagado` y `excess` (lo escribe `aplicar.ts` de la rama del panel). Nunca «No se te cobró nada» ni «Confirmando».
  ['cancelada con su pago cobrado de más: cobrada de más, con lo que se le devuelve', { ...cerrada('cancelada', { status: 'pagado', gatewayState: null }), pagadoDeMasCents: 210_000 }, { estado: 'cobrada_de_mas', devolverCents: 210_000 }],
  ['cancelada con pago de más y el último sin respuesta: gana sobre confirmando', { ...cerrada('cancelada', { gatewayState: 'sin_respuesta' }), pagadoDeMasCents: 210_000 }, { estado: 'cobrada_de_mas' }],
  ['cancelada con pago de más y el último en proceso: gana sobre confirmando', { ...cerrada('cancelada', { gatewayState: 'en_proceso' }), pagadoDeMasCents: 210_000 }, { estado: 'cobrada_de_mas' }],
  ['cancelada con pago de más y otro vencido en el aire: gana sobre confirmando', { ...cerrada('cancelada', { gatewayState: 'no_pagado' }), pagoEnElAire: true, pagadoDeMasCents: 210_000 }, { estado: 'cobrada_de_mas' }],
  ['cancelada con pago de más y el último rechazado: no dice que no pasó', { ...cerrada('cancelada', { gatewayState: 'rechazado', failureCode: 'fondos' }), pagadoDeMasCents: 210_000 }, { estado: 'cobrada_de_mas', motivoRechazo: null }],
  ['cancelada con dos pagos de más: devuelve la suma', { ...cerrada('cancelada', { status: 'pagado' }), pagadoDeMasCents: 420_000 }, { estado: 'cobrada_de_mas', devolverCents: 420_000 }],
  // La vencida, igual que la cancelada (M5): `aplicar.ts` la marca de más si otra compra ya se pagó. Nunca «no se te cobró».
  ['vencida con un pago de más (otra compra ya pagada, M5): cobrada de más', { ...cerrada('vencida', { status: 'pagado' }), pagadoDeMasCents: 210_000 }, { estado: 'cobrada_de_mas' }],
  ['cancelada de más con una parte devuelta: lo que falta', { ...cerrada('cancelada', { status: 'pagado' }), pagadoDeMasCents: 210_000, devueltoDeMasCents: 60_000 }, { estado: 'cobrada_de_mas', devolverCents: 150_000, devueltoCents: null }],
  ['cancelada de más y ya devuelta: no promete devolver', { ...cerrada('cancelada', { status: 'pagado' }), pagadoDeMasCents: 210_000, devueltoDeMasCents: 210_000 }, { estado: 'cobrada_de_mas', devolverCents: null, devueltoCents: 210_000 }],
  // U1 de los arreglos de U4 (DIBUJO-u): su otra compra está pagada y sin entregar.
  ['de más con la otra sin entregar: en revisión, sin prometer devolución', { ...cerrada('cancelada', { status: 'pagado' }), pagadoDeMasCents: 210_000, otraSinEntregar: true }, { estado: 'cobrada_de_mas', enRevision: true, devolverCents: null, devueltoCents: null }],
  ['de más con la otra sin entregar y una parte devuelta: en revisión', { ...cerrada('vencida', { status: 'pagado' }), pagadoDeMasCents: 210_000, devueltoDeMasCents: 60_000, otraSinEntregar: true }, { estado: 'cobrada_de_mas', enRevision: true, devolverCents: null }],
  ['de más con la otra sin entregar y ya devuelta toda: devuelta, y que la otra no se entregó', { ...cerrada('cancelada', { status: 'pagado' }), pagadoDeMasCents: 210_000, devueltoDeMasCents: 210_000, otraSinEntregar: true }, { estado: 'cobrada_de_mas', enRevision: false, devueltoCents: 210_000, otraSinEntregar: true }],
  ['cerrada sin nada cobrado, con la otra sin entregar: cerrada', { ...cerrada('cancelada', { gatewayState: 'no_pagado' }), otraSinEntregar: true }, { estado: 'cerrada', enRevision: false }],
  ['cancelada sin pago cobrado: cerrada, como siempre', { ...cerrada('cancelada', { gatewayState: 'no_pagado' }), pagadoDeMasCents: 0 }, { estado: 'cerrada', devolverCents: null }],
  // Anulada (B2: venta ya pagada y anulada que recibe otro pago): sigue `anulada`, que lleva a su recibo; el renglón de
  // apoyo de la parte r («Ya tenías tu paquete con tu otra compra») no es cierto ahí.
  ['anulada con un pago de más: anulada, como hoy', { ...base({ venta: { status: 'anulada', classId: null, paidAt: min(-60) }, pago: pago({ status: 'pagado' }) }), pagadoDeMasCents: 210_000 }, { estado: 'anulada', devolverCents: null }],
  // Pagada que recibe un segundo pago (B2): sigue como pagada, como hoy; el pago de más lo ve el equipo en «Por revisar».
  ['pagada con un pago de más: pagada, como hoy', pagada({ pagadoDeMasCents: 210_000, lugar: lugar('usado') }), { estado: 'pagada_con_reserva', devolverCents: null }],
  // Abierta con un pago de más: `aplicar.ts` nunca la deja así (la abierta cubierta pasa a pagada); el dato no cambia nada.
  ['abierta con un pago de más (no pasa): sigue por pagar', base({ pagadoDeMasCents: 210_000 }), { estado: 'por_pagar_sin_lugar', devolverCents: null }],
];

describe('estadoDeCompra (spec 3b §4)', () => {
  it.each(CASOS)('%s', (_que, entrada, esperado) => {
    expect(estadoDeCompra(entrada, NOW)).toMatchObject(esperado);
  });

  it('cada estado de la lista sale en algún caso', () => {
    const vistos = new Set(CASOS.map(([, e]) => estadoDeCompra(e, NOW).estado));
    expect([...vistos].sort()).toEqual([...ESTADOS_COMPRA].sort());
  });

  it('lo que no aplica a un estado va vacío', () => {
    expect(estadoDeCompra(pagada({ claseConLugar: true }), NOW)).toEqual({
      estado: 'pagada_clase_pendiente',
      motivoRechazo: null,
      porQuePerdio: null,
      lugarHasta: null,
      revisandoLugar: false,
      claseDespues: 'reservar',
      devolverCents: null,
      devueltoCents: null,
      enRevision: false,
    });
    expect(estadoDeCompra({ ...cerrada('cancelada', { status: 'pagado' }), pagadoDeMasCents: 210_000 }, NOW)).toEqual({
      estado: 'cobrada_de_mas',
      motivoRechazo: null,
      porQuePerdio: null,
      lugarHasta: null,
      revisandoLugar: false,
      claseDespues: null,
      devolverCents: 210_000,
      devueltoCents: null,
      enRevision: false,
    });
    // Devuelta toda, con la otra entregada: nada de más en la vista.
    expect(estadoDeCompra({ ...cerrada('cancelada', { status: 'pagado' }), pagadoDeMasCents: 210_000, devueltoDeMasCents: 210_000 }, NOW)).not.toHaveProperty('otraSinEntregar');
    expect(estadoDeCompra(conClase({ lugar: lugar('apartado') }), NOW).claseDespues).toBeNull();
  });

  it('los motivos de perder el lugar que se enseñan son los cuatro del dibujo (spec 3b §4)', () => {
    expect([...MOTIVOS_PERDIO_VISIBLES]).toEqual(['tiempo', 'clase_cancelada', 'clase_movida', 'reformer_fuera']);
  });

  it('los topes, su ventana y el aviso de «está tardando» (spec 3b §4 y §11.7)', () => {
    expect([TOPE_RECHAZOS_HORA, TOPE_COMPRAS_HORA, VENTANA_TOPES_MS, AVISO_TARDA_MS]).toEqual([5, 20, 3_600_000, 120_000]);
  });
});
