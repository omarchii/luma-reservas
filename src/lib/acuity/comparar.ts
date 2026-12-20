import { coversDate, pickPackage, unlimitedUsed, type PackageView } from '@/lib/booking/decide';
import { daysBetween, laHora, studioDate, studioInstant, studioTime, unAnoDespues } from '@/lib/booking/time';
import { QUEDAN_MAX } from '@/lib/equipo/saldo';
import { diaDeMes } from '@/lib/fechas-es';
import { aplicarCorreosDecididos, juntarCuentas } from './cuentas';
import { ErrorAcuity } from './errores';
import type { DatosAcuity, Decision, Pendiente, ReservaAcuity } from './formato';
import { ACUITY_DESCUENTA_AL_RESERVAR, planearPaquetes, type PaquetePlan, type TipoLuma } from './paquetes';

/**
 * Lo que cambió en Acuity entre el export del corte y uno posterior (spec §10.3 y §13), como lista para recepción. Cada
 * export pasa por las mismas reglas que la importación (T4 y T5), y se compara lo que daría cada uno.
 *
 * Solo lo simple y seguro lleva `acciones` (decidido el 2026-12-20: lo demás se resuelve a mano, bien descrito):
 * 1. cancelar una reserva que ya no está en Acuity, si su clase está a más de `cancelarHoras` de `ahora` (a tiempo: el
 *    panel le devuelve la clase);
 * 2. cambiar el vencimiento de un paquete de clases que sigue con la misma dueña (antes de reservar, para que la clase
 *    caiga dentro);
 * 3. reservar una cita nueva que entraría con las reglas de la importación, si el panel (`pickPackage`, el que vence antes)
 *    la toma justo del paquete de su código, la clase no es de hoy ni está dentro de `cancelarHoras`, y en esa clase no se
 *    cancela otra reserva de la lista (el panel ofrecería el lugar a la lista de espera);
 * 4. «Ajustar» cuántas clases le quedan a un paquete de clases que sigue con la misma dueña: el número final, contado
 *    después de las cancelaciones y las reservas de arriba.
 * Después, lo de a mano (sin `acciones`), con lo que cambió en Acuity y lo que hay en LÜMA tras los pasos de arriba:
 * paquetes nuevos (piden una cortesía), que cambian de dueña o de o hacia Ilimitado, el vencimiento de un Ilimitado, los
 * que ya no se traen, las sueltas movidas o canceladas, las citas movidas, las reservas que el panel tomaría de otro
 * paquete, las clases de hoy o dentro de las horas, y los paquetes de las citas que van a mano (también su vencimiento).
 *
 * La lista se arma con LÜMA como lo dejó la importación, pero se sigue con LÜMA ya abierto: la alumna pudo reservar,
 * cancelar o congelar desde entonces, y «que le queden 9» es un número final (el panel no suma, `ajustarPaquete`). Por eso
 * cada paso dice en `debeDecir` lo que el panel debe enseñar antes de hacerlo, y si no lo enseña, ese paso y los que siguen
 * de esa alumna van a mano (el primer aviso lo dice). No se ajusta por diferencia («súmale 1»): si lo que cambió en Acuity
 * también se hizo en LÜMA, se daría dos veces, y no sirve para reservar (el paquete que toma el panel depende de las clases
 * de hoy); la hoja de Ajustar ya trabaja así (`vio`).
 */
export type TipoDiferencia =
  | 'paquete_nuevo' | 'paquete_cambia_de_duena'
  | 'reserva_cancelada' | 'reserva_movida' | 'reserva_nueva' | 'reserva_revisar'
  | 'vencimiento' | 'restantes' | 'paquete_quitado';
/**
 * Un paso en el panel. `codigo`: el paquete de LÜMA que hoy representa ese código de Acuity. `debeDecir`: lo que el panel
 * enseña antes del paso, si LÜMA no cambió desde la importación. Al reservar, el buscador de la clase dice el nombre del
 * paquete con que reservaría y cuántas le quedan (`buscarAlumnas`, `textoQuedan`), o solo «Ilimitado» (quedan null); al
 * ajustar, la hoja de Ajustar dice cuántas le quedan y cuándo vence, sin el nombre: abre un solo paquete, el que usa
 * (`Luma.ajustaElPanel`), y la lista solo ajusta ese. Si no lo dice, el paso va a mano.
 */
export type Accion =
  | { hacer: 'cancelar'; correo: string; fecha: string; hora: string }
  | { hacer: 'reservar'; correo: string; fecha: string; hora: string; codigo: string; debeDecir: { paquete: string; quedan: number | null } }
  | { hacer: 'ajustar'; correo: string; codigo: string; quedan?: number; vence?: string; debeDecir: { quedan: number; vence: string } };
/** `acciones` vacío: se atiende a mano (el texto dice qué cambió en Acuity y qué hay en LÜMA). */
export type Diferencia = {
  tipo: TipoDiferencia;
  correo: string;
  codigo: string | null;
  idAcuity: string | null;
  antes: string;
  despues: string;
  queHacer: string;
  acciones: Accion[];
};
export type Comparacion = { diferencias: Diferencia[]; pendientes: Pendiente[]; avisos: string[] };
/**
 * `ahora`: cuándo se va a seguir la lista. `cancelarHoras` (el que vale en `ahora`, `cancelarHorasEn`) e
 * `ilimitadoPorDia`: las reglas del estudio, de la base. `descuentaAlReservar`: sin él, `ACUITY_DESCUENTA_AL_RESERVAR`.
 */
