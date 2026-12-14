import type { PaqueteParaVender } from '@/lib/equipo/para-vender';
import type { Sena } from '@/lib/equipo/senas';
import type { PaqueteAVender } from '@/lib/equipo/ventas';
import { guardarVenta, type Vuelta } from '@/lib/panel/alumnas/guardar-venta';
import { pagoParaEnviar, type EstadoPago } from '@/lib/panel/alumnas/pago';
import { pendienteDe, soltarPendiente, type Pendiente } from '@/lib/panel/alumnas/pendientes';
import { campoDelError as campoDeLosDatos, type DatosACorregir } from '@/lib/panel/alumnas/secciones';
import { armarPaquete, esVentaRepetida, ventaParaMandar } from '@/lib/panel/alumnas/venta';
import { GENERIC_ERROR } from '@/lib/messages';
import { digitsOf, normalizePhone, splitPhone } from '@/lib/phone';
import { siRedirige } from '@/lib/panel/sin-sesion';

/*
 * Alumna nueva y recibir a una alumna (spec 7 y 8; bloque 2, `nuevaP` y `llegoP`; bloque 6, `vender6`). Puro: lo usan
 * `PasosAlta` (tarea 9), «Llegó sin reserva» (13) y «Vender y reservar» (14): los datos que se escriben, los pasos y lo que
 * manda el alta. Lo de la venta (la boleta, cuándo vence, lo que se lleva, la muestra, la red caída) está en `venta.ts`, y
 * qué hacer con cada respuesta en `guardarVenta` (tarea 4).
 */

/**
 * Lo escrito en «¿Quién es?»: la misma forma que «Corregir sus datos» (`DatosACorregir`, tarea 8, las claves de
 * `datosCambioSchema`), con el nombre que le da el marco. El celular va como lo arma `PhoneField` («+52 998 111 2244»).
 */
export type DatosEscritos = DatosACorregir;
export type CampoDatos = keyof DatosEscritos;
export const DATOS_VACIOS: DatosEscritos = { name: '', lastName: '', phone: '', email: '' };

/** Todos obligatorios (spec 7). El celular, con número: la lada sola no cuenta. Lo demás lo revisa el servidor. */
export function datosCompletos(d: DatosEscritos): boolean {
  return d.name.trim() !== '' && d.lastName.trim() !== '' && d.email.trim() !== '' && splitPhone(d.phone).national !== '';
}
export const datosParaEnviar = (d: DatosEscritos): DatosEscritos => ({ name: d.name.trim(), lastName: d.lastName.trim(), phone: d.phone.trim(), email: d.email.trim() });

/**
 * El campo de un error del servidor: `email` (`CorreoExisteError`) o la ruta de zod (`datos.phone`, `alumna.datos.name`):
 * su último pedazo, con la regla de «Corregir sus datos» (`campoDelError` de `secciones.ts`, tarea 8).
 */
export const campoDelError = (field: string | undefined): CampoDatos | null => campoDeLosDatos(field?.split('.').at(-1));

/** El correo de otra (p2-linea.js:294). */
export const correoEsDe = (nombre: string) => `Ya tenemos a ${nombre} con ese correo.`;
/** El renglón de apoyo del paso de sus datos (p2-linea.js:305, `b1pie('cora', …)`). */
export const PIE_SALUD = 'Lo de salud y los términos los contesta ella.';

export type PasoAlta = 'datos' | 'paquete' | 'pago';
/** Sin vender ni cortesía no hay paso del paquete (tarea 9, «Permisos»). */
export const pasosDeAlta = (vende: boolean): PasoAlta[] => (vende ? ['datos', 'paquete', 'pago'] : ['datos']);

