import { laHora } from '@/lib/booking/time';
import { diaDeMes } from '@/lib/fechas-es';
import { aplicarCorreosDecididos } from './cuentas';
import { ErrorAcuity } from './errores';
import type { DatosAcuity, PaqueteAcuity, ReservaAcuity } from './formato';
import { ACUITY_DESCUENTA_AL_RESERVAR } from './paquetes';

/**
 * Lo que cambió en Acuity entre dos exports normalizados (spec §10.3 y §13: `acuity:comparar` con un export sacado
 * después del corte), para corregirlo a mano en el panel. No toca la base.
 */
export type Diferencia = {
  tipo: 'restantes' | 'reserva_nueva' | 'reserva_cancelada' | 'reserva_movida' | 'paquete_nuevo' | 'paquete_quitado';
  correo: string;
  codigo: string | null;
  idAcuity: string | null;
  antes: string;
  despues: string;
  queHacer: string;
};

type Opciones = { descuentaAlReservar: boolean };
/** El saldo de un código como lo trae LÜMA (T5): R + N con descuento al reservar, R sin él; null = Ilimitado. */
type Saldo = number | null;

const NO_ESTABA = 'no estaba';
const clases = (n: number) => `${n} ${n === 1 ? 'clase' : 'clases'}`;
const restantesEnPalabras = (r: PaqueteAcuity['restantes']) => (r === 'ilimitado' ? 'ilimitado' : String(r));
const cuando = (r: ReservaAcuity) => `${diaDeMes(r.fecha)} a ${laHora(r.hora)}`;
const cancelar = (r: ReservaAcuity) => `Cancelarle en el panel la clase del ${cuando(r)}, sin cobrarle`;
const reservar = (r: ReservaAcuity) => `Reservarle en el panel la clase del ${cuando(r)}`;

/** Lo que dice el texto del paquete nuevo: «5 clases, vence el 20 de enero». */
function textoDelPaquete(saldo: Saldo, p: PaqueteAcuity): string {
  const vence = p.venceEl ? `vence el ${diaDeMes(p.venceEl)}` : 'sin vencimiento';
  return `${saldo === null ? 'ilimitado' : clases(saldo)}, ${vence}`;
}

/** Qué hacer cuando cambió el saldo de un código que se trajo. */
function ajustar(previo: PaqueteAcuity, p: PaqueteAcuity, de: Saldo, a: Saldo): string {
  if (a === null) return `Ajustar su paquete en el panel: hacerlo ilimitado (en Acuity le quedaban ${restantesEnPalabras(previo.restantes)} y ahora es ilimitado)`;
  if (de === null) return `Ajustar su paquete en el panel: dejarle ${clases(a)} (en Acuity era ilimitado y ahora le quedan ${restantesEnPalabras(p.restantes)})`;
  const accion = a < de ? `quitarle ${clases(de - a)}` : `darle ${clases(a - de)}`;
  const acuity =
    previo.restantes === p.restantes
      ? `en Acuity le siguen quedando ${restantesEnPalabras(p.restantes)}`
      : `en Acuity le quedaban ${restantesEnPalabras(previo.restantes)} y ahora ${restantesEnPalabras(p.restantes)}`;
  return `Ajustar su paquete en el panel: ${accion} (${acuity})`;
}

/**
 * Un export listo para comparar: los correos limpios y con sus decisiones `caso=correo` (T4), las citas que cuentan
 * por `id_acuity` (en pie, desde el corte y de un tipo de grupo, R7), y el saldo y si se traería cada código (T5).
 */
function preparar(crudo: DatosAcuity, corte: string, grupo: ReadonlySet<string>, opciones: Opciones) {
  const datos = aplicarCorreosDecididos(crudo);
  const citas = new Map<string, ReservaAcuity>();
  const n = new Map<string, number>();
  for (const r of datos.reservas) {
    if (r.cancelada || r.fecha < corte || !grupo.has(r.tipo)) continue;
    citas.set(r.idAcuity, r);
    if (r.codigo !== '') n.set(r.codigo, (n.get(r.codigo) ?? 0) + 1);
  }
  const noSeTrae = new Set(datos.mapa.filter((m) => m.tipoLuma === 'no_se_trae').map((m) => m.producto));
  const saldo = (p: PaqueteAcuity): Saldo =>
    p.restantes === 'ilimitado' ? null : p.restantes + (opciones.descuentaAlReservar ? (n.get(p.codigo) ?? 0) : 0);
  /** Se traería (§7.1): su producto no es `no_se_trae`, no venció antes del corte y tiene algo que dar. */
  const seTrae = (p: PaqueteAcuity) => {
    const s = saldo(p);
    return !noSeTrae.has(p.producto) && (p.venceEl === null || p.venceEl >= corte) && (s === null || s > 0);
  };
  return { paquetes: new Map(datos.paquetes.map((p) => [p.codigo, p])), citas, saldo, seTrae };
}

