import { coversDate, pickPackage, unlimitedUsed, type PackageView } from '@/lib/booking/decide';
import { DEFAULT_BOOKING_RULES } from '@/lib/booking/rules';
import { addDays, daysBetween, laHora } from '@/lib/booking/time';
import { diaDeMes } from '@/lib/fechas-es';
import { aplicarCorreosDecididos, juntarCuentas } from './cuentas';
import { ErrorAcuity } from './errores';
import type { DatosAcuity, Decision, Pendiente, ReservaAcuity } from './formato';
import { ACUITY_DESCUENTA_AL_RESERVAR, planearPaquetes, type PaquetePlan, type TipoLuma } from './paquetes';

/**
 * Lo que cambió en Acuity entre el export del corte y uno posterior (spec §10.3 y §13), como instrucciones para el
 * panel. Cada export pasa por las mismas reglas que la importación (T4 y T5), y se compara lo que daría cada uno.
 *
 * Cada instrucción trae sus `acciones`: lo que recepción hace en el panel, y solo lo que el panel sabe hacer (cancelar,
 * reservar, «Ajustar» las clases que le quedan o el vencimiento, y dar un paquete de cortesía). Para escribirlas se
 * sigue LÜMA como quedaría tras cada paso: el panel reserva con `pickPackage` (el que vence antes, sin escoger), y una
 * cortesía queda en fila detrás de otro paquete vigente con clases (`ultimoDeLaFila`), donde «Ajustar» ya no la toca.
 * Seguidas en el orden de la lista, cada paquete y cada reserva quedan como los traería el export de después:
 * 1. las cancelaciones (devuelven la clase al paquete con que se reservó);
 * 2. los paquetes: nuevos, los que cambian de dueña o de Ilimitado a clases (se cierra el de antes y se da otro de
 *    cortesía), y los vencimientos (antes de reservar, para que la clase caiga dentro);
 * 3. las reservas, por correo, fecha y hora;
 * 4. los ajustes: cuántas clases le deben quedar (el número final, como pide «Ajustar») y los paquetes quitados.
 * Cuentan con que se siguen el día del corte (spec §13: el 30 por la mañana).
 */
export type TipoDiferencia =
  | 'paquete_nuevo' | 'paquete_cambia_de_duena'
  | 'reserva_cancelada' | 'reserva_movida' | 'reserva_nueva' | 'reserva_revisar'
  | 'vencimiento' | 'restantes' | 'paquete_quitado';
/** Un paso en el panel. `codigo`: el paquete de LÜMA que hoy representa ese código de Acuity. */
export type Accion =
  | { hacer: 'cancelar' | 'reservar'; correo: string; fecha: string; hora: string }
  | { hacer: 'ajustar'; correo: string; codigo: string; quedan?: number; vence?: string }
  | { hacer: 'cortesia'; correo: string; codigo: string; tipo: string };
/** `acciones` vacío: se atiende a mano (el texto dice por qué). */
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

type Opciones = { descuentaAlReservar: boolean; ilimitadoPorDia?: number };
type Motivo = 'entra' | 'codigo_ajeno' | 'codigo_no_traido' | 'sin_pago' | 'cuenta_no_traida' | 'sin_correo';
type Cita = { r: ReservaAcuity; correo: string; codigo: string | null; motivo: Motivo; detalle: string };

const NO_ESTABA = 'no estaba';
const clases = (n: number) => `${n} ${n === 1 ? 'clase' : 'clases'}`;
const cuando = (r: ReservaAcuity) => `${diaDeMes(r.fecha)} a ${laHora(r.hora)}`;
const texto = (x: string, y: string) => (x < y ? -1 : x > y ? 1 : 0);
const esSuelta = (codigo: string) => codigo.startsWith('suelta:');
const minuscula = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/** «del 20 al 31 de enero», o «del 20 de enero al 3 de febrero». */
function delAl(de: string, a: string): string {
  return de.slice(0, 7) === a.slice(0, 7) ? `del ${Number(de.slice(8))} al ${diaDeMes(a)}` : `del ${diaDeMes(de)} al ${diaDeMes(a)}`;
}

