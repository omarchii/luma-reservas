import { addDays, dayLabelShort, dayMonth, laHora, timeLabel } from '@/lib/booking/time';
import type { Ficha } from '@/lib/equipo/ficha';
import type { PaqueteParaVender } from '@/lib/equipo/para-vender';
import type { Pago, PaqueteAVender, VentaGuardada } from '@/lib/equipo/ventas';
import { formatMXN } from '@/lib/formato-dinero';
import { NOMBRE_FORMA, PAGO_VACIO, elegirCortesia, pagoParaEnviar, type EstadoPago } from '@/lib/panel/alumnas/pago';
import type { PermissionKey } from '@/lib/permissions/catalog';

/*
 * Armar lo que se vende (plan de Alumnas, tarea 2). Puro: lo usan las cuatro hojas que venden (desde la ficha, el alta,
 * «Llegó sin reserva» y «Vender y reservar»), en el navegador; del servidor, solo tipos.
 */

/**
 * El id de una venta (C3): nace una vez al montar la hoja (cada apertura monta de nuevo) y se queda en sus reintentos. Si
 * quedó una venta pendiente de esa hoja (la red se cayó sin respuesta: `pendienteDe`, `pendientes.ts`, tarea 4), la hoja
 * reusa ese id en vez de pedir uno nuevo.
 */
export function nuevoVentaId(): string {
  return crypto.randomUUID();
}
/** El id de un alta sin paquete (`altaSchema.altaId`), con la misma regla (también la del pendiente). Dos nombres para que cada hoja diga cuál es. */
export function nuevoAltaId(): string {
  return crypto.randomUUID();
}

/**
 * Lo único que arma lo que se vende: siempre con `vio` (las clases y la vigencia que enseñó la hoja), para que el servidor
 * no dé otra cosa si cambiaron (`PAQUETE_CAMBIO`). El plan de Ajustes lo hace obligatorio después.
 */
export function armarPaquete(p: PaqueteParaVender, ventaId: string, pago: Pago): PaqueteAVender {
  return { ventaId, typeKey: p.key, vio: { clases: p.classes, vigenciaDias: p.validityDays }, pago };
}

/**
 * Lo que manda la hoja que vende desde la ficha (`venderPaqueteAction`): la alumna y el paquete con `armarPaquete`, con el
 * pago de `pagoParaEnviar` (el precio que se enseña, `precioVisto`). Si el pago no cuadra, `null`: no se manda nada (el
 * botón va apagado). Así la hoja no puede mandar un pago que no cuadre ni sin `vio`.
 */
export function ventaParaMandar(studentId: string, p: PaqueteParaVender, ventaId: string, e: EstadoPago): ({ studentId: string } & PaqueteAVender) | null {
  const pago = pagoParaEnviar(e, p.priceCents);
  return pago ? { studentId, ...armarPaquete(p, ventaId, pago) } : null;
}

/*
 * Copias de `PRECIO_CAMBIO`, `PAQUETE_CAMBIO` y el texto de `ventas.ts:144` (`ventas.ts` lee la base y no llega al
 * navegador; la prueba comprueba que son iguales).
 */
const RELEER: readonly string[] = [
  'El precio de ese paquete cambió. Revísalo antes de cobrar.',
  'Ese paquete cambió. Revísalo antes de seguir.',
  'Ese paquete ya no se vende.',
];
/**
 * Si el error de vender pide volver a leer los paquetes (`paquetesParaVenderAction`): la hoja enseña el precio o el
 * paquete nuevo y se queda con lo elegido y los montos (si el paquete ya no está, vuelve al paso del paquete con el error).
 */
export function pideReleer(mensaje: string): boolean {
  return RELEER.includes(mensaje);
}

/** El paquete elegido, si sigue en la lista y se puede vender (la muestra que ya tomó, no). */
export function paqueteElegido(ps: PaqueteParaVender[], key: string | null): PaqueteParaVender | null {
  if (key === null) return null;
  return ps.find((p) => p.key === key && !p.yaLaTomo) ?? null;
}

