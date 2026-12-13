import type { ClaseFicha, Ficha } from '@/lib/equipo/ficha';
import { vencidoAlDevolver } from '@/lib/booking/vencido';
import type { DiasVencido, MotivoDevolver } from '@/lib/equipo/saldo';

/*
 * «Devolverle una clase» (spec parte 1, sección 7; dibujo `devolverP`, p2-linea.js:222-233). Puro: lo usa la hoja en el
 * navegador. `saldo.ts` lee la base, así que sus motivos, días y textos se copian aquí con una prueba de que son iguales
 * (tests/alumnas-devolver.test.ts). El servidor vuelve a revisar todo; esto solo decide qué se enseña.
 */

export const MOTIVOS_DEVOLVER_OPCIONES: readonly { value: MotivoDevolver; label: string }[] = [
  { value: 'se_enfermo', label: 'Se enfermó' },
  { value: 'error_nuestro', label: 'Error nuestro' },
  { value: 'cortesia', label: 'Cortesía' },
  { value: 'otro', label: 'Otro' },
];
/** La pista pide texto: los días van como texto y se vuelven número al mandar. */
export type DiasTexto = '7' | '15' | '30';
export const DIAS_OPCIONES: readonly { value: DiasTexto; label: string }[] = [
  { value: '7', label: '7 días' },
  { value: '15', label: '15 días' },
  { value: '30', label: '30 días' },
];

/** El que da el servidor si la clase ya se devolvió (va escrito en el `throw` de `saldo.ts`). */
const YA_DEVUELTA = 'Esa clase ya se le devolvió.';
/** El error de la red (p2-linea.js:230). */
export const NO_SE_PUDO_DEVOLVER = 'No se pudo devolver. Revisa tu internet y vuelve a intentar.';

export type Numeros = { hoy: number; despues: number };
export type QueDevolver =
  /** `clase: null`: el círculo perdido es de una clase que ya no está entre las pasadas que lee la ficha (sin boleto). */
  /** `venceHoy`: vencido porque hoy es su último día (caso 12 del dinero, 2026-12-12): la hoja lo dice en presente. */
  | { tipo: 'pregunta'; clase: ClaseFicha | null; vencido: boolean; venceHoy: boolean; numeros: Numeros | null; vence: string | null }
  /** `vence`: el día en que venció, si la clase es del paquete que usa (de otro, la ficha no lo sabe). */
  | { tipo: 'vencido_sin_permiso'; clase: ClaseFicha | null; vence: string | null; venceHoy: boolean }
  /**
   * Nada que devolver: sin permiso, no existe, ya devuelta, no perdida (también un círculo tomado o reservado) o del
   * Ilimitado. La ficha no ofrece la entrada en estos casos; solo llega si la ficha cambió entre leerla y tocar, y esa cara
   * no está dibujada: la hoja no se abre.
   */
  | { tipo: 'no' };

/**
 * Qué enseña la hoja para esa reserva. Los números («le quedan hoy» / «le van a quedar») y la fecha de vencimiento solo
 * si la clase es del paquete que usa (está en sus círculos): de otro paquete la ficha no los sabe. Vencido, sin números:
 * queda con exactamente la clase devuelta, y lo que la ficha dice que le queda (0) ya no vale si el servidor responde que
 * sigue vigente (alguien le dio días): por eso tampoco se calculan para después.
 */
