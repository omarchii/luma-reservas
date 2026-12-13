import { addDays, dayMonth, isRealDate, unAnoDespues } from '@/lib/booking/time';
import type { Ficha } from '@/lib/equipo/ficha';
import type { MOTIVOS_AJUSTAR } from '@/lib/equipo/saldo';

/*
 * «Ajustar lo de Sofía» (spec parte 1, sección 7; dibujo `ajustarP`, p2-linea.js:236-246). Puro: lo usa la hoja en el
 * navegador. `saldo.ts` lee la base, así que sus motivos, tope y textos se copian aquí con una prueba de que son iguales
 * (tests/alumnas-ajustar.test.ts). El servidor vuelve a revisar todo; esto solo arma y explica.
 */

export type MotivoAjustar = (typeof MOTIVOS_AJUSTAR)[number];
/** Los motivos, en un renglón (ELECCIONES-P2, «Ajustar lo suyo»; `MOTA`, p2-linea.js:236). */
export const MOTIVOS_AJUSTAR_OPCIONES: readonly { value: MotivoAjustar; label: string }[] = [
  { value: 'salud_viaje', label: 'Salud o viaje' },
  { value: 'correccion', label: 'Corrección' },
  { value: 'cortesia', label: 'Cortesía' },
  { value: 'otro', label: 'Otro' },
];
export const QUEDAN_TOPE = 200;
export const QUEDAN_FUERA_TEXTO = `Las clases van de 0 a ${QUEDAN_TOPE}.`;
export const FECHA_NO_EXISTE_TEXTO = 'Esa fecha no existe.';
/** Los de `ajustarPaquete` que van escritos en su `throw` (no se exportan de `saldo.ts`). */
const ANTES_DE_EMPEZAR = 'No puede vencer antes de empezar.';
const SIN_CAMBIOS = 'No cambiaste nada.';
/** El error de la red (estado `error` de ajustar, p2-linea.js:244). */
export const NO_SE_PUDO_GUARDAR = 'No se pudo guardar. Revisa tu internet y vuelve a intentar.';

/** La pista pide texto: los días van como texto. */
export type DiasMas = '3' | '7' | '15';
export const MAS_DIAS_OPCIONES: readonly { value: DiasMas; label: string }[] = [
  { value: '3', label: '+3' },
  { value: '7', label: '+7' },
  { value: '15', label: '+15' },
];

/**
 * `quedan: null` en el Ilimitado (solo cambia su fecha). `vencido`: ya venció (la ficha lo enseña con `quedan: 0`); las que
 * no usó no regresan (respuesta 3 del usuario, 2026-12-09): se manda siempre `quedan` y «+N» cuenta desde hoy.
 * `vencieron`: solo vencido y con clases, las que se le vencieron sin usar (lo cuenta el servidor, `Ficha.paquete.vencieron`).
 */
export type PaqueteAjustable = {
  id: string;
  name: string;
  startsOn: string;
  expiresOn: string;
  quedan: number | null;
  ilimitado: boolean;
  vencido: boolean;
  vencieron?: number;
  /**
   * El que espera en fila detrás de este (solo el que usa: `Ficha.enFila`, el primero), con sus clases (null el Ilimitado).
   * Dejar este en 0 o vencido lo hace empezar ese día (caso 13 del dinero: `avisoDelQueSigue`).
   */
  sigue?: { clases: number | null };
};

/**
 * El paquete que se ajusta: el que usa (con lo que le queda, como lo enseña la ficha; vencido, 0) o uno «por empezar»,
 * también con lo que le queda (`porEmpezar[].quedan`, su saldo: si ya se ajustó antes de empezar, no es `classes`).
 * `no`: sin permiso, uno en fila o uno que ya no está. La ficha no ofrece «Ajustar» en esos casos (tarea 7); solo llega si
 * la ficha cambió entre leerla y tocar, y esa cara no está dibujada: la hoja no se abre (como devolver).
 */