/*
 * Lo que dicen las hojas que venden (tarea 4). Un solo lugar para las cuatro: vender desde la ficha (4), el alta (9),
 * «Llegó sin reserva» (13) y «Vender y reservar» (14). Los textos son los del dibujo.
 */

/** Lo que ya tiene: su paquete, los que esperan en fila y los dados con su fecha que aún no empiezan (de su ficha). */
export type ConPaquete = Pick<Ficha, 'paquete' | 'enFila' | 'porEmpezar'>;

/** La red caída, con lo que no se pudo (p6-linea.js:283 y 302; p2-linea.js:303 y 328). Uno por hoja: 4, 9, 13 y 14. */
export const noSePudo = (que: 'guardar' | 'dar de alta' | 'reservar' | 'vender ni reservar') => `No se pudo ${que}. Revisa tu internet y vuelve a intentar.`;

/*
 * Copia de `VENTA_REPETIDA` (`src/lib/equipo/ventas.ts:60`, que lee la base: no se importa; la prueba compara). El mismo
 * `ventaId` llegó con otra venta: la primera sí quedó (la red se cayó a la vuelta y después cambió algo, o se volvió a abrir
 * la hoja con la venta pendiente). Las cuatro hojas que venden no enseñan ese texto: vuelven a leer (la ficha o la clase),
 * avisan `YA_QUEDO` y se cierran (respuesta 2 del usuario, 2026-12-09).
 */
const VENTA_REPETIDA_COPIA = 'No pudimos guardar esta venta. Vuelve a abrir «Vender paquete».';
export const esVentaRepetida = (mensaje: string) => mensaje === VENTA_REPETIDA_COPIA;
/** El aviso de cierre cuando la venta ya había quedado (`VENTA_REPETIDA`, o la que volvió bien ya estaba en su ficha: `yaLoTenia`). */
export const YA_QUEDO = 'Esta venta ya había quedado guardada.';

const FORMAS = ['efectivo', 'tarjeta', 'transferencia'] as const;
/** Lo que el servidor manda en `actual` con `VENTA_REPETIDA` (`VentaGuardada`, ventas.ts): se revisa su forma antes de usarlo. */
export function esVentaGuardada(x: unknown): x is VentaGuardada {
  if (typeof x !== 'object' || x === null) return false;
  const g = x as Record<string, unknown>;
  return (
    typeof g.cortesia === 'boolean' &&
    typeof g.totalCents === 'number' &&
    Array.isArray(g.pagos) &&
    g.pagos.every((p: unknown) => typeof p === 'object' && p !== null && FORMAS.includes((p as { method: never }).method) && typeof (p as { amountCents: unknown }).amountCents === 'number')
  );
}

/** El aviso de la hoja cuando la venta ya había quedado con otra forma de pago (caso 15). `abajo` null: el de la boleta del paso. */
export type AvisoGuardada = { titulo: string; abajo: string[] | null; precio: string; renglon: string };
const COMO = (f: (typeof FORMAS)[number]) => NOMBRE_FORMA[f].como;
const EN_PAGOS = ['', '', 'en dos pagos', 'en tres pagos'];
/**
 * Cambió la forma de pago tras una respuesta perdida y la venta ya había quedado (caso 15 del dinero, opción A, aprobada el
 * 2026-12-12): la hoja se queda y avisa «Quedó guardada en efectivo» («…en dos pagos», «…como cortesía»), con la boleta de
 * esa venta y «El cambio a tarjeta no se guardó. Si pagó así, avísale a Gerencia.» (si quedó como cortesía: «El cobro con
 * tarjeta no se guardó. Si sí pagó, avísale a Gerencia.»). `mandada`: lo que se acaba de mandar.
 *
 * null (el aviso de arriba de siempre, `YA_QUEDO`, y la hoja se cierra) en lo que el dibujo no trae: sin lo guardado (otro
 * paquete u otra alumna: el servidor no lo dice), o si lo mandado era cortesía o repartido.
 */