export type OpcionesComparar = { ahora: Date; cancelarHoras: number; ilimitadoPorDia: number; descuentaAlReservar?: boolean };

type Motivo = 'entra' | 'codigo_ajeno' | 'codigo_no_traido' | 'sin_pago' | 'cuenta_no_traida' | 'sin_correo';
/** `vencioEl`: de `codigo_ajeno`, si el paquete de la otra ya había vencido en Acuity antes del corte. */
type Cita = { r: ReservaAcuity; correo: string; codigo: string | null; motivo: Motivo; detalle: string; vencioEl?: string };

const NO_ESTABA = 'no estaba';
const HORA_MS = 3_600_000;
const A_MANO = 'Revisar a mano';
const NADA = 'Nada que hacer';
const cuando = (r: ReservaAcuity) => `${diaDeMes(r.fecha)} a ${laHora(r.hora)}`;
const texto = (x: string, y: string) => (x < y ? -1 : x > y ? 1 : 0);
const esSuelta = (codigo: string) => codigo.startsWith('suelta:');
const clases = (n: number) => `${n} ${n === 1 ? 'clase' : 'clases'}`;
const horas = (n: number) => `${n} ${n === 1 ? 'hora' : 'horas'}`;
const leQuedan = (n: number) => (n === 1 ? 'le queda 1 clase' : `le quedan ${n} clases`);
const reservasTexto = (n: number) => (n === 1 ? '1 reserva' : `${n} reservas`);
const lugar = (r: ReservaAcuity) => `${r.fecha} ${r.hora}`;

/** «del 20 al 31 de enero», o «del 20 de enero al 3 de febrero». */
function delAl(de: string, a: string): string {
  return de.slice(0, 7) === a.slice(0, 7) ? `del ${Number(de.slice(8))} al ${diaDeMes(a)}` : `del ${diaDeMes(de)} al ${diaDeMes(a)}`;
}

/** Lo que daría la importación con un export: sus paquetes, las citas que cuentan y qué pasa con cada una. */
function importar(crudo: DatosAcuity, tipos: TipoLuma[], corte: string, descuentaAlReservar: boolean) {
  const datos = aplicarCorreosDecididos(crudo);
  const previo = planearPaquetes(datos, new Map(), tipos, corte, { descuentaAlReservar });
  const cuentas = juntarCuentas(datos, previo.conAlgo, new Map(), []);
  const plan = planearPaquetes(datos, cuentas.alias, tipos, corte, { descuentaAlReservar });
  const ali = (c: string) => (c === '' ? '' : cuentas.alias.get(c) ?? c);
  const noTraidas = new Set(cuentas.noTraidas.map((n) => n.correo));
  const paquetes = new Map(plan.paquetes.map((p) => [p.codigo, p]));
  const crudos = new Map(datos.paquetes.map((p) => [p.codigo, p]));
  const grupo = new Set(datos.decisiones.flatMap((d) => (d.caso === 'tipo_grupo' ? [d.tipo] : [])));

  const citas = new Map<string, Cita>();
  for (const r of datos.reservas) {
    if (r.cancelada || r.fecha < corte || !grupo.has(r.tipo)) continue;
    const correo = ali(r.correo);
    const cita = (motivo: Motivo, codigo: string | null = null, detalle = '', vencioEl?: string) =>
      citas.set(r.idAcuity, { r, correo, codigo, motivo, detalle, ...(vencioEl ? { vencioEl } : {}) });
    const pagada = r.pagada || r.pagadoEnLineaCents > 0;
    if (r.codigo === '' && !pagada) cita('sin_pago');
    else if (correo === '') cita('sin_correo');
    else if (noTraidas.has(correo)) cita('cuenta_no_traida');
    else if (r.codigo === '') cita(paquetes.has(`suelta:${r.idAcuity}`) ? 'entra' : 'sin_pago', `suelta:${r.idAcuity}`);
    else {
      const p = paquetes.get(r.codigo);
      if (p && p.correo === correo) cita('entra', r.codigo);
      else if (p) cita('codigo_ajeno', r.codigo, p.correo, p.venceAcuity !== null && p.venceAcuity < corte ? p.venceAcuity : undefined);
      else {
        const fuera = plan.fuera.find((f) => f.codigo === r.codigo);
        cita('codigo_no_traido', r.codigo, fuera?.motivo ?? (crudos.has(r.codigo) ? 'falta decidirlo' : 'no sale en el export'));
      }
    }
  }
  const usadas = new Map<string, number>(); // código → reservas que entraron con él
  for (const c of citas.values()) if (c.motivo === 'entra' && c.codigo) usadas.set(c.codigo, (usadas.get(c.codigo) ?? 0) + 1);
  /** Lo que le queda en LÜMA tras la importación (null = Ilimitado). */
  const disponible = (p: PaquetePlan) => (p.clases === null ? null : p.clases - (usadas.get(p.codigo) ?? 0));
  const pendientes = [...cuentas.pendientes, ...plan.pendientes];
  return { paquetes, crudos, citas, usadas, disponible, fuera: plan.fuera, pendientes };
}