/** Lo que daría la importación con un export: sus paquetes, las citas que cuentan y qué pasa con cada una. */
function importar(crudo: DatosAcuity, tipos: TipoLuma[], corte: string, opciones: Opciones) {
  const datos = aplicarCorreosDecididos(crudo);
  const previo = planearPaquetes(datos, new Map(), tipos, corte, opciones);
  const cuentas = juntarCuentas(datos, previo.conAlgo, new Map(), []);
  const plan = planearPaquetes(datos, cuentas.alias, tipos, corte, opciones);
  const ali = (c: string) => (c === '' ? '' : cuentas.alias.get(c) ?? c);
  const noTraidas = new Set(cuentas.noTraidas.map((n) => n.correo));
  const paquetes = new Map(plan.paquetes.map((p) => [p.codigo, p]));
  const crudos = new Map(datos.paquetes.map((p) => [p.codigo, p]));
  const grupo = new Set(datos.decisiones.flatMap((d) => (d.caso === 'tipo_grupo' ? [d.tipo] : [])));

  const citas = new Map<string, Cita>();
  for (const r of datos.reservas) {
    if (r.cancelada || r.fecha < corte || !grupo.has(r.tipo)) continue;
    const correo = ali(r.correo);
    const cita = (motivo: Motivo, codigo: string | null = null, detalle = '') =>
      citas.set(r.idAcuity, { r, correo, codigo, motivo, detalle });
    const pagada = r.pagada || r.pagadoEnLineaCents > 0;
    if (r.codigo === '' && !pagada) cita('sin_pago');
    else if (correo === '') cita('sin_correo');
    else if (noTraidas.has(correo)) cita('cuenta_no_traida');
    else if (r.codigo === '') cita(paquetes.has(`suelta:${r.idAcuity}`) ? 'entra' : 'sin_pago', `suelta:${r.idAcuity}`);
    else {
      const p = paquetes.get(r.codigo);
      if (p && p.correo === correo) cita('entra', r.codigo);
      else if (p) cita('codigo_ajeno', r.codigo, p.correo);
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
  return { paquetes, crudos, citas, disponible, fuera: plan.fuera, pendientes };
}

/** Qué hacer con una cita que no entraría (spec §7.3 y R5). */
function revisar(c: Cita): string {
  const clase = `la clase del ${cuando(c.r)}`;
  switch (c.motivo) {
    case 'codigo_ajeno': return `Revisar con ella ${clase}: reservó con el paquete de ${c.detalle}`;
    case 'codigo_no_traido': return `Revisar con ella ${clase}: su reserva usa un paquete que no se trajo (${c.detalle})`;
    case 'cuenta_no_traida': return `Atender a mano ${clase}: su cuenta no se trajo`;
    case 'sin_correo': return `Revisar ${clase}: no tiene correo en Acuity`;
    default: return `Revisar con ella ${clase}: no tiene con qué pagarla (venderle y reservarle en el panel)`;
  }
}

/** Un paquete de LÜMA en la simulación. `dado`: el orden en que se dio (0 = importado; el desempate de la regla 1). */
type PaqueteL = { id: string; codigo: string; correo: string; nombre: string; classes: number | null; balance: number; startsOn: string; expiresOn: string; dado: number };

/** LÜMA mientras se siguen las instrucciones, con las reglas del panel. */
class Luma {
  readonly paquetes = new Map<string, PaqueteL>();
  readonly deCodigo = new Map<string, string>();
  readonly reservas: { correo: string; fecha: string; hora: string; paqueteId: string }[] = [];
  private dados = 0;
  constructor(private readonly corte: string, private readonly tipos: TipoLuma[], private readonly tope: number) {}

  agregar(p: Omit<PaqueteL, 'id' | 'dado'>, id: string, dado = 0) {
    this.paquetes.set(id, { ...p, id, dado });
    this.deCodigo.set(p.codigo, id);
  }
  de(codigo: string | null): PaqueteL | null {
    const id = codigo === null ? undefined : this.deCodigo.get(codigo);
    return id === undefined ? null : this.paquetes.get(id)!;
  }
  suyos(correo: string) {
    return [...this.paquetes.values()].filter((p) => p.correo === correo);
  }
  private vista(p: PaqueteL): PackageView {
    return { id: p.id, classes: p.classes, startsOn: p.startsOn, expiresOn: p.expiresOn, balance: p.balance, pauses: [], followsId: null, validityDays: daysBetween(p.startsOn, p.expiresOn), grantedAt: p.dado };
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
      (x) => x.id !== v.id && sirve(x) && x.classes !== null && x.expiresOn === v.expiresOn && x.startsOn === v.startsOn && x.grantedAt === v.grantedAt,
    );
    return { p: this.paquetes.get(v.id)!, empatados: empatados.map((x) => this.paquetes.get(x.id)!) };
  }
  /** Con estos vigentes (con clases, o Ilimitado), una cortesía se queda en fila detrás de ellos (`ultimoDeLaFila`). */
  enFilaDetras(correo: string) {
    return this.suyos(correo).filter((p) => p.expiresOn >= this.corte && (p.classes === null || p.balance > 0)).sort((a, b) => texto(a.id, b.id));
  }
  /** Los que el panel no distingue de `p`: misma dueña, nombre, vencimiento, inicio y cuenta de clases. */
  iguales(p: PaqueteL) {
    return this.suyos(p.correo).filter((x) => x.id !== p.id && x.nombre === p.nombre && x.expiresOn === p.expiresOn && x.startsOn === p.startsOn && (x.classes === null) === (p.classes === null));
  }
  /** «8 clases» (vence el 31 de enero), y cuántas le quedan si tiene otro igual con otra cuenta. */
  desc(p: PaqueteL) {
    const otroIgual = p.classes !== null && this.iguales(p).some((x) => x.balance !== p.balance);
    return `«${p.nombre}» (vence el ${diaDeMes(p.expiresOn)}${otroIgual ? `, le quedan ${p.balance}` : ''})`;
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
      case 'cortesia': {
        const t = this.tipos.find((x) => x.key === a.tipo)!;
        this.dados += 1;
        this.agregar(
          { codigo: a.codigo, correo: a.correo, nombre: t.name, classes: t.classes, balance: t.classes ?? 0, startsOn: this.corte, expiresOn: addDays(this.corte, t.validityDays) },
          `${a.codigo}#${this.dados}`,
          this.dados,
        );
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
 * los motivos que dependen de ella (clase llena, sin clase, ya pasó) no salen aquí, ni si el tipo de la cortesía se vende.
 * `ilimitadoPorDia`: el ajuste del estudio (sin él, el de arranque).
 */
export function compararExports(
  antes: DatosAcuity,
  despues: DatosAcuity,
  corte: string,
  tipos: TipoLuma[],
  opciones: Opciones = { descuentaAlReservar: ACUITY_DESCUENTA_AL_RESERVAR },
): Comparacion {
  if (!despues.decisiones.some((d) => d.caso === 'tipo_grupo')) {
    throw new ErrorAcuity([
      'decisiones.csv del export de después no trae ningún tipo de clase de grupo (caso=tipo_grupo): sin eso no se puede comparar',
    ]);
  }
  const A = importar({ ...antes, decisiones: despues.decisiones }, tipos, corte, opciones);
  const D = importar(despues, tipos, corte, opciones);
  const avisos = decisionesQueFaltan(antes.decisiones, despues.decisiones);

  // LÜMA tras importar el de antes (R21 = false: cada reserva sale del paquete de su código).
  const l = new Luma(corte, tipos, opciones.ilimitadoPorDia ?? DEFAULT_BOOKING_RULES.ilimitadoPorDia);
  for (const p of A.paquetes.values()) {
    l.agregar({ codigo: p.codigo, correo: p.correo, nombre: p.nombre, classes: p.clases, balance: A.disponible(p) ?? 0, startsOn: p.startsOn, expiresOn: p.expiresOn }, p.codigo);
  }
  for (const c of A.citas.values()) if (c.motivo === 'entra') l.reservas.push({ correo: c.correo, fecha: c.r.fecha, hora: c.r.hora, paqueteId: c.codigo! });

  const lista: Diferencia[] = [];
  const agregar = (d: Omit<Diferencia, 'acciones'>, acciones: Accion[] = []) => lista.push({ ...d, acciones });
  /** Hace las acciones en orden y devuelve sus frases; `frase` se escribe con LÜMA como está justo antes de cada una. */
  const hacer = (pasos: [Accion, (a: Accion) => string][], acciones: Accion[]) =>
    pasos.map(([a, frase]) => {
      const t = frase(a);
      l.aplicar(a);
      acciones.push(a);
      return t;
    });

  // Qué paquetes se cambian por otro en el panel (cambian de dueña, o de Ilimitado a clases y al revés). Un Ilimitado que
  // empezó el día del corte no se puede cerrar («Ajustar» no lo deja vencer antes de empezar): se atiende a mano.
  const ayer = addDays(corte, -1);
  const reemplazo = new Map<string, PaquetePlan>(); // código → como queda
  const aMano = new Set<string>();
  for (const p of D.paquetes.values()) {
    const previo = A.paquetes.get(p.codigo);
    if (!previo || esSuelta(p.codigo) || (previo.correo === p.correo && (previo.clases === null) === (p.clases === null))) continue;
    if (previo.clases === null && previo.startsOn > ayer) aMano.add(p.codigo);
    else reemplazo.set(p.codigo, p);
  }

  // Las citas: qué se cancela y qué se reserva.
  const igual = (x: Cita, c: Cita) => x.motivo === 'entra' && c.motivo === 'entra' && x.correo === c.correo && x.codigo === c.codigo && !reemplazo.has(c.codigo!);
  const cancelaciones: Cita[] = [];
  const porReservar: { c: Cita; previa: Cita | undefined; movida: boolean }[] = [];
  const sinCambio: { c: Cita; previa: Cita }[] = []; // cambió el tipo de la cita a la misma hora
  for (const [id, c] of D.citas) {
    const previa = A.citas.get(id);
    if (previa && igual(previa, c)) {
      if (previa.r.fecha !== c.r.fecha || previa.r.hora !== c.r.hora) porReservar.push({ c, previa, movida: true });
      else if (previa.r.tipo !== c.r.tipo) sinCambio.push({ c, previa });
      continue;
    }
    const entraba = previa?.motivo === 'entra';
    if (entraba) cancelaciones.push(previa);
    // Lo que ya estaba igual y fuera (en la lista de recepción del corte) no se repite.
    const yaFuera = !entraba && previa && previa.motivo === c.motivo && previa.correo === c.correo && previa.codigo === c.codigo &&
      previa.detalle === c.detalle && previa.r.fecha === c.r.fecha && previa.r.hora === c.r.hora;
    if (!yaFuera) porReservar.push({ c, previa, movida: false });
  }
  for (const [id, c] of A.citas) if (!D.citas.has(id) && c.motivo === 'entra') cancelaciones.push(c);
  const porCita = (x: Cita, y: Cita) => texto(x.correo, y.correo) || texto(x.r.fecha, y.r.fecha) || texto(x.r.hora, y.r.hora) || texto(x.r.idAcuity, y.r.idAcuity);

  const deLaCita = (c: Cita) => ({ correo: c.correo, codigo: c.codigo, idAcuity: c.r.idAcuity });
  const cancelar = (c: Cita): [Accion, (a: Accion) => string] => [
    { hacer: 'cancelar', correo: c.correo, fecha: c.r.fecha, hora: c.r.hora },
    () => `Cancelarle en el panel la clase del ${cuando(c.r)}, sin cobrarle`,
  ];
  const reservar = (c: Cita): [Accion, (a: Accion) => string] => [
    { hacer: 'reservar', correo: c.correo, fecha: c.r.fecha, hora: c.r.hora },
    () => `Reservarle en el panel la clase del ${cuando(c.r)}`,
  ];
  const ajustar = (p: PaqueteL, cambio: { quedan?: number; vence?: string }, frase: (p: PaqueteL) => string): [Accion, (a: Accion) => string] => [
    { hacer: 'ajustar', correo: p.correo, codigo: p.codigo, ...cambio },
    () => frase(p),
  ];
  const cambiarVence = (p: PaqueteL, vence: string) =>
    ajustar(p, { vence }, (x) => `Cambiarle el vencimiento a su paquete «${x.nombre}»: ${delAl(x.expiresOn, vence)}`);

  /**
   * Darle el paquete `p` como en Acuity: cortesía de su tipo y «Ajustar» con sus clases y su vencimiento. Si tiene otro
   * vigente con clases, el panel dejaría la cortesía en fila, donde «Ajustar» no llega: ese otro baja a 0 antes y vuelve a
   * lo suyo después. Con un Ilimitado vigente no hay cómo: se atiende a mano (y se sigue como si ya lo tuviera).
   */
  const darPaquete = (p: PaquetePlan, acciones: Accion[]): { frases: string[]; manual: boolean } => {
    const delante = l.enFilaDetras(p.correo);
    const ilimitado = delante.find((x) => x.classes === null);
    if (ilimitado) {
      const tiene = p.clases === null ? 'ilimitado' : clases(p.clases);
      const frase = `Revisar a mano: darle su paquete «${p.nombre}» (${tiene}, vence el ${diaDeMes(p.expiresOn)}). Tiene vigente su paquete ${l.desc(ilimitado)}, y el panel dejaría el nuevo en fila`;
      l.agregar({ codigo: p.codigo, correo: p.correo, nombre: p.nombre, classes: p.clases, balance: p.clases ?? 0, startsOn: p.startsOn, expiresOn: p.expiresOn }, `${p.codigo}#a-mano`, Number.MAX_SAFE_INTEGER);
      aMano.add(p.codigo);
      return { frases: [frase], manual: true };
    }
    const regreso = delante.map((x) => ({ x, quedan: x.balance }));
    const frases = hacer(
      delante.map((x, i) => ajustar(x, { quedan: 0 }, (y) => `${i === 0 ? 'Para que el panel no lo deje en fila, ajustar' : 'Ajustar'} en el panel su paquete ${l.desc(y)}: que le queden 0 clases`)),
      acciones,
    );
    frases.push(...hacer([[{ hacer: 'cortesia', correo: p.correo, codigo: p.codigo, tipo: p.tipo.key }, () => `Darle de cortesía el paquete «${p.tipo.name}»`]], acciones));
    const quedan = p.clases !== null && p.clases !== p.tipo.classes ? p.clases : undefined;
    const vence = p.expiresOn !== addDays(corte, p.tipo.validityDays) ? p.expiresOn : undefined;
    if (quedan !== undefined || vence !== undefined) {
      const partes = [quedan !== undefined ? `que le queden ${clases(quedan)}` : '', vence !== undefined ? `que venza el ${diaDeMes(vence)}` : ''].filter(Boolean);
      frases.push(...hacer([ajustar(l.de(p.codigo)!, { quedan, vence }, () => `Ajustarlo: ${partes.join(' y ')}`)], acciones));
    }
    frases.push(...hacer(regreso.map(({ x, quedan: n }) => ajustar(x, { quedan: n }, (y) => `Volver a ajustar su paquete ${l.desc(y)}: que le queden ${clases(n)}`)), acciones));
    return { frases, manual: false };
  };

  // 1. Las cancelaciones. La suelta cancelada se queda con su clase en LÜMA; en Acuity, si canceló tarde o le devolvieron
  // el pago, ya no la tiene.
  const sueltasCanceladas = new Set<string>();
  for (const c of cancelaciones.sort(porCita)) {
    const acciones: Accion[] = [];
    let queHacer = hacer([cancelar(c)], acciones)[0];
    if (c.codigo && esSuelta(c.codigo)) {
      queHacer += '; si canceló tarde o se le devolvió el pago, que le queden 0 en su clase suelta';
      sueltasCanceladas.add(c.codigo);
    }
    agregar({ ...deLaCita(c), tipo: 'reserva_cancelada', antes: cuando(c.r), despues: 'cancelada', queHacer }, acciones);
  }

  // 2. Los paquetes, por correo y código.
  const paquetesD = [...D.paquetes.values()].filter((p) => !esSuelta(p.codigo)).sort((x, y) => texto(x.correo, y.correo) || texto(x.codigo, y.codigo));
  for (const p of paquetesD) {
    const previo = A.paquetes.get(p.codigo);
    const base = { correo: p.correo, codigo: p.codigo, idAcuity: null };
    const quedan = D.disponible(p);
    const cuenta = (n: number | null) => (n === null ? 'ilimitado' : String(n));
    if (!previo) {
      const acciones: Accion[] = [];
      const { frases, manual } = darPaquete(p, acciones);
      agregar({ ...base, tipo: 'paquete_nuevo', antes: NO_ESTABA, despues: p.nombre, queHacer: frases.join('. ') }, manual ? [] : acciones);
      continue;
    }
    const cambiaDuena = previo.correo !== p.correo;
    const tipo: TipoDiferencia = cambiaDuena ? 'paquete_cambia_de_duena' : 'restantes';
    const antesYDespues = cambiaDuena ? { antes: previo.correo, despues: p.correo } : { antes: cuenta(A.disponible(previo)), despues: cuenta(quedan) };
    if (aMano.has(p.codigo)) {
      const viejo = l.de(p.codigo)!;
      const ahora = cambiaDuena ? `de ${p.correo}` : quedan === null ? 'ilimitado' : `de clases (le quedan ${quedan})`;
      const queHacer = `Revisar a mano su paquete ${l.desc(viejo)}: en Acuity ahora es ${ahora}, y el panel no lo puede cerrar porque empezó el día del corte`;
      agregar({ ...base, tipo, ...antesYDespues, queHacer });
      continue;
    }
    if (reemplazo.has(p.codigo)) {
      const viejo = l.de(p.codigo)!;
      const acciones: Accion[] = [];
      const deOtra = (t: string) => (viejo.correo === p.correo ? t : `A ${viejo.correo}: ${minuscula(t)}`);
      const cierre: [Accion, (a: Accion) => string][] =
        viejo.classes === null
          ? [cambiarVence(viejo, ayer)]
          : viejo.balance === 0 ? [] : [ajustar(viejo, { quedan: 0 }, (x) => `Ajustar en el panel su paquete ${l.desc(x)}: que le queden 0 clases`)];
      const frases = hacer(cierre, acciones).map(deOtra);
      const dado = darPaquete(p, acciones);
      agregar({ ...base, tipo, ...antesYDespues, queHacer: [...frases, ...dado.frases].join('. ') }, dado.manual ? [] : acciones);
      continue;
    }
    if (previo.expiresOn !== p.expiresOn) {
      const acciones: Accion[] = [];
      const [queHacer] = hacer([cambiarVence(l.de(p.codigo)!, p.expiresOn)], acciones);
      agregar({ ...base, tipo: 'vencimiento', antes: previo.expiresOn, despues: p.expiresOn, queHacer }, acciones);
    }
  }

  // 3. Las reservas, por correo, fecha y hora. El panel la toma del paquete que elige `pickPackage`: si no es el de su
  // código en Acuity, se dice, y los dos se dejan con su número al final (4).
  const dudosos = new Set<string>(); // paquetes que quizá tomó el panel (empate): se ajustan siempre al final
  const reservasYCambios = [...porReservar.map((x) => ({ ...x, sinCambio: false })), ...sinCambio.map((x) => ({ ...x, movida: false, sinCambio: true }))];
  for (const { c, previa, movida, sinCambio: soloTipo } of reservasYCambios.sort((x, y) => porCita(x.c, y.c))) {
    const antesTexto = previa ? cuando(previa.r) : NO_ESTABA;
    if (soloTipo) {
      const queHacer = `Nada que hacer en el panel: en Acuity la clase del ${cuando(c.r)} pasó de «${previa!.r.tipo}» a «${c.r.tipo}», y en LÜMA es la misma clase`;
      agregar({ ...deLaCita(c), tipo: 'reserva_movida', antes: previa!.r.tipo, despues: c.r.tipo, queHacer });
      continue;
    }
    if (c.motivo !== 'entra') {
      agregar({ ...deLaCita(c), tipo: 'reserva_revisar', antes: antesTexto, despues: cuando(c.r), queHacer: revisar(c) });
      continue;
    }
    const acciones: Accion[] = [];
    const frases = movida ? hacer([cancelar(previa!)], acciones) : [];
    let suyo = l.de(c.codigo);
    let { p, empatados } = l.elegir(c.correo, c.r.fecha);
    if (!p && suyo && suyo.classes === null) {
      // El tope del Ilimitado por día: el panel no deja otra.
      const queHacer = [...frases, `Revisar con ella la clase del ${cuando(c.r)}: el panel no deja reservarle otra clase ese día con su Ilimitado`].join('. ');
      agregar({ ...deLaCita(c), tipo: 'reserva_revisar', antes: antesTexto, despues: cuando(c.r), queHacer }, acciones);
      continue;
    }
    if (!p && suyo && coversDate({ ...suyo, pauses: [] }, c.r.fecha)) {
      // Ninguno tiene clases ese día: primero se le da una en el suyo (al final queda con su número).
      frases.push(...hacer([ajustar(suyo, { quedan: suyo.balance + 1 }, (x) => `Ajustar en el panel su paquete ${l.desc(x)}: que le queden ${clases(x.balance + 1)}`)], acciones));
      ({ p, empatados } = l.elegir(c.correo, c.r.fecha));
    } else if (!p) {
      // Una suelta (o un paquete) que el panel no tiene con qué cubrir: se le da como en Acuity.
      const dado = darPaquete(D.paquetes.get(c.codigo!)!, acciones);
      frases.push(...dado.frases);
      suyo = l.de(c.codigo);
      ({ p, empatados } = l.elegir(c.correo, c.r.fecha));
    }
    if (!p) throw new Error(`comparar: el panel no tiene con qué reservarle a ${c.correo} el ${c.r.fecha}`);
    let porque = '';
    if (empatados.length > 0) {
      porque = `El panel la toma de uno de sus paquetes que vencen el ${diaDeMes(p.expiresOn)} (no se sabe cuál): se ajustan al final de la lista`;
      for (const x of [p, ...empatados]) dudosos.add(x.id);
    } else if (!suyo) {
      porque = `En Acuity la pagó sin paquete; el panel la toma de su paquete ${l.desc(p)}, que se ajusta al final de la lista`;
    } else if (p.id !== suyo.id) {
      porque = `El panel la toma de su paquete ${l.desc(p)}, y en Acuity la reservó con ${l.desc(suyo)}: los dos se ajustan al final de la lista`;
    }
    frases.push(...hacer([reservar(c)], acciones));
    if (porque) frases.push(porque);
    const tipo: TipoDiferencia = porque ? 'reserva_revisar' : movida ? 'reserva_movida' : 'reserva_nueva';
    agregar({ ...deLaCita(c), tipo, antes: antesTexto, despues: cuando(c.r), queHacer: frases.join('. ') }, acciones);
  }

  // 4. Los ajustes: cada paquete con lo que le queda en Acuity, y los que ya no se traen.
  type Final = { x: PaqueteL; quedan: number; nota: string };
  const finales: Final[] = [];
  const nota = (codigo: string) => {
    const de = A.crudos.get(codigo)?.restantes;
    const a = D.crudos.get(codigo)?.restantes;
    if (typeof a !== 'number') return '';
    if (typeof de !== 'number') return `en Acuity le quedan ${a}`;
    return de === a ? `en Acuity le siguen quedando ${a}` : `en Acuity le quedaban ${de} y ahora ${a}`;
  };
  const quitados: { x: PaqueteL; queHacer: string; tipo: TipoDiferencia; despues: string }[] = [];
  for (const p of D.paquetes.values()) {
    const x = l.de(p.codigo);
    if (aMano.has(p.codigo) || !x || x.classes === null) continue;
    const quedan = D.disponible(p)!;
    if (x.balance !== quedan || dudosos.has(x.id)) finales.push({ x, quedan, nota: esSuelta(p.codigo) ? '' : nota(p.codigo) });
  }
  for (const previo of A.paquetes.values()) {
    if (D.paquetes.has(previo.codigo) || aMano.has(previo.codigo)) continue;
    const x = l.de(previo.codigo)!;
    if (esSuelta(previo.codigo)) {
      // La suelta cancelada que luego tomó el panel para otra reserva: si en Acuity le quedaba, se le regresa.
      if (sueltasCanceladas.has(previo.codigo) && x.balance === 0) {
        quitados.push({ x, tipo: 'restantes', despues: '1', queHacer: `Si canceló a tiempo y no se le devolvió el pago, ajustar en el panel su clase suelta ${l.desc(x)}: que le quede 1 clase` });
      }
      continue;
    }
    const crudo = D.crudos.get(previo.codigo);
    // Ya no se trae porque no le queda nada (R = 0 y sin reservas): debe quedar en 0.
    if (crudo && crudo.restantes !== 'ilimitado' && crudo.restantes <= 0 && x.classes !== null) {
      if (x.balance !== 0 || dudosos.has(x.id)) finales.push({ x, quedan: 0, nota: nota(previo.codigo) });
      continue;
    }
    const motivo = D.fuera.find((f) => f.codigo === previo.codigo)?.motivo;
    const queHacer = crudo
      ? `Revisar con ella: su paquete ${l.desc(x)} ya no se trae${motivo ? ` (${motivo})` : ''}`
      : `Revisar con ella: su paquete ${l.desc(x)} ya no sale en Acuity`;
    quitados.push({ x, tipo: 'paquete_quitado', despues: crudo ? 'ya no se trae' : 'ya no sale', queHacer });
  }
  type Renglon = { x: PaqueteL; d: () => void };
  const renglones: Renglon[] = [];
  const hechos = new Set<string>();
  for (const f of finales) {
    if (hechos.has(f.x.id)) continue;
    // Los que el panel no distingue van juntos: con cada uno por su lado, recepción podría ajustar dos veces el mismo.
    const grupo = [f, ...finales.filter((g) => g !== f && l.iguales(f.x).some((y) => y.id === g.x.id))];
    for (const g of grupo) hechos.add(g.x.id);
    renglones.push({
      x: f.x,
      d: () => {
        const acciones: Accion[] = [];
        const base = { correo: f.x.correo, codigo: f.x.codigo, idAcuity: null, tipo: 'restantes' as const };
        if (grupo.length === 1) {
          const antesN = String(f.x.balance);
          const [queHacer] = hacer([ajustar(f.x, { quedan: f.quedan }, (x) => `Ajustar en el panel su paquete ${l.desc(x)}: que le queden ${clases(f.quedan)}${f.nota ? ` (${f.nota})` : ''}`)], acciones);
          agregar({ ...base, antes: antesN, despues: String(f.quedan), queHacer }, acciones);
          return;
        }
        const numeros = grupo.map((g) => g.quedan);
        const reparto = numeros.every((n) => n === numeros[0])
          ? `que a cada uno le queden ${clases(numeros[0])}`
          : grupo.length === 2
            ? `que a uno le queden ${clases(numeros[0])} y al otro ${clases(numeros[1])}`
            : `que les queden ${numeros.slice(0, -1).join(', ')} y ${numeros.at(-1)} clases, una cuenta a cada uno`;
        const queHacer = `Ajustar en el panel sus ${grupo.length} paquetes «${f.x.nombre}» que vencen el ${diaDeMes(f.x.expiresOn)} (no se distinguen): ${reparto}`;
        const antesTexto = grupo.map((g) => g.x.balance).join(' y ');
        hacer(grupo.map((g) => ajustar(g.x, { quedan: g.quedan }, () => '')), acciones);
        agregar({ ...base, antes: antesTexto, despues: numeros.join(' y '), queHacer }, acciones);
      },
    });
  }
  for (const q of quitados) {
    renglones.push({
      x: q.x,
      d: () => agregar({ correo: q.x.correo, codigo: q.x.codigo, idAcuity: null, tipo: q.tipo, antes: q.x.nombre, despues: q.despues, queHacer: q.queHacer }),
    });
  }
  for (const r of renglones.sort((x, y) => texto(x.x.correo, y.x.correo) || texto(x.x.codigo, y.x.codigo))) r.d();

  const pendientes = new Map(D.pendientes.map((p) => [`${p.tipo} ${p.clave}`, p]));
  return {
    diferencias: lista,
    pendientes: [...pendientes.values()].sort((a, b) => texto(a.tipo, b.tipo) || texto(a.clave, b.clave)),
    avisos,
  };
}
