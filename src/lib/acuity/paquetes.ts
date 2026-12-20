import { addDays, daysBetween } from '@/lib/booking/time';
import { diaDeMes } from '@/lib/fechas-es';
import { plural } from '@/lib/text';
import { ErrorAcuity } from './errores';
import type { DatosAcuity, Decision, MapaPaquete, PaqueteAcuity, Pendiente, ReservaAcuity } from './formato';

/**
 * Qué paquete de Acuity se trae, a quién, con cuántas clases y con qué fechas (spec §7.1 a §7.3, con la §16: R2 a
 * R7, R9, R12 y R23; el vencido con reservas desde el corte, con la decisión del usuario del 2026-12-20). Función
 * pura: no lee la base ni depende del orden de los renglones. Recibe los correos ya limpios (T4,
 * `aplicarCorreosDecididos`) y `alias` (correo de Acuity → correo que queda, de `juntarCuentas`); la llama `armarPlan`
 * dos veces: con `alias` vacío, solo para sacar `conAlgo`, y luego con el de verdad.
 */

/** [ABIERTO-4]: Acuity descuenta la clase al reservar (lo que dice su ayuda). Con `false`, se le dan solo `R`. */
export const ACUITY_DESCUENTA_AL_RESERVAR = true;

export type TipoLuma = { id: string; key: string; name: string; classes: number | null; validityDays: number; isTrial: boolean };
export type PaquetePlan = {
  codigo: string; correo: string; tipo: TipoLuma; nombre: string;
  restantes: number | null; // R; null = Ilimitado; 0 si venció antes del corte (su R de Acuity no cuenta), también el Ilimitado
  reservasDesdeCorte: number; // N
  yaPaso: number; // R3: las que ya pasaron al aplicar; T5 lo deja en 0 y T7 lo resta de `clases`
  clases: number | null; // R + N − yaPaso (o R), null en Ilimitado (salvo el vencido: `esIlimitadoVencido`)
  startsOn: string; expiresOn: string; validityDays: number;
  venceAcuity: string | null; producto: string; avisos: string[];
};
export type PaqueteFuera = { codigo: string; correo: string; producto: string; restantes: string; motivo: string };

/** R9: la suelta vence el día de su reserva o a C + su vigencia, lo que sea después (entre o no la reserva). */
export function vencimientoDeSuelta(fechaReserva: string, corte: string, tipo: TipoLuma): string {
  const conVigencia = addDays(corte, tipo.validityDays);
  return fechaReserva > conVigencia ? fechaReserva : conVigencia;
}

/**
 * El Ilimitado que venció antes del corte se trae como paquete de clases (solo sus citas): su tipo es Ilimitado y sus clases
 * no son nulas. Ningún otro paquete del plan queda así (un tipo Ilimitado pide «ilimitado» en Acuity).
 */
export const esIlimitadoVencido = (p: Pick<PaquetePlan, 'tipo' | 'clases'>) => p.tipo.classes === null && p.clases !== null;
/**
 * Su nombre, como el de cualquier paquete de clases: «1 clase», «3 clases» (el nombre del tipo diría «Ilimitado» con clases).
 * Va con las clases que se le dan: `armarPlan` lo vuelve a poner al restar las que ya pasaron.
 */
export const nombreDeClases = (n: number) => plural(n, 'clase', 'clases');