/**
 * Las diferencias entre el export del corte (`antes`) y uno posterior (`despues`), con el orden fijo: por correo,
 * luego fecha y hora (los paquetes, sin fecha, primero), sin importar el de los renglones.
 *
 * - Citas desde `corte` de un tipo de grupo (los `tipo_grupo` del export de después; sin ninguno, `ErrorAcuity`), por
 *   `id_acuity`: nueva, cancelada (o que ya no viene) o movida de fecha u hora.
 * - Códigos: el saldo se compara como lo trajo LÜMA (R + N con `descuentaAlReservar`, R sin él), así una reserva nueva
 *   o cancelada no da además `restantes`. Solo los que se traen; uno nuevo, solo si se traería.
 */
export function compararExports(
  antes: DatosAcuity,
  despues: DatosAcuity,
  corte: string,
  opciones: Opciones = { descuentaAlReservar: ACUITY_DESCUENTA_AL_RESERVAR },
): Diferencia[] {
  const grupo = new Set(despues.decisiones.flatMap((d) => (d.caso === 'tipo_grupo' ? [d.tipo] : [])));
  if (grupo.size === 0) {
    throw new ErrorAcuity([
      'decisiones.csv del export de después no trae ningún tipo de clase de grupo (caso=tipo_grupo): sin eso no se puede comparar',
    ]);
  }
  const a = preparar(antes, corte, grupo, opciones);
  const d = preparar(despues, corte, grupo, opciones);

  const lista: { d: Diferencia; fecha: string; hora: string }[] = [];
  const agregar = (dif: Diferencia, fecha = '', hora = '') => lista.push({ d: dif, fecha, hora });
  const delPaquete = (p: PaqueteAcuity) => ({ correo: p.correo, codigo: p.codigo, idAcuity: null });

  for (const p of d.paquetes.values()) {
    const previo = a.paquetes.get(p.codigo);
    if (previo && a.seTrae(previo)) {
      const [de, ahora] = [a.saldo(previo), d.saldo(p)];
      if (de === ahora) continue;
      agregar({
        ...delPaquete(p), tipo: 'restantes', antes: restantesEnPalabras(previo.restantes),
        despues: restantesEnPalabras(p.restantes), queHacer: ajustar(previo, p, de, ahora),
      });
    } else if (d.seTrae(p)) {
      agregar({
        ...delPaquete(p), tipo: 'paquete_nuevo', antes: NO_ESTABA, despues: p.producto,
        queHacer: `Darle en el panel su paquete «${p.producto}» (${textoDelPaquete(d.saldo(p), p)})`,
      });
    }
  }
  for (const previo of a.paquetes.values()) {
    if (d.paquetes.has(previo.codigo) || !a.seTrae(previo)) continue;
    agregar({
      ...delPaquete(previo), tipo: 'paquete_quitado', antes: previo.producto, despues: 'ya no sale',
      queHacer: `Revisar con ella: su paquete «${previo.producto}» ya no sale en Acuity`,
    });
  }

  const deLaCita = (r: ReservaAcuity) => ({ correo: r.correo, codigo: r.codigo || null, idAcuity: r.idAcuity });
  for (const [id, r] of d.citas) {
    const previa = a.citas.get(id);
    if (!previa) {
      agregar({ ...deLaCita(r), tipo: 'reserva_nueva', antes: NO_ESTABA, despues: cuando(r), queHacer: reservar(r) }, r.fecha, r.hora);
    } else if (previa.fecha !== r.fecha || previa.hora !== r.hora) {
      agregar(
        {
          ...deLaCita(r), tipo: 'reserva_movida', antes: cuando(previa), despues: cuando(r),
          queHacer: `${cancelar(previa)}. ${reservar(r)}`,
        },
        r.fecha,
        r.hora,
      );
    }
  }
  for (const [id, r] of a.citas) {
    if (d.citas.has(id)) continue;
    agregar({ ...deLaCita(r), tipo: 'reserva_cancelada', antes: cuando(r), despues: 'cancelada', queHacer: cancelar(r) }, r.fecha, r.hora);
  }

  const texto = (x: string, y: string) => (x < y ? -1 : x > y ? 1 : 0);
  return lista
    .sort(
      (x, y) =>
        texto(x.d.correo, y.d.correo) ||
        texto(x.fecha, y.fecha) ||
        texto(x.hora, y.hora) ||
        texto(x.d.tipo, y.d.tipo) ||
        texto(x.d.codigo ?? '', y.d.codigo ?? '') ||
        texto(x.d.idAcuity ?? '', y.d.idAcuity ?? ''),
    )
    .map((x) => x.d);
}