export type PasoLlegada = 'datos' | 'paquete' | 'lugar' | 'pago';
export type QuienLlego = 'nueva' | 'sin-clases' | 'con-clases';
/** D-38: quién, con qué entra, el lugar y cómo paga. La que tiene clases sigue como en el bloque 1: solo el lugar. */
export function pasosDeLlegada(q: QuienLlego): PasoLlegada[] {
  if (q === 'nueva') return ['datos', 'paquete', 'lugar', 'pago'];
  if (q === 'sin-clases') return ['paquete', 'lugar', 'pago'];
  return ['lugar'];
}
/** Los puntitos («Paso 2 de 3»); con un solo paso, ninguno. */
export function puntitos<T>(pasos: readonly T[], paso: T): { n: number; de: number } | null {
  const i = pasos.indexOf(paso);
  return pasos.length < 2 || i < 0 ? null : { n: i + 1, de: pasos.length };
}
/** La seña «Sin clases» de su ficha: entra por el paquete (D-38). Si se equivoca, el servidor lo dice al reservar. */
export const sinClasesPorSena = (sena: Pick<Sena, 'tipo'> | null | undefined) => sena?.tipo === 'sin_clases';

/** El «Listo» del alta desde Alumnas (el dibujo trae una hoja propia; D-A2, contestada el 2026-12-09). Dentro de reservar no hay. */
export const textoListoAlta = (nombre: string) => `Listo. ${nombre} ya es alumna.`;

/*
 * Copia de `ALTA_REPETIDA` (`src/lib/equipo/alumna-datos.ts:108`, que lee la base y no llega al navegador; la prueba
 * compara). Sin paquete, el mismo `altaId` con otro correo: la primera alta sí quedó (la respuesta se perdió y luego se
 * corrigió el correo). La hoja no enseña «Vuelve a abrir «Alumna nueva».», que daría una segunda alumna.
 */
const ALTA_REPETIDA_COPIA = 'No pudimos dar de alta a esta alumna. Vuelve a abrir «Alumna nueva».';
export const esAltaRepetida = (mensaje: string) => mensaje === ALTA_REPETIDA_COPIA;
/** D-A6 (decidido el 2026-12-09), como `YA_QUEDO` de la venta (respuesta 2 del usuario): va en el aviso de cierre. */
export const ALTA_YA_QUEDO = 'Esta alta ya había quedado guardada.';

/**
 * La muestra que el servidor no le dio a una alumna nueva (`esDeLaMuestra`: su celular ya la tomó con otra cuenta). La
 * nueva no tiene id: volver a leer los paquetes la daría otra vez encendida. La hoja la apaga aquí y regresa al paquete (M8).
 */
export const sinLaMuestra = (ps: PaqueteParaVender[]): PaqueteParaVender[] => ps.map((x) => (x.isTrial ? { ...x, yaLaTomo: true } : x));

/**
 * «Llegó sin reserva» (respuesta 1 del usuario, 2026-12-09): es una llegada (`llegada: true`: sin aviso a la alumna y
 * «Recibió sin reserva a» en la bitácora) solo si la clase ya empezó o su reserva ya cerró. `acceso.reservar` lo da el
 * servidor en falso desde `cierraMinutos` antes de empezar (`reservaCerrada`, `src/lib/equipo/acceso.ts`); el cliente no
 * conoce `cierraMinutos`, por eso mira las dos cosas. Si no, la reserva de siempre (con aviso, «Reservó a» y la ventana de
 * siempre). B5 no cambia: la hoja sale en toda clase de hoy que no ha terminado.
 */
export const esLlegada = (c: { startsAt: Date; acceso: { reservar: boolean } }, ahora: Date) =>
  !c.acceso.reservar || ahora.getTime() >= c.startsAt.getTime();

/** La reserva se cerró con la hoja abierta (la clase se leyó antes): los dos textos de `assertBookable` sin `llegada` (book.ts:54). */
const CERRO: readonly string[] = ['Esta clase ya empezó.', 'Ya no se puede reservar esta clase.'];
export const cerroLaReserva = (mensaje: string) => CERRO.includes(mensaje);

/**
 * La llave de la venta pendiente (`pendientes.ts`, tarea 4) lleva a la persona (2026-12-09): se arma y se consulta **al
 * guardar**, con lo ya escrito o elegido. La huella es su id si ya existe; si es nueva, su celular con lada
 * (`normalizePhone`, como lo guarda el servidor: el celular es obligatorio en `datosSchema`, y el correo es lo que se
 * corrige tras una falla). Así, tras una red caída, la venta de otra persona en la misma hoja o clase sale con ids nuevos
 * (nunca la toma como suya) y la de la misma, con los mismos. `vender:${studentId}` (4) y
 * `vender-y-reservar:${studentId}:${classId}` (14) ya la llevan.
 */