/** Qué hacer con una cita que no entraría (spec §7.3 y R5). */
function revisar(c: Cita): string {
  const clase = `la clase del ${cuando(c.r)}`;
  switch (c.motivo) {
    case 'codigo_ajeno':
      // Decisión A del código vencido: lo de otras no se le suma a la dueña.
      if (c.vencioEl) {
        return `Revisar con ella ${clase}: usaba el paquete ${c.codigo} de ${c.detalle}, que venció el ${diaDeMes(c.vencioEl)} en Acuity: ` +
          'la clase no se le da a nadie; venderle o reservarle con su propio paquete';
      }
      return `Revisar con ella ${clase}: reservó con el paquete de ${c.detalle}`;
    case 'codigo_no_traido': return `Revisar con ella ${clase}: su reserva usa un paquete que no se trajo (${c.detalle})`;
    case 'cuenta_no_traida': return `Atender a mano ${clase}: su cuenta no se trajo`;
    case 'sin_correo': return `Revisar ${clase}: no tiene correo en Acuity`;
    default: return `Revisar con ella ${clase}: no tiene con qué pagarla (venderle y reservarle en el panel)`;
  }
}

/** Un paquete de LÜMA en la simulación (su id es el código de Acuity: la importación da uno por código). */
type PaqueteL = { id: string; correo: string; nombre: string; classes: number | null; balance: number; startsOn: string; expiresOn: string };

/** LÜMA mientras se siguen las acciones automáticas, con las reglas del panel. */
class Luma {
  readonly paquetes = new Map<string, PaqueteL>();
  readonly reservas: { correo: string; fecha: string; hora: string; paqueteId: string }[] = [];
  constructor(private readonly tope: number) {}

  de(codigo: string | null): PaqueteL | null {
    return codigo === null ? null : this.paquetes.get(codigo) ?? null;
  }
  suyos(correo: string) {
    return [...this.paquetes.values()].filter((p) => p.correo === correo);
  }
  private vista(p: PaqueteL): PackageView {
    return { id: p.id, classes: p.classes, startsOn: p.startsOn, expiresOn: p.expiresOn, balance: p.balance, pauses: [], followsId: null, validityDays: daysBetween(p.startsOn, p.expiresOn), grantedAt: 0 };
  }
  /** Con cuál reservaría el panel (`pickPackage`), y si otro empata con él en todo lo que el panel mira (no se sabe cuál toma). */
  elegir(correo: string, fecha: string): { p: PaqueteL | null; empatados: PaqueteL[] } {
    const vistas = this.suyos(correo).map((p) => this.vista(p));
    const usadas: Record<string, number> = {};
    for (const r of this.reservas) if (r.correo === correo && r.fecha === fecha) usadas[r.paqueteId] = (usadas[r.paqueteId] ?? 0) + 1;
    const v = pickPackage(vistas, fecha, usadas, { ilimitadoPorDia: this.tope });
    if (!v) return { p: null, empatados: [] };
    const ilimitado = unlimitedUsed(vistas, usadas);
    const sirve = (x: PackageView) => coversDate(x, fecha) && (x.classes === null ? ilimitado < this.tope : x.balance > 0);
    const empatados = v.classes === null ? [] : vistas.filter(
      (x) => x.id !== v.id && sirve(x) && x.classes !== null && x.expiresOn === v.expiresOn && x.startsOn === v.startsOn,
    );
    return { p: this.paquetes.get(v.id)!, empatados: empatados.map((x) => this.paquetes.get(x.id)!) };
  }
  /**
   * El único paquete que abre «Ajustar» en la ficha (`accionesDeFicha`): el que usa (`fichaAlumna`: empezado, vigente, con
   * algo que tomar, el que vence primero) o, si no hay, el último que empezó, o el primero por empezar. null si no se sabe
   * cuál: dos que vencen (o empiezan) el mismo día, o lo decidiría `grantedAt`, que comparar no conoce.
   */
  ajustaElPanel(correo: string, hoy: string): PaqueteL | null {
    const suyos = this.suyos(correo);
    const empezados = suyos.filter((p) => p.startsOn <= hoy);
    const usa = empezados.filter((p) => p.expiresOn >= hoy && (p.classes === null || p.balance > 0)).sort((a, b) => texto(a.expiresOn, b.expiresOn));
    if (usa.length > 0) return usa.length > 1 && usa[1].expiresOn === usa[0].expiresOn ? null : usa[0];
    if (empezados.length > 0) return empezados.length === 1 ? empezados[0] : null;
    const porEmpezar = suyos.sort((a, b) => texto(a.startsOn, b.startsOn));
    return porEmpezar.length > 1 && porEmpezar[1].startsOn === porEmpezar[0].startsOn ? null : porEmpezar[0] ?? null;
  }
  /** «8 clases» (vence el 31 de enero), y cuántas le quedan si tiene otro igual con otra cuenta. */
  desc(p: PaqueteL) {
    const otroIgual = p.classes !== null && this.suyos(p.correo).some(
      (x) => x.id !== p.id && x.nombre === p.nombre && x.expiresOn === p.expiresOn && x.classes !== null && x.balance !== p.balance,
    );
    return `«${p.nombre}» (vence el ${diaDeMes(p.expiresOn)}${otroIgual ? `, ${leQuedan(p.balance)}` : ''})`;
  }
  /** Cómo está en LÜMA: «8 clases» (le quedan 5 clases, vence el 31 de enero). */
  como(p: PaqueteL) {
    return `«${p.nombre}» (${p.classes === null ? 'sin límite de clases' : leQuedan(p.balance)}, vence el ${diaDeMes(p.expiresOn)})`;
  }
  aplicar(a: Accion) {
    switch (a.hacer) {
      case 'cancelar': {
        const i = this.reservas.findIndex((r) => r.correo === a.correo && r.fecha === a.fecha && r.hora === a.hora);
        if (i < 0) throw new Error(`comparar: no hay reserva de ${a.correo} el ${a.fecha} ${a.hora}`);
        const p = this.paquetes.get(this.reservas[i].paqueteId)!;
        if (p.classes !== null) p.balance += 1;
        this.reservas.splice(i, 1);
        break;
      }
      case 'reservar': {
        const { p } = this.elegir(a.correo, a.fecha);
        if (!p) throw new Error(`comparar: el panel no tiene con qué reservarle a ${a.correo} el ${a.fecha}`);
        if (p.classes !== null) p.balance -= 1;
        this.reservas.push({ correo: a.correo, fecha: a.fecha, hora: a.hora, paqueteId: p.id });
        break;
      }
      case 'ajustar': {
        const p = this.de(a.codigo)!;
        if (a.quedan !== undefined) p.balance = a.quedan;
        if (a.vence !== undefined) p.expiresOn = a.vence;
        break;
      }
    }
  }
}

