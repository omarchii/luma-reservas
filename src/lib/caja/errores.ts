import { UserFacingError } from '@/lib/errors'; // sin `server-only`: la pantalla importa de aquí `seRecarga`

export type CodigoCaja =
  | 'CAMBIO' | 'YA_USADO' | 'CON_AJUSTES' | 'VENTA_EN_LINEA' | 'YA_DEVUELTA' | 'SOLO_REGRESANDO'
  | 'REGRESO_NO_SUMA' | 'FALTA_MOTIVO' | 'MAS_BARATO' | 'MENOS_QUE_RESERVADAS' | 'SIN_CAMBIOS' | 'YA_ANULADA'
  | 'EN_PAUSA' | 'CON_OTRO_PAQUETE' | 'VENCIDO';

/**
 * Con estos la venta ya no está como la vio: la pantalla la vuelve a leer y enseña el estado aprobado de `CAMBIO`. Los demás
 * dicen qué corregir en la misma hoja, sin volver a leer.
 */
const SE_RECARGA: ReadonlySet<CodigoCaja> = new Set(['CAMBIO', 'CON_AJUSTES', 'YA_DEVUELTA', 'YA_ANULADA', 'VENTA_EN_LINEA', 'SOLO_REGRESANDO', 'EN_PAUSA', 'VENCIDO']);
export const seRecarga = (c: CodigoCaja): boolean => SE_RECARGA.has(c);

/**
 * Lo que dice el servidor de cada código. La pantalla enseña lo del dibujo por el código; esto es el respaldo (y lo que
 * sale en un aviso corto) mientras Fable no dibuje el suyo. Los que no salen en el dibujo están en «Choques», 9.
 */
export const TEXTO_CAJA: Record<CodigoCaja, string> = {
  CAMBIO: 'Alguien más cambió esta venta. Lo tuyo no se guardó. Revisa cómo quedó.',
  YA_USADO: 'Ya usó clases de este paquete: no se cambia ni se anula.',
  CON_AJUSTES: 'A este paquete le ajustaron clases: ya no se cambia ni se anula.',
  VENTA_EN_LINEA: 'Esta venta se pagó en línea: aquí no se cambia.',
  YA_DEVUELTA: 'Alguien más ya devolvió dinero de esta venta. Ya no se cambia ni se anula.',
  SOLO_REGRESANDO: 'Esta venta viene de un cambio. Solo se anula regresando todo el dinero.',
  REGRESO_NO_SUMA: 'No suma lo que pagó: elige otra vez cómo se lo regresas.',
  FALTA_MOTIVO: 'Falta decir por qué no se lo regresas como pagó.',
  MAS_BARATO: 'Ese paquete cuesta menos de lo que pagó: elige uno igual o más caro.',
  MENOS_QUE_RESERVADAS: 'Ya reservó más clases que las que trae ese paquete: elige otro.',
  SIN_CAMBIOS: 'Está igual que antes: no hay nada que guardar.',
  YA_ANULADA: 'Alguien más ya la anuló o la cambió. Lo tuyo no se guardó.',
  EN_PAUSA: 'Este paquete tiene una pausa: no se cambia ni se pasa a otra alumna.',
  CON_OTRO_PAQUETE: 'Ya tiene otro paquete y los dos correrían a la vez. Anula esta venta y véndele el otro.',
  VENCIDO: 'Este paquete ya venció: no se cambia ni se pasa a otra alumna.',
};

/** Un error de Caja con su código. `actual`: cómo está la venta ahora (`CAMBIO`), solo después de revisar el permiso. */
export class CajaError extends UserFacingError {
  constructor(
    readonly code: CodigoCaja,
    opts: { mensaje?: string; actual?: unknown } = {},
  ) {
    super(opts.mensaje ?? TEXTO_CAJA[code]);
    this.name = 'CajaError';
    this.actual = opts.actual;
  }
  readonly actual: unknown;
}
