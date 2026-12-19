import { laHora } from '@/lib/booking/time';
import { diaDeMes } from '@/lib/fechas-es';
import { aplicarCorreosDecididos, juntarCuentas } from './cuentas';
import { ErrorAcuity } from './errores';
import type { DatosAcuity, Pendiente, ReservaAcuity } from './formato';
import { ACUITY_DESCUENTA_AL_RESERVAR, planearPaquetes, type PaquetePlan, type TipoLuma } from './paquetes';

/**
 * Lo que cambió en Acuity entre el export del corte y uno posterior (spec §10.3 y §13), como instrucciones para el
 * panel. Cada export pasa por las mismas reglas que la importación (T4 y T5), y se compara lo que daría cada uno.
 *
 * Seguidas en el orden de la lista, las instrucciones dejan cada paquete con el saldo que daría el export de después:
 * 1. paquetes nuevos y paquetes que cambian de dueña (antes de reservar con ellos);
 * 2. las reservas, por correo, fecha y hora (cancelar devuelve la clase a su paquete; reservar la toma);
 * 3. los ajustes: vencimiento, cuántas clases le deben quedar (el número final, como pide «Ajustar») y paquetes quitados.
 *
 * Cada `Diferencia` toca a lo más un paquete, el de `codigo`.
 */
export type TipoDiferencia =
  | 'paquete_nuevo' | 'paquete_cambia_de_duena'
  | 'reserva_cancelada' | 'reserva_movida' | 'reserva_nueva' | 'reserva_revisar'
  | 'vencimiento' | 'restantes' | 'paquete_quitado';
export type Diferencia = {
  tipo: TipoDiferencia;
  correo: string;
  codigo: string | null;
  idAcuity: string | null;
  antes: string;
  despues: string;
  queHacer: string;
};
export type Comparacion = { diferencias: Diferencia[]; pendientes: Pendiente[] };

type Opciones = { descuentaAlReservar: boolean };
type Motivo = 'entra' | 'codigo_ajeno' | 'codigo_no_traido' | 'sin_pago' | 'cuenta_no_traida' | 'sin_correo';
type Cita = { r: ReservaAcuity; correo: string; codigo: string | null; motivo: Motivo; detalle: string };

const FASE: Record<TipoDiferencia, [number, number]> = {
  paquete_cambia_de_duena: [0, 0], paquete_nuevo: [0, 1],
  reserva_cancelada: [1, 0], reserva_movida: [1, 1], reserva_nueva: [1, 2], reserva_revisar: [1, 3],
  vencimiento: [2, 0], restantes: [2, 1], paquete_quitado: [2, 2],
};
const NO_ESTABA = 'no estaba';
const clases = (n: number) => `${n} ${n === 1 ? 'clase' : 'clases'}`;
const cuando = (r: ReservaAcuity) => `${diaDeMes(r.fecha)} a ${laHora(r.hora)}`;
const texto = (x: string, y: string) => (x < y ? -1 : x > y ? 1 : 0);
const esSuelta = (codigo: string) => codigo.startsWith('suelta:');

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