export function paqueteParaAjustar(ficha: Ficha, packageId: string): { tipo: 'si'; p: PaqueteAjustable } | { tipo: 'no' } {
  if (!ficha.puede.ajustar) return { tipo: 'no' };
  const u = ficha.paquete;
  if (u && u.id === packageId) {
    return {
      tipo: 'si',
      p: {
        id: u.id,
        name: u.name,
        startsOn: u.startsOn,
        expiresOn: u.expiresOn,
        quedan: u.classes === null ? null : (u.quedan ?? 0),
        ilimitado: u.classes === null,
        vencido: u.vencido,
        ...(u.vencido && u.classes !== null ? { vencieron: u.vencieron ?? 0 } : {}),
        ...(ficha.enFila.length > 0 ? { sigue: { clases: ficha.enFila[0].classes } } : {}),
      },
    };
  }
  const pe = ficha.porEmpezar.find((x) => x.id === packageId);
  if (pe) {
    return {
      tipo: 'si',
      p: { id: pe.id, name: pe.name, startsOn: pe.startsOn, expiresOn: pe.expiresOn, quedan: pe.classes === null ? null : (pe.quedan ?? 0), ilimitado: pe.classes === null, vencido: false },
    };
  }
  return { tipo: 'no' };
}

export type EstadoAjuste = { quedan: number | null; vence: string; mas: DiasMas | null; motivo: MotivoAjustar | null };
/** Como está, ninguna opción de días y ningún motivo (p2-linea.js:238). */
export const estadoInicial = (p: PaqueteAjustable): EstadoAjuste => ({ quedan: p.quedan, vence: p.expiresOn, mas: null, motivo: null });
export const quitarUna = (e: EstadoAjuste): EstadoAjuste => (e.quedan === null ? e : { ...e, quedan: Math.max(0, e.quedan - 1) });
export const darUna = (e: EstadoAjuste): EstadoAjuste => (e.quedan === null ? e : { ...e, quedan: Math.min(QUEDAN_TOPE, e.quedan + 1) });
/**
 * «+3», «+7», «+15»: desde el vencimiento de antes (no se suman entre sí: `fc(v0 + di)`, p2-linea.js:243). Con el paquete
 * vencido, desde `hoy` (día del estudio), como los días de devolver: de un vencimiento viejo lo dejarían vencido igual.
 */
export const masDias = (e: EstadoAjuste, p: PaqueteAjustable, mas: DiasMas, hoy: string): EstadoAjuste => ({
  ...e,
  mas,
  vence: addDays(p.vencido ? hoy : p.expiresOn, Number(mas)),
});
/**
 * El `max` del campo de fecha: un año desde hoy, el tope del servidor (`venceTope`, saldo.ts; caso 6 de la revisión del
 * dinero, 2026-12-12), o su vencimiento de hoy si ya pasa de ahí (el campo no nace inválido). Si aun así llega una más lejana
 * (escrita a mano o sumando días), `venceMuyLejos` (caso 14 del dinero).
 */
export const venceMaximo = (p: Pick<PaqueteAjustable, 'expiresOn'>, hoy: string) => {
  const tope = unAnoDespues(hoy);
  return p.expiresOn > tope ? p.expiresOn : tope;
};
/**
 * La fecha grande de la caja: «12 ene» y, solo si no es de este año, el año aparte, más chico (caso 14 del dinero, opción B,
 * aprobada el 2026-12-12). El botón no lleva el año («hasta el 12 ene»): no cabría junto a «No, dejarlo así».
 */
export const fechaGrande = (fecha: string, hoy: string): { dia: string; ano: string | null } => ({ dia: dayMonth(fecha), ano: fecha.slice(0, 4) === hoy.slice(0, 4) ? null : fecha.slice(0, 4) });
/**
 * Más de un año desde hoy (caso 14, opción A, aprobada el 2026-12-12): avisa en cuanto la elige y el botón se apaga con
 * «Cambia la fecha». La misma regla que el servidor (`ajustarPaquete`): solo si la fecha cambió.
 */
