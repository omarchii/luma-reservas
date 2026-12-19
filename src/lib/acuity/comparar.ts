import { laHora } from '@/lib/booking/time';
import { diaDeMes } from '@/lib/fechas-es';
import type { DatosAcuity, PaqueteAcuity, ReservaAcuity } from './formato';

/**
 * Lo que cambió en Acuity entre dos exports normalizados (spec §10.3 y §13: `acuity:comparar` con un export sacado
 * después del corte), para corregirlo a mano en el panel. No toca la base.
 */
export type Diferencia = {
  tipo: 'restantes' | 'reserva_nueva' | 'reserva_cancelada' | 'reserva_movida' | 'paquete_nuevo';
  correo: string;
  codigo: string | null;
  idAcuity: string | null;
  antes: string;
  despues: string;
  queHacer: string;
};

/**
 * Trim y minúsculas, como `limpiarCorreo` de `cuentas.ts` (regla 1 de la spec). Copia local a propósito: `cuentas.ts`
 * lo escribe otra tarea al mismo tiempo; cuando exista, se puede importar de ahí.
 */
const limpio = (correo: string) => correo.trim().toLowerCase();

const NO_ESTABA = 'no estaba';
const restantesEnPalabras = (r: PaqueteAcuity['restantes']) => (r === 'ilimitado' ? 'ilimitado' : String(r));
const cuando = (r: ReservaAcuity) => `${diaDeMes(r.fecha)} a ${laHora(r.hora)}`;
const cancelar = (r: ReservaAcuity) => `Cancelarle en el panel la clase del ${cuando(r)}, sin cobrarle`;
const reservar = (r: ReservaAcuity) => `Reservarle en el panel la clase del ${cuando(r)}`;

function clasesDelPaquete(p: PaqueteAcuity): string {
  const clases = p.restantes === 'ilimitado' ? 'ilimitado' : `${p.restantes} ${p.restantes === 1 ? 'clase' : 'clases'}`;
  const vence = p.venceEl ? `vence el ${diaDeMes(p.venceEl)}` : 'sin vencimiento';
  return `${clases}, ${vence}`;
}

/**
 * Las citas que cuentan, por `id_acuity`: en pie, desde el corte y de un tipo de grupo (R7). Los tipos de grupo son los
 * `tipo_grupo` de los dos exports juntos; si ninguno trae, cuentan todas las citas.
 */
function citasQueCuentan(datos: DatosAcuity, corte: string, grupo: ReadonlySet<string>): Map<string, ReservaAcuity> {
  const citas = new Map<string, ReservaAcuity>();
  for (const r of datos.reservas) {
    if (r.cancelada || r.fecha < corte) continue;
    if (grupo.size > 0 && !grupo.has(r.tipo)) continue;
    citas.set(r.idAcuity, r);
  }
  return citas;
}

function tiposDeGrupo(...exports: DatosAcuity[]): Set<string> {
  const tipos = new Set<string>();
  for (const datos of exports) for (const d of datos.decisiones) if (d.caso === 'tipo_grupo') tipos.add(d.tipo);
  return tipos;
}

/**
 * Las diferencias entre el export del corte (`antes`) y uno posterior (`despues`): códigos cuyos restantes cambiaron,
 * códigos nuevos y citas desde `corte` que aparecieron, se cancelaron (o ya no vienen) o cambiaron de fecha u hora. El
 * orden es fijo: por correo, luego fecha y hora (los paquetes, sin fecha, primero), sin importar el de los renglones.
 */
export function compararExports(antes: DatosAcuity, despues: DatosAcuity, corte: string): Diferencia[] {
  const lista: { d: Diferencia; fecha: string; hora: string }[] = [];
  const agregar = (d: Diferencia, fecha = '', hora = '') => lista.push({ d, fecha, hora });

  const paquetesAntes = new Map(antes.paquetes.map((p) => [p.codigo, p]));
  for (const p of despues.paquetes) {
    const previo = paquetesAntes.get(p.codigo);
    const base = { correo: limpio(p.correo), codigo: p.codigo, idAcuity: null };
    if (!previo) {
      agregar({
        ...base, tipo: 'paquete_nuevo', antes: NO_ESTABA, despues: p.producto,
        queHacer: `Darle en el panel su paquete «${p.producto}» (${clasesDelPaquete(p)})`,
      });
    } else if (previo.restantes !== p.restantes) {
      const [de, a] = [restantesEnPalabras(previo.restantes), restantesEnPalabras(p.restantes)];
      agregar({
        ...base, tipo: 'restantes', antes: de, despues: a,
        queHacer: `Ajustar su paquete en el panel: Acuity dice ${a} y se trajeron ${de}`,
      });
    }
  }

  const grupo = tiposDeGrupo(antes, despues);
  const citasAntes = citasQueCuentan(antes, corte, grupo);
  const citasDespues = citasQueCuentan(despues, corte, grupo);
  const de = (r: ReservaAcuity) => ({ correo: limpio(r.correo), codigo: r.codigo || null, idAcuity: r.idAcuity });

  for (const [id, r] of citasDespues) {
    const previa = citasAntes.get(id);
    if (!previa) {
      agregar({ ...de(r), tipo: 'reserva_nueva', antes: NO_ESTABA, despues: cuando(r), queHacer: reservar(r) }, r.fecha, r.hora);
    } else if (previa.fecha !== r.fecha || previa.hora !== r.hora) {
      agregar(
        {
          ...de(r), tipo: 'reserva_movida', antes: cuando(previa), despues: cuando(r),
          queHacer: `${cancelar(previa)}. ${reservar(r)}`,
        },
        r.fecha,
        r.hora,
      );
    }
  }
  for (const [id, r] of citasAntes) {
    if (citasDespues.has(id)) continue;
    agregar({ ...de(r), tipo: 'reserva_cancelada', antes: cuando(r), despues: 'cancelada', queHacer: cancelar(r) }, r.fecha, r.hora);
  }

  const texto = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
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
