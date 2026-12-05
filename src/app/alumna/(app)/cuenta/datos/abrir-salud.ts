/**
 * Se llegó por /cuenta/salud en computadora: `SaludRuta` la prende y pasa a /cuenta/datos con `router.replace`, y
 * Mis datos abre la ventana de Tu salud al montarse. Vive solo en el navegador (el servidor nunca la cambia, así que
 * una carga completa de /cuenta/datos la ve apagada y no hay diferencia al hidratar). No es `window.history`: ver B1
 * de la revisión del 2026-12-04.
 */
export const abrirSalud = { pendiente: false };