export const venceMuyLejos = (p: Pick<PaqueteAjustable, 'expiresOn'>, e: Pick<EstadoAjuste, 'vence'>, hoy: string) => e.vence !== p.expiresOn && e.vence > unAnoDespues(hoy);
/** El error del tope, del dibujo: «Lo más lejos que puede vencer es el 12 dic 2027, a un año de hoy.». Lo usa también el servidor. */
export function textoVenceMuyLejos(hoy: string): string {
  const tope = unAnoDespues(hoy);
  return `Lo más lejos que puede vencer es el ${dayMonth(tope)} ${tope.slice(0, 4)}, a un año de hoy.`;
}
/**
 * El renglón arriba de los botones cuando hay otro paquete en fila y este se deja en 0 clases o con una fecha que ya pasó
 * (caso 13 del dinero, opción B, aprobada el 2026-12-12): «Con 0 clases, este se acaba y empieza el de 12.» / «Con esa fecha,
 * este se vence y empieza el de 12.» (el número: las clases del que sigue). Sin otro en fila, nada. Si el que sigue es un
 * Ilimitado, el dibujo no lo trae: nada.
 */
export function avisoDelQueSigue(p: PaqueteAjustable, e: EstadoAjuste, hoy: string): string | null {
  if (!p.sigue || p.sigue.clases === null || p.vencido) return null;
  const n = p.sigue.clases;
  if (!p.ilimitado && e.quedan === 0 && p.quedan !== 0) return `Con 0 clases, este se acaba y empieza el de ${n}.`;
  if (e.vence !== p.expiresOn && e.vence < hoy) return `Con esa fecha, este se vence y empieza el de ${n}.`;
  return null;
}
/** Una fecha del calendario (D-T11 = A, 2026-12-09): la opción de la pista se suelta. */
export const otraFecha = (e: EstadoAjuste, fecha: string): EstadoAjuste => ({ ...e, mas: null, vence: fecha });

/**
 * Lo que va al servidor: solo lo que cambió (si va igual, «No cambiaste nada.»). Con el paquete vencido, en cuanto algo
 * cambia va también `quedan`, el número de la caja: el servidor lo compara con su saldo real (`balanceOf`), que puede traer
 * las que no usó, y sin él le regresarían (respuesta 3 del 2026-12-09). El Ilimitado nunca manda `quedan`.
 */
export function cambiosDelAjuste(p: PaqueteAjustable, e: EstadoAjuste): { quedan?: number; vence?: string } {
  const cuenta = !p.ilimitado && e.quedan !== null ? e.quedan : null;
  const cambiaQuedan = cuenta !== null && cuenta !== p.quedan;
  const cambiaVence = e.vence !== p.expiresOn;
  if (!cambiaQuedan && !cambiaVence) return {};
  return {
    ...((cambiaQuedan || p.vencido) && cuenta !== null ? { quedan: cuenta } : {}),
    ...(cambiaVence ? { vence: e.vence } : {}),
  };
}

/** Lo que el servidor rechazaría por forma, con su campo. La clase reservada después de la fecha la ve solo el servidor. */
export function revisarAjuste(p: PaqueteAjustable, e: EstadoAjuste): { field: 'quedan' | 'vence'; message: string } | null {
  if (e.quedan !== null && (!Number.isInteger(e.quedan) || e.quedan < 0 || e.quedan > QUEDAN_TOPE)) return { field: 'quedan', message: QUEDAN_FUERA_TEXTO };
  if (!isRealDate(e.vence)) return { field: 'vence', message: FECHA_NO_EXISTE_TEXTO };
  if (e.vence < p.startsOn) return { field: 'vence', message: ANTES_DE_EMPEZAR };
  return null;
}

export type EntradaAjustar = { studentId: string; packageId: string; quedan?: number; vence?: string; motivo: MotivoAjustar; vio: { quedan: number | null; vence: string } };
/**
 * Lo que va a `ajustarPaqueteAction`, o null sin cambios o sin motivo. Siempre con `vio`, lo que la hoja enseñó al abrir: si su
 * paquete cambió mientras tanto, el servidor no guarda (caso 16 del dinero; `PAQUETE_CAMBIO_AL_AJUSTAR`).
 */