export function avisoVentaGuardada(guardada: VentaGuardada | undefined, mandada: Pago): AvisoGuardada | null {
  if (!guardada || mandada.cortesia || mandada.pagos.length !== 1) return null;
  const nueva = mandada.pagos[0].method;
  if (guardada.cortesia) {
    return { titulo: 'Quedó guardada como cortesía', abajo: null, precio: '$0', renglon: `El cobro ${COMO(nueva)} no se guardó. Si sí pagó, avísale a Gerencia.` };
  }
  const n = guardada.pagos.length;
  if (n === 0 || n >= EN_PAGOS.length || (n === 1 && guardada.pagos[0].method === nueva)) return null;
  const renglon = `El cambio a ${nueva} no se guardó. Si pagó así, avísale a Gerencia.`;
  const precio = formatMXN(guardada.totalCents);
  if (n === 1) return { titulo: `Quedó guardada ${COMO(guardada.pagos[0].method)}`, abajo: null, precio, renglon };
  return { titulo: `Quedó guardada ${EN_PAGOS[n]}`, abajo: guardada.pagos.map((p) => `${formatMXN(p.amountCents)} ${COMO(p.method)}`), precio, renglon };
}

/*
 * Los errores de la muestra al vender: `src/lib/booking/packages.ts:34` y, si la tomó otra cuenta con su celular,
 * `muestraOtraCuenta` (con «Ver las alumnas») o `MUESTRA_YA_USADA` (sin él: no nombra a nadie), de
 * `src/lib/booking/muestra.ts:35-37`, que lee la base: no se importa; la prueba compara. Como los de `pideReleer`, piden
 * volver a leer los paquetes: la muestra sale apagada y la hoja regresa al paso del paquete.
 */
const MUESTRA_UNA_VEZ = 'La clase muestra es una sola vez.';
const MUESTRA_YA_USADA_COPIA = 'La clase muestra ya se usó con este celular.';
export const esDeLaMuestra = (m: string) =>
  m === MUESTRA_UNA_VEZ || m === MUESTRA_YA_USADA_COPIA || m.startsWith('Ya tomó la clase muestra con otra cuenta');

/**
 * El paquete nuevo espera su turno (`fila2`, p2-linea.js:275): la regla de `grantPackageTx` (packages.ts:46) y
 * `ultimoDeLaFila` (fila.ts:44-49; paso 3). La muestra nunca hace fila: empieza hoy. Los demás esperan si tiene uno que
 * todavía usa (no vencido, con clases o Ilimitado), uno en fila (aunque ya reservó todas sus clases) o uno dado con su fecha
 * que aún no empieza, con clases o Ilimitado (revisión aparte, M1).
 */
export function esperaSuTurno(f: ConPaquete, p: Pick<PaqueteParaVender, 'isTrial'>, hoy: string): boolean {
  if (p.isTrial) return false;
  const u = f.paquete;
  const loUsa = !!u && !u.vencido && u.expiresOn >= hoy && (u.quedan === null || u.quedan > 0);
  return loUsa || f.enFila.length > 0 || f.porEmpezar.some((x) => x.quedan === null || x.quedan > 0);
}

/**
 * El día en que vence un paquete que empieza hoy, como lo guarda el servidor (`expiresOn = addDays(startsOn, validityDays)`,
 * packages.ts:57) y ese día todavía vale (`coversDate`, decide.ts:36): la ficha dirá después el mismo día. El dibujo cuenta
 * uno menos (`fin = 9 + P.d - 1`): manda el servidor (paso 3; revisión aparte, I2).
 */