const porTexto = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const enLista = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} y ${xs.at(-1)}`);
const restantesTexto = (r: PaqueteAcuity['restantes']) => (r === 'ilimitado' ? 'ilimitado' : String(r));

export function planearPaquetes(
  datos: DatosAcuity,
  alias: Map<string, string>,
  tipos: TipoLuma[],
  corte: string,
  opciones: { descuentaAlReservar: boolean } = { descuentaAlReservar: ACUITY_DESCUENTA_AL_RESERVAR },
): { paquetes: PaquetePlan[]; fuera: PaqueteFuera[]; pendientes: Pendiente[]; conAlgo: Set<string> } {
  const ali = (c: string) => (c === '' ? '' : alias.get(c) ?? c);
  const errores = new Set<string>();
  const paquetes: PaquetePlan[] = [];
  const fuera: PaqueteFuera[] = [];
  const pendientes = new Map<string, Pendiente>(); // por tipo y clave: un pendiente por pregunta
  const conAlgo = new Set<string>();
  const pendiente = (p: Pendiente) => pendientes.set(`${p.tipo} ${p.clave}`, p);

  const grupo = new Set<string>();
  const noTraer = new Set<string>();
  const decisionCodigo = new Map<string, Extract<Decision, { caso: 'codigo' }>>();
  for (const d of datos.decisiones) {
    if (d.caso === 'tipo_grupo') grupo.add(d.tipo);
    else if (d.caso === 'cuenta_existente') noTraer.add(ali(d.correo));
    else if (d.caso === 'codigo') decisionCodigo.set(d.clave, d);
  }
  const entraAConAlgo = (correo: string) => {
    if (correo !== '' && !noTraer.has(correo)) conAlgo.add(correo);
  };

  const tipoPorKey = new Map(tipos.map((t) => [t.key, t]));
  const mapaPorProducto = new Map<string, MapaPaquete>(datos.mapa.map((m) => [m.producto, m]));
  for (const m of datos.mapa) {
    if (m.tipoLuma !== 'no_se_trae' && !tipoPorKey.has(m.tipoLuma)) {
      errores.add(`mapa-paquetes.csv: el tipo ${m.tipoLuma} no existe en LÜMA (hay: ${tipos.map((t) => t.key).join(', ')})`);
    }
  }

  // Las citas que cuentan: de un tipo de grupo (R7), desde el corte y sin cancelar. Con el correo que queda.
  const desdeC: (ReservaAcuity & { quien: string })[] = datos.reservas
    .filter((r) => !r.cancelada && r.fecha >= corte && grupo.has(r.tipo))
    .map((r) => ({ ...r, quien: ali(r.correo) }));
  const porCodigo = new Map<string, (typeof desdeC)[number][]>();
  for (const r of desdeC) {
    if (r.codigo === '') continue;
    porCodigo.set(r.codigo, [...(porCodigo.get(r.codigo) ?? []), r]);
    entraAConAlgo(r.quien); // aunque el código sea de otra (R2) o no se traiga (R5)
  }

  // Sin correo (R10): la reserva que necesita cuenta. La sin pago y sin código no la necesita (R23).
  for (const r of desdeC) {
    const sinPago = r.codigo === '' && !r.pagada && r.pagadoEnLineaCents === 0;
    if (r.quien === '' && !sinPago) {
      pendiente({
        tipo: 'sin_correo', clave: r.idAcuity,
        detalle: `La cita ${r.idAcuity} (${r.fecha} ${r.hora}) de «${`${r.nombre} ${r.apellido}`.trim()}» no tiene correo en Acuity`,
      });
    }
  }

  const sinMapa = new Map<string, string[]>(); // producto → códigos
  for (const p of datos.paquetes) {
    const comprador = ali(p.correo);
    const suyas = porCodigo.get(p.codigo) ?? [];
    const fueraPorque = (correo: string, motivo: string) =>
      fuera.push({ codigo: p.codigo, correo, producto: p.producto, restantes: restantesTexto(p.restantes), motivo });

    // Vencido antes del corte (decisiones del usuario del 2026-12-20, en lugar de R5): sin reservas desde C no se trae; con
    // reservas de su dueña, Acuity las aceptó y el estudio las respeta (§7.2): se trae solo para esas N (decisión A: las de
    // otras con ese código no cuentan; van a la lista de recepción sin darle la clase a nadie).
    const vencido = p.venceEl !== null && p.venceEl < corte;
    if (vencido && suyas.length === 0) continue;
    if (p.restantes !== 'ilimitado' && p.restantes <= 0 && suyas.length === 0) continue; // nada que traer

    const mapa = mapaPorProducto.get(p.producto);
    if (!mapa) {
      sinMapa.set(p.producto, [...(sinMapa.get(p.producto) ?? []), p.codigo]);
      continue;
    }
    if (mapa.tipoLuma === 'no_se_trae') {
      fueraPorque(comprador, mapa.motivo);
      continue;
    }
    const tipo = tipoPorKey.get(mapa.tipoLuma);
    if (!tipo) continue; // ya es error del mapa
    if ((p.restantes === 'ilimitado') !== (tipo.classes === null)) {
      errores.add(
        p.restantes === 'ilimitado'
          ? `El paquete ${p.codigo} es ilimitado en Acuity, pero su tipo en LÜMA (${tipo.key}) tiene ${tipo.classes} clases: revisar mapa-paquetes.csv`
          : `El paquete ${p.codigo} tiene ${p.restantes} clases en Acuity, pero su tipo en LÜMA (${tipo.key}) es ilimitado: revisar mapa-paquetes.csv`,
      );
      continue;
    }

    // De quién es (R2). Sin correo de quien compró, primero se decide su correo (R10).
    const avisos: string[] = [];
    let correo = comprador;
    if (comprador === '') {
      const usan = [...new Set(suyas.map((r) => r.quien).filter(Boolean))].sort(porTexto);
      pendiente({
        tipo: 'sin_correo', clave: p.codigo,
        detalle: `El paquete ${p.codigo} (${p.producto}) de «${p.nombreDeQuien}» no tiene correo en Acuity${usan.length ? `; reservan con él ${enLista(usan)}` : ''}`,
      });
      continue;
    }
    const otros = [...new Set(suyas.map((r) => r.quien).filter((c) => c !== '' && c !== comprador))].sort(porTexto);
    // La compradora que también reserva con su código es una de las que lo usan (no pierde sus clases sin decidirlo).
    const compradoraReserva = suyas.some((r) => r.quien === comprador);
    const quienes = compradoraReserva
      ? `lo compró ${comprador} y reserva con él; también ${otros.length === 1 ? 'reserva' : 'reservan'} ${enLista(otros)}`
      : `lo compró ${comprador}, y también ${otros.length === 1 ? 'reserva' : 'reservan'} con él ${enLista(otros)}`;
    const decision = decisionCodigo.get(p.codigo);
    if (otros.length > 0 && !decision) {
      pendiente({
        tipo: 'codigo', clave: p.codigo,
        detalle: `El paquete ${p.codigo} ${quienes}: decidir si es de quien reserva o de quien compró`,
      });
    } else if (decision?.decision === 'de_quien_reserva' && otros.length > 0) {
      const elegido = decision.correo === null ? null : ali(decision.correo);
      if (elegido !== null && elegido !== comprador && !otros.includes(elegido)) {
        pendiente({
          tipo: 'codigo', clave: p.codigo,
          detalle: `El paquete ${p.codigo} se pasa a ${elegido}, pero no reserva con él desde el corte (${quienes})`,
        });
      } else if (elegido === null && otros.length + (compradoraReserva ? 1 : 0) > 1) {
        pendiente({
          tipo: 'codigo', clave: p.codigo,
          detalle: `El paquete ${p.codigo} ${quienes}: escribir en dato a quién pasa`,
        });
      } else {
        correo = elegido ?? otros[0];
        if (correo !== comprador) avisos.push(`Lo compró ${comprador}; se pasó a quien reserva con él (decisiones.csv)`);
      }
    }

    if (noTraer.has(correo)) {
      fueraPorque(correo, 'Su cuenta quedó con no_traer en decisiones.csv: atenderla a mano');
      continue;
    }
    const propias = suyas.filter((r) => r.quien === correo);
    if (vencido && propias.length === 0) {
      fueraPorque(correo, `Venció el ${diaDeMes(p.venceEl!)} en Acuity y su dueña no reserva con él desde el corte; las reservas de otras con él van a la lista de recepción`);
      continue;
    }

    // La cuenta (§7.2). R = sus restantes; N = sus citas de grupo desde C con ese código, de quien sea. Del vencido, el R
    // de Acuity no cuenta (ya había vencido): R = 0 y clases = N, con Acuity descontando al reservar o al tomar la clase, y N
    // solo con las de su dueña (decisión A). También del Ilimitado vencido: solo sus citas, como un paquete de N clases y sin
    // el tope por día (decisión del usuario del 2026-12-20), para no regalarle días sin límite hasta su última cita.
    const n = vencido ? propias.length : suyas.length;
    const restantes = vencido ? 0 : p.restantes === 'ilimitado' ? null : p.restantes;
    if (restantes === 0 && !vencido && !opciones.descuentaAlReservar) {
      // Si Acuity descuenta al tomar la clase, R = 0 con reservas no le daría nada: se revisa con ella.
      fueraPorque(correo, `Le quedan 0 y tiene ${n} ${n === 1 ? 'reserva' : 'reservas'}: revisar con ella`);
      continue;
    }
    const clases = restantes === null ? null : vencido || opciones.descuentaAlReservar ? restantes + n : restantes;

    let startsOn = p.compradoEl ?? corte;
    if (startsOn > corte) {
      avisos.push(`Se compró el ${diaDeMes(startsOn)}, después del corte: empieza el día del corte`);
      startsOn = corte;
    }
    let expiresOn = p.venceEl ?? addDays(corte, tipo.validityDays);
    if (p.venceEl === null) avisos.push('Sin vencimiento en Acuity: se le dio la vigencia de su tipo desde el corte');
    // Solo con las citas de quien se queda el paquete: las de otras no lo usan. El vencido vence el día de la última de esas,
    // las mismas N que le dan sus clases.
    const ultima = propias.reduce((max, r) => (r.fecha > max ? r.fecha : max), '');
    if (vencido) {
      expiresOn = ultima;
      avisos.push(`Venció el ${diaDeMes(p.venceEl!)} en Acuity; se trae solo para ${n === 1 ? 'su reserva' : `sus ${n} reservas`} desde el corte`);
      if (tipo.classes === null) avisos.push('Era Ilimitado: se trae como paquete de clases, sin el tope por día');
    } else if (ultima > expiresOn) {
      expiresOn = ultima;
      avisos.push(`Se recorrió su vencimiento hasta su reserva del ${diaDeMes(ultima)}`);
    }
    if (p.tipos.length > 1) {
      avisos.push(`Cuenta en ${p.tipos.length === 2 ? 'dos' : p.tipos.length} tipos de cita: revisar que no se duplique`);
    }

    paquetes.push({
      codigo: p.codigo, correo, tipo, nombre: esIlimitadoVencido({ tipo, clases }) ? nombreDeClases(clases!) : mapa.nombreEnLuma || tipo.name,
      restantes, reservasDesdeCorte: n, yaPaso: 0, clases,
      startsOn, expiresOn, validityDays: daysBetween(startsOn, expiresOn),
      venceAcuity: p.venceEl, producto: p.producto, avisos,
    });
    conAlgo.add(correo);
  }
  for (const [producto, codigos] of sinMapa) {
    const lista = [...codigos].sort(porTexto);
    pendiente({
      tipo: 'producto_sin_mapa', clave: producto,
      detalle: `El producto «${producto}» no está en mapa-paquetes.csv (${lista.length === 1 ? 'paquete' : 'paquetes'} ${enLista(lista)})`,
    });
  }

  // La suelta (R4, R6, R9): cita de grupo desde C sin código, pagada en línea o en el estudio.
  const suelta = tipoPorKey.get('suelta');
  for (const r of desdeC) {
    if (r.codigo !== '' || !(r.pagada || r.pagadoEnLineaCents > 0) || r.quien === '') continue;
    const producto = r.pagadoEnLineaCents > 0 ? 'Sin código, pagada en línea' : 'Sin código, pagada en el estudio';
    const codigo = `suelta:${r.idAcuity}`;
    if (noTraer.has(r.quien)) {
      fuera.push({ codigo, correo: r.quien, producto, restantes: '1', motivo: 'Su cuenta quedó con no_traer en decisiones.csv: atenderla a mano' });
      continue;
    }
    if (!suelta) {
      errores.add(`No hay un tipo suelta en LÜMA, y la cita ${r.idAcuity} pagada sin código lo necesita`);
      continue;
    }
    const expiresOn = vencimientoDeSuelta(r.fecha, corte, suelta);
    paquetes.push({
      codigo, correo: r.quien, tipo: suelta, nombre: suelta.name,
      restantes: 0, reservasDesdeCorte: 1, yaPaso: 0, clases: 1,
      startsOn: corte, expiresOn, validityDays: daysBetween(corte, expiresOn),
      venceAcuity: null, producto, avisos: [],
    });
    conAlgo.add(r.quien);
  }

  if (errores.size > 0) throw new ErrorAcuity([...errores].sort(porTexto));

  const porCorreoYCodigo = (a: { correo: string; codigo: string }, b: { correo: string; codigo: string }) =>
    porTexto(a.correo, b.correo) || porTexto(a.codigo, b.codigo);
  return {
    paquetes: paquetes.sort(porCorreoYCodigo),
    fuera: fuera.sort(porCorreoYCodigo),
    pendientes: [...pendientes.values()].sort((a, b) => porTexto(a.tipo, b.tipo) || porTexto(a.clave, b.clave)),
    conAlgo: new Set([...conAlgo].sort(porTexto)),
  };
}