export type DeQuien = { studentId: string } | { phone: string };
export const huella = (q: DeQuien) => ('studentId' in q ? q.studentId : `nueva:${normalizePhone(q.phone)?.digits ?? digitsOf(q.phone)}`);
export const llaveAlta = (phone: string) => `alta:${huella({ phone })}`;
export const llaveLlegada = (classId: string, q: DeQuien) => `llego:${classId}:${huella(q)}`;
/** Los ids que se mandan: los de la venta pendiente de esa llave, o los creados al abrir la hoja. */
export const idsAlGuardar = <T extends Pendiente>(llave: string, creados: T): T => ({ ...creados, ...(pendienteDe(llave) ?? {}) });

/** Los ids de una apertura de «Alumna nueva»: `altaId` (sin paquete) y `ventaId` (con paquete, `darDeAltaConPaquete`). */
export type IdsAlta = { altaId: string; ventaId: string };
/** Lo que manda `darDeAltaAction` (`altaSchema`, actions.ts). */
export type AltaAMandar = { altaId: string; datos: DatosEscritos; paquete?: PaqueteAVender };

/**
 * Lo que manda el alta, con los ids que ya se decidieron al guardar. Sin paquete («Sin paquete por ahora», o sin vender ni
 * cortesía), solo el `altaId` y los datos recortados. Con paquete, lo arma `armarPaquete` (con `vio`) y el pago sale solo de
 * `pagoParaEnviar` (el precio que se enseña): si no cuadra, `null` y no se manda nada (el botón ya va apagado).
 */
export function altaParaMandar(ids: IdsAlta, datos: DatosEscritos, conPaquete: { p: PaqueteParaVender; estado: EstadoPago } | null): AltaAMandar | null {
  const base = { altaId: ids.altaId, datos: datosParaEnviar(datos) };
  if (!conPaquete) return base;
  const pago = pagoParaEnviar(conPaquete.estado, conPaquete.p.priceCents);
  return pago ? { ...base, paquete: armarPaquete(conPaquete.p, ids.ventaId, pago) } : null;
}

/** El alta (sin paquete) o la venta (con paquete) que ya había quedado con esos ids: los dos textos del servidor. */
export const altaYaQuedo = (mensaje: string) => esVentaRepetida(mensaje) || esAltaRepetida(mensaje);

/**
 * Los ids de una apertura de «Alumna nueva», **uno por celular** (revisión de la tarea 9, aprobado por el usuario el
 * 2026-12-12). Si la red se cae con Marisol y en la misma hoja escriben a otra persona, la segunda no hereda los ids de
 * Marisol (el servidor diría «ya había quedado» y la segunda no quedaría). El primer celular usa los nacidos al montar;
 * cada celular nuevo, ids nuevos (`nuevos`); el mismo celular escrito de otra forma es la misma llave (`llaveAlta`, con
 * lada). `usados`: lo que esta apertura mandó con cada llave. Cambia lo que decía el plan de «corregir el celular»: con otros
 * dígitos es otra llave, y si lo primero sí quedó, el correo (único) lo frena con «Ya tenemos a … con ese correo.».
 */
export type Apertura<T extends Pendiente = IdsAlta> = { primeros: T; nuevos: () => T; usados: Map<string, T> };
export const nuevaApertura = <T extends Pendiente>(primeros: T, nuevos: () => T): Apertura<T> => ({ primeros, nuevos, usados: new Map() });

/** Los ids para esa llave: los de su venta pendiente, los que ya usó en esta apertura, los nacidos al montar (el primer celular) o nuevos. */
function idsDeLaLlave<T extends Pendiente>(a: Apertura<T>, llave: string): T {
  return idsAlGuardar(llave, a.usados.get(llave) ?? (a.usados.size === 0 ? a.primeros : a.nuevos()));
}

