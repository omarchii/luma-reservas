/*
 * Las notas de `gateway_event` que escribe la aplicación de avisos (`aplicarAvisoTx`, aplicar.ts). Van aparte, sin base, para
 * que «Por revisar» (src/lib/panel/por-revisar/frases.ts) sepa por qué no cuadró un aviso sin cargar el servicio.
 */

/** La nota de `gateway_event` (provisionales, decisión 4: Fable las revisa con «Por revisar» del 3b). */
export const NOTAS_AVISO = {
  sinPago: 'No encontramos el pago.',
  sinReembolso: 'No encontramos el reembolso.',
  monto: 'El monto no cuadra.',
  moneda: 'No es en pesos.',
  noConfirma: 'La pasarela no confirma el pago.',
  sinReferencia: 'El aviso no trae la referencia del pago.',
  otraReferencia: 'La referencia no es la del pago.',
  noCubre: 'El pago no cubre la venta.',
  yaSalio: 'El cobro ya se devolvió o tiene un contracargo.',
  externo: 'Reembolso hecho fuera del sistema.',
  contracargo: 'Contracargo.',
  speiSinPago: 'SPEI sin venta.',
  desconocido: 'Aviso de dinero que no sabemos leer.',
  noEspera: 'El reembolso no lo esperaba.',
  yaPagado: 'Ya estaba pagado.',
  noPendiente: 'El pago ya no estaba pendiente.',
  yaAplicado: 'Ya estaba aplicado.',
  sinDinero: 'No mueve dinero.',
  enProceso: 'El cobro sigue en proceso.',
  resueltoAMano: 'Gerencia ya lo resolvió a mano.',
} as const;

/** Cómo empieza la nota de un cobro con más de un cargo cobrado (`notaDeVariosCargos`). Lleva sus ids: así uno nuevo se distingue de los ya avisados. */
export const NOTA_VARIOS_CARGOS = 'Más de un cargo cobrado: ';
export const notaDeVariosCargos = (cargos: readonly string[]) => [...`${NOTA_VARIOS_CARGOS}${cargos.join(', ')}.`].slice(0, 280).join('');
/** Los cargos que ya dijo esa nota. */
export const cargosDeLaNota = (nota: string | null): string[] => (nota?.startsWith(NOTA_VARIOS_CARGOS) ? nota.slice(NOTA_VARIOS_CARGOS.length).replace(/\.$/, '').split(', ') : []);
