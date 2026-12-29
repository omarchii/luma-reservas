// tipos.ts
export type Cada = 'semana' | 'quincena';
export type PeriodoN = { desde: string; hasta: string; cada: Cada; corto: boolean };
export type Frecuencia = { id: string; orden: number; coachId: string | null; cada: Cada | 'la_de_todas'; desde: string | null };
export type Calendario = { inicio: string; frecuencias: readonly Frecuencia[] };
export type Tarifa = { id: string; orden: number; coachId: string; cents: number | null; desde: string; hasta: string | null };
/** `dia`: el de Cancún en que se escribió. `desde` null: desde el primer periodo. `cents` y `cada` null: «Sin sueldo». */
export type Sueldo = { id: string; orden: number; coachId: string; cada: Cada | null; cents: number | null; desde: string | null; dia: string };
export type SueldoEscrito = { id: string; coachId: string; desde: string; hasta: string; cada: Cada; cents: number; motivo: string | null };
export type Salida = { coachId: string; salio: string; volvio: string | null };
export type Condicion = 'vinieron' | 'por_alumna' | 'se_lleno' | 'dia_hora' | 'cubrio' | 'n_clases';
/** `coachIds` vacío: todas. `dias`: 0 = lunes. `horas`: «08:00». */
/** `desde` null, solo en `n_clases`: desde el primer periodo, y se mueve con el inicio. */
export type Regla = { id: string; orden: number; condicion: Condicion; n: number | null; por: Cada | null; dias: number[]; horas: string[]; cents: number; coachIds: string[]; desde: string | null; hasta: string | null };
export type Decision = { id: string; pagar: boolean; motivo: string; por: string };
export type Ajustes = { contarFaltas: boolean; pagarVacias: boolean };
export type ClaseN = {
  id: string; dia: string; hora: string; coachId: string; titularId: string | null;
  /** Las que quitó un horario nuevo no llegan aquí. `por_dar`: no ha terminado o el reloj no la ha cerrado. */
  estado: 'dada' | 'vacia' | 'cancelada' | 'por_dar';
  vinieron: number; faltaron: number; sinMarcar: number; lugares: number; aproximado: boolean;
  decision: Decision | null; noSuplencia: boolean;
};

export type BonoDeRegla = { reglaId: string; condicion: Condicion; cents: number };
export type Renglon = { clave: string; cents: number } & (
  | { tipo: 'sueldo'; motivo: string | null; incompleto: boolean }
  | { tipo: 'clase'; clase: ClaseN; cubrioA: string | null; suplencia: boolean; tarifaCents: number | null; pagaTarifa: boolean; sinTarifa: boolean; cuenta: boolean; bonos: BonoDeRegla[] }
  | { tipo: 'n_clases'; regla: BonoDeRegla; van: number }
  | { tipo: 'bono'; dia: string; motivo: string }
  | { tipo: 'correccion'; de: PeriodoN; motivo: string }
  | { tipo: 'diferencia' | 'no_pagada'; de: PeriodoN; causa: string; motivo: string | null }
);
export type Freno =
  | { tipo: 'sin_empezar' } | { tipo: 'no_termina'; hasta: string } | { tipo: 'clase_sin_cerrar'; clases: number }
  | { tipo: 'anterior_abierto'; periodo: PeriodoN } | { tipo: 'sin_tarifa' | 'falta_sueldo' | 'falta_cuanto'; coachId: string }
  | { tipo: 'en_contra'; coachId: string; faltanCents: number };
export type CuentaCoach = {
  coachId: string; nombre: string; renglones: Renglon[];
  sueldoCents: number; clasesCents: number; reglasCents: number; bonosCents: number; ajustesCents: number; totalCents: number;
  clases: number; suplencias: number; frenos: Freno[];
};
export type CuentaPeriodo = { periodo: PeriodoN; coaches: CuentaCoach[]; totalCents: number; ajustes: Ajustes; reglas: Regla[] };