const ultimoDia = (p: Pick<PaqueteParaVender, 'validityDays'>, hoy: string) => addDays(hoy, p.validityDays);
const LARGA = new Intl.DateTimeFormat('es-MX', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
/** «viernes 8 de enero» (`fl`, p2-linea.js:12). Intl pone una coma después del día de la semana; el dibujo no. */
export const diaLargo = (fecha: string) => LARGA.format(new Date(`${fecha}T12:00:00Z`)).replace(',', '');

/** La boleta de un paquete que empieza hoy: «Vence el viernes 8 de enero» (vender, p6-linea.js:278; el alta, p2-linea.js:303). */
export const venceEl = (p: Pick<PaqueteParaVender, 'validityDays'>, hoy: string) => `Vence el ${diaLargo(ultimoDia(p, hoy))}`;

/** Bajo el título de «Venderle un paquete a …» (p2-linea.js:283). */
export function loQueLeQueda(f: ConPaquete, hoy: string): string {
  const p = f.paquete;
  if (!p || p.vencido || p.expiresOn < hoy || p.quedan === 0) return 'Hoy no le quedan clases.';
  const hasta = `hasta el ${dayMonth(p.expiresOn)}.`;
  if (p.quedan === null) return `Tiene ${p.name}, ${hasta}`;
  return p.quedan === 1 ? `Le queda 1 clase, ${hasta}` : `Le quedan ${p.quedan} clases, ${hasta}`;
}
/** El renglón del paso del paquete al vender desde la ficha (p2-linea.js:282). */
export const cuandoEmpieza = (f: ConPaquete, p: PaqueteParaVender, hoy: string) =>
  esperaSuTurno(f, p, hoy) ? 'Empieza cuando se le acabe el que tiene.' : `Empieza hoy y vence el ${diaLargo(ultimoDia(p, hoy))}.`;
/** Abajo en la boleta al vender desde la ficha (`pago6`, p6-linea.js:278). */
export const abajoDeLaBoleta = (f: ConPaquete, p: PaqueteParaVender, hoy: string) => (esperaSuTurno(f, p, hoy) ? 'Empieza cuando se le acabe el que tiene' : venceEl(p, hoy));
/** Abajo en la boleta al recibir: «Hoy, 10:00 AM · lugar 4» (p2-linea.js:328; p6-linea.js:299). La hora sin artículo (`timeLabel`). */
export const abajoDeLaClase = (c: { localDate: string; time: string }, numero: number, hoy: string) =>
  `${c.localDate === hoy ? 'Hoy' : dayLabelShort(c.localDate)}, ${timeLabel(c.time)} · lugar ${numero}`;

/** «un paquete de 8 clases» (spec 6.2); la muestra o el que no cuenta clases, con su nombre. */
export function queSeLleva(p: Pick<PaqueteParaVender, 'name' | 'classes' | 'isTrial'>): string {
  return p.classes !== null && !p.isTrial ? `un paquete de ${p.classes} ${p.classes === 1 ? 'clase' : 'clases'}` : p.name;
}
/** El «Listo» de vender desde la ficha: cuándo vence, con la fecha corta (`fc`, p2-linea.js:280; p6-linea.js:280). */
export function textoListoVenta(nombre: string, f: ConPaquete, p: PaqueteParaVender, hoy: string): string {
  const lo = p.name.toLowerCase();
  return esperaSuTurno(f, p, hoy) ? `Listo. ${nombre} ya tiene su siguiente paquete: ${lo}.` : `Listo. ${nombre} tiene ${lo}, hasta el ${dayMonth(ultimoDia(p, hoy))}.`;
}
/**
 * La venta que volvió bien ya estaba en su ficha (`Venta.packageId`): se volvió a abrir la hoja con la venta pendiente, la
 * primera sí había quedado y el servidor la devolvió. El aviso es `YA_QUEDO`, no «ya tiene su siguiente paquete».
 */
export const yaLoTenia = (f: ConPaquete, packageId: string) =>
  f.paquete?.id === packageId || f.enFila.some((x) => x.id === packageId) || f.porEmpezar.some((x) => x.id === packageId);
/**
 * El «Listo» al recibir (13 y 14; p6-linea.js:294; p2-linea.js:322): lo que se lleva y su lugar, sin cuándo vence. Es otro
 * texto que el de la ficha (otro dibujo), por eso son dos.
 */
export function textoListoRecibida(nombre: string, p: Pick<PaqueteParaVender, 'name' | 'classes' | 'isTrial'> | null, numero: number, time: string): string {
  return p ? `Listo. ${nombre} tiene ${queSeLleva(p)} y quedó en el lugar ${numero} de ${laHora(time)}.` : `Listo. ${nombre} quedó en el lugar ${numero} de ${laHora(time)}.`;
}

/** Con qué empieza «¿Cómo paga?»: sin `paquetes.vender` y con `paquetes.cortesia`, ya en cortesía (y sin las formas: `PasoPago`); si no, en blanco. */
export const pagoAlEmpezar = (puede: { vender: boolean; cortesia: boolean }): EstadoPago =>
  !puede.vender && puede.cortesia ? elegirCortesia(PAGO_VACIO, true) : PAGO_VACIO;

/**
 * Los títulos de vender desde la ficha y el botón del primer paso. Con solo cortesía (puede dar cortesía y no vender) no se
 * le pregunta cómo paga: «Darle un paquete a Karla», «Seguir» y «¿Dárselo de cortesía?», con el $0 a la vista (dibujo de lo
 * apartado, grupo G, `g-cort`, punto 13: dos pasos; aprobado el 2026-12-12).
 */
export function titulosDeVenta(puede: { vender: boolean; cortesia: boolean }, nombre: string): { paquete: string; pago: string; seguir: string } {
  if (!puede.vender && puede.cortesia) return { paquete: `Darle un paquete a ${nombre}`, pago: '¿Dárselo de cortesía?', seguir: 'Seguir' };
  return { paquete: `Venderle un paquete a ${nombre}`, pago: `¿Cómo paga ${nombre}?`, seguir: 'Seguir: cómo paga' };
}

/**
 * El paso del paquete desde la ficha: bajo el título, lo que le queda (`loQueLeQueda`); con solo cortesía, nada, y el renglón
 * «Empieza …» (`cuandoEmpieza`) sale en todos los anchos (lo apartado, grupo G, `g-cort`, aprobado el 2026-12-12: «Darle un
 * paquete a Karla» trae solo «Empieza cuando se le acabe el que tiene.»). `apoyoSiempre`: el «Empieza …» también en celular.
 */
export function bajoTituloDeVenta(puede: { vender: boolean; cortesia: boolean }, f: ConPaquete, hoy: string): { bajoTitulo: string | undefined; apoyoSiempre: boolean } {
  if (!puede.vender && puede.cortesia) return { bajoTitulo: undefined, apoyoSiempre: true };
  return { bajoTitulo: loQueLeQueda(f, hoy), apoyoSiempre: false };
}

/**
 * «Ir a Paquetes» en «No hay paquetes a la venta» (grupo G, `g-sin`, punto 11: CON la liga, elegido por el usuario el
 * 2026-12-12): solo para quien puede cambiar los paquetes (`paquetes.editar`) y si su pantalla ya existe (el renglón de
 * Ajustes con `existe`, `ajustes-registro.ts`): mientras no, la liga no sale. Devuelve la dirección o null.
 */
export function ligaAPaquetes(permisos: ReadonlySet<PermissionKey>, renglones: readonly { clave: string; href: string; existe: boolean }[]): string | null {
  if (!permisos.has('paquetes.editar')) return null;
  const r = renglones.find((x) => x.clave === 'paquetes');
  return r?.existe ? r.href : null;
}
