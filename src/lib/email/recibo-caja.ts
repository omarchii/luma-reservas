import type { ReciboSnapshot } from '@/lib/dinero/recibo-esquema';
import type { EmailMessage } from './drivers';

/** Lo que el correo dice y la foto del recibo no guarda: hasta cuándo, si espera a otro paquete y quién cobró. `nombre`: el de la cuenta, sin apellido. */
export type DatosReciboCaja = { snapshot: ReciboSnapshot; nombre: string; reservar: string; correo: string; emitido: Date; clases: number | null; vence: string | null; enFila: boolean; cobro: string | null };
export type ArmarReciboCaja = (d: DatosReciboCaja) => EmailMessage;