/**
 * Compara el export del corte (`antes`) con uno posterior (`despues`). Los dos usan las decisiones del de después, para
 * que junten las cuentas igual. `tipos`: los tipos de paquete de LÜMA (los de la base). Sin ningún `tipo_grupo` en el
 * de después, o si las reglas de la importación lanzan `ErrorAcuity` con alguno, no compara. Los pendientes del de
 * después no la frenan: van en `pendientes`. No mira la base: los motivos que dependen de ella (clase llena, sin
 * clase, ya pasó) no salen aquí.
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

  const lista: { d: Diferencia; fecha: string; hora: string }[] = [];
  const agregar = (d: Diferencia, r?: ReservaAcuity) => lista.push({ d, fecha: r?.fecha ?? '', hora: r?.hora ?? '' });
  const efecto = new Map<string, number>(); // código → clases que devuelven o toman las reservas de la lista
  const mover = (codigo: string | null, n: number) => codigo && efecto.set(codigo, (efecto.get(codigo) ?? 0) + n);

  // Las reservas.
  const deLaCita = (c: Cita) => ({ correo: c.correo, codigo: c.codigo, idAcuity: c.r.idAcuity });
  const cancelar = (c: Cita) => {
    agregar({ ...deLaCita(c), tipo: 'reserva_cancelada', antes: cuando(c.r), despues: 'cancelada', queHacer: `Cancelarle en el panel la clase del ${cuando(c.r)}, sin cobrarle` }, c.r);
    mover(c.codigo, 1);
  };
  const conCual = (c: Cita) => {
    if (!c.codigo || esSuelta(c.codigo)) return '';
    const vigentes = [...D.paquetes.values()].filter((p) => p.correo === c.correo && p.startsOn <= c.r.fecha && c.r.fecha <= p.expiresOn);
    return vigentes.length > 1 ? `, con su paquete «${D.paquetes.get(c.codigo)?.producto}»` : '';
  };
  const reservar = (c: Cita, antesTexto = NO_ESTABA) => {
    if (c.motivo !== 'entra') {
      agregar({ ...deLaCita(c), tipo: 'reserva_revisar', antes: antesTexto, despues: cuando(c.r), queHacer: revisar(c) }, c.r);
      return;
    }
    const suelta = c.codigo !== null && esSuelta(c.codigo);
    const queHacer = `${suelta ? 'Darle una clase suelta y reservarle' : 'Reservarle'} en el panel la clase del ${cuando(c.r)}${conCual(c)}`;
    agregar({ ...deLaCita(c), tipo: 'reserva_nueva', antes: antesTexto, despues: cuando(c.r), queHacer }, c.r);
    if (!suelta) mover(c.codigo, -1);
  };
  for (const [id, c] of D.citas) {
    const previa = A.citas.get(id);
    const entraba = previa?.motivo === 'entra';
    if (entraba && c.motivo === 'entra' && previa.correo === c.correo && previa.codigo === c.codigo) {
      if (previa.r.fecha === c.r.fecha && previa.r.hora === c.r.hora) continue;
      agregar(
        {
          ...deLaCita(c), tipo: 'reserva_movida', antes: cuando(previa.r), despues: cuando(c.r),
          queHacer: `Cancelarle en el panel la clase del ${cuando(previa.r)}, sin cobrarle. Reservarle en el panel la clase del ${cuando(c.r)}${conCual(c)}`,
        },
        c.r,
      );
      continue;
    }
    if (entraba) cancelar(previa);
    // Lo que ya estaba igual y fuera (en la lista de recepción del corte) no se repite.
    if (!entraba && previa && previa.motivo === c.motivo && previa.correo === c.correo && previa.r.fecha === c.r.fecha && previa.r.hora === c.r.hora) continue;
    reservar(c, previa ? cuando(previa.r) : NO_ESTABA);
  }
  for (const [id, c] of A.citas) if (!D.citas.has(id) && c.motivo === 'entra') cancelar(c);

  // Los paquetes (la suelta nace y se queda con su reserva: no sale aquí).
  const nombre = (p: PaquetePlan) => `«${p.producto}»`;
  for (const p of D.paquetes.values()) {
    if (esSuelta(p.codigo)) continue;
    const previo = A.paquetes.get(p.codigo);
    const base = { correo: p.correo, codigo: p.codigo, idAcuity: null };
    const quedan = D.disponible(p);
    if (!previo) {
      const tiene = p.clases === null ? 'ilimitado' : clases(p.clases);
      agregar({ ...base, tipo: 'paquete_nuevo', antes: NO_ESTABA, despues: p.producto, queHacer: `Darle en el panel su paquete ${nombre(p)} (${tiene}, vence el ${diaDeMes(p.expiresOn)})` });
      continue;
    }
    if (previo.correo !== p.correo) {
      agregar({ ...base, tipo: 'paquete_cambia_de_duena', antes: previo.correo, despues: p.correo, queHacer: `Pasar el paquete ${nombre(p)} de ${previo.correo} a ${p.correo}` });
    }
    const tenia = A.disponible(previo);
    if ((tenia === null) !== (quedan === null)) {
      const nuevo = quedan === null ? 'uno ilimitado' : `uno de ${clases(quedan)}`;
      agregar({ ...base, tipo: 'restantes', antes: tenia === null ? 'ilimitado' : String(tenia), despues: quedan === null ? 'ilimitado' : String(quedan), queHacer: `Anular su paquete ${nombre(previo)} y darle ${nuevo}, que venza el ${diaDeMes(p.expiresOn)}` });
      continue;
    }
    if (previo.expiresOn !== p.expiresOn) {
      agregar({ ...base, tipo: 'vencimiento', antes: previo.expiresOn, despues: p.expiresOn, queHacer: `Cambiarle el vencimiento a su paquete ${nombre(p)}: ${delAl(previo.expiresOn, p.expiresOn)}` });
    }
    if (tenia !== null && quedan !== null && tenia + (efecto.get(p.codigo) ?? 0) !== quedan) {
      agregar({ ...base, tipo: 'restantes', antes: String(tenia), despues: String(quedan), queHacer: ajustar(p, quedan, previo, p) });
    }
  }
  for (const previo of A.paquetes.values()) {
    if (esSuelta(previo.codigo) || D.paquetes.has(previo.codigo)) continue;
    const base = { correo: previo.correo, codigo: previo.codigo, idAcuity: null };
    const crudo = D.crudos.get(previo.codigo);
    const tenia = A.disponible(previo);
    // Ya no se trae porque no le queda nada (R = 0 y sin reservas): debe quedar en 0.
    if (crudo && crudo.restantes !== 'ilimitado' && crudo.restantes <= 0 && tenia !== null) {
      if (tenia + (efecto.get(previo.codigo) ?? 0) !== 0) {
        agregar({ ...base, tipo: 'restantes', antes: String(tenia), despues: '0', queHacer: ajustar(previo, 0, previo, null, crudo.restantes) });
      }
      continue;
    }
    const motivo = D.fuera.find((f) => f.codigo === previo.codigo)?.motivo;
    const queHacer = crudo
      ? `Revisar con ella: su paquete ${nombre(previo)} ya no se trae${motivo ? ` (${motivo})` : ''}`
      : `Revisar con ella: su paquete ${nombre(previo)} ya no sale en Acuity`;
    agregar({ ...base, tipo: 'paquete_quitado', antes: previo.producto, despues: crudo ? 'ya no se trae' : 'ya no sale', queHacer });
  }

  const pendientes = new Map(D.pendientes.map((p) => [`${p.tipo} ${p.clave}`, p]));
  return {
    diferencias: lista
      .sort((x, y) => {
        const [fx, rx] = FASE[x.d.tipo];
        const [fy, ry] = FASE[y.d.tipo];
        return fx - fy || texto(x.d.correo, y.d.correo) || texto(x.fecha, y.fecha) || texto(x.hora, y.hora) || rx - ry ||
          texto(x.d.codigo ?? '', y.d.codigo ?? '') || texto(x.d.idAcuity ?? '', y.d.idAcuity ?? '');
      })
      .map((x) => x.d),
    pendientes: [...pendientes.values()].sort((a, b) => texto(a.tipo, b.tipo) || texto(a.clave, b.clave)),
  };
}

/** «Ajustar en el panel su paquete «8 clases» (vence el 31 de enero): que le queden 4 clases (en Acuity …)». */
function ajustar(p: PaquetePlan, quedan: number, previo: PaquetePlan, ahora: PaquetePlan | null, rAhora?: number): string {
  const de = previo.restantes;
  const a = ahora ? ahora.restantes : (rAhora ?? 0);
  const acuity = de === a ? `en Acuity le siguen quedando ${a}` : `en Acuity le quedaban ${de} y ahora ${a}`;
  return `Ajustar en el panel su paquete «${p.producto}» (vence el ${diaDeMes(p.expiresOn)}): que le queden ${clases(quedan)} (${acuity})`;
}