/**
 * Tras un alta que quedó (bien o «ya había quedado»), se sueltan las pendientes de las otras llaves de esta apertura que
 * siguen con los ids que esta apertura les mandó: la de un primer celular no se queda tras el «bien» con otro. Si aquella sí
 * quedó, el correo (único) frena una segunda alta igual. La pendiente de otra apertura (otros ids) no se toca. `cuales`
 * escoge qué llaves se pueden soltar (todas en el alta; en la llegada, solo las de una alumna nueva: `esDeNueva`).
 */
function soltarLasDeLaApertura<T extends Pendiente>(a: Apertura<T>, cuales: (llave: string) => boolean = () => true) {
  for (const [llave, ids] of a.usados) if (cuales(llave) && pendienteDe(llave)?.ventaId === ids.ventaId) soltarPendiente(llave);
}
/**
 * La llave es de una alumna nueva (su huella es el celular, `nueva:`). En la llegada, solo esas se sueltan cuando otra
 * persona queda: la nueva con el celular corregido es la misma persona (el correo frena una segunda alta igual); la venta en
 * duda de una alumna que ya existe es de OTRA persona y se queda pendiente (revisión de la tarea 13).
 */
const esDeNueva = (llave: string) => llave.split(':')[2] === 'nueva';

/** La muestra que se apagó (`sinLaMuestra`) se olvida si cambia el celular (otra llave): otro celular puede tomarla. */
export const sigueSinMuestra = (sin: boolean, antes: DatosEscritos, ahora: DatosEscritos) => sin && llaveAlta(antes.phone) === llaveAlta(ahora.phone);

/**
 * Guarda el alta con las reglas de las cuatro hojas que venden (`guardarVenta`, tarea 4). La llave se arma **al guardar**
 * con el celular escrito (`llaveAlta`), y los ids son los de un alta que quedó en duda para ese celular o los de esa llave en
 * esta apertura (`Apertura`): otra persona en la misma hoja nunca toma la venta de la anterior. Queda pendiente antes de
 * mandar; sin respuesta (o con `GENERIC_ERROR`) sigue pendiente; `ya-quedo` con `VENTA_REPETIDA` o `ALTA_REPETIDA`.
 * Devuelve también lo que se mandó (para el «Listo» con el nombre recortado). Si el pago no cuadra, `null`: nada sale.
 */
export async function guardarAlta<T>(
  datos: DatosEscritos,
  apertura: Apertura,
  conPaquete: { p: PaqueteParaVender; estado: EstadoPago } | null,
  mandar: (alta: AltaAMandar) => Promise<{ ok: true; data: T } | { ok: false; message: string; field?: string }>,
): Promise<{ vuelta: Vuelta<T>; campo: CampoDatos | null; mando: AltaAMandar } | null> {
  const llave = llaveAlta(datos.phone);
  const ids = idsDeLaLlave(apertura, llave);
  const alta = altaParaMandar(ids, datos, conPaquete);
  if (!alta) return null;
  apertura.usados.set(llave, ids);
  let campo: CampoDatos | null = null;
  const vuelta = await guardarVenta<T>(
    llave,
    ids,
    async () => {
      const r = await mandar(alta);
      if (!r.ok) campo = campoDelError(r.field);
      return r;
    },
    { esRepetida: altaYaQuedo },
  );
  if (vuelta.tipo === 'bien' || vuelta.tipo === 'ya-quedo') soltarLasDeLaApertura(apertura);
  return { vuelta, campo, mando: alta };
}

/*
 * «Llegó sin reserva» (tarea 13): lo que manda `recibirAlumnaAction` (`recibirSchema`, actions.ts) y cómo se guarda, con las
 * reglas de las cuatro hojas que venden (`guardarVenta`, tarea 4) y los ids **por persona** dentro de la apertura, como el
 * alta (`Apertura`; decidido por el usuario el 2026-12-12 para la 9 y aplicado aquí): la llave `llego:${classId}:${huella}`
 * se arma al guardar, con la alumna elegida o el celular escrito. La primera persona usa el `ventaId` nacido al montar; cada
 * persona nueva, uno nuevo; otra alumna en la misma hoja nunca hereda la venta en duda de la anterior.
 */