/** Las decisiones del export de antes que no vienen iguales en el de después (se compara con las de después). */
function decisionesQueFaltan(antes: Decision[], despues: Decision[]): string[] {
  const hay = new Set(despues.map((d) => JSON.stringify(d)));
  const clave = (d: Decision) => {
    switch (d.caso) {
      case 'correo': case 'codigo': case 'par': return `${d.caso} ${d.clave}`;
      case 'hora': return `hora ${d.weekday} ${d.de}`;
      case 'cuenta_existente': return `cuenta_existente ${d.correo}`;
      case 'tipo_grupo': return `tipo_grupo ${d.tipo}`;
    }
  };
  const faltan = antes.filter((d) => !hay.has(JSON.stringify(d))).map(clave).sort(texto);
  if (faltan.length === 0) return [];
  const cuantas = faltan.length === 1 ? '1 decisión' : `${faltan.length} decisiones`;
  return [`decisiones.csv del export de después no trae ${cuantas} del de antes (${faltan.join(', ')}): se comparó con las de después`];
}

/**
 * Compara el export del corte (`antes`) con uno posterior (`despues`). Los dos usan las decisiones del de después, para
 * que junten las cuentas igual; si al de después le falta alguna del de antes, sale en `avisos`. `tipos`: los tipos de
 * paquete de LÜMA (los de la base). Sin ningún `tipo_grupo` en el de después, o si las reglas de la importación lanzan
 * `ErrorAcuity` con alguno, no compara. Los pendientes del de después no la frenan: van en `pendientes`. No mira la base:
 * los motivos que dependen de ella (clase llena, sin clase, una alumna en fila) no salen aquí. Si hay algo que seguir en
 * el panel, el primer aviso dice el permiso de «Ajustar», el correo a la alumna y desde cuándo vale la lista.
 */
