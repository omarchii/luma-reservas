/**
 * Se llegó por /cuenta/salud en computadora: `SaludRuta` pide la ventana y pasa a /cuenta/datos con `router.replace`, y
 * Mis datos abre la ventana de Tu salud al montarse. Vive solo en el navegador (el servidor nunca la cambia, así que
 * una carga completa de /cuenta/datos no la ve y no hay diferencia al hidratar). No es `window.history`: ver B1 de la
 * revisión del 2026-12-04.
 *
 * La marca caduca a los 20 segundos: si la navegación a Mis datos se corta (toca otra sección del menú antes de
 * que llegue), la ventana no se abre sola en la siguiente visita. 20 y no menos: con la red lenta, o la primera vez
 * que el servidor de desarrollo compila Mis datos, la llegada tarda varios segundos. Que no se use dos veces lo cuida
 * `soltarAbrirSalud` al montarse Mis datos.
 */
const VIGENCIA_MS = 20_000;

let hasta = 0;

/** `SaludRuta` en computadora, justo antes de pasar a /cuenta/datos. */
export function pedirAbrirSalud() {
  hasta = Date.now() + VIGENCIA_MS;
}

/** Mis datos al montarse: ¿hay que abrir la ventana? No la apaga (con StrictMode el inicio corre dos veces). */
export function hayQueAbrirSalud(): boolean {
  return hasta > Date.now();
}

/** Mis datos, ya montada: la marca se usa una sola vez. */
export function soltarAbrirSalud() {
  hasta = 0;
}
