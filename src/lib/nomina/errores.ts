import { MIENTRAS_LO_VEIAS } from '@/lib/ajustes/marca';
import { UserFacingError } from '@/lib/errors';

export type CodigoNomina =
  | 'SIN_EMPEZAR' | 'YA_EMPEZO' | 'YA_HAY_CIERRES' | 'CAMBIO' | 'NO_EXISTE' | 'DIA_CERRADO' | 'PERIODO_CERRADO' | 'PERIODO_ABIERTO'
  | 'BONO_FUERA' | 'YA_HAY_CAMBIO' | 'SIN_CAMBIOS' | 'YA_LLEGO' | 'TARIFA_USADA' | 'NO_ES_INICIO' | 'FALTA_SUELDO' | 'NO_LLEVA_SUELDO'
  | 'FALTA_MOTIVO' | 'NADA_QUE_DECIDIR' | 'SIN_TARIFA' | 'YA_EN_LA_FOTO' | 'NO_SUMA' | 'FECHA_FUTURA' | 'TOTAL_CERO' | 'NO_HA_EMPEZADO' | 'DATOS';

/** Uno llano por código, por si llega a verse. El de la pantalla lo pone N2 con su dibujo, según `codigo` y `datos`. */
export const TEXTO_NOMINA: Readonly<Record<CodigoNomina, string>> = {
  SIN_EMPEZAR: 'Todavía no se empieza a contar el pago a coaches.',
  YA_EMPEZO: 'El pago a coaches ya se había empezado.',
  YA_HAY_CIERRES: 'Ya hay un periodo cerrado, y esto ya no se puede cambiar desde el inicio.',
  CAMBIO: MIENTRAS_LO_VEIAS,
  NO_EXISTE: 'Eso ya no está.',
  DIA_CERRADO: 'Ese día ya está en un periodo cerrado.',
  PERIODO_CERRADO: 'Ese periodo ya está cerrado.',
  PERIODO_ABIERTO: 'Ese periodo todavía no se cierra.',
  BONO_FUERA: 'Hay un bono en un día que quedaría fuera.',
  YA_HAY_CAMBIO: 'Ya hay otro cambio por empezar.',
  SIN_CAMBIOS: 'Ya está así.',
  YA_LLEGO: 'Ese cambio ya empezó y no se puede quitar.',
  TARIFA_USADA: 'Esa tarifa ya se usó en una diferencia que se pasó. Primero regresa la diferencia.',
  NO_ES_INICIO: 'Esa fecha no coincide con las de un periodo.',
  FALTA_SUELDO: 'Falta su sueldo.',
  NO_LLEVA_SUELDO: 'En ese periodo no lleva sueldo.',
  FALTA_MOTIVO: 'Escribe el motivo.',
  NADA_QUE_DECIDIR: 'En esa clase no hay nada que decidir.',
  SIN_TARIFA: 'Falta su tarifa.',
  YA_EN_LA_FOTO: 'Esa clase ya se contó al cerrar el periodo.',
  NO_SUMA: 'Las dos partes no suman el total.',
  FECHA_FUTURA: 'Esa fecha todavía no llega.',
  TOTAL_CERO: 'En ese periodo no hay nada que pagarle.',
  NO_HA_EMPEZADO: 'Ese periodo todavía no empieza.',
  DATOS: 'Revisa los datos.',
};

export class NominaError extends UserFacingError {
  constructor(
    readonly codigo: CodigoNomina,
    readonly datos?: unknown,
  ) {
    super(TEXTO_NOMINA[codigo]);
    this.name = 'NominaError';
  }
}
