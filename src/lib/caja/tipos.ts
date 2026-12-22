import type { ReciboSnapshot } from '@/lib/dinero/recibo-esquema';
import type { CodigoCaja } from './errores';

export type FormaCaja = 'efectivo' | 'terminal' | 'transferencia'; // = CajaMethod
export type LineaCaja = { method: FormaCaja; amountCents: number };
export type EstadoVenta = 'normal' | 'corregida' | 'cambiada' | 'anulada';
export type VentaEnLista = {
  saleId: string; folio: string | null; studentId: string; nombre: string; iniciales: string;
  que: string; clases: number | null; totalCents: number; cortesia: boolean; formas: LineaCaja[];
  /** Lo que llegó por `traspaso`: «Ya pagado antes». */
  anticipoCents: number;
  estado: EstadoVenta; hora: string; dia: string; cobro: string | null;
  /** Día (de Cancún) en que se anuló, se cambió o se corrigió, solo si no fue el de la venta (F2). */
  tocadaOtroDia: string | null;
  /** Se pagó en su app (F4). Hasta F4, siempre `false`. */
  enLinea: boolean;
  /** Nombre completo de quien se quedó con ella o de quien la tenía, solo si al cambiarla cambió de alumna. */
  pasoA: string | null; veniaDe: string | null;
};
/** Un comprobante «D-» de la venta (F1). `de`: folio de la venta de donde venía ese dinero, si todo venía de otra. `porQue`: solo en la forma que pasa de lo que pagó por ella (D6). */
export type DevolucionDeVenta = {
  refundId: string; receiptId: string; folio: string; method: FormaCaja; amountCents: number; cuando: string; por: string | null;
  de: string | null; pago: FormaCaja[]; porQue: string | null;
};
/** Lo que la pantalla vio, por id y en orden: pagos en pie, reservas y lugares en la lista (D14). */
export type VioVenta = { pagos: string[]; reservas: string[]; esperas: string[] };
/** Todo `cuando` es ISO y lo escribe la pantalla; `hora` ya viene escrita («6:05 PM»); `dia` y `vence` son YYYY-MM-DD de Cancún. */
export type VentaAbierta = VentaEnLista & {
  recibo: ReciboSnapshot | null; // `leerRecibo`
  anticipoDe: string | null; // folio de la venta de donde viene
  vieneDeCambio: boolean; // tiene un `traspaso`: «Anular» no se ofrece hasta F3
  reemplazadaPor: { saleId: string; folio: string | null; por: string | null; cuando: string; alumna: string | null } | null; // `alumna`: solo si es otra
  vieneDe: { saleId: string; nombre: string; por: string | null; cuando: string } | null; // «Estaba a nombre de…», solo si es otra alumna
  corregida: { por: string | null; cuando: string; folioAnterior: string | null } | null;
  anulada: { por: string | null; cuando: string; nota: string | null; regreso: LineaCaja[]; devoluciones: string[] } | null;
  devoluciones: DevolucionDeVenta[]; // en orden de folio; vacío si no se regresó nada (F1)
  reservas: { bookingId: string; classId: string; cuando: string; coach: string | null; lugar: number }[]; // lugar = su reformer
  esperas: { entryId: string; classId: string; cuando: string; coach: string | null; lugar: number }[]; // lugar = su turno en la lista
  typeKey: string; vigenciaDias: number; // del renglón de la venta
  vence: string | null; enFila: boolean; // del paquete
  siguiente: { que: string; clases: number | null } | null; // el que empieza hoy si este se anula (parte H)
  correo: string | null; // solo con `alumnas.ver`
  avisaPorCorreo: boolean; // si `compra_anulada` le llegaría por correo, según lo que ella tiene encendido
  // `cambiar` pide `caja.anular` y además `paquetes.vender` (o `paquetes.cortesia` en una cortesía), lo mismo que el servidor.
  puede: { corregir: boolean; cambiar: boolean; anular: boolean; regresar: boolean; reservar: boolean };
  regresoSugerido: LineaCaja[] | null; // `formasPorOrigen` si `puede.regresar`; si no, null (F1)
  partesDelRegreso: { method: FormaCaja; amountCents: number; de: string | null }[] | null; // lo mismo, por venta de origen (F1, F3)
  porQueNo: CodigoCaja | null; usadas: number; // `EN_PAUSA` y `VENCIDO` no salen aquí: solo apagan `puede.cambiar`
  ajusteNeto: number | null; // clases sumadas menos quitadas; 0 si se deshizo; null sin ajustes (F7)
  pausa: 'aceptada' | 'pedida' | null; // F7
  vio: VioVenta;
};