export type QuienLlega = { tipo: 'existe'; studentId: string } | { tipo: 'nueva'; datos: DatosEscritos };
export type IdsLlegada = { ventaId: string };
export type LlegadaAMandar = { classId: string; reformerId: string; alumna: QuienLlega; paquete?: PaqueteAVender; llegada: boolean };
type RespuestaConCampo<T> = { ok: true; data: T } | { ok: false; message: string; field?: string };

/**
 * Guarda una llegada. `llegada` se cuenta **al guardar** (`esLlegada` con `ahora()`, respuesta 1 del usuario): si la reserva
 * se cerró con la hoja abierta (`cerroLaReserva`), se manda otra vez con `llegada: true` y el mismo `ventaId`, sin que nadie
 * haga nada (de la primera no quedó nada: una transacción). Con paquete, la venta queda pendiente antes de mandar y se trata
 * como en las otras hojas que venden; sin paquete (la que ya tiene clases) no hay `ventaId` ni nada pendiente: la red caída o
 * `GENERIC_ERROR` dan `sin-respuesta` (la hoja vuelve a leer al cerrarse). Si el pago no cuadra, `null`: nada sale.
 */
export async function guardarLlegada<T>(
  pedido: { clase: { id: string; startsAt: Date; acceso: { reservar: boolean } }; reformerId: string; quien: QuienLlega },
  apertura: Apertura<IdsLlegada>,
  conPaquete: { p: PaqueteParaVender; estado: EstadoPago } | null,
  mandar: (x: LlegadaAMandar) => Promise<RespuestaConCampo<T>>,
  ahora: () => Date = () => new Date(),
): Promise<{ vuelta: Vuelta<T>; campo: CampoDatos | null } | null> {
  const { clase, reformerId, quien } = pedido;
  const llave = llaveLlegada(clase.id, quien.tipo === 'nueva' ? { phone: quien.datos.phone } : { studentId: quien.studentId });
  const alumna: QuienLlega = quien.tipo === 'nueva' ? { tipo: 'nueva', datos: datosParaEnviar(quien.datos) } : { tipo: 'existe', studentId: quien.studentId };
  let ids: IdsLlegada | null = null;
  let paquete: PaqueteAVender | undefined;
  if (conPaquete) {
    const pago = pagoParaEnviar(conPaquete.estado, conPaquete.p.priceCents);
    if (!pago) return null;
    ids = idsDeLaLlave(apertura, llave);
    paquete = armarPaquete(conPaquete.p, ids.ventaId, pago);
    apertura.usados.set(llave, ids);
  }
  const base = { classId: clase.id, reformerId, alumna, ...(paquete ? { paquete } : {}) };
  let campo: CampoDatos | null = null;
  const enviar = async (): Promise<RespuestaConCampo<T>> => {
    const llegada = esLlegada(clase, ahora());
    let r = await mandar({ ...base, llegada });
    if (!r.ok && !llegada && cerroLaReserva(r.message)) r = await mandar({ ...base, llegada: true });
    if (!r.ok) campo = campoDelError(r.field);
    return r;
  };
  if (ids) {
    const vuelta = await guardarVenta<T>(llave, ids, enviar);
    if (vuelta.tipo === 'bien' || vuelta.tipo === 'ya-quedo') soltarLasDeLaApertura(apertura, esDeNueva);
    return { vuelta, campo };
  }
  // Sin paquete: sin `ventaId`, nada pendiente.
  let r: RespuestaConCampo<T>;
  try {
    r = await enviar();
  } catch (e) {
    await siRedirige(e); // la sesión vencida no es falta de red (bloque 12)
    return { vuelta: { tipo: 'sin-respuesta' }, campo: null };
  }
  if (r.ok) return { vuelta: { tipo: 'bien', data: r.data }, campo: null };
  if (r.message === GENERIC_ERROR) return { vuelta: { tipo: 'sin-respuesta', mensaje: r.message }, campo: null };
  return { vuelta: { tipo: 'error', mensaje: r.message }, campo };
}

/*
 * «Vender y reservar» (tarea 14; bloque 6, `vender6`): a una alumna que ya existe y no le quedan clases se le vende un
 * paquete y se le reserva, en una sola llamada (`recibirAlumnaAction`, una transacción: las dos cosas o ninguna). Nunca es
 * una llegada (`llegada: false`: el servidor le avisa). La llave lleva a la alumna y a la clase; los ids, por persona dentro
 * de la apertura (`Apertura`, como la 9 y la 13), aunque esta entrada se monta para una sola alumna.
 */