export function queDevolver(ficha: Ficha, bookingId: string): QueDevolver {
  if (!ficha.puede.devolver) return { tipo: 'no' };
  const clase = [...ficha.clases.pasadas, ...ficha.clases.proximas].find((c) => c.bookingId === bookingId) ?? null;
  const circulo = ficha.paquete?.circulos.find((c) => c.estado !== 'queda' && c.bookingId === bookingId) ?? null;
  if (!clase && !circulo) return { tipo: 'no' };
  if (clase?.devuelta) return { tipo: 'no' };
  const perdida = clase ? clase.status === 'falta' || clase.status === 'cancelada_tarde' : circulo?.estado === 'perdida';
  if (!perdida) return { tipo: 'no' };
  // Del Ilimitado, antes que el aviso del vencido (el orden de `devolverClase`): ni Gerencia la devuelve.
  if (clase?.delIlimitado) return { tipo: 'no' };
  const delPaquete = circulo !== null && ficha.paquete !== null;
  // Desde su último día ya cuenta como vencido (`vencidoAlDevolver`; caso 3 del dinero, 2026-12-12): con su permiso y días.
  const vencido = clase ? clase.paqueteVencido : ficha.paquete ? ficha.paquete.vencido || vencidoAlDevolver(ficha.paquete.expiresOn, ficha.hoy) : false;
  const vence = delPaquete ? ficha.paquete!.expiresOn : null;
  // Vence hoy: su último día (el de la clase, o el del paquete que usa si no hay boleto).
  const venceHoy = vencido && (clase ? clase.paqueteVenceHoy : ficha.paquete?.expiresOn === ficha.hoy);
  if (vencido && !ficha.puede.devolverVencido) return { tipo: 'vencido_sin_permiso', clase, vence, venceHoy };
  // Lo que cuenta `puedeDevolver` (el permiso, perdida, sin devolver, no del Ilimitado y, vencido, su permiso) ya se miró
  // arriba: no queda otro «no». Si la ficha cambió entre leerla y tocar, el servidor dice el porqué en la hoja.
  const quedan = delPaquete ? ficha.paquete!.quedan : null;
  return {
    tipo: 'pregunta',
    clase,
    vencido,
    venceHoy,
    numeros: !vencido && quedan !== null ? { hoy: quedan, despues: quedan + 1 } : null,
    vence,
  };
}

/**
 * El tropiezo de Recepción con el paquete vencido (decidido por el usuario, ELECCIONES-P2): «Su paquete venció el sábado
 * 5. Pídele a Gerencia que se la devuelva.». Sin la fecha (una clase de otro paquete), «Ese paquete ya venció. Pídele a
 * Gerencia que se la devuelva.» (dibujo de lo apartado, grupo E, `e-vencido`; aprobado el 2026-12-12).
 */
export const textoVencidoSinPermiso = (vence: string | null): string =>
  vence ? `Su paquete venció el ${diaDelVencimiento(vence)}. Pídele a Gerencia que se la devuelva.` : 'Ese paquete ya venció. Pídele a Gerencia que se la devuelva.';

/**
 * El renglón arriba de los días (Gerencia, paquete vencido): «Su paquete venció el sábado 5: dale días.» (p2-linea.js:229)
 * o, sin la fecha (una clase de otro paquete), «Ese paquete ya venció: dale días.» (grupo E, `e-vencido`, 2026-12-12).
 */
export const textoDelVencimiento = (vence: string | null): string =>
  vence ? `Su paquete venció el ${diaDelVencimiento(vence)}: dale días.` : 'Ese paquete ya venció: dale días.';

/*
 * El último día del paquete (caso 12 del dinero, dibujo aprobado el 2026-12-12): las dos hojas del vencido, en presente.
 * Gerencia: «Su paquete vence hoy: dale días.»; Recepción: el título «El paquete de Karla vence hoy» y «Pídele a Gerencia que
 * se la devuelva con más días.».
 */
export const VENCE_HOY_DALE_DIAS = 'Su paquete vence hoy: dale días.';
export const VENCE_HOY_PIDESELA = 'Pídele a Gerencia que se la devuelva con más días.';
/** El título de la hoja de Recepción con el paquete vencido: «… ya venció» (ELECCIONES-P2) o, su último día, «… vence hoy». */
export const tituloVencidoSinPermiso = (nombre: string, venceHoy: boolean) => (venceHoy ? `El paquete de ${nombre} vence hoy` : `El paquete de ${nombre} ya venció`);

export type EstadoDevolver = { motivo: MotivoDevolver | null; dias: DiasTexto };
/** Ningún motivo elegido al abrir; los días arrancan en 7 (p2-linea.js:224, `S.ui.di || '7'`). */
export const DEVOLVER_VACIO: EstadoDevolver = { motivo: null, dias: '7' };