export function compararExports(antes: DatosAcuity, despues: DatosAcuity, corte: string, tipos: TipoLuma[], opciones: OpcionesComparar): Comparacion {
  if (!despues.decisiones.some((d) => d.caso === 'tipo_grupo')) {
    throw new ErrorAcuity([
      'decisiones.csv del export de después no trae ningún tipo de clase de grupo (caso=tipo_grupo): sin eso no se puede comparar',
    ]);
  }
  const descuenta = opciones.descuentaAlReservar ?? ACUITY_DESCUENTA_AL_RESERVAR;
  const A = importar({ ...antes, decisiones: despues.decisiones }, tipos, corte, descuenta);
  const D = importar(despues, tipos, corte, descuenta);
  const hoy = studioDate(opciones.ahora);
  const margen = opciones.cancelarHoras * HORA_MS;
  const falta = (r: ReservaAcuity) => studioInstant(r.fecha, r.hora).getTime() - opciones.ahora.getTime();

  /**
   * Sigue la lista sobre una copia de LÜMA. `forzados`: paquetes que van a mano desde el principio (un vencimiento que se
   * cambiaría solo, y luego resultó tener una reserva a mano: el vencimiento se decide antes de reservar).
   */
  const armar = (forzados: Set<string>) => {
    // LÜMA tras importar el de antes (R21 = false: cada reserva sale del paquete de su código).
    const l = new Luma(opciones.ilimitadoPorDia);
    for (const p of A.paquetes.values()) {
      l.paquetes.set(p.codigo, { id: p.codigo, correo: p.correo, nombre: p.nombre, classes: p.clases, balance: A.disponible(p) ?? 0, startsOn: p.startsOn, expiresOn: p.expiresOn });
    }
    for (const c of A.citas.values()) if (c.motivo === 'entra') l.reservas.push({ correo: c.correo, fecha: c.r.fecha, hora: c.r.hora, paqueteId: c.codigo! });

    const automaticas: Diferencia[] = [];
    /** Lo de a mano: se escribe al final, con LÜMA como queda tras lo automático. `clave` ordena dentro de cada alumna. */
    const manuales: { correo: string; clave: string; d: () => Omit<Diferencia, 'acciones'> }[] = [];
    const aMano = (correo: string, clave: string, d: () => Omit<Diferencia, 'acciones'>) => manuales.push({ correo, clave, d });
    const hacer = (a: Accion) => {
      l.aplicar(a);
      return [a];
    };
    /** Cómo lo trae Acuity: «(le quedan 3 clases y tiene 1 reserva, vence el 20 de enero)». */
    const detalle = (p: PaquetePlan) => {
      const n = D.usadas.get(p.codigo) ?? 0;
      const quedan = D.disponible(p);
      return `(${quedan === null ? 'sin límite de clases' : leQuedan(quedan)}${n > 0 ? ` y tiene ${reservasTexto(n)}` : ''}, vence el ${diaDeMes(p.expiresOn)})`;
    };
    const deAcuity = (p: PaquetePlan) => `«${p.nombre}» ${detalle(p)}`;
    const cuenta = (n: number | null) => (n === null ? 'ilimitado' : String(n));

    // 1. Los paquetes que cambian de forma: van a mano, y las citas con su código también.
    const paqueteAMano = new Set<string>();
    /** Paquetes de clases que siguen con la misma dueña: lo que debe quedar (las clases y el vencimiento de Acuity). */
    const ajustables: { codigo: string; quedan: number; vence: string }[] = [];
    for (const p of [...D.paquetes.values()].filter((x) => !esSuelta(x.codigo))) {
      const previo = A.paquetes.get(p.codigo);
      const base = { correo: p.correo, codigo: p.codigo, idAcuity: null };
      if (!previo) {
        paqueteAMano.add(p.codigo);
        aMano(p.correo, `0 ${p.codigo}`, () => ({
          ...base, tipo: 'paquete_nuevo', antes: NO_ESTABA, despues: p.nombre,
          queHacer: `${A_MANO}: en Acuity tiene un paquete nuevo ${deAcuity(p)}; en LÜMA no lo tiene. Dárselo pide una cortesía (no se revisó si el tipo «${p.tipo.name}» se sigue vendiendo)`,
        }));
      } else if (previo.correo !== p.correo) {
        paqueteAMano.add(p.codigo);
        aMano(p.correo, `0 ${p.codigo}`, () => ({
          ...base, tipo: 'paquete_cambia_de_duena', antes: previo.correo, despues: p.correo,
          queHacer: `${A_MANO}: en Acuity su paquete «${p.nombre}» pasó de ${previo.correo} a ${p.correo} ${detalle(p)}; en LÜMA sigue siendo de ${previo.correo}: ${l.como(l.de(p.codigo)!)}`,
        }));
      } else if ((previo.clases === null) !== (p.clases === null)) {
        paqueteAMano.add(p.codigo);
        aMano(p.correo, `0 ${p.codigo}`, () => ({
          ...base, tipo: 'restantes', antes: cuenta(A.disponible(previo)), despues: cuenta(D.disponible(p)),
          queHacer: `${A_MANO}: en Acuity su paquete ahora es ${deAcuity(p)}; en LÜMA sigue siendo ${l.como(l.de(p.codigo)!)}`,
        }));
      } else if (p.clases === null) {
        if (previo.expiresOn === p.expiresOn) continue;
        paqueteAMano.add(p.codigo);
        aMano(p.correo, `0 ${p.codigo}`, () => ({
          ...base, tipo: 'vencimiento', antes: previo.expiresOn, despues: p.expiresOn,
          queHacer: `${A_MANO}: en Acuity su paquete «${p.nombre}» ahora vence el ${diaDeMes(p.expiresOn)}; en LÜMA vence el ${diaDeMes(l.de(p.codigo)!.expiresOn)}`,
        }));
      } else {
        ajustables.push({ codigo: p.codigo, quedan: D.disponible(p)!, vence: p.expiresOn });
      }
    }
    for (const previo of A.paquetes.values()) {
      if (D.paquetes.has(previo.codigo) || esSuelta(previo.codigo)) continue;
      const crudo = D.crudos.get(previo.codigo);
      // Ya no se trae porque no le queda nada (R = 0 y sin reservas, o vencido antes del corte y sin reservas de su dueña: del
      // vencido, el R de Acuity no cuenta): debe quedar en 0. El Ilimitado vencido también: se trae como paquete de clases.
      const vencioAntes = crudo !== undefined && crudo.venceEl !== null && crudo.venceEl < corte;
      if (crudo && previo.clases !== null && (vencioAntes || (crudo.restantes !== 'ilimitado' && crudo.restantes <= 0))) {
        ajustables.push({ codigo: previo.codigo, quedan: 0, vence: previo.expiresOn });
        continue;
      }
      paqueteAMano.add(previo.codigo);
      const motivo = D.fuera.find((f) => f.codigo === previo.codigo)?.motivo;
      const queNo = crudo ? `ya no se trae${motivo ? ` (${motivo})` : ''}` : 'ya no sale';
      aMano(previo.correo, `0 ${previo.codigo}`, () => ({
        correo: previo.correo, codigo: previo.codigo, idAcuity: null, tipo: 'paquete_quitado', antes: previo.nombre, despues: crudo ? 'ya no se trae' : 'ya no sale',
        queHacer: `${A_MANO}: en Acuity su paquete «${previo.nombre}» ${queNo}; en LÜMA tiene ${l.como(l.de(previo.codigo)!)}`,
      }));
    }

    // 2. Las citas: qué se cancela, qué se reserva, qué se movió.
    const igual = (x: Cita, c: Cita) => x.motivo === 'entra' && c.motivo === 'entra' && x.correo === c.correo && x.codigo === c.codigo;
    const cancelaciones: Cita[] = [];
    const reservas: { c: Cita; previa: Cita | undefined }[] = [];
    const movidas: { c: Cita; previa: Cita }[] = [];
    for (const [id, c] of D.citas) {
      const previa = A.citas.get(id);
      if (previa && igual(previa, c)) {
        if (previa.r.fecha !== c.r.fecha || previa.r.hora !== c.r.hora) movidas.push({ c, previa });
        else if (previa.r.tipo !== c.r.tipo) {
          aMano(c.correo, `1 ${lugar(c.r)} ${id}`, () => ({
            correo: c.correo, codigo: c.codigo, idAcuity: id, tipo: 'reserva_movida', antes: previa.r.tipo, despues: c.r.tipo,
            queHacer: `${NADA} en el panel: en Acuity la clase del ${cuando(c.r)} pasó de «${previa.r.tipo}» a «${c.r.tipo}», y en LÜMA es la misma clase`,
          }));
        }
        continue;
      }
      const entraba = previa?.motivo === 'entra';
      if (entraba) cancelaciones.push(previa);
      if (c.motivo === 'entra') {
        reservas.push({ c, previa });
        continue;
      }
      // Lo que ya estaba igual y fuera (en la lista de recepción del corte) no se repite.
      const yaFuera = !entraba && previa && previa.motivo === c.motivo && previa.correo === c.correo && previa.codigo === c.codigo &&
        previa.detalle === c.detalle && previa.r.fecha === c.r.fecha && previa.r.hora === c.r.hora;
      if (!yaFuera) {
        aMano(c.correo, `1 ${lugar(c.r)} ${id}`, () => ({
          correo: c.correo, codigo: c.codigo, idAcuity: id, tipo: 'reserva_revisar', antes: previa ? cuando(previa.r) : NO_ESTABA, despues: cuando(c.r), queHacer: revisar(c),
        }));
      }
    }
    for (const [id, c] of A.citas) if (!D.citas.has(id) && c.motivo === 'entra') cancelaciones.push(c);
    const porCita = (x: Cita, y: Cita) => texto(x.correo, y.correo) || texto(x.r.fecha, y.r.fecha) || texto(x.r.hora, y.r.hora) || texto(x.r.idAcuity, y.r.idAcuity);

    // Una clase en que la lista suelta un lugar y toma otro: el panel ofrecería el que se suelta a la lista de espera.
    const sueltan = new Set([...cancelaciones.map((c) => lugar(c.r)), ...movidas.map((m) => lugar(m.previa.r))]);
    const toman = new Set([...reservas.map((x) => lugar(x.c.r)), ...movidas.map((m) => lugar(m.c.r))]);
    const cambiaLugar = (r: ReservaAcuity) => sueltan.has(lugar(r)) && toman.has(lugar(r));
    /** Paquetes con una cita que va a mano: sus clases se revisan con ella, no se ajustan solas. */
    const conCitaAMano = new Set<string>(forzados);
    const citaAMano = (c: Cita, tipo: TipoDiferencia, antesT: string, despuesT: string, frase: string) => {
      if (c.codigo) conCitaAMano.add(c.codigo);
      aMano(c.correo, `1 ${lugar(c.r)} ${c.r.idAcuity}`, () => ({
        correo: c.correo, codigo: c.codigo, idAcuity: c.r.idAcuity, tipo, antes: antesT, despues: despuesT, queHacer: `${A_MANO}: ${frase}`,
      }));
    };

    // 3. Las cancelaciones: solo a tiempo, y no las sueltas ni las de una clase en que la lista también reserva.
    for (const c of cancelaciones.sort(porCita)) {
      const porque: string[] = [];
      const f = falta(c.r);
      if (f <= 0) porque.push('La clase ya empezó: el panel ya no la cancela');
      else if (f <= margen) porque.push(`Faltan menos de ${horas(opciones.cancelarHoras)}: el panel la cancelaría tarde, sin devolverle la clase`);
      if (cambiaLugar(c.r)) porque.push('En esa clase también entra otra reserva de esta lista: si se cancela primero, el panel ofrece el lugar a la lista de espera');
      if (c.codigo && esSuelta(c.codigo)) porque.push('Era una clase suelta: revisar con ella si se le devolvió el pago o si la clase se le queda para otro día');
      if (porque.length > 0) {
        citaAMano(c, 'reserva_cancelada', cuando(c.r), 'cancelada', `en Acuity ya no tiene la clase del ${cuando(c.r)}; en LÜMA sigue reservada. ${porque.join('. ')}`);
        continue;
      }
      const acciones = hacer({ hacer: 'cancelar', correo: c.correo, fecha: c.r.fecha, hora: c.r.hora });
      automaticas.push({ correo: c.correo, codigo: c.codigo, idAcuity: c.r.idAcuity, tipo: 'reserva_cancelada', antes: cuando(c.r), despues: 'cancelada', queHacer: `Cancelarle en el panel la clase del ${cuando(c.r)}, sin cobrarle`, acciones });
    }

    // Las movidas: en el panel es cancelar y reservar, siempre a mano.
    for (const { c, previa } of movidas.sort((x, y) => porCita(x.c, y.c))) {
      const suelta = c.codigo && esSuelta(c.codigo) ? `, con su clase suelta, que vence el ${diaDeMes(l.de(c.codigo)!.expiresOn)}` : '';
      citaAMano(c, 'reserva_movida', cuando(previa.r), cuando(c.r),
        `en Acuity movió su clase del ${cuando(previa.r)} al ${cuando(c.r)}; en LÜMA sigue reservada el ${cuando(previa.r)}${suelta}. ` +
          'En el panel es cancelar una y reservar la otra: revisar que no pierda ni gane una clase');
    }

    /** Por qué el panel no puede ajustar este paquete ahora (`ajustarPaquete`), o null si puede. */
    const noSeAjusta = (x: PaqueteL, vence: string): string | null => {
      if (x.expiresOn < hoy) return 'En LÜMA ya venció: el panel pide darle clases y días';
      if (x.startsOn > hoy) return 'En LÜMA todavía no empieza: el panel no lo ajusta';
      const abre = l.ajustaElPanel(x.correo, hoy);
      if (!abre) return 'No se sabe cuál de sus paquetes abre el panel al ajustar';
      if (abre.id !== x.id) return `El panel solo ajusta el paquete que usa: ${l.desc(abre)}`;
      if (vence !== x.expiresOn) {
        if (vence < x.startsOn) return 'El panel no lo deja vencer antes de empezar';
        if (vence > unAnoDespues(hoy)) return 'El panel no lo deja vencer a más de un año';
        const despues = l.reservas.filter((r) => r.paqueteId === x.id && r.fecha > vence).map((r) => r.fecha).sort().at(-1);
        if (despues) return `En LÜMA tiene una clase el ${diaDeMes(despues)} con ese paquete: el panel no lo deja vencer antes`;
      }
      return null;
    };
    const noSeAjustan = new Map<string, string>(); // código → por qué
    /** Paquetes cuyo vencimiento cambia un paso automático (si luego tienen una cita a mano, se vuelve a armar sin él). */
    const vencioSolo = new Set<string>();

    // 4. Los vencimientos de los paquetes de clases, antes de reservar.
    for (const a of [...ajustables].sort((x, y) => texto(l.de(x.codigo)!.correo, l.de(y.codigo)!.correo) || texto(x.codigo, y.codigo))) {
      const x = l.de(a.codigo)!;
      if (x.expiresOn === a.vence || conCitaAMano.has(a.codigo)) continue;
      const por = noSeAjusta(x, a.vence);
      if (por) {
        noSeAjustan.set(a.codigo, por);
        continue;
      }
      const de = x.expiresOn;
      vencioSolo.add(a.codigo);
      const acciones = hacer({ hacer: 'ajustar', correo: x.correo, codigo: a.codigo, vence: a.vence, debeDecir: { quedan: x.balance, vence: de } });
      automaticas.push({
        correo: x.correo, codigo: a.codigo, idAcuity: null, tipo: 'vencimiento', antes: de, despues: a.vence, acciones,
        queHacer: `Cambiarle el vencimiento a su paquete «${x.nombre}»: ${delAl(de, a.vence)}. Antes, el panel debe decir que ${leQuedan(x.balance)} y que vence el ${diaDeMes(de)}`,
      });
    }

    // 5. Las reservas: solo si el panel la toma justo del paquete de su código.
    for (const { c, previa } of reservas.sort((x, y) => porCita(x.c, y.c))) {
      const antesT = previa ? cuando(previa.r) : NO_ESTABA;
      const nueva = `en Acuity reservó la clase del ${cuando(c.r)}; en LÜMA no la tiene`;
      const porque: string[] = [];
      const f = falta(c.r);
      if (c.r.fecha < hoy) porque.push('La clase ya pasó');
      else if (f <= 0) porque.push('La clase ya empezó');
      else if (c.r.fecha === hoy) porque.push('La clase es hoy');
      else if (f <= margen) porque.push(`Faltan menos de ${horas(opciones.cancelarHoras)} para la clase`);
      if (cambiaLugar(c.r)) porque.push('En esa clase también se cancela otra reserva de esta lista: al cancelarla, el panel ofrece el lugar a la lista de espera');
      if (esSuelta(c.codigo!)) porque.push('La pagó suelta: dársela pide una clase suelta de cortesía');
      else if (paqueteAMano.has(c.codigo!)) {
        const p = D.paquetes.get(c.codigo!)!;
        porque.push(`La reservó con su paquete «${p.nombre}» (vence el ${diaDeMes(p.expiresOn)}), que se revisa a mano en esta lista`);
      }
      if (porque.length === 0) {
        const suyo = l.de(c.codigo)!;
        const { p, empatados } = l.elegir(c.correo, c.r.fecha);
        if (!p && suyo.classes === null && coversDate({ ...suyo, pauses: [] }, c.r.fecha)) porque.push('Ya tiene su clase de ese día con su Ilimitado: el panel no deja reservarle otra');
        else if (!p) {
          const cubre = coversDate({ ...suyo, pauses: [] }, c.r.fecha);
          porque.push(`El panel no tiene con qué reservarla: ${cubre ? `a su paquete ${l.desc(suyo)} no le quedan clases` : `su paquete ${l.desc(suyo)} no cubre ese día`}`);
        } else if (empatados.length > 0) porque.push(`El panel la tomaría de uno de sus paquetes que vencen el ${diaDeMes(p.expiresOn)} (no se sabe cuál)`);
        else if (p.id !== suyo.id) porque.push(`El panel la tomaría de su paquete ${l.desc(p)}, y en Acuity la reservó con ${l.desc(suyo)}`);
      }
      if (porque.length > 0) {
        citaAMano(c, 'reserva_nueva', antesT, cuando(c.r), `${nueva}. ${porque.join('. ')}`);
        continue;
      }
      const suyo = l.de(c.codigo)!;
      // El buscador dice «8 clases · le quedan 5», o solo «Ilimitado» (`textoQuedan`).
      const debeDecir = suyo.classes === null ? { paquete: 'Ilimitado', quedan: null } : { paquete: suyo.nombre, quedan: suyo.balance };
      const dice = `«${debeDecir.paquete}»${debeDecir.quedan === null ? '' : ` y que ${leQuedan(debeDecir.quedan)}`}`;
      const acciones = hacer({ hacer: 'reservar', correo: c.correo, fecha: c.r.fecha, hora: c.r.hora, codigo: suyo.id, debeDecir });
      automaticas.push({
        correo: c.correo, codigo: c.codigo, idAcuity: c.r.idAcuity, tipo: 'reserva_nueva', antes: antesT, despues: cuando(c.r), acciones,
        queHacer: `Reservarle en el panel la clase del ${cuando(c.r)}. Antes, el panel debe decir ${dice}`,
      });
    }

    // 6. Las clases que le quedan, con el número final; los paquetes que no se pueden ajustar solos van a mano.
    const nota = (codigo: string) => {
      const vencio = D.crudos.get(codigo)?.venceEl;
      if (vencio && vencio < corte) return ` (en Acuity venció el ${diaDeMes(vencio)})`;
      const de = A.crudos.get(codigo)?.restantes;
      const a = D.crudos.get(codigo)?.restantes;
      if (typeof a !== 'number') return '';
      if (typeof de !== 'number') return ` (en Acuity le quedan ${a})`;
      return de === a ? ` (en Acuity le siguen quedando ${a})` : ` (en Acuity le quedaban ${de} y ahora ${a})`;
    };
    for (const a of [...ajustables].sort((x, y) => texto(l.de(x.codigo)!.correo, l.de(y.codigo)!.correo) || texto(x.codigo, y.codigo))) {
      const x = l.de(a.codigo)!;
      if (x.balance === a.quedan && x.expiresOn === a.vence) continue;
      const fuera = x.balance !== a.quedan && (a.quedan < 0 || a.quedan > QUEDAN_MAX) ? `El panel solo deja de 0 a ${QUEDAN_MAX} clases` : null;
      const por = conCitaAMano.has(a.codigo) ? null : noSeAjustan.get(a.codigo) ?? noSeAjusta(x, x.expiresOn) ?? fuera;
      if (conCitaAMano.has(a.codigo) || por) {
        aMano(x.correo, `2 ${a.codigo}`, () => ({
          correo: x.correo, codigo: a.codigo, idAcuity: null, tipo: x.balance === a.quedan ? 'vencimiento' : 'restantes',
          antes: x.balance === a.quedan ? x.expiresOn : String(x.balance), despues: x.balance === a.quedan ? a.vence : String(a.quedan),
          queHacer: `${A_MANO}${por ? '' : ', junto con sus clases de esta lista'}: en Acuity ${leQuedan(a.quedan)} en su paquete «${x.nombre}», que vence el ${diaDeMes(a.vence)}; ` +
            `en LÜMA hoy: ${l.como(x)}${por ? `. ${por}` : ''}`,
        }));
        continue;
      }
      const de = x.balance;
      const frase = `Ajustar en el panel su paquete ${l.desc(x)}: que le queden ${clases(a.quedan)}${nota(a.codigo)}. Antes, el panel debe decir que ${leQuedan(de)} y que vence el ${diaDeMes(x.expiresOn)}`;
      const acciones = hacer({ hacer: 'ajustar', correo: x.correo, codigo: a.codigo, quedan: a.quedan, debeDecir: { quedan: de, vence: x.expiresOn } });
      automaticas.push({ correo: x.correo, codigo: a.codigo, idAcuity: null, tipo: 'restantes', antes: String(de), despues: String(a.quedan), queHacer: frase, acciones });
    }

    return { automaticas, manuales, conCitaAMano, vencioSolo };
  };
  let forzados = new Set<string>();
  let r = armar(forzados);
  for (;;) {
    const otros = [...r.conCitaAMano].filter((c) => r.vencioSolo.has(c));
    if (otros.length === 0) break;
    forzados = new Set([...forzados, ...otros]);
    r = armar(forzados);
  }
  const { automaticas, manuales } = r;

  // 7. Lo de a mano, al final: por alumna, y dentro, paquetes, citas y las clases de sus paquetes.
  const manual = manuales.sort((x, y) => texto(x.correo, y.correo) || texto(x.clave, y.clave)).map((m) => ({ ...m.d(), acciones: [] as Accion[] }));

  const avisos = decisionesQueFaltan(antes.decisiones, despues.decisiones);
  const todas = automaticas.flatMap((d) => d.acciones);
  if (todas.length > 0) {
    const partes = [
      todas.some((a) => a.hacer === 'ajustar') ? '«Ajustar» pide el permiso «Ajustar clases y vigencia» (Gerencia)' : '',
      todas.some((a) => a.hacer !== 'ajustar') ? 'cancelar o reservar le manda un correo a la alumna' : '',
    ].filter(Boolean);
    avisos.unshift(
      `Antes de seguir la lista en el panel: ${partes.join(', y ')}. Cada paso dice lo que el panel debe decir antes de hacerlo: si no lo dice, ` +
        'o si el panel rechaza un paso (clase llena, ya no está reservada…), ese paso y los que siguen de esa alumna van a mano. ' +
        `Vale para seguirla desde el ${diaDeMes(hoy)} a ${laHora(studioTime(opciones.ahora))}: ` +
        `más tarde, una clase puede quedar a menos de ${horas(opciones.cancelarHoras)} y hay que volver a comparar`,
    );
  }

  const pendientes = new Map(D.pendientes.map((p) => [`${p.tipo} ${p.clave}`, p]));
  return {
    diferencias: [...automaticas, ...manual],
    pendientes: [...pendientes.values()].sort((a, b) => texto(a.tipo, b.tipo) || texto(a.clave, b.clave)),
    avisos,
  };
}