export const llaveVenderYReservar = (studentId: string, classId: string) => `vender-y-reservar:${studentId}:${classId}`;

/**
 * Guarda la venta y la reserva con las reglas de las cuatro hojas que venden (`guardarVenta`, tarea 4): queda pendiente antes
 * de mandar; sin respuesta (o con `GENERIC_ERROR`) sigue pendiente, y la siguiente apertura para ella en esa clase manda el
 * mismo `ventaId`; con `VENTA_REPETIDA`, `ya-quedo`. Si el pago no cuadra, `null`: nada sale.
 */
export async function guardarVenderYReservar<T>(
  pedido: { classId: string; reformerId: string; studentId: string },
  apertura: Apertura<IdsLlegada>,
  conPaquete: { p: PaqueteParaVender; estado: EstadoPago },
  mandar: (x: LlegadaAMandar) => Promise<RespuestaConCampo<T>>,
): Promise<Vuelta<T> | null> {
  const pago = pagoParaEnviar(conPaquete.estado, conPaquete.p.priceCents);
  if (!pago) return null;
  const llave = llaveVenderYReservar(pedido.studentId, pedido.classId);
  const ids = idsDeLaLlave(apertura, llave);
  apertura.usados.set(llave, ids);
  const x: LlegadaAMandar = {
    classId: pedido.classId,
    reformerId: pedido.reformerId,
    alumna: { tipo: 'existe', studentId: pedido.studentId },
    paquete: armarPaquete(conPaquete.p, ids.ventaId, pago),
    llegada: false,
  };
  // Al quedar, `guardarVenta` suelta la suya (la misma llave). Las otras llaves de esta apertura son de OTRA alumna que ya
  // existe (aquí no hay alumna nueva: esa va por `PasosAlta`, con su propia apertura), y su venta en duda se queda
  // pendiente, como en la llegada (revisión de la tarea 14).
  return guardarVenta<T>(llave, ids, () => mandar(x));
}

/*
 * «Venderle solo el paquete» (dibujo de lo apartado de Alumnas, parte 2, tarjeta 2, aprobado el 2026-12-12): la clase se
 * llenó al vender y reservar (no quedó nada: una transacción) y se le vende el paquete sin reservar. Es la venta de la ficha
 * (`venderPaqueteAction`, lo que arma `ventaParaMandar`: el mismo monto, el mismo pago y lo que se vio), con las reglas de las
 * hojas que venden (`guardarVenta`). La llave y los ids son los de «Vender y reservar» en esta apertura (`llaveVenderYReservar`,
 * `idsDeLaLlave`): el mismo `ventaId` que la venta y reserva que no quedó. Así el servidor nunca hace dos ventas con esta
 * hoja: si aquella hubiera quedado (una respuesta que se cortó), `unaSolaVez` devuelve esa venta en vez de hacer otra.
 */
export type SoloElPaquete = { studentId: string } & PaqueteAVender;

/**
 * Vende el paquete sin reservar: queda pendiente antes de mandar; sin respuesta (o con `GENERIC_ERROR`) sigue pendiente; con
 * `VENTA_REPETIDA`, `ya-quedo`. Nunca manda clase ni lugar. Si el pago no cuadra, `null`: nada sale.
 */
export async function guardarSoloElPaquete<T>(
  pedido: { classId: string; studentId: string },
  apertura: Apertura<IdsLlegada>,
  conPaquete: { p: PaqueteParaVender; estado: EstadoPago },
  mandar: (x: SoloElPaquete) => Promise<{ ok: true; data: T } | { ok: false; message: string }>,
): Promise<Vuelta<T> | null> {
  const llave = llaveVenderYReservar(pedido.studentId, pedido.classId);
  const ids = idsDeLaLlave(apertura, llave);
  const venta = ventaParaMandar(pedido.studentId, conPaquete.p, ids.ventaId, conPaquete.estado);
  if (!venta) return null;
  apertura.usados.set(llave, ids);
  return guardarVenta<T>(llave, ids, () => mandar(venta));
}
