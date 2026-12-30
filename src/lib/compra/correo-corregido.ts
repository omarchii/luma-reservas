import type { Db } from '@/db';
import type { Conductor } from '@/lib/pagos/tipos';
import { reintentarCobro } from './empezar';
import type { CompraParaAlumna } from './leer';
import { tomarTurnoDeConsulta } from './revisar';

/**
 * Al volver a una compra que se quedó en «El pago en línea no acepta tu correo» (Parte zk) se vuelve a pedir su cobro, con el mismo
 * pago y la misma clave (`reintentarCobro`): si el estudio ya le corrigió el correo, se abre ahí mismo; si no, sigue el mensaje. Como
 * mucho una vez cada 10 s por pago (`tomarTurnoDeConsulta`). true: se preguntó, y hay que volver a leer la compra.
 */
export async function pedirSiCorrigieronCorreo(db: Db, studentId: string, compra: CompraParaAlumna, now: Date, opts: { conductor?: Conductor } = {}): Promise<boolean> {
  if (compra.vista.estado !== 'correo_no_aceptado' || !compra.pagoId) return false;
  if (!(await tomarTurnoDeConsulta(db, compra.pagoId, now))) return false;
  await reintentarCobro(db, studentId, compra.saleId, now, opts);
  return true;
}