export function entradaAjustar(studentId: string, p: PaqueteAjustable, e: EstadoAjuste): EntradaAjustar | null {
  const c = cambiosDelAjuste(p, e);
  if (!e.motivo || Object.keys(c).length === 0) return null;
  return { studentId, packageId: p.id, ...c, motivo: e.motivo, vio: { quedan: p.quedan, vence: p.expiresOn } };
}

/**
 * Su paquete cambió con la hoja abierta (caso 16 del dinero, opción A, aprobada el 2026-12-12): la hoja se pone al día sola con
 * el paquete vuelto a leer (`ahora`). Lo que se había movido se borra (ya no significa lo mismo); el motivo se queda.
 */
export const alDiaTrasCambio = (ahora: PaqueteAjustable, e: EstadoAjuste): EstadoAjuste => ({ ...estadoInicial(ahora), motivo: e.motivo });
/** La caja de clases que cambió, en tierra: «clases · al abrir tenía 3» (caso 16). */
export const etiquetaAlAbrir = (antes: Pick<PaqueteAjustable, 'quedan'>) => `clases · al abrir tenía ${antes.quedan}`;
/**
 * La caja de la fecha que cambió, en tierra: «al abrir vencía el 12 ene» (caso 16 cuando cambió la fecha, opción A, aprobada el
 * 2026-12-13): sin «vence ·» («vencía» ya lo dice) y sin año, como el dibujo (el año ya lo enseña la fecha grande de la caja;
 * con año, a 390 baja a dos renglones y descuadra los botones de las dos cajas).
 */
export const etiquetaVenciaAlAbrir = (antes: Pick<PaqueteAjustable, 'expiresOn'>, hoy: string) =>
  `al abrir vencía el ${fechaGrande(antes.expiresOn, hoy).dia}`;
/**
 * Ya al día tras el cambio (caso 16): qué caja cambió (va en tierra, con su renglón «al abrir…»). La que no cambió, null: en
 * blanco con su «sin cambio». Si cambiaron las dos, las dos.
 */
export function cajasTrasCambio(antes: PaqueteAjustable, ahora: PaqueteAjustable, hoy: string): { clases: string | null; vence: string | null } {
  return {
    clases: antes.quedan !== ahora.quedan ? etiquetaAlAbrir(antes) : null,
    vence: antes.expiresOn !== ahora.expiresOn ? etiquetaVenciaAlAbrir(antes, hoy) : null,
  };
}

const clases = (n: number) => `${n} ${n === 1 ? 'clase' : 'clases'}`;

/**
 * El botón nombra el resultado (ELECCIONES-P2, «Lo que decidió Claude…»): con cualquier cambio, las clases que le quedan y
 * hasta cuándo, como el dibujo (`'Dejarle ' + q + ' clases, hasta el ' + fc(v0 + di)`, p2-linea.js:241), también si solo
 * cambió una de las dos. Lo apartado, grupo F (aprobado el 2026-12-12): el Ilimitado, «Dejarlo hasta el 8 ene» (`f-ilim`);
 * vencido, para revivirlo hacen falta clases y días, y mientras falte algo el botón apagado dice qué falta («Falta darle
 * clases», «Falta darle días», `f-vencido`). `hoy`: el día del estudio (vence hoy ya vale: `vencido` es antes de hoy).
 */
export function botonAjustar(p: PaqueteAjustable, e: EstadoAjuste, hoy: string): { texto: string; listo: boolean } {
  const c = cambiosDelAjuste(p, e);
  if (c.quedan === undefined && c.vence === undefined) return { texto: 'Cambia algo primero', listo: false };
  if (venceMuyLejos(p, e, hoy)) return { texto: 'Cambia la fecha', listo: false };
  const sinCuenta = p.ilimitado || e.quedan === null;
  if (p.vencido && !sinCuenta && e.quedan === 0) return { texto: 'Falta darle clases', listo: false };
  if (p.vencido && e.vence < hoy) return { texto: 'Falta darle días', listo: false };
  if (!e.motivo) return { texto: 'Elige el motivo', listo: false };
  if (sinCuenta) return { texto: `Dejarlo hasta el ${dayMonth(e.vence)}`, listo: true };
  return { texto: `Dejarle ${clases(e.quedan ?? 0)}, hasta el ${dayMonth(e.vence)}`, listo: true };
}