/** Lo que va a `devolverClaseAction`, o null si falta el motivo. Los días, solo con el paquete vencido. */
export function entradaDevolver(
  studentId: string,
  bookingId: string,
  e: EstadoDevolver,
  vencido: boolean,
): { studentId: string; bookingId: string; motivo: MotivoDevolver; dias?: DiasVencido } | null {
  if (!e.motivo) return null;
  return vencido ? { studentId, bookingId, motivo: e.motivo, dias: Number(e.dias) as DiasVencido } : { studentId, bookingId, motivo: e.motivo };
}

/** El botón nombra el resultado (ELECCIONES-P2:109; p2-linea.js:231). */
export function botonDevolver(e: EstadoDevolver, vencido: boolean): { texto: string; listo: boolean } {
  if (!e.motivo) return { texto: 'Elige el motivo', listo: false };
  return { texto: vencido ? `Devolvérsela, con ${e.dias} días` : 'Sí, devolvérsela', listo: true };
}

/** «Listo. A Sofía le quedan 9 clases.» (p2-linea.js:226), con lo que da `quedanTrasDevolver`. */
export const textoDevuelta = (nombre: string, quedan: number) => `Listo. A ${nombre} le ${quedan === 1 ? 'queda 1 clase' : `quedan ${quedan} clases`}.`;

/**
 * Cuántas dice el «Listo»: las del paquete al que regresa la clase, como las enseñó la hoja (`numeros.despues`); con el
 * paquete vencido, 1 (queda con la devuelta: `devolverEnTx` le quita las que no usó). Sin números (una clase de otro
 * paquete), el `quedan` del servidor: suma todos sus paquetes, pero la hoja no enseñó ningún número con qué chocar.
 */
export function quedanTrasDevolver(numeros: Numeros | null, vencido: boolean, delServidor: number): number {
  if (vencido) return 1;
  return numeros ? numeros.despues : delServidor;
}

/**
 * El aviso tras devolver: «Listo…» y, solo si el servidor dice que se puede (`puedeDeshacer`; si movió la fila, no: C7),
 * lo que pide «Deshacer». También con el paquete vencido (D-T10 = A, 2026-12-09). Los 15 minutos y «cambió después» los
 * revisa el servidor al deshacer (`deshacerCambio`); su texto lo enseña el aviso (`showUndo`).
 */
export function avisoDevuelta(
  nombre: string,
  numeros: Numeros | null,
  vencido: boolean,
  r: { adjustmentId: string; puedeDeshacer: boolean; quedan: number },
): { texto: string; deshacer: { adjustmentId: string } | null } {
  return { texto: textoDevuelta(nombre, quedanTrasDevolver(numeros, vencido, r.quedan)), deshacer: r.puedeDeshacer ? { adjustmentId: r.adjustmentId } : null };
}

/** Tras la red caída, el reintento que dice «ya se le devolvió»: el primer envío sí se guardó y se perdió su respuesta. */
export const yaSeHabiaDevuelto = (mensaje: string, trasRedCaida: boolean) => trasRedCaida && mensaje === YA_DEVUELTA;

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const partes = (fecha: string) => {
  const [a, m, d] = fecha.split('-').map(Number);
  return { d, m, dia: DIAS[new Date(Date.UTC(a, m - 1, d)).getUTCDay()] };
};
/** «Miércoles 2 de diciembre», arriba de la hora en el boleto (p2-linea.js:228). */
export function fechaDelBoleto(fecha: string): string {
  const { d, m, dia } = partes(fecha);
  return `${dia[0].toUpperCase()}${dia.slice(1)} ${d} de ${MESES[m - 1]}`;
}
/** «sábado 5», en «Su paquete venció el sábado 5: dale días.» (p2-linea.js:229, devven). */
export function diaDelVencimiento(fecha: string): string {
  const { d, dia } = partes(fecha);
  return `${dia} ${d}`;
}
/**
 * Abajo de la hora: «Faltó a esta clase» (bloque 2) o «Canceló tarde esta clase» (dibujo de lo apartado, grupo E, punto 7,
 * aprobado el 2026-12-12). Las demás no se devuelven: sin renglón.
 */
export const abajoDelBoleto = (status: ClaseFicha['status']): string | null =>
  status === 'falta' ? 'Faltó a esta clase' : status === 'cancelada_tarde' ? 'Canceló tarde esta clase' : null;