/**
 * «clases · sin cambio» / «clases · tenía 8» y «vence · sin cambio» / «vence · era el 14 dic» (p2-linea.js:242-243). Vencido
 * (grupo F, `f-vencido`): «clases · se le vencieron 4» mientras no le dé clases (cuántas, del servidor; decidido el
 * 2026-12-12) y luego «clases · tenía 0»; la fecha, «venció · sin cambio» y, con otra, «vence · venció el 8 dic». Si no se
 * le venció ninguna (las usó todas), «sin cambio»: el dibujo no trae «se le vencieron 0».
 */
export const etiquetaClases = (p: PaqueteAjustable, e: EstadoAjuste) =>
  e.quedan !== p.quedan ? `clases · tenía ${p.quedan}` : p.vencido && p.vencieron ? `clases · se le vencieron ${p.vencieron}` : 'clases · sin cambio';
export const etiquetaVence = (p: PaqueteAjustable, e: EstadoAjuste) =>
  e.vence === p.expiresOn ? (p.vencido ? 'venció · sin cambio' : 'vence · sin cambio') : `vence · ${p.vencido ? 'venció' : 'era'} el ${dayMonth(p.expiresOn)}`;

/**
 * «Listo. Sofía tiene 9 clases, hasta el 21 dic.» (p2-linea.js:240): lo del paquete ajustado, como lo dijo el botón. Las
 * clases son las que se mandaron (el número final de ese paquete) o, si solo cambió la fecha, las que tenía; `vence`, la
 * del servidor (la de ese paquete). No usa el `quedan` del servidor: suma todos sus paquetes. El Ilimitado: el texto del
 * plan; el dibujo de lo apartado (grupo F) trae su hoja pero no su «Listo» (por confirmar con el usuario).
 */
export function textoAjustado(nombre: string, p: PaqueteAjustable, enviado: { quedan?: number; vence?: string }, vence: string): string {
  if (p.ilimitado) return `Listo. El paquete de ${nombre} vence el ${dayMonth(vence)}.`;
  return `Listo. ${nombre} tiene ${clases(enviado.quedan ?? p.quedan ?? 0)}, hasta el ${dayMonth(vence)}.`;
}

/**
 * El aviso tras ajustar: «Listo…» y, solo si el servidor dice que se puede (`puedeDeshacer`; si movió la fila, no: C7), lo
 * que pide «Deshacer». Los 15 minutos, «cambió algo después» (`CAMBIO_DESPUES`) y «la fila ya se movió» (`FILA_MOVIDA`) los
 * revisa el servidor al deshacer (`deshacerCambio`); su texto lo enseña el aviso (`showUndo`).
 */
export function avisoAjustado(
  nombre: string,
  p: PaqueteAjustable,
  enviado: { quedan?: number; vence?: string },
  r: { adjustmentId: string; puedeDeshacer: boolean; vence: string },
): { texto: string; deshacer: { adjustmentId: string } | null } {
  return { texto: textoAjustado(nombre, p, enviado, r.vence), deshacer: r.puedeDeshacer ? { adjustmentId: r.adjustmentId } : null };
}

/**
 * Tras la red caída, el reintento que dice «No cambiaste nada.»: lo de la hoja ya es lo guardado (el primer envío llegó).
 * Se puede porque `quedan` y `vence` son números finales: reintentar no suma dos veces.
 */
export const yaSeHabiaAjustado = (mensaje: string, trasRedCaida: boolean) => trasRedCaida && mensaje === SIN_CAMBIOS;
